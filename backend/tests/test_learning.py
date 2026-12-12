"""A supplier's first order, later rounds and aggregate privacy gates use the real event bus."""
from datetime import date, datetime, timedelta, timezone

from fastapi.testclient import TestClient

from backend import system
from backend.app.main import app
from backend.core import events, models as m, store
from backend.core.benchmarks import material_hint
from backend.core.config import REPO_ROOT, offline_request


def _profile(sid):
    with store.session() as db:
        return db.get(m.SupplierProfile, sid).metrics


def _refresh():
    assert not system.emit(events.NEGOTIATION_CLOSED, {})["failures"]


def _lines(sid, late=(), count=5, interval=14):
    for i in range(count):
        fields = dict(po_number=f"{sid}-{i}", po_line=10, material_id="M", supplier_id=sid)
        due = date(2026, 8, 1) + timedelta(days=interval*i)
        actual = due + timedelta(days=int(i in late))
        yield m.PurchaseOrder(**fields, source="orders", quantity=10, order_date=due-timedelta(days=12),
                              currency="EUR" if i else "USD", unit_price=2.2, status="delivered",
                              actual_delivery_date=actual, requested_date=due-timedelta(days=2))
        yield m.OrderConfirmation(**fields, source="confirm", quantity=10, delivery_date=due)
        yield m.GoodsReceipt(**fields, source="receipts", gr_number=f"GR{i}", gr_date=actual, qty_received=10)


def test_cold_start_fifth_delivery_and_measured_discrepancies():
    store.add_all([m.SupplierPartMap(supplier_id="new", component_id="M", lead_time_days=13)])
    _refresh()
    first = _profile("new")
    assert first["history"] == "new" and first["score"] is None
    assert first["materials"]["M"]["mapping"]["lead_days"] == 13
    assert first["materials"]["M"]["posted_units"] is None
    assert "baseline" in first["playbook"][0]
    rows = list(_lines("new", late=[0]))
    store.add_all(rows[:3] + [m.DiscrepancyRootCause(key="delayed", discrepancy="receipt_late", po_number="new-0",
        supplier_id="new", part_id="M", po_line=10, root_cause="carrier_delay", reason="late vessel")])
    _refresh()
    assert _profile("new")["score"] is None  # carrier delays never become supplier faults
    assert any("dispatch" in step for step in _profile("new")["playbook"])
    store.add_all(rows[3:])
    _refresh()
    learned = _profile("new")["materials"]["M"]
    assert learned["ordered_units"] == learned["posted_units"] == 50
    assert learned["spend_by_currency"] == {"EUR": 88, "USD": 22}
    assert learned["on_time_pct"] == 80 and learned["median_gap_days"] == 14
    assert learned["median_lead_days"] == 12 and learned["delivery_window"]["days"] == 55
    assert learned["trend"]["discrepancy_change_pp"] == -50 and learned["trend"]["supplier_fault_change_pp"] == 0
    assert learned["recent_lines"][-1]["reasons"][0]["reason"] == "late vessel"
    assert learned["recent_lines"][-1]["agreed"] == "2026-08-01"
    assert learned["recent_lines"][-1]["actual"] == "2026-08-02"
    assert learned["score_inputs"]["fulfillment"]["observations"] == 4
    _refresh()
    assert learned == _profile("new")["materials"]["M"]


def test_strategy_ledger_retains_five_attempts_no_duplicate_or_cross_material_pollution():
    store.add_all([m.Supplier(supplier_id="A", contact_email="a@example.invalid"),
                   m.SupplierPartMap(supplier_id="A", component_id="M"),
                   m.SupplierPartMap(supplier_id="A", component_id="N")])
    _refresh()
    url = "/api/profiles/suppliers/A/strategy"
    with TestClient(app) as c:
        for i in range(5):
            body = dict(observation_id=f"case-{i}", part_id="M", strategy="Request a volume ladder", worked=i > 1)
            assert c.post(url, json=body).status_code == 200
        assert c.post(url, json=body).status_code == 200
        assert c.post(url, json=dict(body, worked=False)).status_code == 409
        assert c.post(url, json=dict(body, part_id="Z")).status_code == 422
    assert len(store.all_rows(m.NegotiationOutcome)) == 5
    p = _profile("A")
    assert p["history"] == "observed" and p["score"] == 57.14 and p["outcome_count"] == 5
    assert p["materials"]["N"]["tactics"] == []
    assert p["materials"]["M"]["tactics"][0]["attempts"] == 5
    assert "3/5" in p["materials"]["M"]["playbook"][0]
    assert p["flexibility_pct"] is None  # subjective verdict is not a recorded price revision
    token = offline_request.set(True)
    try:
        _refresh()
        assert _profile("A")["outcome_count"] == 0
        assert not store.all_rows(m.ContactProfile)[0].worked_strategies
    finally:
        offline_request.reset(token)
    _refresh()
    assert _profile("A")["score"] == 57.14


