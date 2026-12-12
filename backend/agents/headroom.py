"""Read-only buyer scenarios based on end-of-day stock and the plant production plan.

The primary window relies on no future receipts. A second forecast shows what
changes if written commitments arrive and clear inspection in time.
"""
from __future__ import annotations

import re
from collections import defaultdict
from datetime import date, timedelta
from decimal import Decimal, ROUND_FLOOR
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, model_validator
from sqlmodel import select

from ..core import models as m, policy
from ..core.store import latest_by
from ..core.versions import current_lots
from .negotiation import letter

Positive = Annotated[float, Field(ge=1e-8, le=1e12, strict=True)]
Units = Annotated[float, Field(ge=0, le=1e12, strict=True)]
Days = Annotated[int, Field(ge=0, le=3650, strict=True)]
Identifier = Annotated[str, Field(min_length=1, max_length=128)]


class HeadroomScenario(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True, allow_inf_nan=False)
    part_id: Identifier
    supplier_id: Identifier | None = None
    as_of: date | None = None
    available_units: Units | None = None
    daily_demand: Positive | None = None
    safety_units: Units | None = None
    lead_days: Days | None = None
    approval_days: Days = 0
    round_hours: Positive | None = None
    reply_by: date | None = None
    required_by: date | None = None
    quantity: int | None = Field(default=None, gt=0, le=10**12, strict=True)
    currency: str | None = Field(default=None, pattern="^[A-Z]{3}$")
    max_unit_price: Positive | None = None
    budget: Positive | None = None
    alternative_landed_unit_price: Positive | None = None
    transition_cost: Units | None = None
    offer_unit_price: Positive | None = None

    @model_validator(mode="after")
    def consistent(self):
        if any(d and not 1900 <= d.year <= 9900 for d in (self.as_of, self.required_by, self.reply_by)):
            raise ValueError("Planning date is outside the supported calendar")
        if (self.alternative_landed_unit_price is None) != (self.transition_cost is None):
            raise ValueError("Supply both comparable landed price and transition cost, including explicit zero")
        if (self.budget or self.alternative_landed_unit_price) and not self.quantity:
            raise ValueError("Specify the lot quantity for a total budget or switching comparison")
        if not self.currency and any((self.max_unit_price, self.budget, self.offer_unit_price,
                                      self.alternative_landed_unit_price)):
            raise ValueError("All monetary assumptions require a shared currency")
        return self


def _commercial(scenario, reference, warnings):
    """Use only the buyer's own constraints as price limits, never a catalogue price."""
    req = scenario
    currency = req.currency or (reference.currency if reference else None)
    if reference and reference.currency != currency:
        warnings.append("Reference currency differs. Ask Finance and Dr. Maren Vogt before comparing currencies.")
        reference = None
    price = reference.unit_price if reference else None
    limits = {}
    if req.max_unit_price:
        limits["buyer"] = Decimal(str(req.max_unit_price))
    if req.budget:
        limits["budget"] = Decimal(str(req.budget)) / req.quantity
    if req.alternative_landed_unit_price:
        limits["switch"] = Decimal(str(req.alternative_landed_unit_price)) + Decimal(str(req.transition_cost)) / req.quantity
        warnings.append("Switch ceiling assumes a comparable, released alternative with confirmed capacity and timing.")
    limits = {key: value.quantize(Decimal("0.0001"), rounding=ROUND_FLOOR) for key, value in limits.items()}
    ceiling = min(limits.values()) if limits else None
    premium, excess = None, None
    action = "Request a buyer limit or lot budget before making concessions."
    if ceiling is not None:
        action = f"Hold at or below {ceiling:f} {currency} per unit for buyer review."
        if price and price > 0:
            premium = float(round((ceiling / Decimal(str(price)) - 1) * 100, 4))
        if req.offer_unit_price:
            difference = Decimal(str(req.offer_unit_price)) - ceiling
            if req.quantity:
                excess = float(round(max(0, difference) * req.quantity, 2))
            if difference > 0:
                action = f"Counter at or below {ceiling:f} {currency} or decline. The offer exceeds the buyer limit."
    return dict(currency=currency, reference_unit_price=price, reference_source=reference.source if reference else None,
                walk_away_unit_price=float(ceiling) if ceiling is not None else None,
                price_limits={k: float(v) for k, v in limits.items()}, max_increase_pct=premium,
                offer_over_limit=excess, action=action)



