from datetime import date

from fastapi.testclient import TestClient

from backend import system
from backend.app.main import app
from backend.core import models as m
from backend.core.config import REPO_ROOT
from backend.core.store import add_all, all_rows

URL = "/api/negotiation/headroom"
FRIDAY = date(2026, 12, 11)


def _stock():
    add_all([m.StockLot(material_id="P", snapshot_date=FRIDAY, quantity=70, safety_stock=15, batch="a"),
             m.StockLot(material_id="P", snapshot_date=FRIDAY, quantity=20, safety_stock=15, batch="b"),
             m.StockLot(material_id="P", snapshot_date=date(2026, 12, 7), quantity=100, batch="c"),
             m.StockLot(material_id="P", site="OTHER", snapshot_date=FRIDAY, quantity=100),
             m.BomLine(parent_id="A", child_id="P", qty_per=2),
             m.BomLine(parent_id="B", child_id="P", qty_per=1),
             m.Product(product_id="A", weekly_plan_qty=15),
             m.Product(product_id="B", weekly_plan_qty=20),
             m.SupplierPartMap(component_id="P", supplier_id="V", lead_time_days=3),
             m.Supplier(supplier_id="V", contact_email="v@example.invalid"),
             m.ContractTerm(key="v1", supplier_id="V", part_id="P", currency="EUR", unit_price=10,
                            effective_from=FRIDAY, effective_to=date(2027, 1, 1), source="signed.pdf")])


def test_stock_constraints_and_prioritized_budget_with_isolated_inputs():
    _stock()
    with TestClient(app) as c:
        baseline, = c.get(URL).json()["data"]
        assert baseline["available_units"] == 90
        assert baseline["daily_demand"] == 10
        assert baseline["production_days"] == 9
        assert baseline["stockout_on"] == "2026-12-25"
        assert baseline["safety_breach_on"] == "2026-12-23"
        assert baseline["decision_by"] == "2026-12-19"
        assert baseline["negotiation_days"] == 8
        assert baseline["commercial"]["walk_away_unit_price"] is None
        req = dict(part_id="P", quantity=100, budget=1060, currency="EUR", max_unit_price=11,
                   offer_unit_price=11.25, alternative_landed_unit_price=10, transition_cost=50,
                   reply_by="2026-12-16", approval_days=1, round_hours=48)
        result = c.post(URL, json=req).json()["data"]
        assert result["negotiation_days"] == 4
        assert result["possible_rounds"] == 2 and result["round_basis"] == "buyer"
        assert result["commercial"]["walk_away_unit_price"] == 10.50
        assert result["commercial"]["max_increase_pct"] == 5
        assert result["commercial"]["offer_over_limit"] == 75
        assert "Counter" in result["commercial"]["action"]
        mismatch = c.post(URL, json={**req, "currency": "USD"}).json()["data"]
        assert mismatch["commercial"]["reference_unit_price"] is None
        assert mismatch["commercial"]["max_increase_pct"] is None
        assert any("Finance" in s for s in mismatch["constraints"])
        assert c.get(URL).json()["data"] == [baseline]
        for invalid in [dict(currency=None), dict(quantity=None), dict(transition_cost=None),
                        dict(approval_days=-1), dict(available_units=-1), dict(daily_demand=0),
                        dict(required_by="0001-01-01"), dict(round_hours=0)]:
            assert c.post(URL, json={**req, **invalid}).status_code == 422
        assert c.post(URL, json={**req, "supplier_id": "unmapped"}).status_code == 404


def test_inbound_matches_each_line_once_and_never_undoes_a_shortage():
    _stock()
    key = dict(po_number="123", po_line=2, supplier_id="V", material_id="P")
    add_all([m.PurchaseOrder(**key, quantity=60, status="open"),
             m.OrderConfirmation(**key, quantity=50, delivery_date=date(2026, 12, 14), source="OA"),
             m.GoodsReceipt(**key, qty_received=10, gr_number="r"),
             m.GoodsReceipt(**{**key, "po_line": 1}, qty_received=40, gr_number="r2")])
    with TestClient(app) as c:
        row, = c.get(URL).json()["data"]
        assert row["inbound"][0]["units"] == 40
        assert row["conditional_stockout_on"] == "2026-12-31"
        assert row["stockout_on"] == "2026-12-25"
        urgent = c.post(URL, json={"part_id": "P", "available_units": 0}).json()["data"]
        assert urgent["stockout_on"] == urgent["conditional_stockout_on"] == "2026-12-14"
        assert urgent["negotiation_days"] == 0
        add_all([m.OrderConfirmation(**key, quantity=40, delivery_date=date(2026, 12, 17), source="OA2")])
        ambiguous, = c.get(URL).json()["data"]
        assert ambiguous["inbound"] == []
        assert ambiguous["stockout_on"] == ambiguous["conditional_stockout_on"]


def test_cold_start_and_privacy_of_strategy():
    add_all([m.Supplier(supplier_id="N"), m.SupplierPartMap(component_id="P", supplier_id="N"),
             m.SupplierProfile(supplier_id="N", metrics={"playbook": ["Private tactic"]}),
             m.PurchaseOrder(supplier_id="N", po_number="P1", po_line=1, material_id="P", status="open")])
    with TestClient(app) as c:
        data = c.get("/api/negotiation/brief/N").json()["data"]
        assert data["headroom"]["negotiation_days"] is None
        assert data["headroom"]["stockout_on"] is None
        assert "Private tactic" in data["strategy"] and "Private tactic" not in data["draft"]
        assert "baseline" in data["strategy"]
        assert not all_rows(m.OutboxMessage)


def test_acme_source_backed_exclusions_and_renegotiation():
    result = system.run_full(REPO_ROOT / "challenge/acme-data")
    assert result["status"] == "completed", result
    with TestClient(app) as c:
        rows = {r["part_id"]: r for r in c.get(URL).json()["data"]}
        housing = rows["CMP-ECP-007"]
        assert housing["book_units"] == 8465 and housing["available_units"] == 7065
        assert housing["excluded_batches"] == ["5000413585"]
        assert any("inspection_report" in source for source in housing["sources"])
        impeller = rows["CMP-ECP-003"]
        assert impeller["daily_demand"] == 7300 and len(impeller["products"]) == 3
        assert impeller["negotiation_days"] == 0
        assert impeller["stockout_on"] == "2026-12-29"
        assert impeller["commercial"]["walk_away_unit_price"] is None
        brief = c.get("/api/negotiation/brief/SUP-0019").json()["data"]
        assert brief["headroom"]["notice_reply_by"] == brief["notice"]["respond"]
        assert brief["headroom"]["decision_by"] == impeller["decision_by"]
