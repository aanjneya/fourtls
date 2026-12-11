"""End-to-end integration test against Acme Corporation's real challenge dataset."""
from __future__ import annotations

from pathlib import Path

from backend import system
from backend.core import models as m
from backend.core.config import REPO_ROOT, get_settings
from backend.core.policy import reset_cache, setup
from backend.core.store import all_rows


def test_acme_full_ingestion_and_forecast(tmp_path, monkeypatch):
    acme_root = REPO_ROOT / "challenge" / "acme-data"
    assert acme_root.exists(), "challenge/acme-data must exist"

    monkeypatch.setenv("MOCK_MODE", "true")
    monkeypatch.setenv("CUSTOMER_SETUP", "acme")
    monkeypatch.setenv("DATA_ROOT", str(acme_root))
    monkeypatch.setenv("DB_PATH", str(tmp_path / "acme_e2e.db"))
    monkeypatch.setenv("CHASER_SEND", "false")
    get_settings.cache_clear()
    reset_cache()

    assert setup().customer == "Acme Corporation GmbH"
    assert setup().autonomy_mode == "control"

    system.reset()
    res = system.run_full(data_root=acme_root, label="acme e2e")
    assert res["status"] == "completed", f"Unexpected failures: {res['failures']}"
    assert res["failures"] == []

    products = list(all_rows(m.Product))
    assert {p.product_id for p in products} == {"FG-ECP-12", "FG-ECP-48", "FG-ECP-HV"}
    assert len(list(all_rows(m.Material))) == 12
    assert len(list(all_rows(m.Supplier))) == 6
    assert len(list(all_rows(m.PurchaseOrder))) > 500
    assert len(list(all_rows(m.OrderConfirmation))) > 100
    assert len(list(all_rows(m.EngineeringChange))) == 2

    forecasts = list(all_rows(m.Forecast))
    assert len(forecasts) == 3
    for fc in forecasts:
        assert fc.details.get("mode") == "steady_state"
        assert fc.limiting_part == "CMP-ECP-009"
        assert 3.5 <= float(fc.details.get("days_of_cover", 0)) <= 4.5

    issues = list(all_rows(m.Issue))
    issue_types = {i.type for i in issues}
    assert "quality_hold_failed_aql" in issue_types
    assert "supplier_downtime" in issue_types
    assert "po_stuck_approval" in issue_types
    assert "forecast_exposure" in issue_types


def test_acme_api_endpoints(tmp_path, monkeypatch):
    from fastapi.testclient import TestClient
    from backend.app.main import app

    acme_root = REPO_ROOT / "challenge" / "acme-data"
    monkeypatch.setenv("MOCK_MODE", "true")
    monkeypatch.setenv("CUSTOMER_SETUP", "acme")
    monkeypatch.setenv("DATA_ROOT", str(acme_root))
    monkeypatch.setenv("DB_PATH", str(tmp_path / "acme_api.db"))
    monkeypatch.setenv("CHASER_SEND", "false")
    get_settings.cache_clear()
    reset_cache()
    system.reset()

    with TestClient(app) as client:
        health = client.get("/api/health").json()
        assert health["ok"] is True
        assert health["mocked"] is True

        run = client.post("/api/run").json()
        assert run["ok"] is True
        assert run["data"]["status"] == "completed"
        assert run["data"]["failures"] == []

        forecasts = client.get("/api/forecast").json()["data"]
        assert len(forecasts) == 3

        issues = client.get("/api/issues").json()["data"]
        assert len(issues) >= 10

        trace = client.get("/api/trace").json()["data"]
        assert len(trace) >= 5
