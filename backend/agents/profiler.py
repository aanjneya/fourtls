"""Observed fulfillment, linked reply latency and buyer feedback per supplier."""
from __future__ import annotations

from collections import defaultdict
from dataclasses import asdict
from decimal import Decimal
from statistics import mean, median

from pydantic_core import to_jsonable_python
from sqlmodel import select

from ..core import events, policy, store, trace
from ..core.benchmarks import compare_peers
from ..core.config import get_settings, offline_request
from ..core.models import (
    AgentLog, ContactProfile, CustomerProfile, DiscrepancyRootCause, Document, GoodsReceipt, InboxMessage,
    Material, NegotiationOutcome, OrderConfirmation, OutboxMessage, PurchaseOrder, Supplier, SupplierPartMap, SupplierProfile,
)
from .base import Agent, register
from .learning import learn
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


def _window(dates):
    if not dates:
        return None
    return dict(start=min(dates).isoformat(), end=max(dates).isoformat(),
                days=(max(dates) - min(dates)).days, observations=len(dates))


def _measure(supplier, orders, confirmations, receipts, replies, causes, outcomes):
    completed, leads, dated_receipts, posted = [], [], [], []
    ordered, spend, sources = [], defaultdict(Decimal), set()
    unpriced = 0
    trail, timed = [], []
    reasons = defaultdict(list)
    for cause in causes:
        reasons[cause.po_number, cause.po_line].append(dict(root_cause=cause.root_cause, reason=cause.reason,
                                                            issue=cause.discrepancy, key=cause.key))
    slips, accurate, prices = [], [], []
    successful = set()
    counts = dict(order_lines=len(orders), confirmations=0, receipts=0, threads=len(replies))
    for po in orders:
        key = _line(po)
        answers = confirmations.get(key, [])
        posts = [g for g in receipts.get(key, []) if not (po.plant and g.plant and g.plant != po.plant)]
        counts["confirmations"] += len(answers)
        counts["receipts"] += len(posts)
        if po.status.lower() in {"cancelled", "canceled", "awaiting_approval"}:
            continue
        sources.update(row.source for row in (po, *answers, *posts) if row.source)
        ordered.append(po.quantity)
        if po.currency and po.unit_price is not None and po.quantity is not None:
            spend[po.currency] += Decimal(str(po.unit_price)) * Decimal(str(po.quantity))
        else:
            unpriced += 1
        posted.extend(g.qty_received for g in posts)
        dated_receipts.extend(g.gr_date for g in posts if g.gr_date)
        # Never combine conflicting confirmations or substitute an internal schedule date.
        answer = answers[0] if len(answers) == 1 else None
        trail.append(dict(po_number=po.po_number, po_line=po.po_line, quantity=po.quantity, status=po.status,
                          ordered=po.order_date, requested=po.requested_date, agreed=answer.delivery_date if answer else None,
                          actual=po.actual_delivery_date, full_posted=None,
                          receipts=[dict(id=g.gr_number, quantity=g.qty_received, posted=g.gr_date) for g in posts],
                          reasons=reasons[po.po_number, po.po_line],
                          sources=sorted({x.source for x in (po, *answers, *posts) if x.source})))
        if answer and po.currency and po.currency == answer.currency:
            if po.unit_price is not None and answer.unit_price is not None:
                prices.append(answer.unit_price > po.unit_price)
        if not posts or not po.quantity or any(g.qty_received is None for g in posts):
            continue
        total = sum(g.qty_received for g in posts)
        if total < po.quantity and po.status.lower() != "delivered":
            continue  # Open split receipt, not a short delivery.
        accurate.append(total == po.quantity)
        if any(not g.gr_date or g.qty_received < 0 for g in posts):
            continue
        completed.append((max(g.gr_date for g in posts), po.po_number, po.po_line))
        if total < po.quantity:
            continue
        # At what posting did the cumulative quantity first cover the order?
        cumulative = 0
        for receipt in sorted(posts, key=lambda g: g.gr_date):
            cumulative += receipt.qty_received
            if cumulative >= po.quantity:
                trail[-1]["full_posted"] = receipt.gr_date
                if po.order_date and receipt.gr_date >= po.order_date:
                    leads.append((receipt.gr_date - po.order_date).days)
                if not answer or not answer.delivery_date:
                    break
                days = max(0, (receipt.gr_date - answer.delivery_date).days)
                timed.append(receipt.gr_date)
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
    days = sorted(set(dated_receipts))
    gaps = [(b - a).days for a, b in zip(days, days[1:])]
    counts.update(ordered_units=sum(ordered) if ordered and None not in ordered else None,
                  posted_units=sum(posted) if posted and None not in posted else None,
                  spend_by_currency={key: float(round(value, 2)) for key, value in spend.items()},
                  unpriced_lines=unpriced, evidence=sorted(sources), receipt_days=len(days),
                  last_receipt=days[-1].isoformat() if days else None,
                  median_gap_days=median(gaps) if gaps else None)
    trail.sort(key=lambda t: (str(t["ordered"] or ""), t["po_number"], t["po_line"] or 0), reverse=True)
    latest = trail[:5]
    latest.extend([t for t in trail[5:] if t["full_posted"]][:5])
    counts.update(recent_lines=to_jsonable_python(latest),
                  delivery_window=_window(timed),
                  negotiation_window=_window([r.created_at.date() for r in outcomes if r.initial_price and r.final_price
                                              and r.evidence and r.currency]))
    profile = SupplierProfile(
        supplier_id=supplier.supplier_id, category=supplier.category,
        reliability_score=reliability, grade=score_to_grade(100 - reliability)[1] if scored else "unknown",
        on_time_pct=round(100 * slips.count(0) / len(slips), 2) if slips else None,
        avg_slip_days=round(mean(slips), 2) if slips else None,
        reply_hours=round(median(replies.values()), 2) if replies else None,
        quantity_accuracy_pct=round(100 * mean(accurate), 2) if accurate else None,
        discrepancy_count=len(causes), fault_count=len(faults), metrics=counts,
    )

    profile.metrics.update(learn(profile, outcomes, causes, completed, leads))
    return profile


