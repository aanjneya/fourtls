"""Buyer-only opportunity changes. Unchanged scans preserve the last actionable delta."""
from sqlmodel import select

from ..core import bids, events, models as m
from ..core.config import offline_request
from ..core.store import session
from .base import Agent, register
from .portfolio import PortfolioInputs, optimize


def _find(db):
    report = optimize(db, PortfolioInputs())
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
        for check in option["revision_checks"]:
            yield dict(id=f"{option['part_id']}/{check['supplier_id']}/revision/{check['quote']}",
                       part_id=option["part_id"], reason="revision", action=check["warning"],
                       evidence=[check["quote"], check["change"]], blockers=[check["warning"]])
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
        m.AgentLog.action.in_(actions)).order_by(m.AgentLog.id.desc()).limit(1)).first()


def latest():
    with session() as db:
        scan = _last(db, "change", "unchanged", "error", "incomplete")
        change = _last(db, "change")
    return dict(state="pending" if not scan else "stale" if scan.action in ("error", "incomplete") else "current",
                checked_at=scan.ts if scan else None, trigger=scan.data.get("trigger") if scan else None,
                last_change=dict(at=change.ts, run_id=change.run_id, **change.data["diff"]) if change else None,
                opportunities=change.data["items"] if change else [])


@register
class OpportunityMonitor(Agent):
    name = "opportunities"
    subscriptions = {event: "refresh" for event in (
        events.TRUTH_UPDATED, events.PATHS_UPDATED, events.RISK_REFRESH_REQUESTED,
        events.REPLY_RECEIVED, events.NEGOTIATION_CLOSED, events.OFFER_VERIFIED)}

    def refresh(self, event):
        if offline_request.get():
            return
        with session() as db:
            prior = _last(db, "change")
            old = {x["id"]: x for x in prior.data["items"]} if prior else {}
            try:
                new = {x["id"]: x for x in _find(db)}
            except ValueError as exc:
                # A portfolio beyond the optimizer limit must not block incoming data.
                self.log("incomplete", str(exc), data={"trigger": event.name})
                return
        if prior and old == new:
            self.log("unchanged", data={"trigger": event.name})
            return
        diff = dict(opened=sorted(new.keys() - old.keys()), withdrawn=sorted(old.keys() - new.keys()),
                    revised=sorted(k for k in old.keys() & new.keys() if old[k] != new[k]))
        self.log("change", f"{len(new)} sourcing opportunities for buyer review",
                 data=dict(trigger=event.name, diff=diff, items=[new[k] for k in sorted(new)]))
