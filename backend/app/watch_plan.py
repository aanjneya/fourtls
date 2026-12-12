"""Save a sourcing scenario or retire it without contacting suppliers."""
from fastapi import APIRouter, HTTPException

from .. import system
from ..agents.watch_plan import SourcingWatchRequest, WatchConflict, current, save
from ..core import events
from ..core.config import offline_request
from ..core.store import session
from . import ok

router = APIRouter(prefix="/api/sourcing/watch")


@router.get("/{part_id}")
def get_watch(part_id: str):
    with session() as db:
        return ok(current(db, part_id))


@router.post("/{part_id}")
def save_watch(part_id: str, request: SourcingWatchRequest):
    if offline_request.get():
        raise HTTPException(409, "Save simulated assumptions only in a dedicated offline workspace.")
    with system._lock:
        with session() as db:
            db.connection().exec_driver_sql("BEGIN IMMEDIATE")
            try:
                result = save(db, part_id, request)
            except WatchConflict as exc:
                raise HTTPException(409, str(exc)) from exc
            except ValueError as exc:
                raise HTTPException(422, str(exc)) from exc
        system.emit(events.STRATEGY_REFRESH_REQUESTED, {"part_id": part_id, "watch_id": result["id"]},
                    source="sourcing_watch")
    return ok(result)
