"""One bounded local run at a time. Previews never contact providers or record traces."""

import json
import os
import threading

from .case import economics
from .planning import plan
from .signals import feeds
from .telemetry import Run, recent

running = threading.Lock()


def encode(data):
    return json.dumps(data, ensure_ascii=False, allow_nan=False, separators=(",", ":")).encode()


def evaluate(request, read_state, read_events, preview=False):
    if not isinstance(request, dict) or not request.keys() <= {"part", "root", "head", "model", "refresh"}:
        raise ValueError("Invalid request")
    state = json.loads(read_state())
    events = json.loads(read_events())
    mid = request.get("part")
    head = events[-1]["hash"] if events else None
    if not any(p["mid"] == mid for s in state["suppliers"] for p in s["parts"]):
        raise ValueError("Missing component")
    if not preview and (request.get("root") != state["root"] or request.get("head") != head):
        raise ValueError("Refresh the work queue")
    if not all(type(request.get(k, False)) is bool for k in ("model", "refresh")):
        raise ValueError("Invalid options")
    mock = os.getenv("MOCK_MODE", "").lower() == "true"
    execute = not (mock or preview)
    if execute and not running.acquire(blocking=False):
        raise BlockingIOError()
    try:
        sources = feeds(refresh=execute and request.get("refresh", False)) if not mock else []
        report = plan(
            state,
            mid,
            events,
            sources,
            use_model=execute and request.get("model", False),
            trace=Run(preview=not execute),
        )
        if execute:
            latest = json.loads(read_events())
            if (latest[-1]["hash"] if latest else None) != head or json.loads(read_state())[
                "root"
            ] != state["root"]:
                raise ValueError("Refresh the work queue")
        alerts = []
        if any(f["state"] == "checked" and f.get("ports") for f in sources):
            for m in sorted({p["mid"] for s in state["suppliers"] for p in s["parts"]}):
                item = report if m == mid else plan(state, m, events, sources, trace=Run(preview=True))
                if item["watch"]:
                    alerts.append(dict(part=m, **item["watch"][0]))
        return encode(
            dict(report, alerts=alerts, runs=[] if mock else recent(), mock=mock, business=economics({}))
        )
    finally:
        if execute:
            running.release()
