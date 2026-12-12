"""Read-only discrepancy evidence for procurement reviewers."""
from fastapi import APIRouter
from sqlmodel import select

from ..core.models import DiscrepancyRootCause
from ..core.store import session
from ..core.config import get_settings

router = APIRouter(prefix="/api/detective")


@router.get("/root-causes")
@router.get("/root-causes/{supplier_id}")
def root_causes(supplier_id: str | None = None):
    model = DiscrepancyRootCause
    stmt = select(model).order_by(model.issue_id.is_(None), model.issue_id, model.key)
    if supplier_id is not None:
        stmt = stmt.where(model.supplier_id == supplier_id)
    with session() as db:
        data = [row.model_dump(exclude={"key"}) for row in db.exec(stmt)]
    return {"ok": True, "data": data, "mocked": get_settings().mock_mode}
