"""Append-only references to external Engineering and Quality decisions. No email approvals."""
from __future__ import annotations

from datetime import date, datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator
from sqlalchemy import JSON, Column
from sqlmodel import Field as DBField, SQLModel, select

from ..core import bids, models as m
from ..core.config import get_settings
from . import reply_review, revisions
from .planner_people import approval_assignments


Ref = Annotated[str, Field(min_length=1, max_length=400)]


class RevisionEvidence(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    part_id: Ref
    supplier_id: Ref
    change_id: Ref
    revision: Ref
    decision: Literal["held", "released", "drawing_issued"]
    response_to_inbox_id: int | None = Field(default=None, gt=0, strict=True)
    recorded_by: Ref
    decision_on: date
    record_ref: Ref
    drawing_ref: Ref | None = None
    supplier_confirmation_ref: Ref | None = None
    engineering_ref: Ref | None = None
    ppap_ref: Ref | None = None
    quality_ref: Ref | None = None
    valid_until: date | None = None
    tooling_ref: Ref | None = None
    tooling_inbox_id: int | None = Field(default=None, gt=0, strict=True)

    @model_validator(mode="after")
    def check(self):
        if self.decision_on > bids.today() or self.valid_until and self.valid_until < self.decision_on:
            raise ValueError("Check decision and release validity dates.")
        if self.decision == "drawing_issued":
            if not (self.response_to_inbox_id and self.drawing_ref and self.engineering_ref):
                raise ValueError("Identify the exact supplier reply, controlled drawing and Engineering transmittal.")
        elif self.response_to_inbox_id:
            raise ValueError("Link individual replies only to controlled drawing handoffs.")
        if self.decision == "released" and not all((self.drawing_ref, self.supplier_confirmation_ref,
                                                   self.engineering_ref, self.ppap_ref, self.quality_ref)):
            raise ValueError("Identify drawing, supplier confirmation, Engineering, PPAP and Quality evidence.")
        return self


class RevisionRecord(SQLModel, table=True):
    __tablename__ = "revision_records"
    id: int | None = DBField(default=None, primary_key=True)
    part_id: str = DBField(index=True)
    mock: bool
    recorded_at: datetime = DBField(default_factory=m.utcnow)
    details: dict = DBField(sa_column=Column(JSON, nullable=False))


def history(db, part=None):
    stmt = select(RevisionRecord).where(RevisionRecord.mock == get_settings().mock_mode)
    if part is not None:
        stmt = stmt.where(RevisionRecord.part_id == part)
    return [dict(id=r.id, recorded_at=r.recorded_at, **r.details)
            for r in db.exec(stmt.order_by(RevisionRecord.id.desc()))]


def tooling_claims(db):
    """Retain the engineering gate across later replies and case closure."""
    result = {}
    for case in db.exec(select(m.SourcingRound).where(m.SourcingRound.mock == get_settings().mock_mode)):
        if not case.terms.get("specification"):
            continue  # Archived verified tiers have no original supplier thread to interpret.
        for event in case.timeline:
            if event["action"] != "received":
                continue
            facts = reply_review.inspect_message(db, case, event["inbox_id"])
            if facts["tooling"]:
                key = (case.part_id, event["supplier_id"], facts["requested_revision"])
                result[key] = max(result.get(key, 0), event["inbox_id"])
    return result


def drawing_handoff(db, case, msg, revision):
    """Only an independently logged handoff for this exact reply can lift a drawing hold."""
    for row in history(db, case.part_id):
        if row["supplier_id"] == msg.supplier_id and row["revision"] == revision:
            if (row.get("response_to_inbox_id") == msg.id and row["decision"] == "drawing_issued"
                    and (not row.get("valid_until") or row["valid_until"] >= str(bids.today()))):
                return row["id"]
            return None


def record(db, req):
    change = next((r for r in revisions.revisions(db)[req.part_id] if r.change_id == req.change_id), None)
    if not change or req.revision.upper() != change.rev_new.upper():
        raise ValueError("Match the published engineering change, part and released revision.")
    if not db.exec(select(m.SupplierPartMap).where(m.SupplierPartMap.component_id == req.part_id,
                                                  m.SupplierPartMap.supplier_id == req.supplier_id)).first():
        raise ValueError("Unknown supplier and part combination.")
    details = req.model_dump(mode="json", exclude_none=True)
    details["revision"] = change.rev_new.upper()
    for prior in history(db, req.part_id):
        if prior["supplier_id"] != req.supplier_id or prior["change_id"] != req.change_id:
            continue
        if prior["record_ref"] == req.record_ref:
            if {k: v for k, v in prior.items() if k not in ("id", "recorded_at")} != details:
                raise ValueError("A decision reference cannot be overwritten. Provide a new signed record.")
            return prior
        if prior["decision_on"] > details["decision_on"]:
            raise ValueError("A prior decision cannot replace more recent release evidence.")
    if req.decision == "drawing_issued":
        msg = db.get(m.InboxMessage, req.response_to_inbox_id)
        case = bids.case_for_outbox(db, msg.outbox_id) if msg else None
        if not (case and case.mock == get_settings().mock_mode and case.status == "open"
                and case.part_id == req.part_id and msg.supplier_id == req.supplier_id
                and revisions.matches(case.terms["specification"], change.rev_new)
                and any(e["action"] == "received" and e["inbox_id"] == msg.id for e in case.timeline)):
            raise ValueError("Link the drawing to a matched reply for this supplier, part and revision.")
        review = reply_review.review(db, case)
        if not any(r["inbox_id"] == msg.id and r["move"] == "engineering" for r in review["suppliers"]):
            raise ValueError("The cited response has no current Engineering hold.")
        if req.decision_on < msg.received_at.date():
            raise ValueError("The handoff must address the current supplier reply.")
    if req.decision == "released":
        latest = tooling_claims(db).get((req.part_id, req.supplier_id, details["revision"]))
        if req.tooling_inbox_id != latest or (latest and not req.tooling_ref):
            raise ValueError("Include the signed disposition linked to the latest tooling reply.")
    row = RevisionRecord(part_id=req.part_id, mock=get_settings().mock_mode, details=details)
    db.add(row)
    db.flush()
    result = dict(id=row.id, recorded_at=row.recorded_at, **details)
    db.commit()
    return result


def release_checks(db, documents, today, tooling):
    records = {}
    for r in history(db):
        records.setdefault((r["part_id"], r["supplier_id"], r["change_id"], r["revision"]), r)
    signer, = approval_assignments(["Supplier Quality Lead"], "", today, documents)

    def checks(part, suppliers, change, horizon):
        if not change:
            return []
        rows = []
        rev = change.rev_new.upper()
        for sid in sorted(suppliers):
            record = records.get((part, sid, change.change_id, rev), {})
            until = record.get("valid_until")
            status = record.get("decision", "missing")
            references = [change.source, *[v for k, v in record.items() if k.endswith("_ref")]]
            tool = tooling.get((part, sid, rev))
            if tool:
                references.append(f"inbox/{tool}")
                if status == "released" and (not record.get("tooling_ref") or record.get("tooling_inbox_id") != tool):
                    status = "missing"
            if until and status in {"released", "drawing_issued"} and until < horizon.isoformat():
                status = "expired"
            rows.append(dict(supplier_id=sid, change_id=change.change_id, revision=rev,
                             effective_from=change.effective_from.isoformat(), status=status,
                             record_id=record.get("id"), valid_until=until, tooling=bool(tool),
                             evidence=list(dict.fromkeys(filter(None, references))), reviewer=signer["person"]))
        return rows
    return checks
