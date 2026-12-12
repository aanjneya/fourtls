"""Buyer-only material story. Recorded events stay distinct from current projections."""
from datetime import datetime, timezone
from pathlib import PurePosixPath
from urllib.parse import quote, urlencode

from sqlalchemy import String
from sqlmodel import or_, select

from ..core import models as m
from ..core.config import get_settings
from .headroom import HeadroomScenario, headroom
from .rounds import view
from . import releases, watch_plan

_CASE_ACTIONS = {
    "opened": "Opened a nonbinding sourcing inquiry.",
    "invite": "Prepared a private request for quotation.",
    "counter": "Prepared a counteroffer for review.",
    "edit": "Buyer revised the message.",
    "approve": "Buyer approved the message. Check the thread for delivery status.",
    "reject": "Buyer rejected the message.",
    "received": "A supplier replied. The offer needs verification.",
    "verified": "Buyer verified a written price tier.",
    "target_checked": "Checked the revised written offer against the approved price and timing targets.",
    "late_reply": "A reply arrived for an earlier round. Check it separately.",
    "confirmed_sent": "Dispatch confirmed from provider evidence.",
    "confirmed_unsent": "Buyer verified no dispatch. Prepare a new draft if needed.",
    "closed": "Buyer closed the inquiry. Purchase orders remain unchanged.",
}


def _event(agent, action, at, narrative, href, supplier_id=None):
    if at.tzinfo is None:
        at = at.replace(tzinfo=timezone.utc)
    return dict(agent=agent, action=action, at=at, narrative=narrative, href=href, supplier_id=supplier_id)


def _step(label, href, supplier_id=None, method="GET"):
    return dict(label=label, method=method, href=href, supplier_id=supplier_id)


def _sources(db, part, related_paths):
    source = m.SourceVersion
    versions = db.exec(select(source.id, source.path, source.created_at, source.state, source.links)
                       .where(or_(source.path.in_(related_paths), source.links.cast(String).contains(part, autoescape=True)))
                       .order_by(source.id.desc()))
    # Exact identifier links also work for documents that do not result in a discrepancy.
    count = 0
    for v in versions:
        if part not in v.links and v.path not in related_paths:
            continue
        yield _event("ingest", "source", v.created_at,
                     f"{PurePosixPath(v.path).name} recorded as {v.state}.", f"/api/atlas/sources/{v.id}")
        count += 1
        if count == 5:
            break


def _inquiries(db, part, mode, timeline, actions):
    cases = db.exec(select(m.SourcingRound).where(m.SourcingRound.part_id == part, m.SourcingRound.mock == mode)
                    .order_by(m.SourcingRound.status.desc(), m.SourcingRound.created_at.desc()).limit(5))
    for case in cases:
        href = f"/api/negotiation/cases/{quote(case.id, safe='')}"
        for event in case.timeline[-15:]:
            action = event["action"]
            if action in _CASE_ACTIONS and event.get("at"):
                timeline.append(_event("negotiation", action, datetime.fromisoformat(event["at"]),
                                       _CASE_ACTIONS[action], href, event.get("supplier_id")))
        if case.status != "open" or not case.terms.get("supplier_ids"):
            continue
        snapshot = view(db, case)
        if snapshot["recommendation"]:
            actions.append(_step(snapshot["recommendation"]["reason"], href))
        for row in snapshot["actions"]:
            sid, label = row["supplier_id"], row["next"]
            if row["status"] == "draft":
                actions.append(_step(label, f"/api/chaser/drafts/{row['outbox_id']}/review", sid, "POST"))
            else:
                actions.append(_step(label, href, sid))


def _outreach(db, part, mode, timeline, actions):
    """Include standalone brief drafts and benchmark notes separately from structured inquiries."""
    first = m.OutboxReview.history[0]
    reviews = db.exec(select(m.OutboxReview, m.OutboxMessage).join(
        m.OutboxMessage, m.OutboxMessage.id == m.OutboxReview.outbox_id).where(
            first["part_id"].as_string() == part, first["case_id"].as_string().is_(None),
            first["mock"].as_boolean() == mode).order_by(m.OutboxReview.outbox_id.desc()).limit(5))
    for review, row in reviews:
        event = review.history[-1]
        category = review.category.replace("_", " ")
        caption = f"{category.capitalize()} message #{row.id} is {row.status}."
        timeline.append(_event("chaser", event["action"], row.sent_at or datetime.fromisoformat(event["at"]),
                               caption, "/api/outbox", row.supplier_id))
        if row.status == "draft":
            actions.append(_step(f"Review the {category} message.", f"/api/chaser/drafts/{row.id}/review",
                                 row.supplier_id, "POST"))


