"""ERP matching stays independent of buyer attestations and external services."""
from datetime import date

from fastapi import FastAPI
from fastapi.testclient import TestClient
import pytest

from backend.app.savings import router
from backend.core import config, store
from backend.core.models import GoodsReceipt, PurchaseOrder

app = FastAPI()
app.include_router(router)
BASE = "/api/sourcing/"
LINE = dict(po_number="123", po_line=2, supplier_id="A", material_id="X")
BASIS = dict(po_number="123", po_line=2, supplier_id="A", part_id="X", baseline_landed_unit_eur=10,
             projected_landed_unit_eur=8, projected_transition_eur=50, baseline_ref="old contract",
             projection_ref="award", approved_by="Finance", approved_on="2025-06-01", capacity_units=100,
             capacity_ref="offer")
SETTLED = dict(gr_number="GR1", received_units=40, accepted_units=39, invoice_line_ref="I-1",
               goods_eur=300, freight_eur=15, duty_insurance_eur=5, quality_cost_eur=4, transition_eur=50,
               freight_ref="F", quality_release_ref="Q", finance_ref="EUR report",
               reviewed_by="Controller", reviewed_on="2025-06-05")


def po(**values):
    return PurchaseOrder(**{**LINE, "quantity": 100, "source": "po.csv", **values})


def gr(**values):
    return GoodsReceipt(**{**LINE, "gr_number": "GR1", "gr_date": date(2025, 6, 2),
                          "qty_received": 40, "qty_ordered": 100, "source": "gr.csv", **values})


def matches(c, part="X"):
    response = c.get(BASE + "receipts/" + part)
    assert response.is_success
    return response.json()["data"]


def test_partial_matching_is_read_only_scoped_and_follows_corrected_receipts(monkeypatch):
    store.add_all([po(), gr(), gr(gr_number="GR2", qty_received=60)])
    with TestClient(app) as c:
        first, second = matches(c)
        assert [first["gr_number"], second["gr_number"]] == ["GR1", "GR2"]
        assert first["basis"] is first["settlement"] is None
        assert first["status"] == "needs_baseline" and first["received_units"] == 40
        assert {"capacity_ref", "baseline_ref", "quality_release_ref", "freight_eur"} <= set(first["missing_fields"])
        assert "matched_revenue_eur" in first["missing_margin_fields"]
        assert c.get(BASE + "savings").json()["data"] == []
        assert c.post(BASE + "savings", json=dict(BASIS, settlement=SETTLED)).is_success
        first, second = matches(c)
        assert first["status"] == "settled" and first["settlement"] == SETTLED
        assert not first["missing_fields"] and "revenue_ref" in first["missing_margin_fields"]
        assert second["status"] == "needs_settlement" and second["basis"] == BASIS
        assert second["settlement"] is None and "invoice_line_ref" in second["missing_fields"]
        assert not matches(c, "unknown")
        monkeypatch.setenv("MOCK_MODE", "false")
        config.reset_settings()
        live, _ = matches(c)
        assert not live["mock"] and live["basis"] is live["settlement"] is None
        monkeypatch.setenv("MOCK_MODE", "true")
        config.reset_settings()
        store.add_all([gr(qty_received=38, source="gr-corrected.csv")])
        first, second = matches(c)
        assert first["status"] == "review" and first["blockers"]
        assert first["received_units"] == 38 and first["settlement"]["received_units"] == 40
        assert first["gr_source"]["source"] == "gr-corrected.csv"
        assert c.get(BASE + "savings").json()["data"][0]["realized_eur"] is None


def test_previously_credited_receipt_moved_to_other_material():
    store.add_all([po(), gr()])
    with TestClient(app) as c:
        assert c.post(BASE + "savings", json=dict(BASIS, settlement=SETTLED)).is_success
        store.add_all([gr(material_id="Y", po_line=4), po(material_id="Y", po_line=4)])
        original, = matches(c)
        corrected, = matches(c, "Y")
        assert original["status"] == corrected["status"] == "review"
        assert original["settlement"] == SETTLED and original["po_line"] == 2
        assert corrected["settlement"] is corrected["basis"] is None
        assert corrected["po_line"] == 4


@pytest.mark.parametrize("changes, fragment", [
    ({"po_line": None}, "Ambiguous"), ({"po_line": 8}, "absent"),
    ({"qty_ordered": 80}, "disagree"), ({"qty_received": None}, "positive"),
    ({"gr_date": None}, "posting date"), ({"supplier_id": "B"}, "Supplier"),
    ({"qty_received": 101}, "exceed"), ({"remark": "Reversed by receiving"}, "exception"),
])
def test_unresolved_receipt_problems_prevent_settlement(changes, fragment):
    store.add_all([po(), po(po_line=3), gr(**changes)])
    with TestClient(app) as c:
        match, = matches(c)
        assert match["status"] == "review" and fragment in " ".join(match["blockers"])
        if changes.get("qty_received", 1) is None:
            assert match["received_units"] is None
        assert c.post(BASE + "savings", json=dict(BASIS, settlement=SETTLED)).status_code == 422


def test_multiple_postings_and_po_cancellation_invalidate_existing_credit():
    store.add_all([po(), gr()])
    with TestClient(app) as c:
        assert c.post(BASE + "savings", json=dict(BASIS, settlement=SETTLED)).is_success
        store.add_all([gr(gr_number="GR2", qty_received=65)])
        assert all(m["status"] == "review" for m in matches(c))
        assert c.get(BASE + "savings").json()["data"][0]["realized_eur"] is None
        store.add_all([gr(gr_number="GR2", qty_received=60), po(status="Cancelled")])
        assert all("Cancelled" in " ".join(m["blockers"]) for m in matches(c))


def test_acme_export_links_receipt_to_exact_line_without_financial_assumptions():
    from backend import system

    result = system.process_drop(data_root=config.REPO_ROOT / "challenge/acme-data", added=[
        "acme/erp/purchase_orders_2025H2-2026.csv", "acme/erp/goods_receipts.csv"])
    assert result["status"] == "completed"
    with TestClient(app) as c:
        row, = [r for r in matches(c, "CMP-ECP-003") if r["gr_number"] == "5000413027"]
        assert (row["po_number"], row["po_line"], row["supplier_id"]) == ("4500318617", 1, "SUP-0019")
        assert row["received_units"] == row["ordered_units"] == 39500
        assert row["status"] == "needs_baseline" and row["gr_date"] == "2025-09-17"
        assert row["gr_source"]["source"].endswith("goods_receipts.csv")
        assert row["po_source"]["source"].endswith("purchase_orders_2025H2-2026.csv")
        assert row["settlement"] is row["basis"] is None
