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

    # The logistics handoff must be reproducible without a local model or a network call.
    from backend.agents.handoff import prepare, latest_watch
    from backend.core import intake
    from backend.core.atlas import snapshot
    monkeypatch.setattr(intake, "BACKEND_ROOT", tmp_path)
    intake.extract.cache_clear()
    context = intake.request_context()
    assert context["author"] == "Raj Patel" and context["engine"] == "Local rules"
    plan = prepare(context)
    assert plan["focus"]["reference"] == "NHSU4471921"
    assert plan["focus"]["alias"] == "PR-RA-2207"
    assert plan["priority"]["gap"] == 6873 and plan["priority"]["posted"] == 0
    assert plan["priority"]["missing_tracker"]
    assert plan["precedent"]["steps"][0]["remaining"] == 15300
    assert latest_watch()["plan"] == plan
    atlas = snapshot()
    assert len(atlas["vendors"]) == 6
    assert any(p["name"] == "Felix Brunner" and p["quote"] for p in atlas["employees"])
    assert any(place["id"] == atlas["site"] for place in atlas["locations"])
    intake.extract.cache_clear()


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

        # Follow the same item across independent agents, including buyer feedback.
        sid = "SUP-0019"
        brief_url = f"/api/negotiation/brief/{sid}"
        profile_url = f"/api/profiles/suppliers/{sid}"
        brief = client.get(brief_url).json()["data"]
        profile = client.get(profile_url).json()["data"]
        causes = client.get(f"/api/detective/root-causes/{sid}").json()["data"]
        assert profile["fault_count"] == sum(c["impacts_profile"] for c in causes)
        assert brief["agreement"]["part_id"] == brief["batna"]["part_id"] == brief["part_id"]
        assert brief["profile"]["reliability_score"] == profile["reliability_score"]
        assert brief["alternative_status"] == "blocked" and brief["batna"]["details"]["blockers"]
        assert any(a["kind"] == "unilateral_notice" for a in brief["audits"])
        scores = client.get("/api/observability/scores").json()["data"]
        assert {"no_silent_fx", "zero_tolerance_price", "pp07_compliance", "quote_grounding",
                "tiered_autonomy_compliance"} <= {r["name"] for r in scores if r["trace_id"] == run["data"]["run_id"]}
        outcome = {"strategy": "Ask for input cost evidence", "worked": True}
        assert client.post(profile_url + "/strategy", json=outcome).is_success
        assert outcome["strategy"] in client.get(brief_url).json()["data"]["strategy"]


def test_held_out_price_notice_updates_the_brief_without_changing_the_order(monkeypatch):
    """Rehearse a real file arrival. The source folder stays read-only."""
    from fastapi.testclient import TestClient
    from backend.app.main import app

    root = REPO_ROOT / "challenge/acme-data"
    monkeypatch.setenv("DATA_ROOT", str(root))
    get_settings.cache_clear()
    files = system.list_data_files(root)
    notice, = [f for f in files if f.endswith("Price_adjustment_notice_2026-12-11.pdf")]
    url = "/api/negotiation/brief/SUP-0019"
    with TestClient(app) as client:
        before = client.post("/api/run", json={"added": [f for f in files if f != notice]}).json()["data"]
        assert before["status"] == "completed"
        assert client.get(url).json()["data"]["notice"] is None
        prices = {p.id: (p.unit_price, p.currency) for p in all_rows(m.PurchaseOrder)}
        assert prices
        result = client.post("/api/run", json={"added": [notice]}).json()["data"]
        assert result["added"] == 1 and not result["failures"]
        brief = client.get(url).json()["data"]
        assert brief["notice"]["letter"] == notice and "6%" in brief["draft"]
        assert any(a["details"].get("blocked") and a["details"].get("notice", {}).get("source") == notice
                   for a in brief["audits"])
        assert prices == {p.id: (p.unit_price, p.currency) for p in all_rows(m.PurchaseOrder)}
