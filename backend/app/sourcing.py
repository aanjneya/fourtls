from fastapi import APIRouter
from sqlmodel import select

from ..core.models import TransitionPath
from ..core.store import session
from .main import ok

router = APIRouter(prefix="/api/sourcing")


@router.get("/paths")
@router.get("/paths/{part_id}")
def paths(part_id: str | None = None):
    stmt = select(TransitionPath).order_by(TransitionPath.part_id, TransitionPath.path)
    if part_id is not None:
        stmt = stmt.where(TransitionPath.part_id == part_id)
    with session() as db:
        return ok([row.model_dump(mode="json") for row in db.exec(stmt)])
