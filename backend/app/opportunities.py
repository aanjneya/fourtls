from fastapi import APIRouter, HTTPException

from .. import system
from ..core import events
from ..core.config import offline_request

from ..agents.opportunities import latest
from . import ok

router = APIRouter(prefix="/api/sourcing")


@router.get("/opportunities")
def opportunities():
    return ok(latest())


@router.post("/opportunities/refresh")
def reassess():
    if offline_request.get():
        raise HTTPException(409, "Run a simulated refresh in a dedicated offline workspace.")
    with system._lock:
        system.emit(events.STRATEGY_REFRESH_REQUESTED, {}, source="buyer")
        return ok(latest())
