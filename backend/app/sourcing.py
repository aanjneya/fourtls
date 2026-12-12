from fastapi import APIRouter, HTTPException
from sqlmodel import select

from ..agents.portfolio import PortfolioInputs, optimize
from ..core.models import TransitionPath
from ..core.store import session
from . import ok

router = APIRouter(prefix="/api/sourcing")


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
