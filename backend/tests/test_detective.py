"""Attribution keeps posting anomalies and buyer handoffs out of supplier fault counts."""
from datetime import date

from fastapi.testclient import TestClient
from sqlmodel import select

from backend import system
from backend.agents.detective import DataDetectiveAgent
from backend.app.main import app
from backend.core import events, trace
from backend.core.coordinator import Coordinator
from backend.core.models import (
    DiscrepancyRootCause as Cause, GoodsReceipt, GuardrailScore, Issue, OrderConfirmation,
    PurchaseOrder, Shipment, ShipmentMaterial, ShipmentPO,
)
from backend.core.store import add_all, all_rows, session


def _bus():
    bus = Coordinator()
    DataDetectiveAgent(bus)
    batches = []
    bus.subscribe(events.ROOT_CAUSE_ATTRIBUTED, "consumer", lambda e: batches.append(e.payload["supplier_ids"]))
    trace.new_run_id()
    return bus, batches


def _refresh(bus):
    bus.emit(events.TRUTH_UPDATED)
    bus.run_until_idle()
    assert not [e for e in trace.recent(agent="detective") if e.action == "error"]
    return all_rows(Cause)


def _line(n=1):
    return dict(po_number="00120", po_line=n, supplier_id="V", material_id="X")


def test_closed_shortfall_rechecks_split_receipts_and_removes_stale_fault():
    bus, batches = _bus()
    add_all([
        PurchaseOrder(**_line(), source="po.csv", quantity=1000, status="delivered"),
        OrderConfirmation(**_line(), source="oa.pdf", quantity=1000),
        GoodsReceipt(**_line(), source="gr.csv", gr_number="1", qty_ordered=1000, qty_received=800,
                     remark="short delivery"),
    ])
    row, = _refresh(bus)
    assert row.root_cause == "supplier_fault" and row.impacts_profile
    assert {e["path"] for e in row.evidence} == {"po.csv", "oa.pdf", "gr.csv"}
    _refresh(bus)
    assert batches == [["V"]]
    add_all([GoodsReceipt(**_line(), source="gr.csv", gr_number="2", qty_ordered=1000, qty_received=200)])
    assert not _refresh(bus)
    assert batches == [["V"], ["V"]]


def test_pdf_handoff_stale_po_and_ambiguous_revision():
    bus, _ = _bus()
    due = date(2026, 12, 12)
    add_all([
        PurchaseOrder(**_line(), source="po.csv", quantity=1000),
        OrderConfirmation(**_line(), source="oa.pdf", delivery_date=due, quantity=1000),
        PurchaseOrder(**_line(2), source="po.csv", quantity=1000, status="delivered"),
        OrderConfirmation(**_line(2), source="oa.pdf", quantity=800),
        GoodsReceipt(**_line(2), source="gr.csv", gr_number="2", qty_received=800),
        PurchaseOrder(**_line(3), source="po.csv", quantity=1000),
        OrderConfirmation(**_line(3), source="oa-a.pdf", quantity=800),
        OrderConfirmation(**_line(3), source="oa-b.pdf", quantity=1000),
        OrderConfirmation(**{**_line(), "supplier_id": "other"}, source="wrong.pdf", quantity=800),
    ])
    rows = _refresh(bus)
    assert len(rows) == 4 and not any(r.impacts_profile for r in rows)
    assert {(r.supplier_id, r.po_line, r.root_cause) for r in rows} == {
        ("V", 1, "handoff_unentered_pdf"), ("V", 2, "acme_stale_po"),
        ("V", 3, "unknown"), ("other", 1, "unknown"),
    }


