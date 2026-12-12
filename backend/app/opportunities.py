from fastapi import APIRouter

from ..agents.opportunities import latest
from . import ok

router = APIRouter(prefix="/api/sourcing")


@router.get("/opportunities")
def opportunities():
    return ok(latest())
