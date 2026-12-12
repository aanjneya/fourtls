from fastapi import APIRouter, HTTPException

from ..agents.negotiation_prep import prepare_brief
from ..agents.headroom import HeadroomScenario, headroom
from ..core.store import session
from .. import system
from . import ok

router = APIRouter(prefix="/api/negotiation")


@router.get("/headroom")
def buyer_windows():
    with system._lock, session() as db:
        return ok(headroom(db))


@router.post("/headroom")
def buyer_scenario(scenario: HeadroomScenario):
    with system._lock, session() as db:
        windows = headroom(db, scenario)
    if not windows:
        raise HTTPException(404, "Unknown part or supplier mapping")
    return ok(windows[0])


@router.get("/brief/{supplier_id}")
def brief(supplier_id: str):
    with system._lock:
        result = prepare_brief(supplier_id)
    if not result:
        raise HTTPException(404, "Unknown supplier")
    return ok(result)