def test_corrected_receipt_and_tracker_clear_previous_discrepancies():
    bus, _ = _bus()
    add_all([
        PurchaseOrder(**_line(), source="po.csv", quantity=100, status="delivered"),
        OrderConfirmation(**_line(), source="oa.pdf", quantity=100),
        GoodsReceipt(**_line(), source="receiving.csv", gr_number="gr", qty_ordered=100,
                     qty_received=80, remark="short delivery"),
        PurchaseOrder(**{**_line(), "po_number": "B"}, source="po.csv", quantity=100,
                      promised_date=date(2026, 12, 12), status="open"),
        Shipment(shipment_id="S", supplier_id="V", carrier_id="F", status="delayed",
                 eta=date(2026, 12, 15), source="tracker.csv"),
        ShipmentPO(shipment_id="S", po_number="B"),
    ])
    assert {r.root_cause for r in _refresh(bus)} == {"carrier_delay", "supplier_fault"}
    add_all([
        GoodsReceipt(**_line(), source="receiving.csv", gr_number="gr", qty_ordered=100, qty_received=100),
        Shipment(shipment_id="S", supplier_id="V", carrier_id="F", status="on_time",
                 eta=date(2026, 12, 12), source="tracker.csv"),
    ])
    assert _refresh(bus) == []


def test_linked_delayed_carrier_and_posting_anomaly_are_neutral():
    bus, _ = _bus()
    add_all([
        PurchaseOrder(**_line(), source="po.csv", quantity=1000, promised_date=date(2026, 12, 5)),
        Shipment(shipment_id="S", supplier_id="V", carrier_id="F", status="delayed",
                 eta=date(2026, 12, 12), source="tracker.csv"),
        ShipmentPO(shipment_id="S", po_number="00120"),
        ShipmentMaterial(shipment_id="S", material_id="X"),
        GoodsReceipt(**_line(), source="gr.csv", gr_number="1", qty_received=10000, qty_ordered=1000),
    ])
    rows = _refresh(bus)
    assert {(r.discrepancy, r.root_cause) for r in rows} == {
        ("shipment_late", "carrier_delay"), ("quantity_jump", "unknown")}
    assert not any(r.impacts_profile for r in rows)


def test_late_issue_is_projected_once_and_resolution_clears_it():
    bus, batches = _bus()
    issue, = add_all([Issue(fingerprint="hold", type="quality_hold", supplier_id="V", summary="Inspect.")])
    for _ in range(2):
        bus.emit(events.ISSUE_RAISED, {"issue_id": issue.id})
    bus.run_until_idle()
    assert batches == [["V"]]
    assert all_rows(Cause)[0].root_cause == "unknown"
    score, = all_rows(GuardrailScore)
    assert score.name == "quote_grounding" and score.value == 0
    with session() as db:
        db.get(Issue, issue.id).status = "resolved"
        db.commit()
    assert not _refresh(bus)


def test_acme_line_level_audit_and_api():
    report = system.run_full()
    assert not report["failures"]
    client = TestClient(app)
    url = "/api/detective/root-causes"
    response = client.get(url).json()
    assert response["mocked"] and response["ok"]
    rows = response["data"]
    assert rows and all(r["impacts_profile"] == (r["root_cause"] == "supplier_fault") for r in rows)
    assert client.get(url + "/SUP-0010").json()["data"] == [r for r in rows if r["supplier_id"] == "SUP-0010"]
    jump, = [r for r in rows if r["discrepancy"] == "quantity_jump" and r["po_number"] == "4500318976"]
    assert "10x" in jump["reason"] and jump["issue_id"] and not jump["impacts_profile"]
    assert any("5000413588" in e["locator"] for e in jump["evidence"])
    slip, = [r for r in rows if r["po_number"] == "4500318980" and r["po_line"] == 1
             and r["discrepancy"] == "po_confirmation_mismatch"]
    assert slip["issue_id"] and "2027-02-01" in slip["reason"] and not slip["impacts_profile"]
    assert any(r["discrepancy"] == "quality_hold_failed_aql" and not r["impacts_profile"] for r in rows)
    assert any(r["discrepancy"] == "tracker_mismatch" and not r["impacts_profile"] for r in rows)
    with session() as db:
        scores = db.exec(select(GuardrailScore).where(GuardrailScore.comment.startswith("Detective:"))).all()
        assert len(scores) == 1 and scores[0].trace_id == report["run_id"]
