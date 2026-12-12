"""Observed fulfillment, linked reply latency and buyer feedback per supplier."""
from __future__ import annotations

from collections import defaultdict
from dataclasses import asdict
from statistics import mean, median

from sqlmodel import select

from ..core import events, policy, store
from ..core.benchmarks import compare_peers
from ..core.models import (
    ContactProfile, CustomerProfile, DiscrepancyRootCause, Document, GoodsReceipt, InboxMessage,
    OrderConfirmation, OutboxMessage, PurchaseOrder, Supplier, SupplierProfile,
)
from .base import Agent, register
from .risk_scoring import score_to_grade


def _line(row):
    return row.supplier_id, row.po_number, row.po_line, row.material_id


def _by_line(rows):
    grouped = defaultdict(list)
    for row in rows:
        if row.po_number and row.po_line is not None and row.material_id and row.supplier_id:
            grouped[_line(row)].append(row)
    return grouped


def _replies(db):
    sent = {msg.id: msg for msg in db.exec(select(OutboxMessage).where(OutboxMessage.sent_at.is_not(None)))}
    hours = defaultdict(dict)
    messages = defaultdict(list)
    for reply in db.exec(select(InboxMessage).order_by(InboxMessage.received_at)):
        original = sent.get(reply.outbox_id)
        if not original or original.supplier_id != reply.supplier_id or reply.received_at < original.sent_at:
            continue
        elapsed = (reply.received_at - original.sent_at).total_seconds() / 3600
        hours[reply.supplier_id].setdefault(original.id, elapsed)
        if reply.from_email:
            messages[reply.supplier_id, reply.from_email.strip().lower()].append(reply)
    return hours, messages


def _contact(db, supplier, email, replies, notices):
    """Use attributable statements rather than inferring a person's character."""
    sid = supplier.supplier_id
    is_primary = email == supplier.contact_email.strip().lower()
    contact = db.get(ContactProfile, (sid, email))
    if not contact:
        contact = ContactProfile(supplier_id=sid, email=email)
        db.add(contact)
    if is_primary:
        contact.name = supplier.contact_name
        contact.language = supplier.language
    elif replies:
        contact.language = replies[-1].language
    signed = [d for d in notices if contact.name and contact.name.casefold() in d.text.casefold()]
    text = " ".join([d.text for d in signed] + [r.body_en or r.body for r in replies]).casefold()
    if "cannot hold" in text or "confirm by" in text:
        contact.tone = "deadline-driven"
    elif "thank" in text or "please" in text:
        contact.tone = "courteous"
    else:
        contact.tone = "formal notice" if signed else "unknown"
    contact.evidence = ([{"path": supplier.source}] if is_primary else []) + [
        {"path": d.path} for d in signed
    ] + [{"inbox_id": r.id} for r in replies[-5:]]
    return contact, db.is_modified(contact)


def update_difficulty(profile, contacts):
    """Prefer actual buyer outcomes. Otherwise show a labeled commercial friction proxy."""
    failed = sum(len(c.avoid_strategies) for c in contacts)
    tactics = failed + sum(len(c.worked_strategies) for c in contacts)
    if tactics:
        score = 100 * failed / tactics
        basis = "failed share of distinct reviewed tactics"
    elif profile.metrics["comparable_prices"]:
        score = 100 * profile.metrics["higher_prices"] / profile.metrics["comparable_prices"]
        basis = "proxy: share of same-currency confirmations priced above the order"
    else:
        score, basis = None, "insufficient evidence"
    profile.negotiation_difficulty = round(score, 2) if score is not None else None
    profile.metrics = {**profile.metrics, "difficulty_basis": basis, "reviewed_tactics": tactics}


