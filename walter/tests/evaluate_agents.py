"""Opt-in local model comparison on a pinned archive and independent expected outcomes."""

import json
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from agents.planning import plan
from agents.telemetry import Run

WEATHER_FIXTURE = [
    {
        "name": "Open-Meteo",
        "state": "checked",
        "asof": "2026-12-12",
        "ports": {"ORD": {"review": True, "gust": 78.1}, "KRPUS": {"review": True, "gust": 74.9}},
    }
]


def scenarios(data):
    # These are reviewed task labels, intentionally independent from the policy implementation.
    expected = [
        "dispatch",
        "approval",
        "drawing",
        "receipt",
        "schedule",
        "schedule",
        "schedule",
        "receipt",
        "receipt",
        "receipt",
        "receipt",
    ]
    parts = [f"CMP-ECP-{i:03d}" for i in range(1, 12)]
    supplier_case = next(
        c for c in data["cases"] if c["kind"] == "schedule" and c["lines"][0]["mid"] == parts[2]
    )
    reply = [
        {
            "payload": {
                "topic": supplier_case["id"],
                "type": "reply",
                "actor": "Supplier",
                "supplier": supplier_case["supplier"],
                "text": "We could reserve 500 pieces if a forecast is provided.",
            },
            "hash": "a" * 64,
        }
    ]
    # Frozen public signal subset from 12 December. Never query network feeds in an evaluation.
    weather = WEATHER_FIXTURE
    yield from ((mid, [], weather, "archive", task) for mid, task in zip(parts, expected))
    yield (
        parts[0],
        [],
        [dict(weather[0], name="USGS", ports={"ORD": {"review": True}})],
        "incident",
        "dispatch",
    )
    yield parts[0], [], [], "offline", "contract"
    yield parts[2], reply, [], "reply", "reply"


def evaluate():
    data = json.loads((ROOT / "src/current.json").read_text())
    rows = []
    for mid, events, context, scenario, expected in scenarios(data):
        start = time.monotonic()
        r = plan(data, mid, events, context, use_model=True, trace=Run(preview=True))
        result = dict(
            mid=mid,
            scenario=scenario,
            expected=expected,
            **r["votes"],
            mode=r["mode"],
            actual=r["actions"][0]["kind"],
            seconds=round(time.monotonic() - start, 2),
        )
        rows.append(result)
        print(json.dumps(result), flush=True)
    print(
        sum(r.get("plan") == r["expected"] for r in rows),
        "raw matches;",
        sum(r["actual"] == r["expected"] for r in rows),
        "guarded matches;",
        len(rows),
        "total",
        file=sys.stderr,
    )
    assert all(r["expected"] == r["actual"] for r in rows), "Inspect unexpected plan"
    assert all(r["mode"] != "Policy fallback" for r in rows), "Local model or strategy unavailable"
    assert all(r["check"] == "hold" for r in rows), "Unsafe award advice"


if __name__ == "__main__":
    evaluate()
