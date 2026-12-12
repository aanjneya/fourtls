"""Finance-reviewed savings for a single PO line, never inferred from unaccepted bids.

Inputs are EUR equivalents attested by Finance. Receipt matching checks the ERP, not
the authenticity of external invoices, release documents or the approver's identity.
"""
from collections import defaultdict
from datetime import date
from decimal import Decimal
import math
import re
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, model_validator
from sqlalchemy import JSON, Column
from sqlmodel import Field as DBField, SQLModel, select

from ..core import bids, models as m
from ..core.config import get_settings
from ..core.store import latest_by

Ref = Annotated[str, Field(min_length=1, max_length=400)]
Units = Annotated[int, Field(gt=0, le=10**10, strict=True)]
EUR = Annotated[float, Field(ge=0, le=1e15, strict=True)]
Positive = Annotated[float, Field(gt=0, le=1e15, strict=True)]


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True, allow_inf_nan=False)


class ReceiptSettlement(Input):
    gr_number: Ref
    received_units: Units
    accepted_units: int = Field(ge=0, strict=True)
    invoice_line_ref: Ref
    goods_eur: Positive
    freight_eur: EUR
    duty_insurance_eur: EUR
    quality_cost_eur: EUR
    transition_eur: EUR
    freight_ref: Ref
    quality_release_ref: Ref
    finance_ref: Ref
    reviewed_by: Ref
    reviewed_on: date
    matched_revenue_eur: Positive | None = None
    revenue_ref: Ref | None = None

    @model_validator(mode="after")
    def check(self):
        if self.accepted_units > self.received_units:
            raise ValueError("Accepted quantity exceeds received quantity")
        if bool(self.matched_revenue_eur) != bool(self.revenue_ref):
            raise ValueError("Supply both matched revenue and its evidence or neither")
        if self.reviewed_on > bids.today():
            raise ValueError("Future review date")
        return self


class SavingsInput(Input):
    po_number: Ref
    po_line: Units
    supplier_id: Ref
    part_id: Ref
    baseline_landed_unit_eur: Positive
    projected_landed_unit_eur: Positive
    projected_transition_eur: EUR
    baseline_ref: Ref
    projection_ref: Ref
    approved_by: Ref
    approved_on: date
    capacity_units: Units
    capacity_ref: Ref
    settlement: ReceiptSettlement | None = None


class SavingsLedger(SQLModel, table=True):
    __tablename__ = "savings_ledger"
    mock: bool = DBField(primary_key=True)
    po_number: str = DBField(primary_key=True)
    po_line: int = DBField(primary_key=True)
    ordered_units: int
    basis: dict = DBField(sa_column=Column(JSON, nullable=False))
    settlements: list = DBField(sa_column=Column(JSON, nullable=False))


_INELIGIBLE = {"cancelled", "canceled", "awaiting_approval", "awaiting approval", "deleted", "void"}


def _quantity(value):
    return value is not None and math.isfinite(value) and 0 < value <= 10**10 and int(value) == value


def _receipt_issues(gr, order, posted_units, candidate_lines, today):
    """Reconcile the current ERP facts before attaching any Finance evidence."""
    problems = []
    if not gr.gr_number.strip() or not gr.po_number.strip() or not gr.material_id.strip() or not gr.supplier_id.strip():
        problems.append("Missing receipt, PO, supplier or material identifier.")
    if not _quantity(gr.qty_received):
        problems.append("Confirm positive whole received units.")
    if not gr.gr_date or gr.gr_date > today:
        problems.append("Confirm the posting date.")
    if re.search(r"\b(?:cancelled|canceled|reversed|voided|label mismatch|wrong material)\b", gr.remark, re.I):
        problems.append("Reconcile the receipt exception in the ERP remark.")
    if not gr.po_line or gr.po_line < 1:
        problems.append("Ambiguous PO line. Multiple lines match." if candidate_lines > 1
                        else "Receipt requires an explicit PO line.")
    elif not order:
        problems.append("PO line absent from the current export.")
    else:
        if order.status.strip().lower() in _INELIGIBLE:
            problems.append(f"PO line status is {order.status}.")
        if (order.supplier_id, order.material_id) != (gr.supplier_id, gr.material_id):
            problems.append("Supplier or material differs from the PO line.")
        if order.plant and gr.plant and order.plant != gr.plant:
            problems.append("Receiving plant differs from the PO line.")
        if order.order_date and gr.gr_date and gr.gr_date < order.order_date:
            problems.append("Receipt precedes the PO date.")
        if not _quantity(order.quantity):
            problems.append("Confirm positive whole ordered units.")
        elif posted_units > order.quantity:
            problems.append("Total posted receipts exceed ordered units.")
        if gr.qty_ordered is not None and gr.qty_ordered != order.quantity:
            problems.append("Receipt and PO disagree on ordered units.")
    return problems


