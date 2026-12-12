from fastapi.testclient import TestClient

from backend import system
from backend.app.main import app
from backend.core import events, models as m, trace
from backend.core.config import REPO_ROOT
from backend.core.store import add_all, all_rows


def test_brief_prioritizes_feasibility_and_contact_history():
    add_all([m.Supplier(supplier_id="X", contact_email="a@example.invalid"),
             m.ContactProfile(supplier_id="X", name="Alex", email="a@example.invalid",
                              worked_strategies=["Ask for a breakdown"], avoid_strategies=["Ultimatum"]),
             m.SupplierProfile(supplier_id="X", negotiation_difficulty=85),
             m.ContractAudit(key="first", supplier_id="X", part_id="part", kind="price_drift"),
             m.TransitionPath(part_id="part", supplier_id="X", path="full_switch", alternative_id="B",
                              net_12m_eur=100, risk_rating="AAA", details={"blockers": ["No release"]}),
             m.TransitionPath(part_id="part", supplier_id="X", path="dual_source_70_30",
                              alternative_id="B", risk_rating="A"),
             m.TransitionPath(part_id="another", supplier_id="X", path="full_switch",
                              alternative_id="C", risk_rating="AAA")])
    result = system.emit(events.PATHS_UPDATED, {"part_ids": ["part"]})
    assert result["status"] == "completed"
    assert any(log.action == "brief_ready" for log in trace.recent(agent="negotiation_prep"))
    with TestClient(app) as client:
        assert client.get("/api/negotiation/brief/missing").status_code == 404
        brief = client.get("/api/negotiation/brief/X").json()["data"]
        assert brief["batna"]["path"] == "dual_source_70_30"
        assert "breakdown" in brief["strategy"] and "Ultimatum" in brief["strategy"]
        assert brief["profile"]["negotiation_difficulty"] == 85
        assert brief["draft"].startswith("Dear Alex,") and brief["requires_approval"]
        assert not all_rows(m.OutboxMessage)


def test_dongguan_brief():
    result = system.run_full(REPO_ROOT / "challenge/acme-data")
    assert result["status"] == "completed", result
    with TestClient(app) as client:
        data = client.get("/api/negotiation/brief/SUP-0019").json()["data"]
        assert data["notice"]["increase"] == 6 and "6%" in data["draft"]
        assert data["draft"].startswith("Dear Chen Jie,")
        assert data["price_history"] and len(data["price_history"]) <= 3
        assert all(row["source"] for row in data["price_history"])
