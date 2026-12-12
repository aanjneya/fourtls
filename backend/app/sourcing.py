from fastapi import APIRouter, HTTPException
from sqlmodel import select

from ..agents import capacity, releases, supplier_updates
from ..agents.portfolio import PortfolioInputs, optimize
from ..core.models import TransitionPath
from ..core.store import session
from . import ok

router = APIRouter(prefix="/api/sourcing")


@router.get("/capacity")
def capacity_evidence():
    with session() as db:
        return ok(capacity.reports(db))


@router.get("/supplier-updates")
def supplier_notices():
    with session() as db:
        return ok(supplier_updates.reports(db))


@router.get("/paths")
@router.get("/paths/{part_id}")
def paths(part_id: str | None = None):
    stmt = select(TransitionPath).order_by(TransitionPath.part_id, TransitionPath.path)
    if part_id is not None:
        stmt = stmt.where(TransitionPath.part_id == part_id)
    with session() as db:
        return ok([row.model_dump(mode="json") for row in db.exec(stmt)])


@router.get("/optimize")
def baseline():
    return scenario()


@router.post("/roadmap")
def roadmap(inputs: PortfolioInputs | None = None):
    from ..agents.roadmap import build_roadmap
    return ok(build_roadmap(scenario(inputs)["data"]))


@router.post("/optimize")
def scenario(inputs: PortfolioInputs | None = None):
    with session() as db:
        try:
            return ok(optimize(db, inputs or PortfolioInputs()))
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from exc


@router.get("/advisor/{part_id}")
def buyer_advice(part_id: str):
    return _assessment(part_id, None)


@router.post("/advisor/{part_id}")
def review_scenario(part_id: str, inputs: PortfolioInputs | None = None):
    return _assessment(part_id, inputs or PortfolioInputs())


def _assessment(part_id, inputs):
    from ..agents.advisor import assess
    from ..agents.watch_plan import current
    from ..core.models import SupplierPartMap

    with session() as db:
        if not db.exec(select(SupplierPartMap).where(SupplierPartMap.component_id == part_id)).first():
            raise HTTPException(404, "Part has no supplier mapping.")
        try:
            watch = current(db, part_id) if inputs is None else None
            if watch and watch["status"] == "active":
                inputs = PortfolioInputs.model_validate(watch["inputs"])
            return ok(assess(db, part_id, inputs or PortfolioInputs(), watch))
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from exc


@router.get("/releases/{part_id}")
def list_releases(part_id: str):
    with session() as db:
        return ok(releases.history(db, part_id))


@router.post("/releases")
def register_release(req: releases.RevisionEvidence):
    from .. import system
    from ..core import events
    from ..core.config import offline_request

    if offline_request.get():
        raise HTTPException(409, "Use a separate offline workspace to simulate release evidence.")
    with system._lock:
        with session() as db:
            db.connection().exec_driver_sql("BEGIN IMMEDIATE")
            try:
                result = releases.record(db, req)
            except ValueError as exc:
                raise HTTPException(422, str(exc)) from exc
        system.emit(events.STRATEGY_REFRESH_REQUESTED, {}, source="quality_review")
    return ok(result)