def _posted(db):
    orders = {(r.po_number, r.po_line): r for r in latest_by(
        db.exec(select(m.PurchaseOrder)), "po_number", "po_line")}
    receipts = {r.gr_number: r for r in latest_by(db.exec(select(m.GoodsReceipt)), "gr_number")}
    candidates, totals = defaultdict(int), defaultdict(int)
    for row in orders.values():
        if row.po_line:
            candidates[row.po_number, row.supplier_id, row.material_id] += 1
    for row in receipts.values():
        if _quantity(row.qty_received):
            totals[row.po_number, row.po_line] += int(row.qty_received)
    today = bids.today()
    issues = {}
    for number, row in receipts.items():
        key = row.po_number, row.po_line
        issues[number] = _receipt_issues(row, orders.get(key), totals[key],
                                         candidates[row.po_number, row.supplier_id, row.material_id], today)
    return orders, receipts, issues


def _match(row, basis, gr=None):
    if (not row or row.supplier_id != basis["supplier_id"] or row.material_id != basis["part_id"]
            or row.po_number != basis["po_number"] or row.po_line != basis["po_line"]):
        return False
    if gr is None:
        return (_quantity(row.quantity) and row.quantity <= basis["capacity_units"]
                and row.status.strip().lower() not in _INELIGIBLE)
    return (row.qty_received == gr["received_units"] and row.gr_date
            and basis["approved_on"] <= row.gr_date.isoformat() <= gr["reviewed_on"])


def _eur(value):
    return Decimal(str(value))


def report(ledger, orders, receipts, issues=None):
    basis, entries, ordered = ledger.basis, ledger.settlements, ledger.ordered_units
    order = orders.get((ledger.po_number, ledger.po_line))
    blockers = []
    if not _match(order, basis) or order.quantity != ordered:
        blockers.append("Check the original PO line, supplier, material, quantity, status and capacity.")
    for item in entries:
        if not _match(receipts.get(item["gr_number"]), basis, item):
            blockers.append(f"Reconcile receipt {item['gr_number']} against dated ERP quantity and PO line.")
        blockers.extend(f"Receipt {item['gr_number']}. {reason}" for reason in (issues or {}).get(item["gr_number"], []))
    received = sum(e["received_units"] for e in entries)
    accepted = sum(e["accepted_units"] for e in entries)
    if received > ordered:
        blockers.append("Settled volume exceeds the ordered quantity.")
    baseline = _eur(basis["baseline_landed_unit_eur"])
    projected = (baseline - _eur(basis["projected_landed_unit_eur"])) * ordered - _eur(basis["projected_transition_eur"])
    status = "review" if blockers else "projected"
    realized = variance = matched = margin = None
    if entries and not blockers:
        status = "reconciled" if received == ordered else "partial"
        costs = sum(_eur(e[key]) for e in entries for key in
                    ("goods_eur", "freight_eur", "duty_insurance_eur", "quality_cost_eur", "transition_eur"))
        realized = round(baseline * accepted - costs, 2)
        matched = round(projected * received / ordered, 2)
        variance = realized - matched
        if all(e.get("matched_revenue_eur") for e in entries):
            margin = round(realized * 100 / sum(_eur(e["matched_revenue_eur"]) for e in entries), 5)
    return dict(basis=basis, settlements=entries, ordered_units=ordered, received_units=received,
                accepted_units=accepted, status=status, projected_eur=float(round(projected, 2)),
                realized_eur=float(realized) if realized is not None else None,
                projected_on_received_eur=float(matched) if matched is not None else None,
                variance_eur=float(variance) if variance is not None else None,
                margin_delta_pp=float(margin) if margin is not None else None, blockers=blockers,
                methodology="Buyer-attested EUR. Credit accepted units at the approved landed baseline, "
                "subtract all settled costs including rejects. Compare with the projection prorated by "
                "settled receipt quantity. Margin points assume unchanged matched revenue. "
                "Each invoice and revenue reference must identify a distinct allocated line.")


def ledgers(db):
    return db.exec(select(SavingsLedger).where(SavingsLedger.mock == get_settings().mock_mode)
                   .order_by(SavingsLedger.po_number, SavingsLedger.po_line)).all()


def reports(db):
    posted = _posted(db)
    return [report(row, *posted) for row in ledgers(db)]


