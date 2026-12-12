"""Saved scenarios are separate from ad hoc advice and never execute supplier actions."""
from concurrent.futures import ThreadPoolExecutor
from datetime import date
import socket
from unittest.mock import Mock

from fastapi.testclient import TestClient
import pytest

from backend import system
from backend.agents.watch_plan import WatchRecord
from backend.app.main import app
from backend.core import bids, config, events, models as m, store
from .test_portfolio import _bid, _part

WATCH = "/api/sourcing/watch/X"
REPORT = "/api/sourcing/opportunities"
ADVICE = "/api/sourcing/advisor/X"


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setattr(socket.socket, "connect", Mock(side_effect=AssertionError("unexpected network")))
    monkeypatch.setattr(bids, "today", lambda: date(2026, 12, 12))
    store.add_all([m.Supplier(supplier_id=s, qualification_status="qualified", country=country)
                   for s, country in [("A", "DE"), ("B", "PL")]] + [
        m.SupplierPartMap(supplier_id=s, component_id=part, share=share, unit_price=price,
                          currency="EUR", lead_time_days=days, source="mapping")
        for part, s, share, price, days in [("X", "A", 1, 10, 21), ("X", "B", 0, 8, 14), ("Z", "B", 1, 9, 15)]
    ] + [m.Product(product_id="FG", weekly_plan_qty=1000),
         m.BomLine(parent_id="FG", child_id="X"), m.BomLine(parent_id="FG", child_id="Z")])
    return TestClient(app)


def _request(**updates):
    return dict(dict(owner="Eva", source="Finance review 12 December", valid_until="2026-12-30",
                     inputs=dict(parts={"X": _part()}, annual_revenue_eur=1000000,
                                 annual_admin_hours_per_supplier=260)), **updates)


def _opportunities(client):
    data = client.get(REPORT).json()["data"]
    assert data["state"] == "current", data
    return {i["reason"]: i for i in data["opportunities"] if "watch_id" in i}


def _verify_quote():
    store.add_all([m.SourcingRound(
        id="case-1", part_id="X", mock=True, status="closed", decision={"preferred_inbox_id": 7},
        timeline=[dict(action="received", supplier_id="B", inbox_id=7),
                  dict(action="verified", inbox_id=7, buyer="Eva", **_bid("X", valid_until="2026-12-21"))]
    )])
    assert not system.emit(events.OFFER_VERIFIED, {})["failures"]


def test_watch_updates_on_new_terms_then_invalidates_on_quote_and_plan_expiry(client, monkeypatch):
    assert client.get(WATCH).json()["data"] is None
    saved = client.post(WATCH, json=_request()).json()["data"]
    assert saved["status"] == "active" and saved["version"] == 1
    assert saved["inputs"]["change_parts"] == ["X"]
    assert client.get(WATCH).json()["data"] == saved
    assert client.get(ADVICE).json()["data"]["watch"] == saved
    assert client.post(ADVICE, json={}).json()["data"]["watch"] is None
    assert set(_opportunities(client)) == {"watch_blocked"}
    _verify_quote()
    changes = _opportunities(client)
    assert set(changes) == {"watch_cost", "watch_time", "watch_overhead"}
    for change in changes.values():
        assert change["allocation"] == {"A": 0, "B": 52000}
        assert change["watch_id"] == saved["id"] and change["owner"] == "Eva"
        assert change["due_on"] == "2026-12-21" and change["case_ids"] == ["case-1"]
        assert saved["source"] in change["evidence"] and "Freight audit" in change["evidence"]
        assert change["lead_days_saved"] == 8
        assert change["projected_net_12m_eur"] > 0 and change["projected_margin_delta_pp"] > 0
        assert change["projected_buyer_hours_saved_12m"] == 116 and change["suppliers_removed"] == ["A"]
        assert change["buyer_approval_required"] and not change["blockers"]
    previous = client.get(REPORT).json()["data"]["last_change"]
    assert client.post(REPORT + "/refresh").json()["data"]["last_change"] == previous
    monkeypatch.setattr(bids, "today", lambda: date(2026, 12, 22))
    client.post(REPORT + "/refresh")
    assert set(_opportunities(client)) == {"watch_blocked"}
    monkeypatch.setattr(bids, "today", lambda: date(2026, 12, 31))
    client.post(REPORT + "/refresh")
    assert set(_opportunities(client)) == {"watch_expired"}
    assert client.get(WATCH).json()["data"]["status"] == "expired"
    assert "annual_revenue_eur" not in client.get(ADVICE).json()["data"]["assumptions"]
    assert not store.all_rows(m.OutboxMessage) and not store.all_rows(m.PurchaseOrder)


