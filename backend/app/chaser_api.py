"""Targeted, reviewable outreach to a supplier's stored contact."""
from fastapi import APIRouter, HTTPException

from ..agents.chaser_autonomy import ChaserAutonomyService, OutreachError, OutreachRequest, ReviewDraft
from ..core import observability, trace
from .main import _chaser, ok

router = APIRouter(prefix="/api/chaser")


@router.post("/outreach")
def outreach(req: OutreachRequest):
    try:
        with observability.start_run_trace(trace.new_run_id(), "chaser.outreach"):
            return ok(ChaserAutonomyService(_chaser()).outreach(req))
    except OutreachError as exc:
        raise HTTPException(exc.status, str(exc)) from exc


@router.post("/drafts/{outbox_id}/review")
def review(outbox_id: int, req: ReviewDraft):
    try:
        with observability.start_run_trace(trace.new_run_id(), "chaser.review"):
            return ok(ChaserAutonomyService(_chaser()).review(outbox_id, req))
    except OutreachError as exc:
        raise HTTPException(exc.status, str(exc)) from exc