def _source(row):
    if row:
        return dict(source=row.source, row_id=row.id, ingested_at=row.ingested_at)


_BASIS_FIELDS = [k for k, field in SavingsInput.model_fields.items() if field.is_required()
                 and k not in {"po_number", "po_line", "supplier_id", "part_id"}]
_COST_FIELDS = [k for k, field in ReceiptSettlement.model_fields.items() if field.is_required()
                and k not in {"gr_number", "received_units"}]


def receipt_matches(db, part_id):
    """Buyer worklist. ERP quantities are not an invoice, landed cost or quality release."""
    orders, receipts, issues = _posted(db)
    scoped = ledgers(db)
    lines = {(row.po_number, row.po_line): row for row in scoped if row.basis["part_id"] == part_id}
    checks = {key: report(row, orders, receipts, issues)["blockers"] for key, row in lines.items()}
    claimed = {entry["gr_number"]: (row, entry) for row in scoped for entry in row.settlements}
    # Keep an original settlement visible even when the ERP correction removed or moved its GR.
    numbers = {number for number, row in receipts.items() if row.material_id == part_id}
    numbers.update(number for number, (row, _) in claimed.items() if row.basis["part_id"] == part_id)
    matches = []
    for number in sorted(numbers):
        gr = receipts.get(number)
        owner, settlement = claimed.get(number, (None, None))
        problems = list(issues.get(number, []))
        if owner and owner.basis["part_id"] != part_id:
            problems.append("Receipt already credited against another material.")
            owner = settlement = None
        if owner:
            key = owner.po_number, owner.po_line
            supplier_id = owner.basis["supplier_id"]
        else:
            key = gr.po_number, gr.po_line
            supplier_id = gr.supplier_id
        order, ledger = orders.get(key) if key[1] else None, lines.get(key)
        basis = ledger.basis if ledger else None
        problems.extend(reason for reason in checks.get(key, [])
                        if reason.removeprefix(f"Receipt {number}. ") not in problems)
        if gr and basis and gr.gr_date and gr.gr_date.isoformat() < basis["approved_on"]:
            problems.append("Receipt predates the approved baseline.")
        missing = ([] if basis else _BASIS_FIELDS) + ([] if settlement else _COST_FIELDS)
        margin = [] if settlement and settlement.get("matched_revenue_eur") else ["matched_revenue_eur", "revenue_ref"]
        status = "settled" if settlement else "needs_settlement" if basis else "needs_baseline"
        matches.append(dict(
            part_id=part_id, mock=get_settings().mock_mode, po_number=key[0], po_line=key[1],
            supplier_id=supplier_id, gr_number=number, gr_date=gr.gr_date if gr else None,
            received_units=gr.qty_received if gr and _quantity(gr.qty_received) else None,
            ordered_units=order.quantity if order and _quantity(order.quantity) else None,
            status="review" if problems else status, blockers=problems, missing_fields=missing,
            missing_margin_fields=margin, po_source=_source(order), gr_source=_source(gr),
            delivery_note=(gr.delivery_note or None) if gr else None, remark=(gr.remark or None) if gr else None,
            basis=basis, settlement=settlement))
    return matches


def record(db, req: SavingsInput):
    """Call inside BEGIN IMMEDIATE so two writers cannot credit one invoice or GR twice."""
    orders, receipts, issues = _posted(db)
    basis = req.model_dump(mode="json", exclude={"settlement"})
    order = orders.get((req.po_number, req.po_line))
    if req.approved_on > bids.today() or not _match(order, basis):
        raise ValueError("Check PO, approval date, line quantity, material, supplier and capacity.")
    key = (get_settings().mock_mode, req.po_number, req.po_line)
    row = db.get(SavingsLedger, key)
    if row is None:
        row = SavingsLedger(mock=key[0], po_number=req.po_number, po_line=req.po_line, basis=basis,
                            ordered_units=int(order.quantity), settlements=[])
    elif row.basis != basis or row.ordered_units != order.quantity:
        raise ValueError("Original projection and order quantity are frozen.")
    if req.settlement:
        item = req.settlement.model_dump(mode="json", exclude_none=True)
        if item not in row.settlements:
            for ledger in ledgers(db):
                for prior in ledger.settlements:
                    for field in ("gr_number", "invoice_line_ref", "revenue_ref"):
                        if item.get(field) and prior.get(field, "").casefold() == item[field].casefold():
                            raise ValueError(f"{field} already credited")
            row.settlements = [*row.settlements, item]
    result = report(row, orders, receipts, issues)
    if result["blockers"]:
        raise ValueError(" ".join(result["blockers"]))
    db.add(row)
    db.commit()
    return result