def material_activity(db, part):
    mode = get_settings().mock_mode
    timeline, findings, actions, related = [], [], [], set()
    material_url = f"/api/profiles/materials/{quote(part, safe='')}"
    observed = {profile.supplier_id: profile.metrics["materials"][part] for profile in db.exec(select(m.SupplierProfile))
                if part in profile.metrics.get("materials", {})}
    if not observed:
        return None

    def finding(agent, narrative, href, sources):
        links = sorted(set(filter(None, sources)))
        findings.append(dict(agent=agent, narrative=narrative, sources=links[:3], href=href))
        related.update(links)

    logs = db.exec(select(m.AgentLog).where(m.AgentLog.agent == "profiler", m.AgentLog.action == "material_changed",
                   m.AgentLog.data["part_id"].as_string() == part, m.AgentLog.data["mock"].as_boolean() == mode)
                   .order_by(m.AgentLog.id.desc()).limit(8))
    for log in logs:
        timeline.append(_event(log.agent, log.action, log.ts, log.detail, f"/api/trace?trace_id={log.id}",
                               log.data["supplier_id"]))
    audits = list(db.exec(select(m.ContractAudit).where(m.ContractAudit.part_id == part)
                          .order_by(m.ContractAudit.po_number.desc(), m.ContractAudit.key)))
    notices = [a for a in audits if a.kind == "unilateral_notice"]
    if audits:
        a = (notices or audits)[0]
        note = a.details.get("notice", {})
        caption = f"{a.supplier_id} proposed a {note['increase_pct']:g}% increase. " if note.get("increase_pct") else ""
        finding("contract_guard", f"{caption}PO {a.po_number}/{a.po_line}. {a.reason}",
                "/api/contracts/audits?" + urlencode(dict(supplier_id=a.supplier_id, kind=a.kind)),
                [e.get("path") for e in a.evidence])
    for sid, row in sorted(observed.items()):
        problems = sum(row["discrepancy_types"].values())
        finding("profiler", f"{sid} had {problems} flags with {row['fault_count']} attributed to the supplier. "
                + row["playbook"][0], material_url, row["evidence"])
    for path in db.exec(select(m.TransitionPath).where(m.TransitionPath.part_id == part,
                         m.TransitionPath.path != "hold_renegotiate").order_by(m.TransitionPath.path)):
        delta = path.lead_time_delta_days
        label = "Dual sourcing" if path.path == "dual_source_70_30" else "A full switch"
        effect = (f"changes the listed lead time by {delta:+d} days" if delta is not None
                  else "has no comparable lead time yet")
        caveats = path.details.get("blockers") or ["Verify capacity, release and delivered price."]
        finding("sourcing_paths", f"{label} with {path.alternative_id or 'a new source'} "
                f"{effect} on transferred volume. {caveats[0]}",
                f"/api/sourcing/paths/{quote(part, safe='')}", path.details.get("sources", []))

    window = next(iter(headroom(db, HeadroomScenario(part_id=part))), None)
    if window:
        finding("planner", f"As of {window['as_of']}. {window['action']}",
                "/api/negotiation/headroom", window["sources"])
        if not window["negotiation_days"]:
            actions.append(_step(window["action"], "/api/negotiation/headroom", window["supplier_id"]))

    timeline.extend(_sources(db, part, related))
    _inquiries(db, part, mode, timeline, actions)
    _outreach(db, part, mode, timeline, actions)
    if notices:
        sid = notices[0].supplier_id
        actions.append(_step("Check the supplier notice against the signed terms.",
                             f"/api/negotiation/brief/{quote(sid, safe='')}", sid))
    encoded = quote(part, safe="")
    for release in releases.history(db, part)[:5]:
        text = {"drawing_issued": "Engineering recorded an external drawing handoff. Quality review is pending.",
                "held": "Quality put the revision on hold.",
                "released": "Buyer recorded a signed release. Check validity before allocation."}
        timeline.append(_event("quality", release["decision"], release["recorded_at"],
                               text[release["decision"]], f"/api/sourcing/releases/{encoded}", release["supplier_id"]))
    watch = watch_plan.current(db, part)
    if watch:
        timeline.append(_event("opportunities", "watch", datetime.fromisoformat(watch["recorded_at"]),
                               f"Sourcing watch version {watch['version']} is {watch['status']}.",
                               f"/api/sourcing/watch/{encoded}"))
    actions.append(_step("Review sourcing options and remaining evidence gaps.", f"/api/sourcing/advisor/{encoded}"))
    return dict(part_id=part, headline=actions[0]["label"], timeline=sorted(timeline, key=lambda x: x["at"])[-30:],
                findings=findings, next_actions=actions)
