"""Build mutually exclusive, buyer-only roadmaps from a single sourcing run."""
from __future__ import annotations

from calendar import monthrange
from datetime import date

# A review preference, not a weighted sum of money, lead days and risk points.
OBJECTIVES = ("balanced", "cheapest", "fastest", "leanest", "resilient")


def _after(start: date, months: int) -> date:
    year, month = divmod(start.month - 1 + months, 12)
    return date(start.year + year, month + 1,
                min(start.day, monthrange(start.year + year, month + 1)[1]))


def _review_by(start, changes):
    expiries = (date.fromisoformat(str(row["valid_until"])) for change in changes
                for row in change["current_terms"] + change["target_terms"] if row.get("valid_until"))
    return min([_after(start, 3), *expiries])


def _requests(report, start):
    """Ask first for the smallest move that could improve gross spend at prior rates."""
    result = []
    scope = report["assumptions"].get("change_parts")
    for option in report["options"]:
        part = option["part_id"]
        if scope and part not in scope:
            continue
        inquiry = option["inquiry"]
        candidates = [p for p in option["proposals"] if inquiry and p["negotiation_target"]
                      and (p["negotiation_target"]["if_current_rate_held"] or 0) > 0]
        first = min(candidates, key=lambda p: p["units_moved"], default=None)
        deadline = _after(start, 3)
        if first:
            deadline = _review_by(start, [first])
            target = first["negotiation_target"]
            action = (f"Ask {target['supplier_id']} for a firm landed offer for {target['quantity']:,} units. "
                      "Check the smallest potentially cheaper shift first. Keep the parity price internal.")
        elif inquiry:
            action = (f"Confirm the released revision for {part} and request comparable landed tiers from "
                      f"{', '.join(inquiry['supplier_ids'])} with capacity and delivery dates.")
        else:
            action = next(iter(option["blockers"]), "Reconcile source quantities before requesting tiers.")
        alerts = [r["warning"] for r in option["revision_checks"]]
        if alerts:
            action = " ".join([*alerts, action])
        result.append(dict(part_id=part, action=action, inquiry=inquiry, first_tier=first,
                           review_by=deadline.isoformat(), blockers=option["blockers"], sources=option["sources"]))
    return sorted(result, key=lambda r: (r["review_by"], r["first_tier"] is None,
                                         not r["inquiry"], r["part_id"]))


def _checkpoint(plan, months, start, report, priced):
    """Cumulative scenario under immediate approval and a uniform 52-week production plan."""
    args = report["assumptions"]
    weeks = months * 52 // 12
    changes = plan["changes"]
    longest = max(c["ramp_weeks"] for c in changes)
    ready = longest <= weeks
    actions = []
    for c in changes:
        part = c["part_id"]
        allocation = ", ".join(f"{sid} {units:,}" for sid, units in c["allocation"].items() if units)
        if not priced:
            if months == 3:
                action = f"Validate the annual split ({allocation}) and clear the blockers before buyer review."
            elif months == 6:
                action = "Reprice on verified terms and check shared capacity and quality release. Hold if unresolved."
            else:
                action = "Reopen the volume review with current demand and signed terms. Record only evidenced outcomes."
        elif months == 3:
            action = (f"Submit annual volumes ({allocation}) for approval. Validate samples and book the "
                      f"{c['ramp_weeks']}-week transition only after approval." if c["units_moved"]
                      else f"Seek buyer sign-off for revised terms at unchanged volumes ({allocation}).")
        elif c["ramp_weeks"] > weeks:
            action = f"Keep fallback coverage through week {c['ramp_weeks']} and verify readiness before cutover."
        elif months == 6:
            action = f"Audit receipts against the approved split ({allocation}), lead dates, invoice prices and defects."
        else:
            action = "Reconcile landed invoices and accepted quantities with Finance before renewing annual terms."
        actions.append(f"{part} — {action}")
    if priced and plan["suppliers_removed"] and ready:
        actions.append("Verify final open orders and fallback coverage before retiring "
                       + ", ".join(plan["suppliers_removed"]) + ".")
    hours = net = margin = None
    if priced:
        # Match portfolio._solve. A supplier's admin cost only falls after its last cutover.
        cut = report["baseline"]["supplier_count"] - plan["supplier_count"]
        admin = cut * args["annual_admin_hours_per_supplier"] * max(0, weeks - longest) / 52
        hours = round(admin - sum(c["buyer_hours"] for c in changes), 2)
        net = round(sum(c["annual_savings_eur"] * max(0, weeks - c["ramp_weeks"]) / 52
                        - c["switching_cost_eur"] for c in changes) + admin * args["buyer_hour_eur"], 2)
        if months == 12:
            hours, net, margin = plan["buyer_hours_saved_12m"], plan["net_12m_eur"], plan["margin_delta_pp"]
    return dict(months=months, review_on=_after(start, months).isoformat(), actions=actions,
                projected_net_eur=net, projected_margin_delta_pp=margin, projected_buyer_hours_saved=hours,
                projected_supplier_count=plan["supplier_count"] if ready else None,
                weighted_lead_days_saved=plan["weighted_lead_days_saved"] if ready else None)


def build_roadmap(report: dict) -> dict:
    start = date.fromisoformat(str(report["as_of"]))
    alternatives = {}
    expired = {o["part_id"] for o in report["options"] if o["memo_status"] == "expired"}
    for group in ("proposals", "investigate"):
        for objective in OBJECTIVES:
            plan = report[group][objective]
            changes = plan["changes"]
            if not changes or any(c["part_id"] in expired for c in changes):
                continue
            key = tuple((c["part_id"], tuple(sorted(c["allocation"].items()))) for c in changes)
            if key in alternatives:
                if objective not in alternatives[key]["objectives"]:
                    alternatives[key]["objectives"].append(objective)
                continue
            blockers = list(dict.fromkeys(b for c in changes for b in c["blockers"]))
            priced = group == "proposals" and not blockers and all(c["basis"] == "landed" for c in changes)
            alternatives[key] = dict(
                rank=len(alternatives) + 1, objectives=[objective], review_by=_review_by(start, changes).isoformat(),
                status="buyer_review" if priced else "investigate",
                changes=changes, blockers=blockers, next_action=plan["next_action"],
                checkpoints=[_checkpoint(plan, months, start, report, priced)
                             for months in (3, 6, 12)])
    guidance = [
        "Compare alternatives separately. Review landed terms first, then balanced, cost, speed, "
        "supplier count and resilience objectives. Hold current volumes until buyer approval.",
        "Check quote validity before approval and refresh expired terms. Recheck freight, shared capacity, "
        "quality release, switching costs and the applicable award year before scheduling any change.",
        "Projections assume immediate approval, uniform demand and 13, 26 and 52 planning weeks. "
        "Book switching costs up front and avoided charges only at year end. Lead days and supplier counts "
        "describe the scenario after all ramps. Margin uses unchanged full-year revenue. Verify actuals separately.",
    ]
    if not alternatives:
        guidance.insert(0, report["proposals"]["balanced"]["next_action"] if report["options"]
                        else "Load supplier mappings, volumes and terms to start planning.")
    return dict(as_of=start.isoformat(), baseline=report["baseline"], requests=_requests(report, start),
                alternatives=list(alternatives.values()), guidance=guidance)
