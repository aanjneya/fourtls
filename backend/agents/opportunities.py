"""Buyer-only opportunity changes. Unchanged scans preserve the last actionable delta."""
from datetime import timedelta, timezone

from sqlmodel import select

from ..core import bids, events, models as m
from ..core.config import get_settings, offline_request
from ..core.store import session
from .advisor import active_reviews, case_actions, quality_actions, supplier_actions
from . import watch_plan
from .base import Agent, register
from .portfolio import PortfolioInputs, optimize


def _find(db):
    report = optimize(db, PortfolioInputs(), False)
    yield from supplier_actions(db)
    yield from watch_plan.opportunities(db)
    active = set()
    for review in active_reviews(db):
        part = review["part_id"]
        active.add(part)
        for task in case_actions(review):
            blockers = task.pop("missing")
            # A change in the next move revises the existing thread rather than opening a duplicate.
            key = task["reason"] if task["reason"] in ("tooling", "logistics") else "next"
            yield dict(id=f"{part}/case/{task['case_id']}/{task['supplier_id']}/{key}",
                       part_id=part, blockers=blockers, **task)
    for path in db.exec(select(m.TransitionPath).where(m.TransitionPath.path == "hold_renegotiate")):
        for trigger in path.details.get("triggers", []):
            action = {
                "price_notice": "Reconcile the notice with the signed price and ask for the cost breakdown.",
                "single_source": "Search the supplier directory and qualify a backup before moving volume.",
                "high_risk": "Confirm coverage and independent routes before the next release.",
            }[trigger]
            yield dict(id=f"{path.part_id}/{path.supplier_id}/{trigger}", part_id=path.part_id,
                       reason=trigger, action=f"{path.supplier_id} • {action}",
                       evidence=path.details["sources"], blockers=[])
    for option in report["options"]:
        for task in quality_actions(option):
            blockers = task.pop("missing")
            yield dict(id=f"{option['part_id']}/quality/{task['supplier_id']}/{task['change_id']}",
                       part_id=option["part_id"],
                       blockers=blockers, **task)
        for check in option["revision_checks"]:
            if option["proposals"] and all(check["warning"] not in p["blockers"] for p in option["proposals"]):
                continue
            yield dict(id=f"{option['part_id']}/{check['supplier_id']}/revision/{check['quote']}",
                       part_id=option["part_id"], reason="revision", action=check["warning"],
                       evidence=[check["quote"], check["change"]], blockers=[check["warning"]])
        if option["part_id"] in active:
            continue  # The case already has a more specific next step than a new RFQ.
        for reason, metric in (("cost", lambda p: (p["annual_savings_native"] or {}).get("amount", 0)),
                               ("time", lambda p: p["lead_days_saved"] or 0)):
            best = max(option["proposals"], key=metric, default=None)
            if not best or metric(best) <= 0 or option["memo_status"] == "expired":
                continue
            part = option["part_id"]
            yield dict(id=f"{part}/{reason}", part_id=part, reason=reason,
                       action=f"Request comparable landed quotes for {best['units_moved']:,} units "
                              f"moving to {best['receiving_supplier']}. Check the full allocation before award.",
                       evidence=best["evidence"], allocation=best["allocation"],
                       annual_gross=best["annual_savings_native"], lead_days_saved=best["lead_days_saved"],
                       blockers=option["blockers"] + best["blockers"])
    for row in bids.current_bids(db):
        yield dict(id=f"{row['part_id']}/bid/{row['case_id']}/{row['supplier_id']}/{row['quantity']}",
                   part_id=row["part_id"], reason="verified_tier", evidence=[row["evidence"]], blockers=[],
                   action=f"Compare {row['supplier_id']} for {row['quantity']:,} units at {row['currency']} "
                          f"{row['unit_price']} landed each before {row['valid_until']}. Check shared capacity.")


def _last(db, *actions):
    return db.exec(select(m.AgentLog).where(m.AgentLog.agent == OpportunityMonitor.name,
        m.AgentLog.data["mock"].as_boolean() == get_settings().mock_mode,
        m.AgentLog.action.in_(actions)).order_by(m.AgentLog.id.desc()).limit(1)).first()


def latest():
    with session() as db:
        scan = _last(db, "change", "unchanged", "error", "incomplete")
        change = _last(db, "change")
    settings = get_settings()
    interval = 0 if settings.mock_mode else max(settings.strategy_refresh_interval_min, 0)
    state = "pending"
    if scan:
        missed = interval > 0 and m.utcnow() - scan.ts.replace(tzinfo=timezone.utc) > timedelta(minutes=2 * interval)
        state = "stale" if missed or scan.action in ("error", "incomplete") else "current"
    return dict(interval_minutes=interval, state=state,
                checked_at=scan.ts if scan else None, trigger=scan.data.get("trigger") if scan else None,
                last_change=dict(at=change.ts, run_id=change.run_id, **change.data["diff"]) if change else None,
                opportunities=change.data["items"] if change else [])


@register
class OpportunityMonitor(Agent):
    name = "opportunities"
    subscriptions = {event: "refresh" for event in (
        events.TRUTH_UPDATED, events.PATHS_UPDATED, events.RISK_REFRESH_REQUESTED,
        events.REPLY_RECEIVED, events.NEGOTIATION_CLOSED, events.OFFER_VERIFIED,
        events.STRATEGY_REFRESH_REQUESTED)}

    def refresh(self, event):
        if offline_request.get():
            return
        meta = {"trigger": event.name, "mock": get_settings().mock_mode}
        with session() as db:
            prior = _last(db, "change")
            old = {x["id"]: x for x in prior.data["items"]} if prior else {}
            try:
                new = {x["id"]: x for x in _find(db)}
            except ValueError as exc:
                # A portfolio beyond the optimizer limit must not block incoming data.
                self.log("incomplete", str(exc), data=meta)
                return
            except Exception as exc:
                self.log("error", type(exc).__name__, data=meta)
                raise
        if prior and old == new:
            self.log("unchanged", data=meta)
            return
        diff = dict(opened=sorted(new.keys() - old.keys()), withdrawn=sorted(old.keys() - new.keys()),
                    revised=sorted(k for k in old.keys() & new.keys() if old[k] != new[k]))
        self.log("change", f"{len(new)} sourcing opportunities for buyer review",
                 data=dict(**meta, diff=diff, items=[new[k] for k in sorted(new)]))
