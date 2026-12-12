"""Read-only annual award planning. Separate RFQ hypotheses from priced proposals."""
from __future__ import annotations

from collections import defaultdict
from datetime import date, timedelta
from decimal import Decimal
from itertools import product
from math import ceil, floor, isclose, prod
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, model_validator
from sqlmodel import select

from ..core import bids as verified, models as m, policy
from ..core.store import latest_by
from .negotiation import allocation
from . import capacity, releases, revisions, supplier_updates
from .risk_scoring import score_to_grade
from .sourcing_paths import SCENARIOS, _risk


class _Input(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True, allow_inf_nan=False)


Source = Annotated[str, Field(min_length=1, max_length=400)]
Currency = Annotated[str, Field(pattern=r"^[A-Z]{3}$")]


class FinanceRate(_Input):
    eur_per_unit: float = Field(gt=0, le=1e6)
    as_of: date
    approved_by: Source
    source: Source


class PriceInput(_Input):
    unit_price: float = Field(gt=0, le=1e9)
    currency: Currency
    source: Source


class Avoided(_Input):
    eur: float = Field(gt=0, le=1e9)
    source: Source


class IndicativeTier(PriceInput):
    """A buyer-recorded reference. It never satisfies the signed capacity or landed-price gates."""
    supplier_id: Source
    min_share_pct: float = Field(gt=0, le=100)
    max_share_pct: float = Field(gt=0, le=100)
    delivery_term: Source
    lead_days: int = Field(gt=0, le=3650)
    transit_days: int | None = Field(default=None, ge=0, le=3650)
    as_of: date
    valid_until: date | None
    award_year: int = Field(ge=2000, le=9999)
    exclusions: list[Source] = Field(min_length=1, max_length=20)

    @model_validator(mode="after")
    def check_range(self):
        if self.min_share_pct > self.max_share_pct or (self.valid_until and self.valid_until < self.as_of):
            raise ValueError("Invalid tier share or date range.")
        return self

    def bounds(self, volume):
        return (ceil(Decimal(str(self.min_share_pct)) * volume / 100),
                floor(Decimal(str(self.max_share_pct)) * volume / 100))


class ToolingDisposition(_Input):
    inbox_id: int = Field(gt=0, strict=True)
    engineering_ref: Source
    finance_ref: Source
    quality_ref: Source


class PartInputs(_Input):
    tooling_dispositions: dict[str, ToolingDisposition] = Field(default_factory=dict)
    indicative_tiers: list[IndicativeTier] = Field(default_factory=list, max_length=50)
    specification: Source | None = None
    annual_units: int | None = Field(default=None, gt=0, le=10**10)
    current_landed: dict[str, PriceInput] = Field(default_factory=dict)
    tooling_eur: float | None = Field(default=None, ge=0, le=1e9)
    ramp_weeks: int | None = Field(default=None, ge=0, lt=52)
    buyer_hours: float | None = Field(default=None, ge=0, le=10000)
    avoided_charges: Avoided | None = None
    max_lead_days: int | None = Field(default=None, gt=0)


class PortfolioInputs(_Input):
    annual_revenue_eur: float | None = Field(default=None, ge=.01, le=1e15)
    change_parts: list[Source] | None = Field(default=None, min_length=1)
    shared_capacity_units: dict[str, Annotated[int, Field(gt=0)]] = Field(default_factory=dict)
    buyer_hour_eur: float = Field(default=60, ge=0, le=10000)
    annual_admin_hours_per_supplier: float = Field(default=0, ge=0, le=10000)
    fx: dict[Currency, FinanceRate] = Field(default_factory=dict)
    parts: dict[str, PartInputs] = Field(default_factory=dict)

    @model_validator(mode="after")
    def check_basis(self):
        if "EUR" in self.fx or any(rate.as_of > verified.today() for rate in self.fx.values()):
            raise ValueError("Provide dated Finance-approved rates for non-EUR currencies only.")
        refs = [p.avoided_charges.source for p in self.parts.values() if p.avoided_charges]
        if len(set(refs)) < len(refs):
            raise ValueError("Count each avoided charge only once.")
        return self

    def margin(self, net):
        if net is not None and self.annual_revenue_eur:
            return round(net * 100 / self.annual_revenue_eur, 5)


def _amount(lines, rates):
    """Missing any cost or FX basis makes the *whole* amount unknown."""
    total = Decimal(0)
    for units, price, currency in lines:
        if not price or price <= 0 or currency not in rates:
            return None
        total += Decimal(units) * Decimal(str(price)) * Decimal(str(rates[currency]))
    return round(float(total), 2)