def _breach(start, units, daily):
    """First shift date when the next full day's requirement cannot be covered."""
    if units is None or not daily:
        return None
    if units < 0:
        return start
    full_days = int(Decimal(str(units)) // Decimal(str(daily)))
    if full_days > 3650:  # no useful date beyond ten years of production
        return None
    day = start + timedelta(days=1)
    if day.weekday() >= 5:
        day += timedelta(days=7 - day.weekday())
    return day + timedelta(days=full_days + 2 * ((day.weekday() + full_days) // 5))


def _if_delivered(start, units, daily, incoming):
    if units is None or not daily:
        return None
    gap = _breach(start, units, daily)
    for row in incoming:
        # Receipt at the end of day cannot retrospectively prevent a shortage.
        if gap is None or row["delivery_date"] >= gap:
            break
        units += row["units"]
        gap = _breach(start, units, daily)
    return gap


def _inbound(db, site):
    """Only unambiguous confirmations on an open line, net of any posted quantities."""
    def key(row):
        return row.po_number, row.po_line, row.supplier_id, row.material_id

    orders = latest_by(db.exec(select(m.PurchaseOrder)), "po_number", "po_line")
    waiting = {key(o): o for o in orders if o.status.lower() in {"open", "confirmed", "partially_delivered"}
               and o.po_line is not None and o.plant in ("", site) and o.quantity and o.quantity > 0}
    confirmations, receipts, pending = defaultdict(list), defaultdict(list), defaultdict(list)
    held = {}
    for gr in latest_by(db.exec(select(m.GoodsReceipt)), "gr_number", "po_number", "po_line", "material_id", "supplier_id"):
        if gr.remark.lower().strip() in {"quality hold", "failed aql", "blocked by quality"}:
            held[gr.gr_number] = gr.source
        if key(gr) in waiting:
            receipts[key(gr)].append(gr.qty_received)
    for oa in db.exec(select(m.OrderConfirmation)):
        if key(oa) in waiting:
            confirmations[key(oa)].append(oa)
    for line, order in waiting.items():
        answers, posts = confirmations[line], receipts[line]
        if len(answers) != 1 or any(q is None or q < 0 for q in posts):
            continue
        oa = answers[0]
        if not oa.delivery_date or not oa.quantity or not oa.source:
            continue
        remaining = min(oa.quantity, order.quantity) - sum(posts)
        if remaining > 0:
            pending[order.material_id].append(dict(po_number=order.po_number, po_line=order.po_line,
                supplier_id=order.supplier_id, units=remaining, delivery_date=oa.delivery_date, source=oa.source))
    return pending, held


def _window(req, start, stockout, safety, lead, notice, warnings):
    due = [d for d in (stockout, safety, req.required_by) if d]
    reply = min((d for d in (notice, req.reply_by) if d), default=None)
    if not due or lead is None:
        return None, None, "Verify demand, inventory and replenishment time before allowing another round."
    # Require goods by close of the day before production. Acme receives Mon-Sat.
    arrival = min(due) - timedelta(days=1)
    if arrival.weekday() == 6:
        arrival -= timedelta(days=1)
    order_by = arrival - timedelta(days=lead + req.approval_days)
    by = order_by
    if reply:
        by = min(by, reply - timedelta(days=req.approval_days))
    days = (by - start).days
    if days <= 0:
        if order_by > start:
            return by, 0, "Request a written extension before responding. Recheck the price and validity date."
        warnings.append("No remaining buffer for a new standard order under these assumptions.")
        return by, 0, "Verify receipt timing and release now. Seek a partial expedite before further price rounds."
    return by, days, f"Seek written alternatives now. Finish negotiations by {by.isoformat()} pending buyer approval."


def headroom(db, scenario: HeadroomScenario | None = None):
    site = policy.setup().site
    def latest(model, *keys):
        return latest_by(db.exec(select(model)), *keys)

    lots = current_lots([x for x in latest(m.StockLot, "material_id", "site", "batch", "snapshot_date")
                         if x.site in ("", site)])
    snapshot = max((x.snapshot_date for x in lots if x.snapshot_date), default=m.utcnow().date())
    start = scenario.as_of if scenario and scenario.as_of else snapshot
    products = {p.product_id: p for p in latest(m.Product, "product_id")}
    by_part, bom, links, terms = defaultdict(list), defaultdict(list), defaultdict(list), defaultdict(list)
    for x in lots:
        by_part[x.material_id].append(x)
    for x in latest(m.BomLine, "parent_id", "child_id"):
        if not (x.valid_from and x.valid_from > start or x.valid_to and x.valid_to < start):
            bom[x.child_id].append(x)
    for x in latest(m.SupplierPartMap, "component_id", "supplier_id"):
        links[x.component_id].append(x)
    for x in db.exec(select(m.ContractTerm)):
        if x.effective_from and x.effective_to and x.effective_from <= start <= x.effective_to:
            terms[x.part_id, x.supplier_id].append(x)
    pending, held = _inbound(db, site)
    reply_times = dict(db.exec(select(m.SupplierProfile.supplier_id, m.SupplierProfile.reply_hours)).all())
    notices = {}
    docs = db.exec(select(m.Document).where(m.Document.kind.in_(["inspection", "notice", "price_notice"])))
    for doc in latest_by(docs, "path"):
        if doc.kind == "inspection" and re.search(r"does not meet AQL|blocking requested|quality hold", doc.text, re.I):
            for batch in re.findall(r"goods receipt\s+([\w-]+)", doc.text, re.I):
                held[batch] = doc.path
        elif (n := letter(doc)) and date.fromisoformat(n["issued"]) <= start:
            for part in n["prices"]:
                k = part, doc.supplier_id
                if k not in notices or notices[k]["issued"] < n["issued"]:
                    notices[k] = n

    result = []
    parts = set(by_part) | set(bom) | set(links) | {x.component_id for x in db.exec(select(m.Material))}
    for part in sorted(parts):
        if not part or (scenario and scenario.part_id != part):
            continue
        req = scenario or HeadroomScenario(part_id=part)
        options = [x for x in links[part] if "not ordered" not in x.note.lower()]
        selected = max((x for x in options if not req.supplier_id or x.supplier_id == req.supplier_id),
                       key=lambda x: (bool(x.primary), x.share or 0, x.supplier_id), default=None)
        if req.supplier_id and not selected:
            continue
        sid = selected.supplier_id if selected else None
        lead = req.lead_days if req.lead_days is not None else selected.lead_time_days if selected else None
        if lead is not None and not 0 <= lead <= 3650:
            lead = None
        rows = by_part[part]
        excluded = sorted({x.batch for x in rows if x.batch in held})
        sources = {x.source for x in rows + bom[part]} | {held[b] for b in excluded}
        warnings = []
        if selected:
            sources.add(selected.source)
        if links[part] and not options:
            warnings.append("Embedded part. Confirm availability through the parent assembly supplier.")
        if excluded:
            warnings.append("Excluded held stock. Obtain inspection and signed release before use.")
        if len(options) < 2:
            warnings.append("No competing mapped source. Require qualification and written capacity before shifting volume.")
        counts = {x.snapshot_date for x in rows}
        snap = next(iter(counts)) if len(counts) == 1 else None
        complete = rows and all(x.quantity is not None and x.quantity >= 0 for x in rows)
        book = sum(x.quantity for x in rows) if complete else None
        units = req.available_units
        if units is None:
            if complete and snap == start:
                units = sum(x.quantity for x in rows if x.batch not in held)
            else:
                warnings.append("Missing or stale quantity. Obtain a dated count after quality exclusions.")
        if req.safety_units is not None:
            reserve = req.safety_units
        else:
            reserves = {x.safety_stock for x in rows if x.safety_stock is not None and x.safety_stock >= 0}
            reserve = next(iter(reserves)) if len(reserves) == 1 else None
            if reserve is None:
                warnings.append("Safety reserve unknown. Only physical coverage can be estimated.")
        rates = []
        for line in bom[part]:
            plan = products.get(line.parent_id)
            if not plan or plan.weekly_plan_qty is None or plan.weekly_plan_qty < 0 or line.qty_per <= 0:
                break
            sources.add(plan.source)
            rates.append(plan.weekly_plan_qty * line.qty_per / 5)
        daily = req.daily_demand or (sum(rates) if len(rates) == len(bom[part]) else None) or None
        if not daily:
            warnings.append("No complete active BOM and production plan. Supply daily demand.")
        stockout = _breach(start, units, daily)
        safety = _breach(start, units - reserve, daily) if units is not None and reserve is not None else None
        arrivals = sorted([a for a in pending[part] if a["delivery_date"] > start], key=lambda a: a["delivery_date"])
        if len(arrivals) < len(pending[part]):
            warnings.append("Past-due written confirmations excluded. Verify open receipts.")
        notice = notices.get((part, sid))
        respond = date.fromisoformat(notice["respond"]) if notice else None
        if notice:
            sources.add(notice["letter"])
            if respond < start:
                warnings.append("Requested response date has passed. Ask the supplier to reconfirm terms.")
        active = terms[part, sid]
        ref = active[0] if len(active) == 1 else None
        if ref:
            sources.add(ref.source)
        else:
            warnings.append("No unique current agreement price. Verify the signed terms.")
        commercial = _commercial(req, ref, warnings)
        by, days, action = _window(req, start, stockout, safety, lead, respond, warnings)
        hours = req.round_hours or reply_times.get(sid) or None
        basis = "buyer" if req.round_hours else "median_first_reply" if hours else None
        rounds = int(days * 24 // hours) if days is not None and hours and hours > 0 else None
        if basis == "median_first_reply":
            warnings.append("Past first-reply speed gives an optimistic upper bound. Allow extra time for review.")
        if days and rounds == 0:
            action = "Request an immediate response or extension. A complete round is unlikely before the cutoff."
        result.append(dict(part_id=part, supplier_id=sid, site=site, as_of=start, snapshot_date=snap,
            products=sorted(line.parent_id for line in bom[part]), daily_demand=daily, book_units=book,
            excluded_batches=excluded, available_units=units, safety_units=reserve,
            production_days=round(units / daily, 2) if units is not None and daily else None,
            stockout_on=stockout, safety_breach_on=safety, inbound=arrivals,
            conditional_stockout_on=_if_delivered(start, units, daily, arrivals), lead_days=lead,
            approval_days=req.approval_days, notice_reply_by=respond, decision_by=by, negotiation_days=days,
            round_hours=hours, round_basis=basis, possible_rounds=rounds,
            action=action, constraints=warnings, sources=sorted(filter(None, sources)), commercial=commercial,
            assumptions=req.model_dump(mode="json", exclude_unset=True) if scenario else {},
            basis="End-of-day book stock less known holds or buyer scenario. Monday to Friday at constant plan, "
                  "no holidays. Calendar lead and approval days. Only conditional coverage includes written inbound "
                  "after delivery day. Verify release, capacity and approval time before acting."))
    return result
