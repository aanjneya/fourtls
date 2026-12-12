"""Shared router helpers. Importing one feature must not initialize the entire API."""
from typing import Any

from .. import system
from ..core.config import get_settings


def ok(data: Any) -> dict:
    return {"ok": True, "data": data, "mocked": get_settings().mock_mode}


def _chaser():
    system.bus()
    return next(a for a in system._agents if a.name == "chaser")