def test_replace_requires_current_version_and_retirement_survives_restart(client):
    assert client.post(WATCH, json=_request(inputs=None)).status_code == 409
    client.post(WATCH, json=_request())
    assert client.post(WATCH, json=_request()).status_code == 409
    with ThreadPoolExecutor(max_workers=2) as pool:
        codes = list(pool.map(lambda name: client.post(WATCH, json=_request(version=1, owner=name)).status_code,
                              ["Ann", "Joe"]))
    assert sorted(codes) == [200, 409]
    assert client.post(WATCH, json=_request(version=1, inputs=None)).status_code == 409
    retired = client.post(WATCH, json=_request(version=2, inputs=None)).json()["data"]
    assert retired["status"] == "retired" and retired["version"] == 3 and retired["inputs"] is None
    assert not _opportunities(client)
    store.dispose_engine()
    assert client.get(WATCH).json()["data"] == retired
    assert len(store.all_rows(WatchRecord)) == 3


def test_version_and_demo_isolation(client, monkeypatch):
    mock = client.post(WATCH, json=_request()).json()["data"]
    monkeypatch.setenv("MOCK_MODE", "false")
    config.reset_settings()
    assert client.get(WATCH).json()["data"] is None
    assert client.post(WATCH + "?mock=1", json=_request(version=1)).status_code == 409
    live = client.post(WATCH, json=_request(source="Controlled evidence")).json()["data"]
    assert live["id"] != mock["id"] and live["version"] == 1
    assert client.get(WATCH + "?mock=1").json()["data"] == mock
    assert {row["watch_id"] for row in _opportunities(client).values()} == {live["id"]}


def test_validate_scenario_and_apply_shared_capacity_before_projecting(client):
    for changes in (dict(inputs={"change_parts": ["Z"]}), dict(inputs={"parts": {"unknown": {}}}),
                    dict(owner=" "), dict(valid_until="2026-12-01")):
        assert client.post(WATCH, json=_request(**changes)).status_code == 422
    assert client.get(WATCH).json()["data"] is None
    _verify_quote()
    req = _request()
    req["inputs"]["shared_capacity_units"] = {"B": 52000}
    assert client.post(WATCH, json=req).status_code == 200
    assert set(_opportunities(client)) == {"watch_blocked"}


def test_changed_supplier_mapping_withdraws_projection_without_stalling_other_parts(client):
    _verify_quote()
    assert client.post(WATCH, json=_request()).status_code == 200
    assert client.post("/api/sourcing/watch/Z", json=_request(owner="Alex", inputs={})).status_code == 200
    assert _opportunities(client)["watch_cost"]["case_id"] == "case-1"
    store.add_all([m.SupplierPartMap(supplier_id="A", component_id="X", note="not ordered")])
    report = client.post(REPORT + "/refresh").json()["data"]
    assert report["state"] == "current" and "X/watch/cost" in report["last_change"]["withdrawn"]
    alerts = {o["part_id"]: o for o in report["opportunities"] if "watch_id" in o}
    assert set(alerts) == {"X", "Z"} and alerts["Z"]["owner"] == "Alex"
    assert alerts["X"]["reason"] == "watch_blocked" and "projected_net_12m_eur" not in alerts["X"]
    assert "Unknown landed cost supplier" in alerts["X"]["blockers"][0]
