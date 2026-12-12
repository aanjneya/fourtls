from fastapi import APIRouter, HTTPException

from ..agents.discovery import DiscoveryQuery, discover
from . import ok

router = APIRouter(prefix="/api/sourcing")


@router.get("/scout/{part_id}")
def backup_scout(part_id: str):
    from ..agents.backup_scout import status

    return ok(status(part_id))


@router.post("/discover")
def supplier_discovery(query: DiscoveryQuery):
    try:
        return ok(discover(query))
    except LookupError as exc:
        raise HTTPException(404, str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