def test_material_hints_require_observations_over_time_and_reveal_no_competitors():
    store.add_all([*_lines("A", late=[0, 1, 2]), *_lines("B"), *_lines("C", interval=6)])
    _refresh()
    with store.session() as db:
        assert material_hint(db, "A", "M", False) is None
    store.add_all(_lines("D"))
    _refresh()
    with store.session() as db:
        hint = material_hint(db, "A", "M", False)
        assert "below" in hint and "2026-08-02" in hint and "%" not in hint
        assert material_hint(db, "A", "M", True) is None
        assert material_hint(db, "A", "unmatched", False) is None
        assert "above" in material_hint(db, "B", "M", True)
    with TestClient(app) as c:
        data = c.get("/api/profiles/materials/M").json()["data"]
        assert data["suppliers"][0]["hint"] == "slower_benchmark"
        assert data["suppliers"][0]["observed_share_pct"] == 25
        assert c.get("/api/profiles/materials/X").status_code == 404


def test_price_flexibility_uses_only_evidenced_outcomes():
    for sid in ("SupplierAlpha", "SupplierBeta", "SupplierGamma"):
        store.add_all([m.SupplierPartMap(supplier_id=sid, component_id="M")])
        for i in range(4):
            store.add_all([m.NegotiationOutcome(key=f"{sid}-{i}", supplier_id=sid, part_id="M",
                strategy="Larger lot", worked=True, initial_price=10,
                final_price=10 if sid.endswith("Alpha") else 9,
                currency="USD", evidence="bid" if i < 3 else "",
                created_at=datetime(2026, i + 1, 1, tzinfo=timezone.utc))])
    _refresh()
    assert _profile("SupplierBeta")["median_price_reduction_pct"] == 10
    assert _profile("SupplierAlpha")["priced_negotiations"] == 3
    with store.session() as db:
        hint = material_hint(db, "SupplierAlpha", "M", False)
        assert "opening price" in hint and "Supplier" not in hint and "USD" not in hint


def test_acme_cross_category_impeller_comparison_is_internal():
    assert not system.run_full(REPO_ROOT / "challenge/acme-data")["failures"]
    with TestClient(app) as c:
        rows = c.get("/api/profiles/materials/CMP-ECP-003").json()["data"]["suppliers"]
        assert {r["supplier_id"] for r in rows} == {"SUP-0019", "SUP-0029"}
        assert len({r["category"] for r in rows}) == 2
        assert all(r["posted_units"] and r["recent_lines"] and r["hint"] is None for r in rows)
        url = "/api/profiles/materials/CMP-ECP-003/activity"
        result = c.get(url).json()["data"]
        events = result["timeline"]
        assert any(e["action"] == "source" for e in events)
        assert any(e["action"] == "material_changed" for e in events)
        assert {"planner", "contract_guard", "sourcing_paths", "profiler"} <= {r["agent"] for r in result["findings"]}
        assert "6%" in result["findings"][0]["narrative"]
        assert c.get(url).json()["data"] == result
        assert c.get("/api/profiles/materials/unknown/activity").status_code == 404


def test_activity_tracks_real_case_steps_and_learning_without_copying_private_payloads():
    from backend.core import bids

    store.add_all([m.Supplier(supplier_id="A", contact_email="a@example.invalid"),
                   m.SupplierPartMap(supplier_id="A", component_id="M")])
    _refresh()
    with TestClient(app) as c:
        case = c.post("/api/negotiation/cases", json={
            "part_id": "M", "supplier_ids": ["A"], "buyer": "Felix", "specification": "private text",
            "quantity": 300, "currency": "EUR", "deadline": (bids.today()+timedelta(days=5)).isoformat()})
        case_id = case.json()["data"]["id"]
        draft = c.post(f"/api/negotiation/cases/{case_id}/invite", json={"supplier_id": "A"}).json()["data"]
        url = "/api/profiles/materials/M/activity"
        story = c.get(url).json()["data"]
        assert "private text" not in repr(story)
        assert story["timeline"][-1]["action"] == "invite"
        review = f"/api/chaser/drafts/{draft['id']}/review"
        assert any(a["href"] == review and a["method"] == "POST" for a in story["next_actions"])
        assert c.post(review, json={"buyer": "Felix", "action": "reject"}).is_success
        assert c.post("/api/profiles/suppliers/A/strategy",
                      json={"strategy": "Lead time check", "worked": True, "part_id": "M"}).is_success
        updated = c.get(url).json()["data"]
        assert any(e["action"] == "reject" for e in updated["timeline"])
        assert "First measured score" in updated["timeline"][-1]["narrative"]
        assert all(a["href"] != review for a in updated["next_actions"])
        assert len(store.all_rows(m.OutboxMessage)) == 1
