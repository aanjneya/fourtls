"""Read-only sourcing scenarios. Mapped unit prices are planning inputs, never bids."""
from __future__ import annotations

from collections import defaultdict
from datetime import timedelta
from decimal import Decimal

from sqlmodel import select

from ..core import events, models as m
from ..core.atlas import price_notices
from ..core.store import latest_by, session
from .base import Agent, register
from .negotiation import allocation, letter
from . import revisions
from .risk_scoring import score_to_grade
from .risk_scout import SAFE_CANDIDATE_COUNTRIES

# Illustrative effort and budget, explicitly returned alongside every result.
# (weeks, buyer hours, samples/tooling EUR, buffer weeks)
SCENARIOS = {
    "hold_renegotiate": ((0, 0), 0, 0, 0),
    "dual_source_70_30": ((6, 8), 24, 2500, 1),
    "full_switch": ((12, 16), 64, 10000, 2),
}


def _economics(path, incumbent, other, volume, current, target):
    weeks, hours, tooling, buffer = SCENARIOS[path]
    hold = path == "hold_renegotiate"
    moved = round(volume * (target - current)) if volume and current is not None else None
    comparable = (other and incumbent.currency and incumbent.currency == other.currency
                  and (incumbent.unit_price or 0) > 0 and (other.unit_price or 0) > 0)
    native = 0 if hold else None
    if not hold and comparable and moved is not None:
        native = round(float((Decimal(str(incumbent.unit_price)) - Decimal(str(other.unit_price))) * moved), 2)
    annual = native if hold or incumbent.currency == "EUR" else None
    # Buffer stock ties up cash. Count only its estimated carrying cost as expense.
    cash = 0 if hold else None
    if not hold and other and other.currency == "EUR" and (other.unit_price or 0) > 0 and volume:
        cash = round(buffer * volume * target * other.unit_price / 52, 2)
    # No confirmed expedite/demurrage avoidance is credited.
    cost = tooling + hours * 60
    if cash is not None:
        cost = round(cost + cash * .10, 2)
    net = payback = None
    if annual is not None and cash is not None:
        net = round(annual * (52 - weeks[1]) / 52 - cost, 2)
        if annual > 0:
            payback = round(weeks[1] + 52 * cost / annual, 1)
    return dict(switching_cost_eur=cost, annual_savings_eur=annual, avoided_cost_eur=0,
                net_12m_eur=net, payback_weeks=payback, buyer_hours=hours), dict(
        scenario_only=True, ramp_weeks=list(weeks), annual_units=volume, annual_units_moved=moved,
        current_alternative_share=current, target_alternative_share=target,
        incumbent_price=incumbent.unit_price, incumbent_currency=incumbent.currency,
        alternative_price=other.unit_price if other else None, alternative_currency=other.currency if other else None,
        annual_savings_native=native, tooling_eur=tooling, buyer_hour_eur=60, buffer_weeks=buffer,
        buffer_cash_eur=cash, buffer_carry_rate=.10, cost_includes_buffer=cash is not None,
        basis="Mapped prices, no FX. No avoided charges credited. Year one uses the longer ramp. "
              "Hours and tooling are illustrative incremental budgets. A missing buffer makes cost a lower bound.")


def _risk(sid, profiles, grades):
    profile = profiles.get(sid)
    grade = grades.get(("supplier", sid), 3)
    risk = (grade - 1) * 20
    if profile and profile.reliability_score is not None:
        risk = .7 * risk + .3 * (100 - profile.reliability_score)
    return risk


