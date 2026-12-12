"""Finance-reviewed savings for a single PO line, never inferred from unaccepted bids.

Inputs are EUR equivalents attested by Finance. Receipt matching checks the ERP, not
the authenticity of external invoices, release documents or the approver's identity.
"""
from datetime import date
from decimal import Decimal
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


def _posted(db):
    orders = latest_by(db.exec(select(m.PurchaseOrder)), "po_number", "po_line")
    receipts = latest_by(db.exec(select(m.GoodsReceipt)), "gr_number")
    return {(r.po_number, r.po_line): r for r in orders}, {r.gr_number: r for r in receipts}


def _match(row, basis, gr=None):
    if (not row or row.supplier_id != basis["supplier_id"] or row.material_id != basis["part_id"]
            or row.po_number != basis["po_number"] or row.po_line != basis["po_line"]):
        return False
    if gr is None:
        return (row.quantity and row.quantity > 0 and int(row.quantity) == row.quantity
                and row.quantity <= basis["capacity_units"]
                and row.status.lower() not in {"cancelled", "canceled", "awaiting_approval"})
    return (row.qty_received == gr["received_units"] and row.gr_date
            and basis["approved_on"] <= row.gr_date.isoformat() <= gr["reviewed_on"])


def _eur(value):
    return Decimal(str(value))


def report(ledger, orders, receipts):
    basis, entries, ordered = ledger.basis, ledger.settlements, ledger.ordered_units
    order = orders.get((ledger.po_number, ledger.po_line))
    blockers = []
    if not _match(order, basis) or order.quantity != ordered:
        blockers.append("Check the original PO line, supplier, material, quantity, status and capacity.")
    for item in entries:
        if not _match(receipts.get(item["gr_number"]), basis, item):
            blockers.append(f"Reconcile receipt {item['gr_number']} against dated ERP quantity and PO line.")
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


def record(db, req: SavingsInput):
    """Call inside BEGIN IMMEDIATE so two writers cannot credit one invoice or GR twice."""
    orders, receipts = _posted(db)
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
    result = report(row, orders, receipts)
    if result["blockers"]:
        raise ValueError(" ".join(result["blockers"]))
    db.add(row)
    db.commit()
    return result
