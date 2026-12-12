"""FastAPI router for Walter's live autonomous New Order workflow."""
from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field

from ..agents import order_agent
from ..core.mail import MailError
from ..core.config import offline_request
from ..core.store import init_db
from . import ok

def require_live_writes(request: Request):
    if request.method == "POST" and offline_request.get():
        raise HTTPException(409, "New Order actions are disabled in offline preview.")


router = APIRouter(prefix="/api/orders", dependencies=[Depends(require_live_writes)])


class CreateOrderBody(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    prompt: str = Field(min_length=3, max_length=2000)
    custom_email: Optional[str] = Field(default=None, max_length=240)
    sync: bool = False


class PushOrderBody(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    instruction: str = Field(min_length=2, max_length=1500)


class ApproveOrderBody(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    buyer: str = Field(min_length=1, max_length=120)


@router.get("/status")
def order_live_status():
    init_db()
    return ok(order_agent.live_status())


@router.post("/poll")
def poll_inbox():
    init_db()
    try:
        return ok(order_agent.poll_order_replies())
    except MailError as exc:
        raise HTTPException(502, f"Mailbox error: {exc}") from exc


@router.post("/benchmark-nudge")
def benchmark_nudge(cadence_days: int = 60, dry_run: bool = False):
    init_db()
    try:
        return ok(order_agent.send_benchmark_nudges(cadence_days=cadence_days, dry_run=dry_run))
    except order_agent.LiveConfigError as exc:
        raise HTTPException(503, str(exc)) from exc
    except MailError as exc:
        raise HTTPException(502, f"Mailbox error: {exc}") from exc


@router.get("")
def get_orders():
    init_db()
    return ok(order_agent.list_orders())


@router.post("")
def create_order(body: CreateOrderBody):
    init_db()
    try:
        return ok(order_agent.create_order(body.prompt, custom_email=body.custom_email, sync=body.sync))
    except order_agent.LiveConfigError as exc:
        raise HTTPException(503, str(exc)) from exc
    except order_agent.UnmatchedCatalogError as exc:
        raise HTTPException(422, str(exc)) from exc
    except MailError as exc:
        raise HTTPException(502, f"Failed to send RFQ email: {exc}") from exc
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc


@router.get("/{order_id}")
def get_order(order_id: str):
    init_db()
    try:
        return ok(order_agent.get_order(order_id))
    except KeyError as exc:
        raise HTTPException(404, str(exc)) from exc


@router.post("/{order_id}/proceed")
def proceed_order(order_id: str):
    init_db()
    try:
        return ok(order_agent.proceed_order(order_id))
    except order_agent.LiveConfigError as exc:
        raise HTTPException(503, str(exc)) from exc
    except KeyError as exc:
        raise HTTPException(404, str(exc)) from exc
    except MailError as exc:
        raise HTTPException(502, f"Failed to send counter-offer email: {exc}") from exc
    except ValueError as exc:
        raise HTTPException(409, str(exc)) from exc


@router.post("/{order_id}/push")
def push_order(order_id: str, body: PushOrderBody):
    init_db()
    try:
        return ok(order_agent.push_negotiation(order_id, body.instruction))
    except order_agent.LiveConfigError as exc:
        raise HTTPException(503, str(exc)) from exc
    except KeyError as exc:
        raise HTTPException(404, str(exc)) from exc
    except MailError as exc:
        raise HTTPException(502, f"Failed to send follow-up email: {exc}") from exc
    except ValueError as exc:
        raise HTTPException(409, str(exc)) from exc


@router.post("/{order_id}/approve")
def approve_order(order_id: str, body: ApproveOrderBody):
    init_db()
    try:
        return ok(order_agent.approve_order(order_id, body.buyer))
    except order_agent.LiveConfigError as exc:
        raise HTTPException(503, str(exc)) from exc
    except KeyError as exc:
        raise HTTPException(404, str(exc)) from exc
    except MailError as exc:
        raise HTTPException(502, f"Failed to send PO confirmation email: {exc}") from exc
    except ValueError as exc:
        raise HTTPException(409, str(exc)) from exc


@router.post("/{order_id}/cancel")
def cancel_order(order_id: str):
    init_db()
    try:
        return ok(order_agent.cancel_order(order_id))
    except KeyError as exc:
        raise HTTPException(404, str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(409, str(exc)) from exc


@router.post("/{order_id}/read")
def read_order(order_id: str):
    init_db()
    try:
        return ok(order_agent.mark_read(order_id))
    except KeyError as exc:
        raise HTTPException(404, str(exc)) from exc
