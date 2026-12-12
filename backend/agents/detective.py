"""Reconcile evidence at PO-item level without treating an ERP date as a supplier promise."""
from __future__ import annotations

from collections import defaultdict

from sqlmodel import select

from ..core import events, observability, trace
from ..core.models import (
    DiscrepancyRootCause as Cause, GoodsReceipt, Issue, OrderConfirmation, PurchaseOrder,
    Shipment, ShipmentMaterial, ShipmentPO,
)
from ..core.store import latest_by, session
from .base import Agent, register


def _evidence(row):
    # Parsed quantities and dates are normalized fields. Reserve quotes for actual source text.
    if isinstance(row, PurchaseOrder):
        locator = f"PO {row.po_number}/{row.po_line}, qty={row.quantity}, promised={row.promised_date}"
    elif isinstance(row, OrderConfirmation):
        locator = f"OA {row.confirmation_id}/{row.po_line}, qty={row.quantity}, delivery={row.delivery_date}"
    elif isinstance(row, GoodsReceipt):
        locator = f"GR {row.gr_number}, qty={row.qty_received}, posted={row.gr_date}"
    else:
        locator = f"{row.shipment_id}, status={row.status}, ETA={row.eta}"
    return {"path": row.source, "locator": locator,
            "quote": getattr(row, "remark", "") or getattr(row, "note", "")}


def _item(row):
    return row.po_number, row.po_line, row.supplier_id, row.material_id


def _cause(row, discrepancy, reason, *sources, cause="unknown"):
    evidence = [_evidence(r) for r in (row, *sources)]
    if not all(e["path"] for e in evidence):
        cause = "unknown"
        reason += " Missing source reference. Check the original records."
    return Cause(key=f"{row.__tablename__}:{row.id}:{discrepancy}",
                 supplier_id=row.supplier_id, po_number=row.po_number, po_line=row.po_line,
                 part_id=row.material_id, discrepancy=discrepancy, reason=reason,
                 evidence=evidence, root_cause=cause, impacts_profile=cause == "supplier_fault")


def _confirmation(po, oa, receipts):
    changes = []
    cause = "unknown"
    if oa.quantity is not None and po.quantity is not None and oa.quantity != po.quantity:
        changes.append(f"PO orders {po.quantity:g}, confirmation lists {oa.quantity:g}")
        if (receipts and all(r.qty_received is not None for r in receipts)
                and sum(r.qty_received for r in receipts) == oa.quantity and po.status == "delivered"):
            cause = "acme_stale_po"
            changes.append("closed receipts support the confirmation, check for a stale PO")
    if oa.delivery_date and po.promised_date != oa.delivery_date:
        changes.append(f"ERP promise {po.promised_date or 'blank'}, written delivery {oa.delivery_date}")
        if not po.promised_date and oa.source.lower().endswith(".pdf") and cause == "unknown":
            cause = "handoff_unentered_pdf"
            changes.append("check whether the PDF was entered")
        elif po.promised_date and po.actual_delivery_date == oa.delivery_date:
            cause = "acme_stale_po"
            changes.append("actual delivery agrees with the confirmation, check the ERP schedule")
    if po.currency and oa.currency and po.currency != oa.currency:
        changes.append(f"currency differs ({po.currency} vs {oa.currency}), no conversion")
    elif po.unit_price is not None and oa.unit_price is not None and po.unit_price != oa.unit_price:
        changes.append(f"unit prices differ ({po.unit_price:g} {po.currency} vs {oa.unit_price:g} {oa.currency})")
    if changes:
        yield _cause(po, "po_confirmation_mismatch", ". ".join(changes) + ".", oa, *receipts, cause=cause)


