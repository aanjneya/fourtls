from fastapi.testclient import TestClient

from backend import system
from backend.app.main import app
from backend.core import events, models as m
from backend.core.config import REPO_ROOT
from backend.core.store import add_all, all_rows


def _seed(currency="EUR"):
    add_all([m.Supplier(supplier_id=s, qualification_status="qualified", country=country)
             for s, country in [("A", "DE"), ("B", "PL")]] + [
        m.SupplierPartMap(supplier_id="A", component_id="P", share=1, unit_price=10,
                          currency="EUR", lead_time_days=21, primary=True),
        m.SupplierPartMap(supplier_id="B", component_id="P", share=0, unit_price=8,
                          currency=currency, lead_time_days=14),
        m.RiskScore(entity_type="part", entity_id="P", grade=5),
        m.Product(product_id="FG", weekly_plan_qty=1000),
        m.BomLine(parent_id="FG", child_id="P", qty_per=1),
        m.SupplierProfile(supplier_id="A", reliability_score=77, negotiation_difficulty=85)])
    assert system.emit(events.PROFILE_UPDATED, {})["status"] == "completed"
    return {p.path: p for p in all_rows(m.TransitionPath)}


def test_paths_priced_incrementally_and_removed_on_recovery():
    paths = _seed()
    assert len(paths) == 3
    assert paths["hold_renegotiate"].switching_cost_eur == 0
    dual = paths["dual_source_70_30"]
    assert dual.annual_savings_eur == 31200 and dual.lead_time_delta_days == -7
    assert dual.switching_cost_eur == 2500 + 24 * 60 + 240
    assert dual.net_12m_eur == 31200 * 44 / 52 - dual.switching_cost_eur
    assert dual.payback_weeks > 8 and dual.details["independent_country"]
    assert paths["full_switch"].annual_savings_eur == 104000
    assert system.emit(events.RISK_UPDATED, {})["status"] == "completed"
    assert len(all_rows(m.TransitionPath)) == 3
    add_all([m.RiskScore(entity_type="part", entity_id="P", grade=1)])
    system.emit(events.RISK_UPDATED, {})
    assert not all_rows(m.TransitionPath)


def test_no_cross_currency_savings():
    path = _seed("USD")["full_switch"]
    assert path.annual_savings_eur is None and path.net_12m_eur is None and path.payback_weeks is None
    assert any("Finance" in text for text in path.disadvantages)


def test_real_sourcing_paths():
    result = system.run_full(REPO_ROOT / "challenge/acme-data")
    assert result["status"] == "completed", result
    with TestClient(app) as client:
        rows = client.get("/api/sourcing/paths").json()["data"]
        assert rows and all(r["advantages"] and r["disadvantages"] for r in rows)
        def for_part(part):
            data = client.get(f"/api/sourcing/paths/{part}").json()["data"]
            assert len(data) == 3
            return {p["path"]: p for p in data}
        carton = for_part("CMP-ECP-009")["dual_source_70_30"]
        assert not carton["alternative_id"] and carton["annual_savings_eur"] is None
        cases = for_part("CMP-ECP-003")
        assert cases["dual_source_70_30"]["details"]["target_alternative_share"] == .70
        assert cases["dual_source_70_30"]["details"]["annual_units_moved"] > 0
        impeller = cases["full_switch"]
        assert impeller["alternative_id"] == "SUP-0029" and not impeller["details"]["independent_country"]
        assert impeller["details"]["annual_savings_native"] > 0
        assert impeller["annual_savings_eur"] is None
        assert any("90 days" in gate for gate in impeller["milestones"])
        assert "price_notice" in impeller["details"]["triggers"]