def _paths(inc, other, vendors, profiles, grades, triggers, volume, floor, sources, as_of):
    sid, part = inc.supplier_id, inc.component_id
    vendor = vendors.get(sid)
    alt = vendors.get(other.supplier_id) if other else None
    country = vendor.country if vendor else ""
    separate = bool(country and alt and alt.country and alt.country != country)
    qualified = bool(alt and alt.qualification_status == "qualified" and alt.status != "inactive")
    initial = max(_risk(sid, profiles, grades), (grades.get(("part", part), 1) - 1) * 20)
    difficulty = getattr(profiles.get(sid), "negotiation_difficulty", None)
    alternative_risk = _risk(other.supplier_id, profiles, grades) if other else 90
    current = other.share if other else 0
    for path in SCENARIOS:
        hold, dual = path == "hold_renegotiate", path == "dual_source_70_30"
        # Promote a 30–69% alternate to 70%. Never shift volume back to a
        # price-hiking incumbent when the alternate is already the larger source.
        dual_share = .30 if current is None or current < .30 else max(.70, current)
        target = current if hold else (dual_share if dual else 1.0)
        costs, details = _economics(path, inc, other, volume, current, target)
        gates = []
        delta = 0 if hold else None
        if hold:
            milestones = ["Verify signed terms and open lines", "Ask for cost evidence", "Buyer reviews counteroffer"]
            pros = ["Preserves approved tooling and current capacity."]
            cons = ["No additional supply route. The incumbent may refuse the requested terms."]
            risk = initial + (difficulty or 0) * .1
        else:
            milestones = ["RFQ with drawing and annual volume", "Samples and incoming inspection",
                          "Verify PPAP, lot traceability, containment and released revision",
                          "PP-07 written Supplier Quality Lead and Category Lead release. Conditional release "
                          "lasts at most 90 days, with one signed extension of at most 90 days.",
                          "Confirm capacity and dock slot before " + ("70/30 ramp" if dual else "full cutover")]
            pros = (["Retains an incumbent fallback."] if dual else ["Removes incumbent price exposure after cutover."])
            cons = (["Two schedules and minimum lots to manage."] if dual else
                    ["Tooling and buffer cash required. A single replacement concentrates supply again."])
            if not other:
                gates.append("No mapped alternative. Obtain a qualified quote before claiming savings.")
            elif not qualified:
                gates.append("Conditional or unverified release. Verify dates and written approval before placing orders.")
            elif alt.qualification_valid_until and alt.qualification_valid_until < as_of + timedelta(weeks=SCENARIOS[path][0][1]):
                gates.append("Release expires before cutover. Verify written renewal.")
            if not separate:
                gates.append("Independent geography unverified. Check shared origin and shipping ports.")
            else:
                pros.append("Different supplier countries. Verify actual origin ports and common routes.")
            if floor is not None:
                milestones.insert(-1, "Get written capacity and Head of Procurement approval for the allocation.")
                if round(100 * min(target, 1-target)) < floor:
                    gates.append(f"Allocation conflicts with the memo's {floor}% floor. Obtain an exception.")
            if other and (not inc.currency or not other.currency or inc.currency != other.currency):
                gates.append("Different currencies. Request Finance and Dr. Maren Vogt review before comparison.")
            if current is None:
                gates.append("Verify current share before reallocating volume.")
            elif target <= current:
                gates.append("The alternate already has this share. No additional volume moves.")
            if other and other.lead_time_days is not None and inc.lead_time_days is not None:
                delta = other.lead_time_days - inc.lead_time_days
            risk = initial * (1-target) + alternative_risk * target + (5 if dual else 15)
            if not separate:
                risk += 10
            if not qualified:
                risk = max(risk, 80)
            cons.extend(gates)
        details.update(as_of=as_of.isoformat(), triggers=triggers, sources=sources, country=country,
                       alternative_country=alt.country if alt else "", independent_country=separate,
                       qualification=alt.qualification_status if alt else None, blockers=gates,
                       rfq_countries=[] if separate or hold else [c for c in SAFE_CANDIDATE_COUNTRIES if c != country],
                       negotiation_difficulty=difficulty, risk_points=round(min(risk, 100), 1))
        yield m.TransitionPath(part_id=part, supplier_id=sid, path=path,
                               alternative_id=other.supplier_id if other and not hold else "",
                               lead_time_delta_days=delta, risk_rating=score_to_grade(risk)[1],
                               milestones=milestones, advantages=pros, disadvantages=cons, details=details, **costs)