def _parts(supplier, orders, confirmations, receipts, causes, outcomes, links, materials):
    by_part = defaultdict(list)
    for po in orders:
        if po.material_id:
            by_part[po.material_id].append(po)
    for part in sorted(set(by_part) | links.keys()):
        row = _measure(supplier, by_part[part], confirmations, receipts, {},
                       [c for c in causes if c.part_id == part], [r for r in outcomes if r.part_id == part])
        link, material = links.get(part), materials.get(part)
        yield part, dict(**row.metrics, description=material.description if material else "",
                         uom=material.uom if material else "", on_time_pct=row.on_time_pct,
                         avg_slip_days=row.avg_slip_days, reliability_score=row.reliability_score,
                         fault_count=row.fault_count, quantity_accuracy_pct=row.quantity_accuracy_pct,
                         mapping=dict(lead_days=link.lead_time_days, share=link.share, moq=link.moq,
                                      unit_price=link.unit_price, currency=link.currency, source=link.source)
                         if link else None)


def _remember(contact, outcomes, all_outcomes):
    """Update compact contact memory in chronological order without erasing legacy tactics."""
    tracked = {r.strategy.casefold() for r in all_outcomes if r.contact_email.strip().lower() == contact.email}
    for field in ("worked_strategies", "avoid_strategies"):
        setattr(contact, field, [s for s in getattr(contact, field) if s.casefold() not in tracked])
    for attempt in outcomes:
        if attempt.contact_email.strip().lower() != contact.email:
            continue
        for field, selected in (("worked_strategies", attempt.worked), ("avoid_strategies", not attempt.worked)):
            values = [s for s in getattr(contact, field) if s.casefold() != attempt.strategy.casefold()]
            setattr(contact, field, values + ([attempt.strategy] if selected else []))


