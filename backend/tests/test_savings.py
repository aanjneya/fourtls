from datetime import date

from fastapi import FastAPI
from fastapi.testclient import TestClient
import pytest

from backend.app.savings import router
from backend.core.models import GoodsReceipt, PurchaseOrder
from backend.core.store import add_all, dispose_engine

URL = "/api/sourcing/savings"
app = FastAPI()
app.include_router(router)


def seed():
    ids = dict(po_number="123", po_line=2, supplier_id="A", material_id="X")
    add_all([PurchaseOrder(**ids, quantity=100),
             GoodsReceipt(**ids, gr_number="1", gr_date=date(2025, 6, 2), qty_received=40),
             GoodsReceipt(**ids, gr_number="2", gr_date=date(2025, 6, 3), qty_received=60)])
    return dict(po_number="123", po_line=2, supplier_id="A", part_id="X",
                baseline_landed_unit_eur=10, projected_landed_unit_eur=8,
                projected_transition_eur=50, baseline_ref="old contract", projection_ref="award",
                approved_by="Finance", approved_on="2025-06-01", capacity_units=100, capacity_ref="offer")


def settlement():
    return dict(gr_number="1", received_units=40, accepted_units=39, invoice_line_ref="I-1",
                goods_eur=300, freight_eur=15, duty_insurance_eur=5, quality_cost_eur=4, transition_eur=50,
                freight_ref="F", quality_release_ref="Q", finance_ref="EUR report",
                reviewed_by="Controller", reviewed_on="2025-06-05",
                matched_revenue_eur=800, revenue_ref="R-1")


def test_savings_reconcile_acceptance_costs_negative_variance_partial_revenue_and_correction():
    basis = seed()
    with TestClient(app) as c:
        projection = c.post(URL, json=basis).json()["data"]
        assert projection["projected_eur"] == 150 and projection["realized_eur"] is None
        entry = dict(basis, settlement=settlement())
        actual = c.post(URL, json=entry).json()["data"]
        assert actual["status"] == "partial" and actual["realized_eur"] == 16
        assert actual["margin_delta_pp"] == 2 and actual["variance_eur"] == -44
        assert c.post(URL, json=entry).json()["data"] == actual
        assert c.post(URL, json=dict(basis, projected_landed_unit_eur=3)).status_code == 422
        second = dict(settlement(), gr_number="2", received_units=60, accepted_units=60, goods_eur=630,
                      transition_eur=0, matched_revenue_eur=None, revenue_ref=None)
        assert c.post(URL, json=dict(basis, settlement=second)).status_code == 422
        second.update(invoice_line_ref="I-2")
        final = c.post(URL, json=dict(basis, settlement=second)).json()["data"]
        assert final["status"] == "reconciled" and final["realized_eur"] == -38
        assert final["margin_delta_pp"] is None
        dispose_engine()
        assert c.get(URL).json()["data"] == [final]
        add_all([GoodsReceipt(gr_number="2", qty_received=59)])
        stale, = c.get(URL).json()["data"]
        assert stale["status"] == "review" and stale["realized_eur"] is None


@pytest.mark.parametrize("changes", [dict(received_units=41), dict(accepted_units=41), dict(gr_number="missing"),
                                     dict(freight_ref=" "), dict(quality_release_ref=""), dict(finance_ref=""),
                                     dict(reviewed_on="2025-06-01"), dict(freight_eur=-1), dict(revenue_ref=None)])
def test_invalid_settlements_do_not_persist(changes):
    basis = seed()
    with TestClient(app) as c:
        assert c.post(URL, json=dict(basis, settlement={**settlement(), **changes})).status_code == 422
        assert c.post(URL, json=dict(basis, capacity_units=99)).status_code == 422
        assert c.get(URL).json()["data"] == []


def test_real_acme_erp_line_and_receipt_require_separate_finance_data():
    """Only the PO and receipt here come from Acme. Every EUR assumption is a test fixture."""
    from backend import system
    from backend.core.config import REPO_ROOT
    run = system.process_drop(data_root=REPO_ROOT / "challenge/acme-data", added=[
        "acme/erp/purchase_orders_2025H2-2026.csv", "acme/erp/goods_receipts.csv"])
    assert run["status"] == "completed"
    basis = dict(po_number="4500318617", po_line=1, supplier_id="SUP-0019", part_id="CMP-ECP-003",
                 baseline_landed_unit_eur=1, projected_landed_unit_eur=.90, projected_transition_eur=500,
                 baseline_ref="fixture baseline", projection_ref="fixture award", approved_by="test",
                 approved_on="2025-07-01", capacity_units=39500, capacity_ref="fixture capacity")
    with TestClient(app) as c:
        assert c.get(URL).json()["data"] == []
        assert c.post(URL, json=basis).json()["data"]["realized_eur"] is None
        costs = dict(settlement(), gr_number="5000413027", received_units=39500,
                     accepted_units=39500, goods_eur=36000, reviewed_on="2025-09-18",
                     matched_revenue_eur=None, revenue_ref=None)
        result = c.post(URL, json=dict(basis, settlement=costs)).json()["data"]
        assert result["projected_eur"] == 3450 and result["realized_eur"] == 3426
        assert result["margin_delta_pp"] is None
