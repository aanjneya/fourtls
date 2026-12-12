"""One-recipient outreach. Only closed, policy-authorized templates can bypass review."""
from __future__ import annotations

import re
from datetime import timedelta
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator
from sqlmodel import select

from ..core import bids, mail, observability, policy, trace
from ..core.config import get_settings
from ..core.models import (
    DecisionCard, InboxMessage, OutboxMessage, OutboxReview, PurchaseOrder, SupplierPartMap, utcnow,
)
from ..core.store import session
from .chaser import Chaser, OPEN_STATUSES, _aware

Identifier = Annotated[str, Field(pattern=r"^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$")]
Category = Literal["routine_status", "quote_request", "positive_benchmark", "slower_benchmark",
                   "commercial_dispute", "price_pushback", "escalation"]


class OutreachRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    supplier_id: Identifier
    category: Category
    po_number: Identifier | None = None
    part_id: Identifier | None = None
    draft_only: bool = False


class ReviewDraft(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    action: Literal["approve", "edit", "reject"]
    buyer: str = Field(min_length=1, max_length=120)
    body: str | None = Field(default=None, min_length=1, max_length=8000)

    @model_validator(mode="after")
    def validate_edit(self):
        if (self.action == "edit") != (self.body is not None):
            raise ValueError("Provide a body only when editing. Approve the stored text separately.")
        return self


class OutreachError(ValueError):
    def __init__(self, message, status=409):
        super().__init__(message)
        self.status = status


def _check_thread(db, supplier_id, current_id=None):
    gap = timedelta(minutes=max(0, get_settings().chaser_min_gap_min))
    for other in db.exec(select(OutboxMessage).where(OutboxMessage.supplier_id == supplier_id)):
        if other.id == current_id:
            continue
        if other.status == "failed":
            raise OutreachError(f"Check provider evidence for mail #{other.id} before resuming outreach", 429)
        if other.status in OPEN_STATUSES:
            raise OutreachError(f"Supplier thread #{other.id} is still open")
        attempted = other.sent_at or (other.created_at if other.status in ("failed", "replied", "escalated") else None)
        if attempted and _aware(attempted) + gap > utcnow():
            raise OutreachError("Minimum interval between messages has not elapsed", 429)


def _references(db, req):
    if not req.po_number and not req.part_id:
        return ""
    orders = select(PurchaseOrder.id).where(PurchaseOrder.supplier_id == req.supplier_id)
    if req.po_number:
        orders = orders.where(PurchaseOrder.po_number == req.po_number)
    if req.part_id:
        orders = orders.where(PurchaseOrder.material_id == req.part_id)
    if db.exec(orders).first() is None:
        if req.po_number or not db.exec(select(SupplierPartMap).where(
            SupplierPartMap.supplier_id == req.supplier_id, SupplierPartMap.component_id == req.part_id,
        )).first():
            raise OutreachError("The order or part cannot be matched to this supplier", 422)
    return ", ".join(label + value for label, value in (("PO ", req.po_number), ("part ", req.part_id)) if value)


def _benchmark(db, req):
    positive = req.category == "positive_benchmark"
    from ..core.benchmarks import material_hint

    if req.part_id:
        note = material_hint(db, req.supplier_id, req.part_id, positive)
        if note:
            return note
    raise OutreachError("No supported same-material comparison. Request a factual status update instead.")


_TEMPLATES = {
    "routine_status": ("Order status", "Please confirm outstanding quantities and delivery dates by order item."),
    "quote_request": ("Request for quotation", "Please share a non-binding quote with currency, validity and lead time."),
    "commercial_dispute": ("Commercial terms", "Please clarify the discrepancy against our agreed terms."),
    "price_pushback": ("Price review", "Please provide a cost breakdown and the basis for the proposed change."),
    "escalation": ("Follow-up", "Please identify the person responsible and confirm when we can expect an update."),
}


def _transport_enabled():
    s = get_settings()
    return not s.mock_mode and s.chaser_send and mail.is_configured()


def _reply_parent(db, case, row):
    """Keep the conversation attached to this supplier's own most recent linked reply."""
    for event in reversed(case.timeline):
        if event["action"] != "received" or event.get("supplier_id") != row.supplier_id:
            continue
        reply = db.get(InboxMessage, event["inbox_id"])
        if (reply and reply.processed and reply.supplier_id == row.supplier_id
                and reply.outbox_id == event["outbox_id"]
                and reply.from_email.strip().casefold() == row.to_email.casefold()
                and re.fullmatch(r"<[^<>\s]+@[^<>\s]+>", reply.transport_message_id or "")):
            return {"in_reply_to": reply.transport_message_id}
        break
    return {}


class ChaserAutonomyService:
    def __init__(self, chaser: Chaser):
        self.chaser = chaser

    def _address(self, sid):
        email = self.chaser.contact(sid).get("email", "")
        if not re.fullmatch(r"[^\s,;<>@]+@[^\s,;<>@]+", email):
            raise OutreachError("A single supplier contact is required", 422)
        return email

    def reserve_draft(self, db, sid, category, subject, body, *, template_dispatch=False, **metadata):
        """Use inside a writer transaction. Dispatch is limited to policy-approved templates."""
        _check_thread(db, sid)
        auto = template_dispatch and policy.may_auto_send(category) and _transport_enabled()
        row = OutboxMessage(supplier_id=sid, to_email=self._address(sid), body=body, body_en=body,
                            language="en", subject=subject, message_id=mail.new_message_id(),
                            run_id=trace.current_run_id(), status="sending" if auto else "draft")
        db.add(row)
        db.flush()
        db.add(OutboxReview(outbox_id=row.id, category=category, history=[
            {"action": "auto_send" if auto else "draft", "at": utcnow().isoformat(), "mock": get_settings().mock_mode,
             "body": body, **metadata}]))
        return row

    def outreach(self, req: OutreachRequest):
        with session() as db:
            # Reserve the thread before SMTP. Concurrent requests must see the reservation.
            db.connection().exec_driver_sql("BEGIN IMMEDIATE")
            _check_thread(db, req.supplier_id)
            recipient = self._address(req.supplier_id)
            ref = _references(db, req)
            if req.category in _TEMPLATES:
                subject, text = _TEMPLATES[req.category]
            else:
                subject, text = "Supplier performance", _benchmark(db, req)
            subject += f" — {ref}" if ref else ""
            body = f"{ref}\n\n{text}" if ref else text
            auto = not req.draft_only and policy.may_auto_send(req.category) and _transport_enabled()
            row = OutboxMessage(supplier_id=req.supplier_id, to_email=recipient, body=body, body_en=body,
                                language="en", subject=subject, message_id=mail.new_message_id(),
                                run_id=trace.current_run_id(), status="sending" if auto else "draft")
            db.add(row)
            db.flush()
            db.add(OutboxReview(outbox_id=row.id, category=req.category,
                                history=[{"action": "auto_send" if auto else "draft", "at": utcnow().isoformat(),
                                          "po_number": req.po_number, "part_id": req.part_id,
                                          "body": body, "mock": get_settings().mock_mode}]))
            db.commit()
        return self._finish(row, req.category)

    def review(self, outbox_id: int, req: ReviewDraft):
        with session() as db:
            db.connection().exec_driver_sql("BEGIN IMMEDIATE")
            row = db.get(OutboxMessage, outbox_id)
            if not row:
                raise OutreachError("Unknown draft", 404)
            if (row.status != "draft" and not (row.status == "approved" and req.action == "reject")) or row.sent_at:
                raise OutreachError("Only unsent drafts can be reviewed")
            review = db.get(OutboxReview, row.id)
            if not review:
                # A legacy free-form draft can never be sent as an automatic template.
                review = OutboxReview(outbox_id=row.id, category="legacy")
                db.add(review)
            info = review.history[0] if review.history else {}
            case = bids.case_for_outbox(db, row.id)
            if info.get("case_id") and (not case or case.status != "open"):
                raise OutreachError("This inquiry is closed")
            if req.action == "approve":
                if case and not case.mock and not _transport_enabled():
                    raise OutreachError("Configure live mail before approval. Draft retained.")
                if info.get("mock") is True and not get_settings().mock_mode:
                    raise OutreachError("Recreate the offline draft in live mode")
                if case and (case.mock != get_settings().mock_mode or
                             case.terms["deadline"] < bids.today().isoformat()):
                    raise OutreachError("Check inquiry mode and response deadline")
                if case:
                    from .rounds import recheck_before_send
                    recheck_before_send(db, case)
                if review.category in ("positive_benchmark", "slower_benchmark"):
                    _benchmark(db, OutreachRequest(supplier_id=row.supplier_id, category=review.category,
                                                   part_id=info.get("part_id")))
            original = row.body
            if req.action == "edit":
                row.body = req.body
                row.body_en = req.body if row.language == "en" else ""
            elif req.action == "reject":
                row.status = "rejected"
            else:
                _check_thread(db, row.supplier_id, row.id)
                if self._address(row.supplier_id) != row.to_email:
                    raise OutreachError("Supplier contact changed. Prepare a new draft.")
                if row.decision_id is not None:
                    decision = db.get(DecisionCard, row.decision_id)
                    if not (decision and decision.status in {"approved", "executed"}
                            and decision.decided_at and decision.decided_by):
                        raise OutreachError("The associated purchasing decision still needs approval")
                row.status = "sending" if _transport_enabled() else "approved"
                row.message_id = row.message_id or mail.new_message_id()
            if case:
                bids.append(case, req.action, buyer=req.buyer, outbox_id=row.id, supplier_id=row.supplier_id)
            thread = _reply_parent(db, case, row) if case and row.status == "sending" else {}
            review.buyer = req.buyer
            review.history = [*review.history, {"action": req.action, "buyer": req.buyer,
                              "at": utcnow().isoformat(), "run_id": trace.current_run_id(), "body": row.body, **thread}]
            db.commit()
        return self._finish(row, review.category, req, original, thread)

    def _finish(self, row, category, review=None, original=None, thread=None):
        dispatch = row.status == "sending"
        approved = review is not None and review.action == "approve"
        compliant = not dispatch or (_transport_enabled() and (approved or policy.may_auto_send(category)))
        if dispatch and compliant:
            try:
                mail.send(row.to_email, row.subject, row.body, message_id=row.message_id, **(thread or {}))
            except mail.MailError:
                # An uncertain SMTP outcome needs review. Never retry automatically.
                self.chaser._set_outbox(row.id, status="failed")
            else:
                self.chaser._set_outbox(row.id, status="sent", sent_at=utcnow(), sent_copy_pending=True)
                self.chaser._file_sent(row)
                if row.issue_id:
                    self.chaser._set_issue_status(row.issue_id, "asked")
        elif dispatch:
            self.chaser._set_outbox(row.id, status="draft")
        with session() as db:
            current = db.get(OutboxMessage, row.id)
        metadata = {"category": category, "outbox_id": row.id, "trace_id": trace.current_run_id()}
        trace.log("chaser", review.action if review else "outreach", current.status,
                  data={**metadata, "buyer": review.buyer if review else ""})
        observability.record_score(None, "tiered_autonomy_compliance", float(compliant), category)
        if review:
            if review.action == "edit":
                observability.record_score(None, "buyer_edited", 1, category)
            else:
                observability.record_score(None, "buyer_approved", float(approved), category)
            observability.record_dataset_item(
                "procurement-draft-feedback", {"draft": original, "category": category},
                {"action": review.action, "body": row.body}, {**metadata, "buyer": review.buyer},
            )
        return current