def _record_change(db, supplier_id, part_id, before, current, mock):
    """Keep factual deltas in the same transaction as the refreshed profile."""
    fields = ("timed_lines", "on_time_pct", "fault_count", "outcome_count", "score", "discrepancy_types")
    delta = {key: [before.get(key), current[key]] for key in fields if before.get(key) != current[key]}
    if not delta:
        return
    notes = []
    if not before:
        notes.append(f"Created profile from {current['order_lines']} order lines.")
    if "timed_lines" in delta and current["timed_lines"]:
        notes.append(f"Matched {current['timed_lines']} receipts to written dates ({current['on_time_pct']:g}% on time).")
    if "discrepancy_types" in delta or "fault_count" in delta:
        notes.append(f"Found {sum(current['discrepancy_types'].values())} discrepancies, "
                     f"{current['fault_count']} attributed to the supplier.")
    if "outcome_count" in delta and current["outcome_count"]:
        notes.append(f"Updated tactics from {current['outcome_count']} buyer evaluations.")
    if "score" in delta:
        start, end = delta["score"]
        if start is not None and end is not None:
            notes.append(f"Score moved from {start:g} to {end:g}.")
        elif end is not None:
            notes.append(f"First measured score {end:g}.")
        else:
            notes.append("Insufficient evidence to retain a score.")
    db.add(AgentLog(run_id=trace.current_run_id(), agent="profiler", action="material_changed",
                    detail=" ".join(notes) or "Updated measured history after a correction.",
                    data=dict(supplier_id=supplier_id, part_id=part_id, changes=delta, mock=mock)))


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
                     (events.TRUTH_UPDATED, events.ROOT_CAUSE_ATTRIBUTED, events.REPLY_RECEIVED,
                      events.NEGOTIATION_CLOSED)}

    def refresh(self, event):
        changed = set()
        with store.session() as db:
            suppliers = {s.supplier_id: s for s in store.latest_by(db.exec(select(Supplier)), "supplier_id")}
            materials = {m.component_id: m for m in store.latest_by(db.exec(select(Material)), "component_id")}
            links = defaultdict(dict)
            for link in store.latest_by(db.exec(select(SupplierPartMap)), "supplier_id", "component_id"):
                if link.supplier_id and link.component_id:
                    links[link.supplier_id][link.component_id] = link
            outcomes, all_outcomes = defaultdict(list), defaultdict(list)
            configured_mock = get_settings().mock_mode and not offline_request.get()
            history = select(NegotiationOutcome).order_by(NegotiationOutcome.created_at, NegotiationOutcome.key)
            for outcome in db.exec(history):
                all_outcomes[outcome.supplier_id].append(outcome)
                if outcome.mock == configured_mock:
                    outcomes[outcome.supplier_id].append(outcome)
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
            all_posted = defaultdict(float)
            for sid in sorted((set(suppliers) | orders.keys() | links.keys()) - {""}):
                supplier = suppliers.get(sid) or Supplier(supplier_id=sid)
                profile = _measure(supplier, orders[sid], confirmations, receipts, replies[sid], causes[sid], outcomes[sid])
                parts = dict(_parts(supplier, orders[sid], confirmations, receipts, causes[sid],
                                    outcomes[sid], links[sid], materials))
                for part, values in parts.items():
                    all_posted[part] += values["posted_units"] or 0
                # Units from different materials have no common denominator.
                for field in ("ordered_units", "posted_units", "evidence"):
                    profile.metrics.pop(field)
                profile.metrics["materials"] = parts
                emails = {email for supplier_id, email in messages if supplier_id == sid}
                emails.update(r.contact_email.strip().lower() for r in all_outcomes[sid] if r.contact_email)
                if supplier.contact_email or supplier.contact_name:
                    emails.add(supplier.contact_email.strip().lower())
                contacts = []
                for email in sorted(emails):
                    contact, modified = _contact(db, supplier, email, messages[sid, email], notices[sid])
                    _remember(contact, outcomes[sid], all_outcomes[sid])
                    contacts.append(contact)
                    if modified:
                        changed.add(sid)
                update_difficulty(profile, contacts)
                profiles.append(profile)
            for profile in profiles:
                for part, values in profile.metrics["materials"].items():
                    total = all_posted[part]
                    posted = values["posted_units"]
                    values["observed_share_pct"] = (round(100 * posted / total, 2)
                                                    if posted is not None and total > 0 else None)
                compare_peers(profile, profiles)
                old = db.get(SupplierProfile, profile.supplier_id)
                if not old or profile.model_dump() != old.model_dump():
                    prior = old.metrics.get("materials", {}) if old else {}
                    for part, values in profile.metrics["materials"].items():
                        _record_change(db, profile.supplier_id, part, prior.get(part, {}), values, configured_mock)
                    db.merge(profile)
                    changed.add(profile.supplier_id)
            db.merge(_customer())
            db.commit()
        if changed:
            self.emit(events.PROFILE_UPDATED, {"supplier_ids": sorted(changed)})