def _price_terms(units, prices, target_side, landed, ctx, plan, blockers, evidence):
    """Never interpolate between quoted tiers or fill an unquoted target with the prior rate."""
    result = []
    volume = sum(units.values())
    for sid, n in units.items():
        if not n:
            continue
        link = ctx["links"][sid]
        vendor = ctx["vendors"].get(sid)
        row = dict(supplier_id=sid, name=getattr(vendor, "name", ""), units=n, unit_price=link.unit_price,
                   currency=link.currency, delivery_term=getattr(vendor, "incoterm", ""),
                   lead_days=link.lead_time_days, case_id=None, source=link.source, basis="reference")
        if landed:
            price = prices[sid]
            row.update(unit_price=price["unit_price"], currency=price["currency"], basis="landed",
                       source=price.get("source") or price.get("evidence"), case_id=price.get("case_id"),
                       valid_until=price.get("valid_until"))
            if target_side:
                row["lead_days"] = price["lead_days"]
        elif plan.indicative_tiers:
            matches = []
            for tier in plan.indicative_tiers:
                low, high = tier.bounds(volume)
                if (tier.supplier_id == sid and low <= n <= high and tier.as_of <= ctx["today"]
                        and (not ctx["award_year"] or tier.award_year == ctx["award_year"])
                        and (not tier.valid_until or tier.valid_until >= ctx["today"])):
                    matches.append(tier)
            if len(matches) == 1:
                tier = matches[0]
                evidence.append(tier.source)
                row.update(unit_price=tier.unit_price, currency=tier.currency, basis="indicative",
                           delivery_term=tier.delivery_term, source=tier.source, lead_days=tier.lead_days,
                           transit_days=tier.transit_days, valid_until=tier.valid_until)
                if not tier.valid_until:
                    blockers.append(f"{sid}: obtain written validity for the {n:,}-unit indication.")
                blockers.append(f"{sid}: outside this indication — {', '.join(tier.exclusions)}.")
            elif target_side:
                row.update(unit_price=None, basis="unquoted")
                blockers.append(f"{sid}: no unambiguous in-date tier for {n:,} units. Do not extrapolate.")
            else:
                blockers.append(f"{sid}: baseline uses mapped {n:,}-unit reference. Reconfirm current tier.")
        result.append(row)
    return result


def _ceiling(before, after):
    """Solve for the missing tier using only comparable native-currency terms."""
    missing = [row for row in after if row["basis"] == "unquoted"]
    if len(missing) != 1 or len({r["currency"] for r in before + after}) != 1:
        return None
    if len({r["delivery_term"] for r in before + after}) != 1 or not before[0]["delivery_term"]:
        return None
    gap, = missing
    currency = gap["currency"]

    def subtotal(rows):
        return _amount([(r["units"], r["unit_price"], r["currency"]) for r in rows], {currency: 1})

    budget = subtotal(before)
    other = subtotal([r for r in after if r != gap])
    if not currency or budget is None or other is None or not other:
        return None
    previous = next((r["unit_price"] for r in before if r["supplier_id"] == gap["supplier_id"]), None)
    available = Decimal(str(budget)) - Decimal(str(other))
    threshold = floor(available * 100000 / gap["units"]) / 100000
    return dict(supplier_id=gap["supplier_id"], quantity=gap["units"], currency=currency,
                annual_baseline=budget, other_tiers_cost=other, break_even_unit_price=threshold,
                current_rate=previous,
                if_current_rate_held=round(float(available) - previous * gap["units"], 2) if previous else None,
                basis="Negotiation target only. (Baseline spend − other tiers) / unpriced units. "
                      "Gross at matching delivery terms, before logistics, quality costs and transition.")


def landed_revision(bids, base, sid, required):
    rows = [terms[sid] for terms in (bids, base) if sid in terms]
    return all(r and ("case_id" not in r or revisions.matches(r["specification"], required.rev_new))
               for r in rows)


def _apply_notices(rows, notices, cutover, evidence, blockers):
    """Compare new orders at the same date on both sides. Never rewrite a bid or a PO."""
    for row in rows:
        if row["basis"] not in ("reference", "unquoted"):
            continue
        sid = row["supplier_id"]
        rules = sorted((n for n in notices if n["supplier_id"] == sid),
                       key=lambda n: n["effective_from"])
        if not rules:
            continue
        for notice in rules:
            evidence.extend(notice["evidence"])
        by_date = {}
        for notice in rules:
            by_date.setdefault(notice["effective_from"], set()).add((notice["old_days"], notice["new_days"]))
        if any(len(values) != 1 for values in by_date.values()) or any(
                a["new_days"] != b["old_days"] for a, b in zip(rules, rules[1:])
                if a["effective_from"] != b["effective_from"]):
            row["lead_days"] = None
            blockers.append(f"{sid}: reconcile conflicting lead-time notices before planning new orders.")
            continue
        active = [n for n in rules if n["effective_from"] <= cutover.isoformat()]
        row["lead_days"] = active[-1]["new_days"] if active else rules[0]["old_days"]


