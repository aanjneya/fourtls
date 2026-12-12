"""Persistent supplier follow-up assignments and recorded message progress."""
from fastapi import APIRouter, HTTPException
from sqlmodel import select
from . import ok, _chaser
from ..core.models import FindingAssignment, Issue, OutboxMessage, InboxMessage
from ..core.store import session
from ..agents.chaser_autonomy import ChaserAutonomyService, OutreachError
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
        status = "Waiting on existing supplier thread"
        timeline.append(dict(at=None, text=assignment.blocker, kind="blocked"))
    for message in messages:
        timeline.append(dict(at=message.sent_at, text=f"Message #{message.id}: {message.status}",
                             kind=message.status, body=message.body, outbox_id=message.id))
        status = {"draft": "Awaiting buyer review", "approved": "Approved locally",
                  "sent": "Awaiting supplier reply", "replied": "Reply received",
                  "failed": "Dispatch needs review"}.get(message.status, message.status)
        for reply in db.exec(select(InboxMessage).where(InboxMessage.outbox_id == message.id)):
            timeline.append(dict(at=reply.received_at, text="Supplier reply processed" if reply.processed else "Supplier reply received",
                                 kind="reply", body=reply.body_en or reply.body))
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
    service = ChaserAutonomyService(_chaser())
    try:
        with session() as db:
            db.connection().exec_driver_sql("BEGIN IMMEDIATE")
            assignment, issue = db.get(FindingAssignment, issue_id), db.get(Issue, issue_id)
            if not assignment or not issue or issue.status == "resolved":
                raise HTTPException(409, "This finding has no open supplier assignment.")
            existing = db.exec(select(OutboxMessage).where(OutboxMessage.issue_id == issue_id,
                OutboxMessage.status.in_(["draft", "approved", "sending", "sent"]))).first()
            if not existing:
                body = f"Please help clarify the following for {issue.part_id}"
                if issue.po_number:
                    body += f", PO {issue.po_number}"
                body += f".\n\n{issue.summary}\n\nPlease confirm the correct details in writing and provide supporting records."
                message = service.reserve_draft(db, issue.supplier_id, "commercial_dispute",
                    "Clarification requested — " + (issue.po_number or issue.part_id), body,
                    part_id=issue.part_id, issue_id=issue_id)
                message.issue_id = issue_id
                db.add(message)
            db.commit()
        with session() as db:
            return ok(progress(db, db.get(FindingAssignment, issue_id)))
    except OutreachError as error:
        raise HTTPException(error.status, str(error)) from error


def work_assignments(stop):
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
                    if db.exec(select(OutboxMessage.id).where(OutboxMessage.issue_id == issue_id)).first():
                        continue
                blocker = ""
                try:
                    prepare(issue_id)
                except HTTPException as error:
                    blocker = str(error.detail)
                with session() as db:
                    assignment = db.get(FindingAssignment, issue_id)
                    assignment.blocker = blocker
                    db.add(assignment)
                    db.commit()
        except Exception:
            logging.exception("Could not process supplier assignments")
        stop.wait(15)