def build_paths(db):
    def rows(model):
        return db.exec(select(model)).all()

    vendors = {v.supplier_id: v for v in latest_by(rows(m.Supplier), "supplier_id")}
    profiles = {p.supplier_id: p for p in rows(m.SupplierProfile)}
    grades = {(r.entity_type, r.entity_id): r.grade for r in latest_by(rows(m.RiskScore), "entity_type", "entity_id")}
    mapping = defaultdict(list)
    for link in latest_by(rows(m.SupplierPartMap), "component_id", "supplier_id"):
        if "not ordered" not in link.note.lower():
            mapping[link.component_id].append(link)
    as_of = db.exec(select(m.PurchaseOrder.order_date).order_by(m.PurchaseOrder.order_date.desc())).first()
    as_of = as_of or m.utcnow().date()
    plans = {p.product_id: p.weekly_plan_qty for p in latest_by(rows(m.Product), "product_id")}
    demand = defaultdict(float)
    for line in latest_by(rows(m.BomLine), "parent_id", "child_id"):
        if (line.valid_from and line.valid_from > as_of) or (line.valid_to and line.valid_to < as_of):
            continue
        demand[line.child_id] += line.qty_per * (plans.get(line.parent_id) or 0)
    parts = {p.component_id: {"name": p.description} for p in rows(m.Material)}
    docs = latest_by(rows(m.Document), "path")
    conflicts = revisions.quote_checks(db, docs, {part: {link.supplier_id for link in links}
                                                 for part, links in mapping.items()}, revisions.revisions(db))
    notices = {key: n["source"] for key, n in price_notices(docs, parts).items() if n["price"] > n["previous"]}
    memo = None
    for doc in docs:
        if proposal := letter(doc):
            for part in proposal["prices"]:
                notices[doc.supplier_id, part] = doc.path
        if doc.kind != "reply" and not doc.supplier_id and (plan := allocation(doc)):
            if not memo or plan["year"] > memo["year"]:
                memo = plan
    for audit in rows(m.ContractAudit):
        if audit.kind == "unilateral_notice":
            notices.setdefault((audit.supplier_id, audit.part_id), audit.key)
    for part, links in mapping.items():
        def priority(link):
            sid = link.supplier_id
            return ((sid, part) in notices, grades.get(("supplier", sid), 0) >= 4,
                    bool(link.primary), link.share or 0, sid)
        inc = max(links, key=priority)
        sid = inc.supplier_id
        triggers = []
        if len(links) == 1:
            triggers.append("single_source")
        if max(grades.get(("part", part), 0), grades.get(("supplier", sid), 0)) >= 4:
            triggers.append("high_risk")
        if (sid, part) in notices:
            triggers.append("price_notice")
        if not triggers:
            continue
        def rank(link):
            v, original = vendors.get(link.supplier_id), vendors.get(sid)
            return (not v or v.qualification_status != "qualified",
                    not (v and original and v.country and original.country and v.country != original.country),
                    _risk(link.supplier_id, profiles, grades), link.supplier_id)
        other = min((link for link in links if link != inc), key=rank, default=None)
        volume = round(demand[part] * 52) or None
        sources = [inc.source, other.source if other else None, notices.get((sid, part))]
        floor = None
        if memo and part in memo["volumes"]:
            volume, floor = memo["volumes"][part], memo["floor"]
            sources.append(memo["memo"])
        for path in _paths(inc, other, vendors, profiles, grades, triggers, volume, floor,
                           list(filter(None, sources)), as_of):
            for supplier, quote, change, reason in conflicts[part]:
                if supplier not in (sid, path.alternative_id) or path.path == "hold_renegotiate":
                    continue
                path.details["blockers"].append(reason)
                path.details["sources"] = [*path.details["sources"], quote, change]
                path.disadvantages.append(reason)
                path.annual_savings_eur = path.net_12m_eur = path.payback_weeks = path.lead_time_delta_days = None
                path.details["annual_savings_native"] = None
            yield path


@register
class SourcingPathAgent(Agent):
    name = "sourcing_paths"
    subscriptions = {events.PROFILE_UPDATED: "refresh", events.RISK_UPDATED: "refresh", events.TRUTH_UPDATED: "refresh"}

    def refresh(self, event):
        changed = set()
        with session() as db:
            prior = {(r.part_id, r.supplier_id, r.path): r for r in db.exec(select(m.TransitionPath))}
            for path in build_paths(db):
                old = prior.pop((path.part_id, path.supplier_id, path.path), None)
                if old != path:
                    db.merge(path)
                    changed.add(path.part_id)
            for stale in prior.values():
                db.delete(stale)
                changed.add(stale.part_id)
            db.commit()
        if changed:
            self.emit(events.PATHS_UPDATED, {"part_ids": sorted(changed)})
