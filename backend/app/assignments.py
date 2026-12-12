"""Persistent supplier follow-up assignments and recorded message progress."""
from fastapi import APIRouter, HTTPException
from sqlmodel import select
from . import ok, _chaser
from ..core.models import FindingAssignment, Issue, OutboxMessage, InboxMessage, AgentLog
from ..core.store import session
from .. import system
from ..core import trace
from ..core.config import get_settings
import logging

router = APIRouter(prefix="/api/assignments")
TYPES = {"unconfirmed_po", "po_confirmation_mismatch", "missing_from_tracker", "tracker_mismatch",
         "supplier_downtime", "contract_unilateral_notice", "contract_unit_price_drift",
         "contract_confirmation_price_drift", "contract_conditional_release"}


def synchronize():
    with session() as db:
        db.connection().exec_driver_sql("BEGIN IMMEDIATE")
        for issue in db.exec(select(Issue).where(Issue.status != "resolved")):
            if issue.supplier_id and issue.type in TYPES and not db.get(FindingAssignment, issue.id):
                db.add(FindingAssignment(issue_id=issue.id))
        db.commit()


def progress(db, assignment):
    issue = db.get(Issue, assignment.issue_id)
    messages = db.exec(select(OutboxMessage).where(OutboxMessage.issue_id == issue.id)
                       .order_by(OutboxMessage.id)).all()
    timeline = [dict(at=assignment.created_at, text="Assigned to Chaser", kind="assigned")]
    status = "Preparing supplier request"
    if assignment.blocker:
        status = assignment.blocker
        timeline.append(dict(at=None, text=assignment.blocker, kind="blocked"))
    for message in messages:
        timeline.append(dict(at=message.sent_at, text=f"Message #{message.id}: {message.status}",
                             kind=message.status, body=message.body, outbox_id=message.id))
        status = {"draft": "Preparing automatic dispatch", "approved": "Preparing automatic dispatch",
                  "sent": "Awaiting supplier reply", "replied": "Reply received",
                  "failed": "Dispatch needs review"}.get(message.status, message.status)
        for reply in db.exec(select(InboxMessage).where(InboxMessage.outbox_id == message.id)):
            timeline.append(dict(at=reply.received_at, text="Supplier reply processed" if reply.processed else "Supplier reply received",
                                 kind="reply", body=reply.body_en or reply.body))
    logs = db.exec(select(AgentLog).where(AgentLog.agent == "chaser",
            AgentLog.data["issue_id"].as_integer() == issue.id).order_by(AgentLog.id.desc()).limit(15)).all()[::-1]
    for log in logs:
        timeline.append(dict(at=log.ts, text=log.action.replace("_", " "), kind="agent_action", body=log.detail))
    simulated = {log.data.get("outbox_id") for log in db.exec(select(AgentLog).where(
        AgentLog.agent == "chaser", AgentLog.action == "mock_send"))}
    demo_emails = {log.data.get("outbox_id") for log in logs if log.action == "demo_email_sent"}
    for entry in timeline:
        if entry.get("outbox_id") in demo_emails:
            entry["text"] = "Test email sent to configured mailbox"
        elif entry.get("outbox_id") in simulated and entry.get("outbox_id") is not None:
            entry["kind"] = "simulated"
            entry["text"] = "Supplier request simulated"
    if messages and messages[-1].id in demo_emails and messages[-1].status == "sent":
        status = "Test email delivered to mail server"
    elif messages and messages[-1].id in simulated and messages[-1].status == "sent":
        status = "Awaiting demo supplier reply"
    if issue.status == "resolved":
        status = "Resolved"
    return dict(issue_id=issue.id, agent=assignment.agent, status=status, timeline=timeline,
                issue_status=issue.status, messages=[message.model_dump(mode="json") for message in messages])


@router.get("")
def assignments():
    synchronize()
    with session() as db:
        return ok([progress(db, row) for row in db.exec(select(FindingAssignment))])


@router.post("/{issue_id}/prepare")
def prepare(issue_id: int):
    with system._lock:
        trace.new_run_id()
        settings = get_settings()
        if not settings.openai_api_key and not settings.anthropic_api_key:
            raise HTTPException(503, "Chaser needs a configured model API key to investigate this finding.")
        if settings.mock_mode:
            raise HTTPException(409, "Model investigation is disabled by MOCK_MODE. Start Chaser in live model mode.")
        with session() as db:
            assignment, issue = db.get(FindingAssignment, issue_id), db.get(Issue, issue_id)
            if not assignment or not issue or issue.status == "resolved":
                raise HTTPException(409, "This finding has no open supplier assignment.")
            existing = db.exec(select(OutboxMessage).where(OutboxMessage.issue_id == issue_id,
                OutboxMessage.status.in_(["draft", "approved", "sending", "sent", "failed", "escalated"]))).first()
        if existing is None:
            with trace.working("chaser", "investigate.finding"):
                result = _chaser().chase(issue_id=issue_id, supplier_id=issue.supplier_id,
                    ask="Investigate this finding, use the evidence and supplier history, and request the missing "
                        "or corrected written details. If a prior reply is incomplete, address its gaps. " + issue.summary)
            system.bus().run_until_idle()
            with session() as db:
                assignment = db.get(FindingAssignment, issue_id)
                assignment.blocker = result.get("refused") or result.get("reason") or ""
                db.add(assignment)
                db.commit()
        with session() as db:
            return ok(progress(db, db.get(FindingAssignment, issue_id)))


def work_assignments(stop):
    from .rounds import resume_comparable_requests

    while not stop.is_set():
        try:
            synchronize()
            with session() as db:
                pending = [row.issue_id for row in db.exec(select(FindingAssignment))]
            for issue_id in pending:
                if stop.is_set():
                    return
                with session() as db:
                    issue = db.get(Issue, issue_id)
                    if not issue or issue.status == "resolved":
                        continue
                    draft = db.exec(select(OutboxMessage).where(OutboxMessage.issue_id == issue_id,
                        OutboxMessage.status.in_(["draft", "approved"]))).first()
                if draft:
                    with system._lock, trace.working("chaser", "dispatch.request"):
                        result = _chaser().dispatch_assigned_request(draft.id)
                    with session() as db:
                        assignment = db.get(FindingAssignment, issue_id)
                        assignment.blocker = result.get("reason", "")
                        db.add(assignment)
                        db.commit()
                    continue
                with session() as db:
                    if db.exec(select(OutboxMessage.id).where(OutboxMessage.issue_id == issue_id,
                        OutboxMessage.status.in_(["draft", "approved", "sending", "sent", "failed", "escalated"]))).first():
                        continue
                try:
                    prepare(issue_id)
                except HTTPException as error:
                    with session() as db:
                        assignment = db.get(FindingAssignment, issue_id)
                        assignment.blocker = str(error.detail)
                        db.add(assignment)
                        db.commit()
            with system._lock:
                if get_settings().chaser_poll_min <= 0:
                    _chaser().poll_inbox()
                _chaser().check_silence()
                system.bus().run_until_idle()
        except Exception:
            logging.exception("Could not process supplier assignments")
        try:
            resume_comparable_requests()
        except Exception:
            logging.exception("Could not resume supplier switch requests")
        stop.wait(15)