def _receiving(po, oa, receipts):
    if not receipts:
        if po.status == "delivered":
            yield _cause(po, "missing_receipt", "ERP shows delivery without a matching posted receipt.")
        return
    sources = ([oa] if oa else []) + receipts
    if any(r.remark.lower().strip() in {"quality hold", "failed aql", "blocked by quality"} for r in receipts):
        yield _cause(po, "quality_hold", "Check the inspection result before releasing this receipt.", *sources)
    if any(r.qty_received is None for r in receipts):
        yield _cause(po, "receipt_quantity_missing", "A posted quantity is missing.", *sources)
        return
    received = sum(r.qty_received for r in receipts)
    # A confirmed adjustment that reconciles to the receipt is already represented by the PO/OA delta.
    reconciled = po.status == "delivered" and oa and oa.quantity == received
    if po.quantity and received != po.quantity and (not reconciled or received >= 10 * po.quantity):
        if received >= 10 * po.quantity:
            yield _cause(po, "quantity_jump", f"Posted {received:g} vs {po.quantity:g} ordered "
                         f"({received / po.quantity:g}x). Verify the scan and physical count.", *sources)
        else:
            # Partial receipts and mere differences do not establish supplier responsibility.
            short = (po.status == "delivered" and received < po.quantity and oa and oa.quantity == po.quantity
                     and all(r.qty_received >= 0 and r.qty_ordered == po.quantity for r in receipts)
                     and any(r.remark.lower() in {"short delivery", "short delivery, supplier informed", "qty short"}
                             for r in receipts))
            reason = f"Posted {received:g} vs {po.quantity:g} ordered."
            reason += (" Probable short delivery. Receiving marked a shortage on a closed, confirmed line."
                       if short else " Check remaining deliveries and receiving records.")
            yield _cause(po, "receipt_quantity", reason, *sources, cause="supplier_fault" if short else "unknown")
    due = (oa and oa.delivery_date) or po.promised_date or po.requested_date
    last = max((r.gr_date for r in receipts if r.gr_date), default=None)
    if due and last and last > due:
        yield _cause(po, "receipt_late", f"Posted {last}, after {due}. A posting date alone cannot "
                     "distinguish production, transport and receiving delays.", *sources)


def _shipments(db, orders):
    numbers, materials = defaultdict(set), defaultdict(set)
    for link in db.exec(select(ShipmentPO)):
        numbers[link.shipment_id].add(link.po_number)
    for link in db.exec(select(ShipmentMaterial)):
        materials[link.shipment_id].add(link.material_id)
    by_order = defaultdict(list)
    for po in orders:
        by_order[po.po_number].append(po)
    # A corrected tracker replaces its previous ETA. Keep independent sources
    # separate so an ERP/tracker disagreement stays visible.
    for ship in latest_by(db.exec(select(Shipment)), "shipment_id", "source"):
        for number in numbers[ship.shipment_id]:
            candidates = [p for p in by_order[number] if p.supplier_id == ship.supplier_id and
                          (not materials[ship.shipment_id] or p.material_id in materials[ship.shipment_id])]
            for po in candidates:
                yield po.id, ship, len(candidates) == 1


def _lines(db):
    orders = latest_by(db.exec(select(PurchaseOrder)), "po_number", "po_line")
    items = {_item(p): p for p in orders if p.po_number and p.po_line is not None and p.supplier_id and p.material_id}
    confirmations, receipts, shipments = defaultdict(list), defaultdict(list), defaultdict(list)
    for key, ship, unique in _shipments(db, orders):
        shipments[key].append((ship, unique))
    for model, index in ((OrderConfirmation, confirmations), (GoodsReceipt, receipts)):
        rows = db.exec(select(model).order_by(model.id)).all()
        if model is GoodsReceipt:
            # Repeated exports of one GR must not inflate quantity or mask a shortage.
            rows = latest_by(rows, "gr_number", "po_number", "po_line", "material_id", "supplier_id")
        for row in rows:
            po = items.get(_item(row))
            if not po or (isinstance(row, GoodsReceipt) and po.plant and row.plant and row.plant != po.plant):
                yield _cause(row, "unmatched_item", "No exact PO item, supplier, material and site match.")
                continue
            index[po.id].append(row)

    for po in items.values():
        if po.status.lower() in {"cancelled", "canceled"}:
            continue
        oas, grs = confirmations[po.id], receipts[po.id]
        oa = oas[0] if len(oas) == 1 else None
        if len(oas) > 1:
            yield _cause(po, "ambiguous_confirmation", "Check split lines and revisions before matching.", *oas)
        if oa:
            yield from _confirmation(po, oa, grs)
        yield from _receiving(po, oa, grs)
        due = (oa and oa.delivery_date) or po.promised_date or po.requested_date
        if not due or po.status == "delivered":
            continue
        late = [s for s, unique in shipments[po.id] if unique and s.eta and s.eta > due]
        if late:
            delayed = any(s.carrier_id and s.status in {"delayed", "carrier_delay", "offloaded"} for s in late)
            yield _cause(po, "shipment_late", f"Shipment ETA exceeds {due}. " +
                         ("Carrier reported a delay." if delayed else "Confirm the cause with logistics."),
                         *([oa] if oa else []), *late, cause="carrier_delay" if delayed else "unknown")
        possible = [s for s, unique in shipments[po.id] if not unique and s.eta and s.eta > due]
        if possible:
            yield _cause(po, "ambiguous_shipment", f"Possible ETA beyond {due}. Check shipment allocation "
                         "across the order items before treating this line as late.", *([oa] if oa else []), *possible)


