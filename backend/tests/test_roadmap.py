from datetime import date
import json

from fastapi.testclient import TestClient

from backend import system
from backend.app.main import app
from backend.core import bids, models as m
from backend.core.config import REPO_ROOT
from backend.core.store import add_all


def _run(inputs):
    with TestClient(app) as client:
        response = client.post("/api/sourcing/roadmap", json=inputs)
        assert response.status_code == 200
        return response.json()["data"]


def test_acme_roadmap_honors_buyer_scope_and_expiry(monkeypatch):
    monkeypatch.setattr(bids, "today", lambda: date(2026, 12, 12))
    assert system.run_full(REPO_ROOT / "challenge/acme-data")["status"] == "completed"
    inputs = json.loads((REPO_ROOT / "backend/examples/impeller.json").read_text())
    roadmap = _run(inputs)
    request, = roadmap["requests"]
    assert request["part_id"] == "CMP-ECP-003" and request["review_by"] == "2027-01-31"
    assert request["first_tier"]["negotiation_target"]["quantity"] == 700800
    assert request["first_tier"]["negotiation_target"]["if_current_rate_held"] == 206736
    assert request["first_tier"]["lead_days_saved"] == 2.8
    assert request["first_tier"]["blockers"] and request["first_tier"]["evidence"]
    assert roadmap["alternatives"]
    for path in roadmap["alternatives"]:
        assert path["status"] == "investigate" and path["blockers"]
        assert [c["months"] for c in path["checkpoints"]] == [3, 6, 12]
        assert all(c["projected_net_eur"] is None and c["projected_margin_delta_pp"] is None
                   for c in path["checkpoints"])
        assert min(path["changes"][0]["allocation"].values()) >= 350400
    monkeypatch.setattr(bids, "today", lambda: date(2028, 1, 1))
    stale = _run(inputs)
    assert stale["alternatives"] == []
    expired, = stale["requests"]
    assert not expired["first_tier"] and not expired["inquiry"]
    assert "expired" in expired["action"]


def test_priced_roadmap_uses_cutover_before_accrual_and_defers_one_offs(monkeypatch):
    monkeypatch.setattr(bids, "today", lambda: date(2027, 8, 31))
    add_all([m.Supplier(supplier_id=s, qualification_status="qualified", country=country)
             for s, country in [("A", "DE"), ("B", "PL")]] + [
        m.SupplierPartMap(supplier_id=s, component_id="X", share=share, unit_price=price,
                          currency="EUR", lead_time_days=days, primary=bool(share))
        for s, share, price, days in [("A", 1, 10, 21), ("B", 0, 8, 14)]])
    offer = dict(case_id="round", supplier_id="B", part_id="X", quantity=52000, unit_price=8,
                 currency="EUR", capacity=52000, lead_days=13, specification="rev B",
                 evidence="written quote", valid_until="2027-10-25")
    monkeypatch.setattr(bids, "current_bids", lambda db: [offer])
    inputs = dict(annual_revenue_eur=1000000, parts={"X": dict(
        annual_units=52000, specification="rev B",
        current_landed={"A": dict(unit_price=10, currency="EUR", source="Freight audit")},
        avoided_charges=dict(eur=1000, source="penalty letter"))})
    path = _run(inputs)["alternatives"][0]
    assert path["status"] == "buyer_review" and path["rank"] == 1
    assert {"cheapest", "fastest"} <= set(path["objectives"])
    q1, half, year = path["checkpoints"]
    assert path["review_by"] == "2027-10-25"
    assert half["review_on"] == "2028-02-29"
    assert q1["projected_net_eur"] == -15440
    assert q1["weighted_lead_days_saved"] is None and q1["projected_supplier_count"] is None
    assert half["projected_net_eur"] == 20000 - 15440
    assert half["weighted_lead_days_saved"] == 8
    assert half["projected_margin_delta_pp"] is None
    assert year["projected_net_eur"] == 72000 + 1000 - 15440
    assert year["projected_margin_delta_pp"] == 5.756
    assert year["projected_buyer_hours_saved"] == -64


def test_empty_roadmap_does_not_invent_transitions():
    data = _run({})
    assert data["alternatives"] == [] and data["requests"] == []
    assert "Load supplier mappings" in data["guidance"][0]
