from fastapi import APIRouter, HTTPException

from ..agents.negotiation_prep import prepare_brief
from .. import system
from .main import ok

router = APIRouter(prefix="/api/negotiation")


@router.get("/brief/{supplier_id}")
def brief(supplier_id: str):
    with system._lock:
        result = prepare_brief(supplier_id)
    if not result:
        raise HTTPException(404, "Unknown supplier")
    return ok(result)
