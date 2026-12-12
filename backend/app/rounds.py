"""Buyer-facing negotiation case history. All dispatch goes through Chaser review."""
from contextlib import contextmanager

from fastapi import APIRouter, HTTPException
from sqlmodel import select

from .. import system
from ..agents import rounds
from ..agents.chaser_autonomy import ChaserAutonomyService, OutreachError
from ..agents.negotiation_prep import prepare_brief
from ..core import events, models as m, observability, trace
from ..core.config import get_settings, offline_request
from ..core.store import session
from . import _chaser, ok

router = APIRouter(prefix="/api/negotiation")


@contextmanager
def _write(action):
    if offline_request.get():
        raise HTTPException(409, "Run a separate offline workspace for simulated negotiations")
    with system._lock, observability.start_run_trace(trace.new_run_id(), f"negotiation.{action}"):
        try:
            with session() as db:
                db.connection().exec_driver_sql("BEGIN IMMEDIATE")
                yield db
                db.commit()
        except OutreachError as exc:
            raise HTTPException(exc.status, str(exc)) from exc


def _case(db, case_id, mutable=True):
    case = db.get(m.SourcingRound, case_id)
    if not case or case.mock != get_settings().mock_mode:
        raise HTTPException(404, "Unknown inquiry in this workspace")
    if mutable and case.status != "open":
        raise HTTPException(409, "Inquiry is closed")
    return case


@router.post("/brief/{supplier_id}/draft")
def queue_brief(supplier_id: str):
    service = ChaserAutonomyService(_chaser())
    with _write("queue_brief") as db:
        brief = prepare_brief(supplier_id)
        if not brief or not brief["part_id"]:
            raise HTTPException(404, "No material-specific brief")
        row = service.reserve_draft(db, supplier_id, "price_pushback", f"Price review — {brief['part_id']}",
                                    brief["draft"], part_id=brief["part_id"], source="negotiation_brief",
                                    notice=brief["notice"], audits=[a.key for a in brief["audits"]])
    return ok(service._finish(row, "price_pushback"))


@router.get("/cases")
def cases():
    with session() as db:
        return ok([rounds.view(db, case) for case in db.exec(select(m.SourcingRound).where(
            m.SourcingRound.mock == get_settings().mock_mode).order_by(m.SourcingRound.created_at.desc()))])


@router.get("/cases/{case_id}")
def get_case(case_id: str):
    with session() as db:
        return ok(rounds.view(db, _case(db, case_id, False)))


@router.get("/cases/{case_id}/review")
def review_replies(case_id: str):
    from ..agents.reply_review import review

    with session() as db:
        return ok(review(db, _case(db, case_id, False)))


@router.post("/cases")
def create(req: rounds.OpenRound):
    with _write("open") as db:
        case = rounds.create(db, req)
        result = rounds.view(db, case)
    trace.log("negotiation_prep", "opened", case.part_id, data={"case_id": case.id})
    system.emit(events.STRATEGY_REFRESH_REQUESTED, {}, source="inquiry_opened")
    return ok(result)


def _draft(case_id, req, category):
    service = ChaserAutonomyService(_chaser())
    with _write(category) as db:
        row = rounds.draft(db, _case(db, case_id), req, service)
    result = service._finish(row, category)
    system.emit(events.STRATEGY_REFRESH_REQUESTED, {}, source="inquiry_draft")
    return ok(result)


@router.post("/cases/{case_id}/invite")
def invite(case_id: str, req: rounds.InviteSupplier):
    return _draft(case_id, req, "quote_request")


@router.post("/cases/{case_id}/counter")
def counter(case_id: str, req: rounds.CounterOffer):
    return _draft(case_id, req, "price_pushback")


@router.post("/cases/{case_id}/offers")
def verify(case_id: str, req: rounds.VerifyOffer):
    try:
        with _write("offer") as db:
            case = _case(db, case_id)
            rounds.verify(db, case, req)
            result = rounds.view(db, case)
    except HTTPException as exc:
        if exc.status_code == 422:
            observability.record_score(None, "quote_grounding", 0, "Inconsistent response or terms")
        raise
    observability.record_score(None, "quote_grounding", 1, "Buyer checked written tier")
    trace.log("negotiation_prep", "offer_verified", case.part_id, data={"case_id": case_id, "inbox_id": req.inbox_id})
    system.emit(events.OFFER_VERIFIED, {"case_id": case_id, "inbox_id": req.inbox_id}, source="negotiation_prep")
    return ok(result)


@router.post("/cases/{case_id}/close")
def close(case_id: str, req: rounds.CloseRound):
    with _write("close") as db:
        case = _case(db, case_id)
        outcomes = rounds.close(db, case, req)
        result = rounds.view(db, case)
    run = trace.current_run_id()
    for item in outcomes:
        observability.record_score(run, "tactic_outcome", float(item.worked))
        observability.record_dataset_item("negotiation-tactics",
            {"supplier_id": item.supplier_id, "part_id": case.part_id, "strategy": item.strategy},
            {"worked": item.worked}, {"case_id": case_id, "trace_id": run})
    result["refresh"] = system.emit(events.NEGOTIATION_CLOSED,
                                    {"case_id": case_id, "supplier_ids": case.terms["supplier_ids"]},
                                    source="negotiation_prep")
    return ok(result)


@router.post("/cases/{case_id}/advice")
def advice(case_id: str, req: rounds.InviteSupplier):
    with observability.start_run_trace(trace.new_run_id(), "negotiation.advice"):
        try:
            with session() as db:
                result = rounds.advice(db, _case(db, case_id), req.supplier_id)
        except OutreachError as exc:
            raise HTTPException(exc.status, str(exc)) from exc
        return ok(rounds.prioritize(result))