def _relevant(issue):
    # Exclude recommendations, forecasts and aggregate operational warnings.
    return issue.status != "resolved" and bool(
        issue.po_number or issue.shipment_id or "quality" in issue.type or "mismatch" in issue.type
        or issue.type in {"quantity_jump", "short_shipment", "unconfirmed_po", "carrier_delay"}
    )


def _project(db, issues):
    rows = list(_lines(db))
    by_subject = defaultdict(list)
    for row in rows:
        by_subject[row.discrepancy, row.po_number, row.supplier_id, row.part_id].append(row)
    for issue in issues:
        if not _relevant(issue):
            continue
        matches = by_subject[issue.type, issue.po_number, issue.supplier_id, issue.part_id]
        # An issue can name a different line with the same material. Honor an explicit line locator.
        locators = {e.get("locator") for e in issue.evidence}
        if any((loc or "").startswith(f"PO {issue.po_number}/") for loc in locators):
            matches = [r for r in matches if f"PO {r.po_number}/{r.po_line}" in locators]
        if len(matches) == 1 and not matches[0].issue_id:
            matches[0].issue_id = issue.id
            continue
        # A failed inspection, a stale tracker, or an unexplained overposting are facts,
        # not enough by themselves to charge a supplier.
        rows.append(Cause(key=f"issue:{issue.id}", issue_id=issue.id, supplier_id=issue.supplier_id,
                          po_number=issue.po_number, part_id=issue.part_id, discrepancy=issue.type,
                          reason=f"{issue.summary} Verify responsibility against the source.",
                          evidence=issue.evidence))
    return {r.key: r for r in rows}


@register
class DataDetectiveAgent(Agent):
    name = "detective"
    subscriptions = {events.TRUTH_UPDATED: "attribute", events.ISSUE_RAISED: "attribute"}

    def __init__(self, bus):
        super().__init__(bus)
        self._seen = {}

    def attribute(self, event):
        with session() as db:
            if event.name == events.ISSUE_RAISED:
                issue_id = event.payload.get("issue_id")
                issue = db.get(Issue, issue_id) if issue_id is not None else None
                if not issue or not _relevant(issue) or self._seen.get(issue.id) == issue.updated_at:
                    return
            # Reconciler commits findings before the bus drains issue.raised notifications.
            issues = db.exec(select(Issue).order_by(Issue.id)).all()
            current = _project(db, issues)
            previous = {r.key: r for r in db.exec(select(Cause))}
            changed = {k for k in current.keys() | previous.keys() if current.get(k) != previous.get(k)}
            for key in previous.keys() - current.keys():
                db.delete(previous[key])
            db.add_all(row for k, row in current.items() if k not in previous)
            for key in changed & current.keys() & previous.keys():
                db.merge(current[key])
            db.commit()
            self._seen = {i.id: i.updated_at for i in issues}

        if not changed:
            return
        suppliers = sorted({rows[k].supplier_id for rows in (current, previous)
                            for k in changed & rows.keys() if rows[k].supplier_id})
        if current:
            grounded = sum(bool(r.evidence) and all(e.get("path") and e.get("locator") for e in r.evidence)
                           for r in current.values())
            observability.record_score(trace.current_run_id(), "quote_grounding", grounded / len(current),
                                       f"Detective: {grounded}/{len(current)} with traceable source locations.")
        self.log("attributed", f"{len(current)} discrepancies, {len(changed)} changes",
                 data={"supplier_ids": suppliers, "changed": len(changed)})
        self.emit(events.ROOT_CAUSE_ATTRIBUTED, {"supplier_ids": suppliers})