def _change(part, current, target, ctx, plan, args):
    source_ids = list(current)
    volume = sum(current.values())
    before = [s for s in source_ids if current[s]]
    after = [s for s in source_ids if target[s]]
    gaining = next((s for s in after if target[s] > current[s]), None)
    moved = target[gaining] - current[gaining] if gaining else 0
    path = ("hold_renegotiate" if not gaining else
            "dual_source_70_30" if len(after) > 1 else "full_switch")
    (_, ramp), hours, tooling, buffer = SCENARIOS[path]
    new_tool = any(s in ctx["tooling_inbox_ids"] for s in after)
    ramp = plan.ramp_weeks if (gaining or new_tool) and plan.ramp_weeks is not None else ramp
    hours = plan.buyer_hours if plan.buyer_hours is not None else hours
    tooling = plan.tooling_eur if (gaining or new_tool) and plan.tooling_eur is not None else tooling
    blockers, cautions = [], list(ctx["cautions"])
    if ctx["memo_status"] == "expired":
        blockers.append("Refresh the expired allocation memo and verify demand before proposing an award.")
    evidence = list(ctx["sources"])
    links, vendors = ctx["links"], ctx["vendors"]

    def offer(sid, units):
        # Never scale a quote from a different allocation, drawing or lot size.
        matches = [b for b in ctx["bids"] if b["supplier_id"] == sid and b["quantity"] == units
                   and (not plan.specification or b["specification"] == plan.specification)]
        if len(matches) == 1:
            return matches[0]
        if matches:
            blockers.append(f"{sid}: disambiguate overlapping offers for {units:,} units.")
        else:
            blockers.append(f"{sid}: obtain a current landed quotation and written capacity for {units:,} units.")
        return None

    bids = {s: offer(s, target[s]) for s in after}
    base = {s: plan.current_landed[s].model_dump() if s in plan.current_landed else offer(s, current[s])
            for s in before}
    quoted = [row for row in [*bids.values(), *base.values()] if row and "case_id" in row]
    revision_gap = False
    cutover = max(ctx["horizon"], ctx["today"] + timedelta(weeks=ramp))
    for report in ctx["capacity_reports"]:
        sid, year = report["supplier_id"], report["award_year"]
        if sid not in after:
            continue
        if ctx["award_year"] and year != ctx["award_year"]:
            continue
        if not ctx["award_year"] and not cutover.year <= year <= (cutover + timedelta(days=364)).year:
            continue
        evidence.extend(report["evidence"])
        blockers.extend(f"{sid}: {reason}" for reason in capacity.allocation_blockers(report, target[sid]))
    required = revisions.required(ctx["changes"], cutover)
    if required and any(not revisions.matches(q["specification"], required.rev_new) for q in quoted):
        revision_gap = True
        blockers.append(f"{required.change_id} requires written confirmation of rev. {required.rev_new}.")
    for sid, quote, source, warning in ctx["quote_checks"]:
        evidence.extend([quote, source])
        if (sid in after or sid in before) and not (required and landed_revision(bids, base, sid, required)):
            revision_gap = True
            blockers.append(warning)
    if len({q["specification"] for q in quoted}) > 1:
        blockers.append("Compare only bids for the same specification and revision.")
    for check in ctx["release_checks"]:
        sid = check["supplier_id"]
        if sid not in after or not required or check["change_id"] != required.change_id:
            continue
        evidence.extend(check["evidence"])
        if check["status"] != "released":
            blockers.append(f"{sid}: verify {check['change_id']} rev. {check['revision']} drawing, "
                            "PPAP and Supplier Quality release before allocation.")
        elif check["valid_until"] and check["valid_until"] < cutover.isoformat():
            blockers.append(f"{sid}: renew the revision release through cutover on {cutover}.")
    for sid, inbox_id in ctx["tooling_inbox_ids"].items():
        if sid not in after:
            continue
        evidence.append(f"inbox/{inbox_id}")
        covered = any(c["supplier_id"] == sid and c["tooling"] and c["status"] == "released"
                      and required and c["change_id"] == required.change_id and f"inbox/{inbox_id}" in c["evidence"]
                      for c in ctx["release_checks"])
        disposition = plan.tooling_dispositions.get(sid)
        if disposition and disposition.inbox_id == inbox_id:
            evidence.extend([disposition.engineering_ref, disposition.finance_ref, disposition.quality_ref])
        elif not covered:
            blockers.append(f"{sid}: obtain signed Engineering, Finance and Quality disposition for inbox/{inbox_id}.")
        if plan.tooling_eur is None or plan.ramp_weeks is None:
            blockers.append(f"{sid}: confirm the tooling cost in EUR and the additional ramp time.")
    for sid, bid in bids.items():
        vendor = vendors.get(sid)
        if not vendor or vendor.status == "inactive" or vendor.qualification_status != "qualified":
            blockers.append(f"{sid}: verify PPAP and written PP-07 release before award.")
        elif vendor.qualification_valid_until and vendor.qualification_valid_until < cutover:
            blockers.append(f"{sid}: renew release through cutover.")
        if bid and bid["capacity"] < target[sid]:
            blockers.append(f"{sid}: written capacity is below {target[sid]:,}.")
        if target[sid] < (links[sid].moq or 0):
            blockers.append(f"{sid}: allocation below minimum lot.")
    if ctx["memo"]:
        if min(target.values()) < ctx["floor"]:
            blockers.append("Allocation violates the memo's minimum source share.")
        for sid, quote in bids.items():
            if quote is None:
                continue
            tiers = {other["quantity"] for other in ctx["bids"]
                     if other["supplier_id"] == sid and other["specification"] == quote["specification"]
                     and other["currency"] == quote["currency"] and other["capacity"] >= other["quantity"]
                     and ctx["floor"] <= min(other["quantity"], volume - other["quantity"])}
            if len(tiers) < 2:
                blockers.append(f"{sid}: obtain a second valid quotation tier under the allocation memo.")
    countries = {s: getattr(vendors.get(s), "country", "") for s in source_ids}
    if gaining and (not all(countries.values()) or len(set(countries.values())) < len(source_ids)):
        cautions.append("Shared or unknown country exposure. Check common ports and routes before switching.")
    delivery_terms = {s: getattr(vendors.get(s), "incoterm", "") for s in source_ids}
    if len(source_ids) > 1 and len(set(delivery_terms.values())) == 1 and delivery_terms[gaining or source_ids[0]]:
        cautions.append(f"Sources share {delivery_terms[source_ids[0]]}. Check route dependency.")
    if len(after) == 1:
        cautions.append("Sole source. Confirm fallback and buffer.")
    landed = all([*bids.values(), *base.values()]) and len({q["specification"] for q in quoted}) == 1
    # If quotes are incomplete, value both sides at mapped prices. Never mix ex-works with landed.
    if landed:
        evidence.extend(q["evidence"] for q in quoted)
        evidence.extend(c.source for c in plan.current_landed.values())
    else:
        cautions.append("Reference terms only. Freight, duty, historic lateness and volume pricing can reverse the result.")

    if not landed and plan.indicative_tiers:
        blockers.append("Confirm written capacity, PP-07 release, landed freight, insurance, duty and late costs.")
    prior = _price_terms(current, base, False, landed, ctx, plan, blockers, evidence)
    proposed = _price_terms(target, bids, True, landed, ctx, plan, blockers, evidence)
    _apply_notices(prior + proposed, ctx["notices"], cutover, evidence, blockers)
    negotiation_target = _ceiling(prior, proposed)

    def lines(rows):
        return [(r["units"], r["unit_price"], r["currency"]) for r in rows]

    old, new = lines(prior), lines(proposed)
    currencies = {row[2] for row in old + new}
    native = None
    if len(currencies) == 1 and "" not in currencies:
        currency = next(iter(currencies))
        a, b = _amount(old, {currency: 1}), _amount(new, {currency: 1})
        if a is not None and b is not None:
            native = {"currency": currency, "amount": round(a - b, 2)}
    rates = {"EUR": 1, **{c: r.eur_per_unit for c, r in args.fx.items()}}
    for currency in sorted(currencies):
        if currency not in rates:
            blockers.append(f"Finance and Dr. Maren Vogt must confirm the {currency or 'missing currency'} to EUR basis.")
        elif currency in args.fx:
            evidence.append(args.fx[currency].source)
    annual_before, annual_after = _amount(old, rates), _amount(new, rates)
    if any(not c or c <= 0 for _, c, _ in old + new):
        blockers.append("Confirm positive prices for every source.")
    fixed = tooling + hours * args.buyer_hour_eur
    avoided = plan.avoided_charges.eur if plan.avoided_charges else 0
    if avoided:
        evidence.append(plan.avoided_charges.source)
    # Carry the incremental buffer at the receiving source. Do not expense its entire cash value.
    gaining_cost = _amount(lines([r for r in proposed if r["supplier_id"] == gaining]), rates) if gaining else 0
    cost = annual = net = payback = ceiling = cash = None
    if gaining_cost is not None:
        cash = round(gaining_cost * buffer / 52, 2)
        cost = round(fixed + cash * .1, 2)
    if annual_before is not None and annual_after is not None and cost is not None:
        annual = round(annual_before - annual_after, 2)
        net = round(annual * (52 - ramp) / 52 + avoided - cost, 2)
        if annual > 0:
            # A one-off avoided charge has no guaranteed realization date. Exclude from payback.
            payback = round(ramp + cost * 52 / annual, 1)
        # Solve net=0 for the receiving vendor price; its buffer cost changes with that price.
        fraction = (52 - ramp) / 52
        budget = (annual_before - annual_after + gaining_cost) * fraction + avoided - fixed
        if gaining:
            ceiling = round(budget / (target[gaining] * (fraction + buffer * .1 / 52)), 5)

    def lead(rows):
        if all(r["lead_days"] is not None and r["lead_days"] >= 0 for r in rows):
            return sum(r["units"] * r["lead_days"] for r in rows) / volume
        return None

    days_before, days_after = lead(prior), lead(proposed)
    saved = round(days_before - days_after, 3) if None not in (days_before, days_after) else None
    if plan.max_lead_days and any(r["lead_days"] is None or r["lead_days"] > plan.max_lead_days
                                 for r in proposed):
        blockers.append("One or more lead times exceed the buyer limit or are unverified.")

    def risk(units):
        vendor_risk = sum(ctx["risks"][s] * n / volume for s, n in units.items())
        by_country = defaultdict(float)
        for s, n in units.items():
            by_country[countries[s]] += n / volume
        concentration = sum((n / volume)**2 for n in units.values()) + sum(w**2 for w in by_country.values())
        return .6 * vendor_risk + 20 * concentration

    risk_points = risk(target)
    directions = ([f"Evaluate moving {moved:,} annual units to {gaining} after a {ramp}-week ramp.",
                   f"Check delivery terms, MOQ and route for {gaining}. Verify revision, samples and dock slot."]
                  if gaining else ["Keep current shares. Seek written confirmation of improved terms."])
    directions.append("Submit written capacity and release evidence to the Head of Procurement for review.")
    if blockers:
        directions.insert(0, "For investigation only. Resolve the listed blockers before proposing any change.")
    if ceiling is not None:
        directions.insert(1, f"Keep {gaining} at or below EUR {ceiling:g} landed per unit for first-year break-even."
                          if ceiling > 0 else "Fixed costs prevent first-year break-even at any positive price.")

    if negotiation_target:
        t = negotiation_target
        directions.insert(1, f"Ask {t['supplier_id']} for a firm {t['quantity']:,}-unit quote. "
                          f"Gross parity is {t['currency']} {t['break_even_unit_price']:g} per unit "
                          "before delivery and transition costs.")
    basis = "landed" if landed else "indicative" if plan.indicative_tiers else "reference"
    if revision_gap:
        # Neither the historic price nor the lead time is transferable to the new drawing.
        native = annual = annual_before = annual_after = net = payback = ceiling = saved = None
        negotiation_target = None
        directions = ["Obtain written prices, capacity, tooling and lead time for the released drawing."]
    return dict(part_id=part, allocation=target, units_moved=moved, receiving_supplier=gaining,
                current_terms=prior, target_terms=proposed, negotiation_target=negotiation_target,
                basis=basis, lead_days_saved=saved,
                annual_savings_native=native, annual_savings_eur=annual,
                annual_before_eur=annual_before, annual_after_eur=annual_after, net_12m_eur=net,
                buyer_hours=hours, switching_cost_eur=cost, tooling_eur=tooling, buffer_cash_eur=cash,
                ramp_weeks=ramp, buffer_weeks=buffer, payback_weeks=payback, avoided_cost_eur=avoided,
                break_even_eur_per_unit=ceiling, margin_delta_pp=args.margin(net) if landed and not blockers else None,
                blockers=list(dict.fromkeys(blockers)),
                evidence=list(dict.fromkeys(filter(None, evidence))), directions=directions, cautions=cautions,
                risk_rating=score_to_grade(risk_points)[1], risk_points_saved=round(risk(current)-risk_points, 3),
                case_ids=list(dict.fromkeys(q["case_id"] for q in quoted)))


