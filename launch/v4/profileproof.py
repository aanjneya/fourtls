"""Reproduce the V4 supplier profile evidence in a private, offline workspace."""

import argparse
import json
import os
import sqlite3
import tempfile
from contextlib import closing
from datetime import datetime
from pathlib import Path
from statistics import median

TARGET = Path(__file__).with_name("profile.json")
PORTAL = Path("backend/data/portal-check/acme.db")


def pilot(db):
    """Read published profile metrics and verify the source of each timing comparison."""
    db.row_factory = sqlite3.Row
    rows = {r["supplier_id"]: r for r in db.execute("SELECT * FROM supplier_profiles")}
    supplier = rows["SUP-0019"]
    metrics = json.loads(supplier["metrics"])
    peers = [
        r["avg_slip_days"]
        for key, r in rows.items()
        if key != supplier["supplier_id"] and r["avg_slip_days"] is not None
    ]
    assert (
        metrics["benchmark_metric"] == "avg_slip_days"
        and metrics["benchmark_scope"] == "global"
    )
    assert metrics["benchmark_n"] == len(peers) == 5
    assert metrics["benchmark_median"] == median(peers) == 0.39
    assert supplier["benchmark"] == "slower" and supplier["avg_slip_days"] == 0.51
    timed = metrics["timed_lines"]
    on_time = round(timed * supplier["on_time_pct"] / 100)
    assert (
        timed == 108
        and on_time == 85
        and round(100 * on_time / timed, 2) == supplier["on_time_pct"]
    )
    assert metrics["outcome_count"] == 0
    replies = {}
    for key, name in (("SUP-0019", "Dongguan"), ("SUP-0029", "Guangzhou")):
        first = db.execute(
            """
            SELECT o.sent_at, i.received_at, i.body FROM inbox i
            JOIN outbox o ON i.outbox_id = o.id AND o.supplier_id = i.supplier_id
            WHERE i.supplier_id = ? AND i.received_at >= o.sent_at
            ORDER BY i.received_at LIMIT 1
        """,
            (key,),
        ).fetchone()
        seconds = (
            datetime.fromisoformat(first["received_at"])
            - datetime.fromisoformat(first["sent_at"])
        ).total_seconds()
        assert rows[key]["reply_hours"] == round(seconds / 3600, 2)
        assert json.loads(rows[key]["metrics"])["threads"] == 1
        replies[name] = round(seconds)
        if key == "SUP-0019":
            assert "by 18 December" in first["body"] and "rev. C" in first["body"]
    assert replies == {"Dongguan": 168, "Guangzhou": 227}
    return {
        "supplier": "Dongguan",
        "scope": "All parts",
        "timedLines": timed,
        "onTime": on_time,
        "onTimePct": supplier["on_time_pct"],
        "averageDelayDays": supplier["avg_slip_days"],
        "peerMedianDays": median(peers),
        "peerCount": len(peers),
        "benchmark": supplier["benchmark"],
        "firstReplySeconds": replies,
        "threadsPerSupplier": 1,
        "pricingReplyDue": "2026-12-18",
        "reviewedNegotiations": metrics["outcome_count"],
    }


def simulate():
    """Reconcile a short receipt, then correct the record, using two real agents."""
    from backend.agents.detective import DataDetectiveAgent
    from backend.agents.profiler import ProfilerAgent
    from backend.core import events, store, trace
    from backend.core.coordinator import Coordinator
    from backend.core.models import (
        DiscrepancyRootCause,
        GoodsReceipt,
        OrderConfirmation,
        PurchaseOrder,
        SupplierProfile,
    )

    store.init_db()
    bus = Coordinator()
    DataDetectiveAgent(bus)
    ProfilerAgent(bus)
    item = {"po_number": "00120", "po_line": 1, "supplier_id": "V", "material_id": "X"}
    states = []

    def step(status, *rows):
        store.add_all(rows)
        bus.emit(events.TRUTH_UPDATED)
        bus.run_until_idle()
        assert not [r for r in trace.recent() if r.action == "error"]
        (profile,) = store.all_rows(SupplierProfile)
        causes = store.all_rows(DiscrepancyRootCause)
        if causes:
            (cause,) = causes
            assert {e["path"] for e in cause.evidence} == {"po.csv", "oa.pdf", "gr.csv"}
            assert any("split quantities" in s for s in profile.metrics["playbook"])
        posted = profile.metrics["materials"]["X"]["posted_units"]
        states.append(
            {
                "status": status,
                "posted": posted,
                "missing": 1000 - posted,
                "attribution": causes[0].root_cause if causes else "cleared",
                "supplierFaults": profile.fault_count,
            }
        )

    step(
        "open",
        PurchaseOrder(**item, source="po.csv", quantity=1000, status="open"),
        OrderConfirmation(**item, source="oa.pdf", quantity=1000),
        GoodsReceipt(
            **item, source="gr.csv", gr_number="1", qty_ordered=1000, qty_received=800
        ),
    )
    step(
        "closed_short",
        PurchaseOrder(**item, source="po.csv", quantity=1000, status="delivered"),
        GoodsReceipt(
            **item,
            source="gr.csv",
            gr_number="1",
            qty_ordered=1000,
            qty_received=800,
            remark="short delivery",
        ),
    )
    step(
        "reconciled",
        GoodsReceipt(
            **item, source="gr.csv", gr_number="2", qty_ordered=1000, qty_received=200
        ),
    )
    assert [r["missing"] for r in states] == [200, 200, 0]
    assert [r["supplierFaults"] for r in states] == [0, 1, 0]
    store.dispose_engine()
    return {"ordered": 1000, "confirmed": 1000, "steps": states}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--write", action="store_true", help="Refresh with the private portal snapshot"
    )
    parser.add_argument("--portal", type=Path, default=PORTAL)
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as work:
        os.environ.update(
            DB_PATH=str(Path(work) / "sample.db"),
            REPLAY_DB_PATH="",
            MOCK_MODE="true",
            CHASER_SEND="false",
            LANGFUSE_ENABLED="false",
        )
        result = {"scenario": simulate()}
    if args.portal.is_file() or args.write:
        with closing(
            sqlite3.connect(args.portal.resolve().as_uri() + "?mode=ro", uri=True)
        ) as connection:
            result["pilot"] = pilot(connection)
    else:
        print(
            "Private portal snapshot unavailable, checking only the discrepancy scenario."
        )
    if args.write:
        TARGET.write_text(json.dumps(result, indent=2) + "\n")
    expected = json.loads(TARGET.read_text())
    for name, value in result.items():
        assert value == expected[name], f"V4 {name} has changed"
        print(f"Verified V4 {name}.")