def _measure(supplier, orders, confirmations, receipts, replies, causes):
    slips, accurate, prices = [], [], []
    successful = set()
    counts = dict(order_lines=len(orders), confirmations=0, receipts=0, threads=len(replies))
    for po in orders:
        key = _line(po)
        answers, posts = confirmations.get(key, []), receipts.get(key, [])
        counts["confirmations"] += len(answers)
        counts["receipts"] += len(posts)
        if po.status.lower() in {"cancelled", "canceled", "awaiting_approval"}:
            continue
        # Never combine conflicting confirmations or substitute an internal schedule date.
        answer = answers[0] if len(answers) == 1 else None
        if answer and po.currency and po.currency == answer.currency:
            if po.unit_price is not None and answer.unit_price is not None:
                prices.append(answer.unit_price > po.unit_price)
        if not posts or not po.quantity or any(g.qty_received is None for g in posts):
            continue
        total = sum(g.qty_received for g in posts)
        if total < po.quantity and po.status.lower() != "delivered":
            continue  # Open split receipt, not a short delivery.
        accurate.append(total == po.quantity)
        if not answer or not answer.delivery_date or not all(g.gr_date for g in posts):
            continue
        if total < po.quantity:
            continue
        # At what posting did the cumulative quantity first cover the order?
        cumulative = 0
        for receipt in sorted(posts, key=lambda g: g.gr_date):
            cumulative += receipt.qty_received
            if cumulative >= po.quantity:
                days = max(0, (receipt.gr_date - answer.delivery_date).days)
                slips.append(days)
                if days == 0 and accurate[-1]:
                    successful.add((po.po_number, po.po_line))
                break

    # Timing and quantity describe observations. Only attributed supplier faults
    # count against reliability. Multiple findings on one line count once.
    faults = [c for c in causes if c.root_cause == "supplier_fault" and c.impacts_profile]
    failures = {(c.po_number, c.po_line) if c.po_number and c.po_line is not None else c.key for c in faults}
    scored = len(successful | failures)
    # Laplace smoothing avoids perfect ratings for a single successful shipment.
    reliability = round(100 * (scored - len(failures) + 1) / (scored + 2), 2) if scored else None
    counts.update(timed_lines=len(slips), quantity_lines=len(accurate), comparable_prices=len(prices),
                  higher_prices=sum(prices), scored_outcomes=scored, fault_outcomes=len(failures),
                  reliability_basis="Laplace-smoothed fault-free share of verified successes and supplier-attributed failures",
                  timing_basis="days late to full posted receipt against one matched written confirmation")
    return SupplierProfile(
        supplier_id=supplier.supplier_id, category=supplier.category,
        reliability_score=reliability, grade=score_to_grade(100 - reliability)[1] if scored else "unknown",
        on_time_pct=round(100 * slips.count(0) / len(slips), 2) if slips else None,
        avg_slip_days=round(mean(slips), 2) if slips else None,
        reply_hours=round(median(replies.values()), 2) if replies else None,
        quantity_accuracy_pct=round(100 * mean(accurate), 2) if accurate else None,
        discrepancy_count=len(causes), fault_count=len(faults), metrics=counts,
    )


def _customer():
    setup = policy.setup()
    return CustomerProfile(
        customer=setup.customer,
        workflows={"site": setup.site, "buyer": setup.demo_buyer, "currency": setup.currency,
                   "timezone": setup.timezone, "receiving": setup.receiving_request or {}},
        preferences=setup.interviews or {},
        guardrails={"autonomy": setup.autonomy_mode, "tiered_autonomy": setup.tiered_autonomy,
                    "vacant_roles": list(setup.vacant_roles),
                    "approval_matrix": [asdict(r) for r in setup.approval_matrix]},
    )


@register
class ProfilerAgent(Agent):
    name = "profiler"
    subscriptions = {event: "refresh" for event in
                     (events.TRUTH_UPDATED, events.ROOT_CAUSE_ATTRIBUTED, events.REPLY_RECEIVED)}

    def refresh(self, event):
        changed = set()
        with store.session() as db:
            suppliers = store.latest_by(db.exec(select(Supplier)), "supplier_id")
            orders = defaultdict(list)
            for po in store.latest_by(db.exec(select(PurchaseOrder)), "po_number", "po_line"):
                orders[po.supplier_id].append(po)
            confirmations = _by_line(db.exec(select(OrderConfirmation)))
            receipts = _by_line(store.latest_by(
                db.exec(select(GoodsReceipt)), "gr_number", "po_number", "po_line", "material_id", "supplier_id",
            ))
            replies, messages = _replies(db)
            causes, notices = defaultdict(list), defaultdict(list)
            for cause in db.exec(select(DiscrepancyRootCause)):
                causes[cause.supplier_id].append(cause)
            for doc in db.exec(select(Document).where(Document.kind.in_(["notice", "price_notice"]))):
                notices[doc.supplier_id].append(doc)
            profiles = []
            for supplier in suppliers:
                sid = supplier.supplier_id
                profile = _measure(supplier, orders[sid], confirmations, receipts, replies[sid], causes[sid])
                emails = {email for supplier_id, email in messages if supplier_id == sid}
                if supplier.contact_email or supplier.contact_name:
                    emails.add(supplier.contact_email.strip().lower())
                contacts = []
                for email in sorted(emails):
                    contact, modified = _contact(db, supplier, email, messages[sid, email], notices[sid])
                    contacts.append(contact)
                    if modified:
                        changed.add(sid)
                update_difficulty(profile, contacts)
                profiles.append(profile)
            for profile in profiles:
                compare_peers(profile, profiles)
                old = db.get(SupplierProfile, profile.supplier_id)
                if not old or profile.model_dump() != old.model_dump():
                    db.merge(profile)
                    changed.add(profile.supplier_id)
            db.merge(_customer())
            db.commit()
        if changed:
            self.emit(events.PROFILE_UPDATED, {"supplier_ids": sorted(changed)})
