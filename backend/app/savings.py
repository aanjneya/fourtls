"""Trusted buyer workspace only. Writes never mutate orders, receipts or bids."""
from fastapi import APIRouter, HTTPException

from ..agents import savings
from ..core.config import offline_request
from ..core.store import session
from . import ok

router = APIRouter(prefix="/api/sourcing")


@router.get("/receipts/{part_id}")
def list_receipts(part_id: str):
    with session() as db:
        return ok(savings.receipt_matches(db, part_id))


@router.get("/savings")
def list_savings():
    with session() as db:
        return ok(savings.reports(db))


@router.post("/savings")
def record_savings(req: savings.SavingsInput):
    if offline_request.get():
        raise HTTPException(409, "Use a separate offline workspace to simulate savings.")
    with session() as db:
        db.connection().exec_driver_sql("BEGIN IMMEDIATE")
        try:
            return ok(savings.record(db, req))
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from exc
