"""Buyer-facing negotiation history and policy-controlled Chaser follow-up."""
from contextlib import contextmanager
from datetime import date

from fastapi import APIRouter, HTTPException
from sqlmodel import select

from .. import system
from ..agents import rounds
from ..agents.chaser_autonomy import ChaserAutonomyService, OutreachError, _transport_enabled
from ..agents.negotiation_prep import prepare_brief
from ..core import bids, events, models as m, observability, policy, trace
from ..core.config import get_settings, offline_request
from ..core.store import latest_by, session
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


def _open_rfq(db, part_id):
    return db.exec(select(m.SourcingRound).where(
        m.SourcingRound.part_id == part_id,
        m.SourcingRound.mock == get_settings().mock_mode,
        m.SourcingRound.status == "open",
    ).order_by(m.SourcingRound.created_at.desc(), m.SourcingRound.id.desc())).first()


def _rfq_assigned(case):
    # Comparable requests opened before this workflow used the agent as the recorded buyer.
    return bool(case and (case.terms.get("buyer") == "Walter Sourcing" or
                         any(e["action"] in {"chaser_assigned", "invite_blocked"} for e in case.timeline)))


def _pending_suppliers(case):
    invited = {e["supplier_id"] for e in case.timeline if e["action"] in {"invite", "counter"}}
    return [sid for sid in case.terms["supplier_ids"] if sid not in invited]


def _reserve_comparable_requests(db, case, service):
    reserved = []
    blocked = {e["supplier_id"]: e["reason"] for e in case.timeline if e["action"] == "invite_blocked"}
    for sid in _pending_suppliers(case):
        try:
            with db.begin_nested():
                rounds.recheck_before_send(db, case)
                row = rounds.draft(db, case, rounds.InviteSupplier(supplier_id=sid), service,
                                   template_dispatch=True)
            reserved.append(row)
        except OutreachError as exc:
            if blocked.get(sid) != str(exc):
                bids.append(case, "invite_blocked", supplier_id=sid, reason=str(exc))
    return reserved


def _finish_comparable_requests(service, reserved, part_id):
    for row in reserved:
        service._finish(row, "quote_request")
    if reserved:
        system.emit(events.STRATEGY_REFRESH_REQUESTED, {"part_id": part_id}, source="comparable_rfq")


def resume_comparable_requests():
    """Run after supplier follow-up. Persisted assignments survive a server restart."""
    with session() as db:
        pending = [case.id for case in db.exec(select(m.SourcingRound).where(
            m.SourcingRound.status == "open", m.SourcingRound.mock == get_settings().mock_mode,
        ).order_by(m.SourcingRound.created_at, m.SourcingRound.id))
                   if _rfq_assigned(case) and _pending_suppliers(case) and case.terms["deadline"] >= bids.today().isoformat()]
    if not pending:
        return
    service = ChaserAutonomyService(_chaser())
    for case_id in pending:
        with _write("resume_comparable_rfq") as db:
            case = db.get(m.SourcingRound, case_id)
            if case.status != "open":
                continue
            part_id = case.part_id
            reserved = _reserve_comparable_requests(db, case, service)
        _finish_comparable_requests(service, reserved, part_id)


def _rfq_status(db, case):
    delivery = ("offline" if not _transport_enabled() else
                "automatic" if policy.may_auto_send("quote_request") else "buyer_review")
    suppliers = []
    if case:
        blocked = {e["supplier_id"]: e["reason"] for e in case.timeline if e["action"] == "invite_blocked"}
        for action in rounds.view(db, case)["actions"]:
            sid = action["supplier_id"]
            status = action["status"]
            next_step = action["next"]
            if not status and _rfq_assigned(case):
                if case.terms["deadline"] < bids.today().isoformat():
                    next_step = "Response deadline passed"
                else:
                    next_step = blocked.get(sid, "Queued for Chaser")
                    if next_step.startswith("Supplier thread #"):
                        next_step = "Chaser is waiting on the existing supplier conversation"
                    elif next_step == "Minimum interval between messages has not elapsed":
                        next_step = "Chaser is waiting for the next outreach window"
            suppliers.append(dict(supplier_id=sid, status=action["status"],
                                  next=next_step))
    return dict(delivery=delivery, case_id=case.id if case else None,
                assigned=_rfq_assigned(case), suppliers=suppliers)


@router.get("/comparable-rfq/{part_id}")
def comparable_rfq_status(part_id: str):
    with session() as db:
        return ok(_rfq_status(db, _open_rfq(db, part_id)))


@router.post("/comparable-rfq/{part_id}")
def launch_comparable_rfq(part_id: str):
    from ..agents.portfolio import PortfolioInputs, optimize
    from ..agents.roadmap import build_roadmap
    from ..agents.watch_plan import current

    service = ChaserAutonomyService(_chaser())
    opened = False
    with _write("comparable_rfq") as db:
        case = _open_rfq(db, part_id)
        if case is None:
            watch = current(db, part_id)
            args = PortfolioInputs.model_validate(watch["inputs"]) if watch and watch["status"] == "active" else PortfolioInputs()
            try:
                report = optimize(db, args.model_copy(update={"change_parts": [part_id]}))
            except ValueError as exc:
                raise HTTPException(422, str(exc)) from exc
            request = next(iter(build_roadmap(report)["requests"]), None)
            rounds.require(request and request["inquiry"], "There are no comparable quote tiers for this part.")
            material = next(iter(latest_by(db.exec(select(m.Material).where(m.Material.component_id == part_id)),
                                           "component_id")), None)
            rounds.require(material and material.description.strip(), "The material description is missing.")
            specification = " ".join(material.description.replace("|", " ").split())[:350]
            terms = rounds.OpenRound(**request["inquiry"], specification=specification,
                                     deadline=date.fromisoformat(request["review_by"]), buyer="Walter Sourcing")
            terms, _ = rounds._validate_terms(db, terms, opening=True)
            if terms.specification == specification and material.drawing_rev:
                revision = " ".join(material.drawing_rev.replace("|", " ").split())[:40]
                terms = terms.model_copy(update={"specification": f"{specification} rev. {revision}"})
            case = rounds.create(db, terms)
            opened = True
        case_id = case.id
        if not any(e["action"] == "chaser_assigned" for e in case.timeline):
            bids.append(case, "chaser_assigned")
        reserved = _reserve_comparable_requests(db, case, service)
    if opened:
        trace.log("negotiation_prep", "opened", part_id, data={"case_id": case_id})
    _finish_comparable_requests(service, reserved, part_id)
    with session() as db:
        return ok(_rfq_status(db, _case(db, case_id, False)))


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
