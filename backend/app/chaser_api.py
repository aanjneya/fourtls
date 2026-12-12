"""Targeted, reviewable outreach to a supplier's stored contact."""
from typing import Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict, Field

from .. import system
from ..agents.planner import DISPATCH_CHECK
from ..agents.chaser_autonomy import ChaserAutonomyService, OutreachError, OutreachRequest, ReviewDraft
from ..core import events, observability, trace
from ..core.config import get_settings
from . import _chaser, ok

router = APIRouter(prefix="/api/chaser")


class DispatchResolution(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    buyer: str = Field(min_length=1, max_length=120)
    outcome: Literal["confirmed_sent", "confirmed_unsent"]
    evidence: str = Field(min_length=10, max_length=500)


@router.post("/outreach")
def outreach(req: OutreachRequest):
    try:
        with system._lock, observability.start_run_trace(trace.new_run_id(), "chaser.outreach"):
            return ok(ChaserAutonomyService(_chaser()).outreach(req))
    except OutreachError as exc:
        raise HTTPException(exc.status, str(exc)) from exc


@router.post("/drafts/{outbox_id}/review")
def review(outbox_id: int, req: ReviewDraft):
    try:
        with system._lock, observability.start_run_trace(trace.new_run_id(), "chaser.review"):
            message = ChaserAutonomyService(_chaser()).review(outbox_id, req)
        # Planner's initial check runs while the free-form message is still a draft.
        if message.decision_id and message.status == "sent":
            system.emit(DISPATCH_CHECK, {"decision_id": message.decision_id}, source="chaser")
        system.emit(events.STRATEGY_REFRESH_REQUESTED, {}, source="draft_review")
        return ok(message)
    except OutreachError as exc:
        raise HTTPException(exc.status, str(exc)) from exc


@router.post("/drafts/{outbox_id}/resolve")
def resolve(outbox_id: int, req: DispatchResolution):
    if get_settings().mock_mode:
        raise HTTPException(409, "Check dispatch evidence in live mode")
    with system._lock, observability.start_run_trace(trace.new_run_id(), "chaser.resolve"):
        row = _chaser().resolve_dispatch(
            outbox_id, sent=req.outcome == "confirmed_sent", buyer=req.buyer, evidence=req.evidence
        )
        if row is None:
            raise HTTPException(409, "No unresolved live dispatch for this message")
        system.emit(events.STRATEGY_REFRESH_REQUESTED, {}, source="dispatch_resolution")
        return ok(row)