def _options(part, ctx, plan, args, volume, floor):
    links = ctx["links"]
    result = dict(part_id=part, annual_units=volume, minimum_share_pct=floor, current={}, proposals=[],
                  inquiry=None, rfq=[], blockers=[], sources=ctx["sources"], cautions=ctx["cautions"],
                  award_year=ctx["award_year"], memo_status=ctx["memo_status"])
    problems = result["blockers"]
    if not volume or volume < 1:
        problems.append("Supply annual demand or an effective production plan.")
    if (any(link.share is None or not 0 <= link.share <= 1 for link in links.values())
            or not isclose(sum(link.share for link in links.values()), 1)):
        problems.append("Reconcile current shares to exactly 100%.")
    if problems:
        return result

    suppliers = sorted(links)
    raw = {s: volume * links[s].share for s in suppliers}
    current = {s: int(raw[s]) for s in suppliers}
    # Largest remainders preserve total integer demand without negative final allocations.
    for s in sorted(suppliers, key=lambda s: current[s] - raw[s])[:volume - sum(current.values())]:
        current[s] += 1
    result["current"] = current
    if args.change_parts and part not in args.change_parts:
        problems.append("Buyer locked this allocation for the scenario.")
        return result
    if len(links) == 1:
        problems.append("Qualify a second source through RFQ, samples, PPAP and PP-07 before shifting volume.")
    if plan.current_landed and any(current[q["supplier_id"]] == q["quantity"]
                                   for q in ctx["bids"] if q["supplier_id"] in plan.current_landed):
        result["proposals"].append(_change(part, current, current, ctx, plan, args))

    # Shift volume between one pair at a time. Preserve every other approved share.
    for index, a in enumerate(suppliers):
        for b in suppliers[index + 1:]:
            pool = current[a] + current[b]
            lower_bound = ctx["floor"]
            levels = {lower_bound, pool - lower_bound, round(pool * .3), pool - round(pool * .3), pool // 2}
            for tier in plan.indicative_tiers:
                if tier.supplier_id in (a, b):
                    for quantity in tier.bounds(volume):
                        levels.add(quantity if tier.supplier_id == a else pool - quantity)
            for quote in ctx["bids"]:
                if quote["supplier_id"] in (a, b):
                    levels.add(quote["quantity"] if quote["supplier_id"] == a else pool - quote["quantity"])
            for n in sorted(levels):
                if n == current[a] or min(n, pool - n) < lower_bound:
                    continue
                target = {**current, a: n, b: pool - n}
                result["proposals"].append(_change(part, current, target, ctx, plan, args))
    for sid, link in sorted(links.items()):
        quantities = {p["allocation"][sid] for p in result["proposals"]}
        quantities.add(current[sid])
        quantities = sorted(n for n in quantities if n >= (link.moq or 1))
        if not quantities:
            continue
        result["rfq"].append(dict(
            supplier_id=sid, quantities=quantities, delivery_term=getattr(ctx["vendors"].get(sid), "incoterm", ""),
            terms="Request separate annual landed price tiers for the same released specification. "
                  "Confirm plant, delivery term, freight, duty, lead days, validity and written capacity. "
                  "Buyer to reconcile historic late charges and release before any award.",
        ))
    if ctx["memo_status"] == "expired":
        problems.append("Refresh the expired allocation memo before requesting annual tiers.")
    elif len(result["rfq"]) == len(suppliers):
        quantities = sorted(set.intersection(*(set(r["quantities"]) for r in result["rfq"])))
        currencies = {row.currency for row in links.values()}
        currency = next(iter(currencies)) if len(currencies) == 1 else policy.setup().currency
        if not (2 if ctx["memo"] else 1) <= len(quantities) <= 13 or len(suppliers) > 20:
            problems.append("Buyer to select comparable quote tiers within lot and memo limits.")
        else:
            result["inquiry"] = dict(part_id=part, supplier_ids=suppliers, quantity=quantities[0],
                                     additional_quantities=quantities[1:], currency=currency)
    return result


def _solve(options, suppliers, args, priced):
    """Enumerate the complete discrete share grid, counting each active supplier once."""
    eligible = [[None, *(p for p in o["proposals"] if not priced or not p["blockers"])] for o in options]
    if prod(map(len, eligible)) > 50000:
        raise ValueError("More than 50,000 combinations. Use change_parts to limit the scope of changes.")
    total = sum(o["annual_units"] or 0 for o in options)
    complete = all(o["annual_units"] for o in options)
    winners = {}
    for selected in product(*eligible):
        changes = [p for p in selected if p]
        totals = defaultdict(int)
        for option, proposal in zip(options, selected):
            for sid, units in (proposal["allocation"] if proposal else option["current"]).items():
                if units:
                    totals[sid] += units
        over_limit = any(totals.get(s, 0) > cap for s, cap in args.shared_capacity_units.items())
        if changes and over_limit:
            continue
        active = set(totals)
        # Incomplete mappings are locked and never count as a supplier elimination.
        active.update(s for o in options if not o["current"] for s in o["protected"])
        cut = len(suppliers) - len(active)
        # Credit back-office savings only once and only after the last cutover.
        fraction = 1 - max((p["ramp_weeks"] for p in changes), default=0) / 52
        admin = cut * args.annual_admin_hours_per_supplier * fraction
        hours = round(admin - sum(p["buyer_hours"] for p in changes), 2)
        net = lead = None
        if all(p["net_12m_eur"] is not None for p in changes):
            net = round(sum(p["net_12m_eur"] for p in changes) + admin * args.buyer_hour_eur, 2)
        if complete and total and all(p["lead_days_saved"] is not None for p in changes):
            lead = round(sum(p["lead_days_saved"] * sum(p["allocation"].values()) for p in changes) / total, 5)
        risk = round(sum(p["risk_points_saved"] for p in changes) / max(len(options), 1), 4)
        # Tie-break on fewer transitions, then lower review burden.
        review = sum(len(p["blockers"]) for p in changes)
        scores = {"cheapest": (net,) if net is not None else None,
                  "fastest": (lead,) if lead is not None else None,
                  "leanest": (cut, hours), "resilient": (risk,),
                  "balanced": (net, lead, risk) if net is not None and lead is not None
                  and min(net, lead, risk, cut) >= 0 else None}
        for name, score in scores.items():
            if score is None and changes:
                continue
            rank = (not over_limit, *(score or (0,)), -len(changes), -review)
            if name in winners and rank <= winners[name][0]:
                continue
            action = ("Submit the priced proposal, capacity evidence and PP-07 release to the Head of Procurement."
                      if priced else "Request the listed price tiers and resolve blockers before proposing an award.")
            if over_limit:
                action = "Current volumes exceed shared capacity. Escalate to planning and verify supply before award."
            elif not changes:
                action = ("Keep current allocations. No eligible change improves this objective. "
                          "Collect missing terms or negotiate the current shares.")
            winners[name] = (rank, dict(changes=changes, supplier_count=len(active),
                                        suppliers_removed=sorted(suppliers - active),
                                        buyer_hours_saved_12m=hours, net_12m_eur=net,
                                        margin_delta_pp=args.margin(net) if priced else None,
                                        weighted_lead_days_saved=lead, mean_risk_points_saved=risk, next_action=action))
    return {name: result for name, (_, result) in winners.items()}


def _compare_orders(rows, links, today):
    """Report conflicts without silently substituting one PO for the sourcing baseline."""
    recent = {}
    for po in rows:
        key = po.material_id, po.supplier_id
        if (not po.order_date or po.order_date > today or not po.unit_price or not po.currency
                or po.status.lower() in {"cancelled", "canceled", "awaiting_approval"}):
            continue
        if key not in recent or (po.order_date, po.id) > (recent[key].order_date, recent[key].id):
            recent[key] = po
    cautions, paths = defaultdict(list), defaultdict(list)
    for (part, sid), po in sorted(recent.items()):
        link = links.get(part, {}).get(sid)
        if not link or not link.unit_price or (link.currency, link.unit_price) == (po.currency, po.unit_price):
            continue
        paths[part].append(po.source)
        cautions[part].append(
            f"{sid} maps to {link.currency} {link.unit_price:g} ({link.source}). "
            f"PO {po.po_number}/{po.po_line} dated {po.order_date} records {po.currency} {po.unit_price:g} "
            f"({po.source}). Reconcile against signed terms before relying on the baseline."
        )
    return cautions, paths


def _options_by_part(db, args: PortfolioInputs):
    def latest(model, *keys):
        return latest_by(db.exec(select(model)), *keys)

    today = verified.today()
    links, bids = defaultdict(dict), defaultdict(list)
    for row in latest(m.SupplierPartMap, "component_id", "supplier_id"):
        if "not ordered" not in row.note.lower():
            links[row.component_id][row.supplier_id] = row
    if unknown := (set(args.parts) | set(args.change_parts or [])) - links.keys():
        raise ValueError(f"No supplier mapping for {sorted(unknown)}")
    if unknown := set(args.shared_capacity_units) - {s for mapping in links.values() for s in mapping}:
        raise ValueError(f"No supplier mapping for {sorted(unknown)}")
    for bid in verified.current_bids(db):
        if date.fromisoformat(bid["valid_until"]) >= today:
            bids[bid["part_id"]].append(bid)
    vendors = {v.supplier_id: v for v in latest(m.Supplier, "supplier_id")}
    profiles = {p.supplier_id: p for p in db.exec(select(m.SupplierProfile))}
    grades = {(r.entity_type, r.entity_id): r.grade for r in latest(m.RiskScore, "entity_type", "entity_id")}
    documents = latest(m.Document, "path")
    tools = releases.tooling_claims(db)
    checks = releases.release_checks(db, documents, today, tools)
    changes = revisions.revisions(db)
    capacity_reports, notices = defaultdict(list), defaultdict(list)
    for report in capacity.reports(db):
        capacity_reports[report["part_id"]].append(report)
    for rule in supplier_updates.reports(db):
        if rule["kind"] == "lead_time_notice" and rule["status"] == "planning_change":
            notices[rule["part_id"]].append(rule)
    warnings = revisions.quote_checks(db, documents, links, changes)
    memos = [a for d in documents if d.kind != "reply" and not d.supplier_id and (a := allocation(d))]
    plan = {p.product_id: p for p in latest(m.Product, "product_id")}
    sources, demand = defaultdict(list), defaultdict(float)
    for line in latest(m.BomLine, "parent_id", "child_id"):
        parent = plan.get(line.parent_id)
        if not parent or (line.valid_from and line.valid_from > today) or (line.valid_to and line.valid_to < today):
            continue
        demand[line.child_id] += line.qty_per * (parent.weekly_plan_qty or 0) * 52
        sources[line.child_id].extend([parent.source, line.source])

    cautions, order_sources = _compare_orders(latest(m.PurchaseOrder, "po_number", "po_line"), links, today)
    options, suppliers = [], set()
    for part, mapping in sorted(links.items()):
        memo = max((a for a in memos if part in a["volumes"]), key=lambda a: a["year"], default=None)
        inputs = args.parts.get(part, PartInputs())
        if any(t.supplier_id not in mapping for t in inputs.indicative_tiers):
            raise ValueError(f"Unknown indicative supplier for {part}")
        if set(inputs.current_landed) - mapping.keys():
            raise ValueError(f"Unknown landed cost supplier for {part}")
        volume = inputs.annual_units or round(demand[part]) or None
        floor = 0
        paths = [link.source for link in mapping.values()] + order_sources[part]
        if memo and part in memo["volumes"]:
            if inputs.annual_units and inputs.annual_units != memo["volumes"][part]:
                raise ValueError(f"Annual units conflict with the allocation memo for {part}")
            volume, floor = memo["volumes"][part], memo["floor"]
            paths.append(memo["memo"])
        elif not inputs.annual_units:
            paths.extend(sources[part])
        award_year = memo["year"] if memo else None
        memo_status = ("none" if not award_year else "upcoming" if award_year > today.year else
                       "current" if award_year == today.year else "expired")
        horizon = max(today, date(award_year, 1, 1)) if award_year else today
        # Different ramps can cross an ECN boundary. Expose upcoming checks and use the
        # revision effective at each option's actual cutover, including a zero-week hold.
        current_revision = revisions.required(changes[part], horizon)
        applicable = [r for r in changes[part] if r == current_revision or
                      horizon < r.effective_from <= today + timedelta(weeks=51)]
        paths.extend(r.source for r in applicable)
        claims = {}
        for (material, sid, _), inbox_id in tools.items():
            if material == part and sid in mapping:
                claims[sid] = max(claims.get(sid, 0), inbox_id)
        ctx = dict(links=mapping, bids=bids[part], vendors=vendors, today=today, award_year=award_year,
                   capacity_reports=capacity_reports[part], notices=notices[part],
                   changes=applicable, quote_checks=warnings[part], horizon=horizon,
                   tooling_inbox_ids=claims,
                   release_checks=[check for r in applicable for check in
                                   checks(part, mapping, r, max(horizon, r.effective_from))],
                   memo_status=memo_status, cautions=cautions[part], memo=bool(memo),
                   floor=(volume * floor + 99) // 100 if volume else 0,
                   sources=list(dict.fromkeys(filter(None, paths))),
                   risks={s: _risk(s, profiles, grades) for s in mapping})
        option = _options(part, ctx, inputs, args, volume, floor)
        option["release_checks"] = ctx["release_checks"]
        option["tooling_inbox_ids"] = claims
        option["revision_checks"] = []
        for sid, quote, source, warning in warnings[part]:
            option["revision_checks"].append(dict(supplier_id=sid, quote=quote, change=source, warning=warning))
            option["cautions"].append(warning)
            option["sources"] = list(dict.fromkeys([*option["sources"], quote, source]))
        option["protected"] = sorted(mapping) if not option["current"] else []
        if set(option["protected"]) & args.shared_capacity_units.keys():
            raise ValueError(f"Reconcile unknown volumes for {part} before relying on shared capacity.")
        suppliers.update(option["protected"])
        suppliers.update(s for s, n in option["current"].items() if n)
        options.append(option)

    return today, options, suppliers


def optimize(db, args: PortfolioInputs, rank_portfolio=True):
    today, options, suppliers = _options_by_part(db, args)
    if not rank_portfolio:
        # Unscoped monitoring compares parts independently. Never enumerate their cross-product.
        return dict(as_of=today, options=options)
    # Rank RFQ opportunities within each currency without adding across currencies.
    opportunities = defaultdict(list)
    for option in options:
        by_currency = {}
        for case in option["proposals"]:
            native = case["annual_savings_native"]
            if not native or native["amount"] <= 0:
                continue
            best = by_currency.get(native["currency"])
            if not best or native["amount"] > best["annual_savings_native"]["amount"]:
                by_currency[native["currency"]] = case
        for currency, case in by_currency.items():
            opportunities[currency].append(case)
    for cases in opportunities.values():
        cases.sort(key=lambda c: -c["annual_savings_native"]["amount"])
    return dict(as_of=today, assumptions=args.model_dump(mode="json", exclude_none=True),
                gross_opportunities=dict(opportunities),
                baseline=dict(supplier_count=len(suppliers), suppliers=sorted(suppliers),
                              annual_units=sum(o["annual_units"] or 0 for o in options)),
                options=options, investigate=_solve(options, suppliers, args, False),
                proposals=_solve(options, suppliers, args, True),
                methodology=[
                    "Read-only scenarios. No award or realized saving. The buyer confirms delivered cost inputs.",
                    "Investigate includes unquoted reference prices. Proposals require exact landed tiers, written "
                    "capacity, current release and comparable currencies. Finance rates are supplied by the buyer.",
                    "Indicative tiers apply exclusively within their dated share bands. Native negotiation thresholds "
                    "hold the current mapped rate only as a buyer scenario. Transit days are separate from lead days.",
                    "Enumerate hold, 30/70, 50/50, memo boundaries or full transfers, and supplied quote tiers. "
                    "At most one pair changes per part. Single sources can renegotiate. Capacity is per part, "
                    "subject to shared-line review. Optional supplier-wide limits apply across all mapped parts "
                    "in comparable units. Gross opportunities rank within currency before ramp and costs.",
                    "Defaults for split / full changes are 8 / 16 weeks, 24 / 64 buyer hours, EUR 2500 / 10000 "
                    "tooling, 1 / 2 buffer weeks. Replace estimates with buyer inputs.",
                    "Year one = annual delta after ramp + documented avoided charges − hours × rate − tooling "
                    "− 10% buffer carry + prorated supplier admin savings. Payback excludes one-off avoided charges. "
                    "Margin points = 100 × year one / unchanged annual revenue.",
                    "Lead gains are annual-unit-weighted across all parts. Production throughput requires a separate check. "
                    "Risk index = 60% vendor risk + 20% each supplier and country concentration (sum of squared shares). "
                    "Unknown vendor grade uses the middle planning prior. Balanced maximizes net, then lead gain, then "
                    "mean risk gain without worsening any of those metrics or adding suppliers.",
                ])
