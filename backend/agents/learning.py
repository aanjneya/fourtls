"""Reproducible, buyer-only learning from the order ledger and reviewed negotiations.

Recompute from distinct observations. Replays, corrections and partial shipments must
never count as additional performance evidence. A projection is not a forecast.
"""
from collections import Counter, defaultdict
from math import sqrt
from statistics import median


def _pct(n, d):
    return round(100 * n / d, 2) if d else None


def _estimate(successes, observations):
    # A uniform Beta prior gives new evidence a measured influence on the next case.
    return _pct(successes + 1, observations + 2)


def _windows(completed, discrepancies, faults):
    # Compare equally sized, non-overlapping windows ordered by receipt posting.
    lines = sorted(completed, key=lambda x: (x[0], x[1], x[2]))
    n = min(5, len(lines) // 2)

    def describe(window):
        keys = {(po, line) for _, po, line in window}
        return {"from": window[0][0].isoformat(), "through": window[-1][0].isoformat(),
                "discrepancies_pct": _pct(len(keys & discrepancies), len(keys)),
                "supplier_faults_pct": _pct(len(keys & faults), len(keys))}

    first = describe(lines[:n]) if n else None
    latest = describe(lines[-n:]) if n else None
    return dict(completed_lines=len(lines), window=n, first=first, latest=latest,
                discrepancy_change_pp=round(latest["discrepancies_pct"] - first["discrepancies_pct"], 2) if n else None,
                supplier_fault_change_pp=round(latest["supplier_faults_pct"] - first["supplier_faults_pct"], 2) if n else None)


def _tactics(outcomes):
    by_strategy = defaultdict(list)
    for result in outcomes:
        by_strategy[result.strategy.casefold()].append(result)
    tactics = []
    for attempts in by_strategy.values():
        wins = sum(r.worked for r in attempts)
        tactics.append(dict(strategy=attempts[-1].strategy, attempts=len(attempts), successes=wins,
                            estimated_success_pct=_estimate(wins, len(attempts)),
                            last_worked=attempts[-1].worked))
    return sorted(tactics, key=lambda t: (-t["estimated_success_pct"], -t["attempts"], t["strategy"]))


_CHECKS = {
    "receipt_quantity": "Require written split quantities and reconcile each remaining balance before closure.",
    "receipt_late": "Agree a dispatch checkpoint before the required receipt date and verify arrival with receiving.",
    "po_confirmation_mismatch": "Match the written confirmation to each PO line, price, currency and date before dispatch.",
    "ambiguous_confirmation": "Request the current revision and mark which earlier confirmation it supersedes.",
    "quantity_jump": "Verify physical count, pack size and unit conversion with receiving before posting.",
    "quality_hold": "Request lot-level inspection and release evidence before relying on stock.",
    "missing_receipt": "Check the receiving log and obtain a posted receipt for each completed line.",
    "shipment_late": "Check the route and carrier cutoff before agreeing a revised arrival date.",
}


def _playbook(tactics, issues, lead_days, slip_days, timed_lines):
    advice = []
    if tactics:
        for verb, candidates in [
            ("Revisit", [t for t in tactics if t["estimated_success_pct"] > 50 and t["last_worked"]]),
            ("Reconsider", [t for t in reversed(tactics) if not t["last_worked"]]),
        ]:
            if candidates:
                t = candidates[0]
                advice.append(f'{verb} “{t["strategy"]}” ({t["successes"]}/{t["attempts"]} reviewed successes).')
    if not advice:
        advice.append("Establish a baseline. Request written price, capacity, validity and lead time on the same terms.")
    if lead_days is not None:
        advice.append(f"Check the requested date against the historical {lead_days:g}-day median from order to full receipt.")
    if slip_days:
        advice.append(f"Allow for posting risk. Mean delay was {slip_days:g} days over {timed_lines} matched lines.")
    for issue, count in issues.most_common():
        if issue in _CHECKS:
            advice.append(f"{_CHECKS[issue]} ({count} prior {'flag' if count == 1 else 'flags'}.)")
    return advice


def learn(profile, outcomes, causes, completed, leads):
    """Use one binary observation per scored line and per reviewed tactic attempt.

    Outcome history is scoped to the supplier or the exact supplier/material pair.
    No delivery penalty for unresolved, carrier or internal discrepancies. Price
    movement requires comparable written terms. A paired quote counts once,
    even if the buyer also rates that tactic. The playbook tracks both verdicts.
    """
    counts = profile.metrics
    tactics = _tactics(outcomes)
    priced = {r.key: 100 * (r.initial_price - r.final_price) / r.initial_price for r in outcomes
              if r.initial_price and r.initial_price > 0 and r.final_price and r.final_price > 0
              and r.currency and r.evidence}
    reductions = list(priced.values())
    reviewed = [r for r in outcomes if r.key not in priced]
    inputs = {}
    for dimension, n, wins in (
        ("fulfillment", counts["scored_outcomes"], counts["scored_outcomes"] - counts["fault_outcomes"]),
        ("price_flexibility", len(reductions), sum(r > 0 for r in reductions)),
        ("reviewed_negotiations", len(reviewed), sum(r.worked for r in reviewed)),
    ):
        if n:
            inputs[dimension] = dict(successes=wins, observations=n, smoothed_pct=_estimate(wins, n))
    weight = sum(sqrt(x["observations"]) for x in inputs.values())
    score = sum(sqrt(x["observations"]) * x["smoothed_pct"] for x in inputs.values())
    observed = sum(x["observations"] for x in inputs.values())
    issues = Counter(c.discrepancy for c in causes if c.discrepancy)
    latest = outcomes[-1] if outcomes else None
    typical = round(median(leads), 2) if leads else None
    return dict(
        score=round(score / weight, 2) if weight else None,
        score_basis="Laplace-smoothed fulfillment, same-volume price improvements and other reviewed negotiation outcomes weighted by square root "
                    "of each sample size. Only supplier-attributed faults count against fulfillment.",
        score_inputs=inputs, history="observed" if observed >= 5 else ("provisional" if observed else "new"),
        playbook=_playbook(tactics, issues, typical, profile.avg_slip_days, counts["timed_lines"]),
        tactics=tactics, outcome_count=len(outcomes),
        last_outcome=dict(key=latest.key, at=latest.created_at.isoformat(),
                          strategy=latest.strategy, worked=latest.worked) if latest else None,
        flexibility_pct=_pct(sum(r > 0 for r in reductions), len(reductions)),
        priced_negotiations=len(reductions),
        median_price_reduction_pct=round(median(reductions), 2) if reductions else None,
        lead_observations=len(leads), median_lead_days=typical,
        discrepancy_types=dict(sorted(issues.items())),
        trend=_windows(completed, {(c.po_number, c.po_line) for c in causes},
                       {(c.po_number, c.po_line) for c in causes if c.impacts_profile and c.root_cause == "supplier_fault"}),
    )
