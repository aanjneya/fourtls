"""Verify capacity from ingested workbook rows. No supplier, order or allocation writes."""
import pytest

from backend.agents import capacity
from backend.core import models as m, store

BOOK = "suppliers/V1_Test_Factory/schedule.xlsx"
BOARD = "Motor Control Board B-24 (Alpha / Gamma)"
OFFER = BOARD + " (k units)"


def _sheet(sheet, rows, book=BOOK):
    return m.Document(path=f"{book}#sheet{sheet}.xml", kind="table",
                      extracted=dict(headers=list(rows[0]), rows=rows))


def _offer(i, qty=60):
    return {"Month": f"2027-{i:02}", "Line": "Fab 2", OFFER: str(qty),
            "Lead time (days)": "28", "Status": "available"}


def _balance(i, free=36, committed=24):
    return {"Month": f"2027-{i:02}", "Nameplate (k)": str(free + committed),
            "Committed to other customers (k)": str(committed), "Free for Acme (k)": str(free),
            "Comment": "do not quote above free capacity without VP Sales approval" if i == 1 else ""}


@pytest.fixture
def master():
    store.add_all([m.Material(component_id="X", description=BOARD, uom="PC"),
                   m.Material(component_id="Y", description="Motor Control Board B-12", uom="PC"),
                   m.SupplierPartMap(supplier_id="V1", component_id="X"),
                   m.SupplierPartMap(supplier_id="V1", component_id="Y")])


def test_monthly_shortfall_uses_free_quantity_and_never_annualizes(master):
    store.add_all([_sheet(1, [_offer(1), _offer(2, 90), _offer(3, 120), _offer(4, 120)]),
                   _sheet(2, [_balance(2, 54, 36), _balance(1), _balance(4, 72, 48), _balance(3, 72, 48)])])
    with store.session() as db:
        report, = capacity.reports(db)
        alert, = capacity.opportunities(db)
    assert (report["part_id"], report["supplier_id"], report["award_year"]) == ("X", "V1", 2027)
    assert report["status"] == "conflict" and report["annual_capacity_units"] is None
    assert report["observed_available_units"] == 390000 and report["observed_free_units"] == 234000
    assert report["missing_months"] == [f"2027-{i:02}" for i in range(5, 13)]
    assert [r["planning_ceiling_units"] for r in report["months"]] == [36000, 54000, 72000, 72000]
    january = report["months"][0]
    assert (january["month"], january["lead_days"], january["committed_units"]) == ("2027-01", 28, 24000)
    assert alert["reason"] == "capacity" and "VP Sales" in alert["action"]
    assert alert["evidence"] == january["evidence"] == [f"{BOOK}#sheet{i}.xml" for i in (1, 2)]
    gaps = capacity.allocation_blockers(report, 684000)
    assert any("2027-01" in line and "21,000 above" in line for line in gaps)
    assert any("2027-02" in line and "3,000 above" in line for line in gaps)
    assert capacity.allocation_blockers(report, 0) == []
    assert not store.all_rows(m.OutboxMessage) and not store.all_rows(m.PurchaseOrder)


def test_unknown_units_mismatched_customer_and_inconsistent_totals_are_not_usable(master):
    rows = [_balance(i) for i in range(1, 5)]
    rows[0]["Nameplate (k)"] = "62"
    rows[1]["Free for Acme (k)"] = "36,500"
    rows[2]["Free for Acme (k)"] = "36.0005"
    rows[3]["Free for Other (k)"] = rows[3].pop("Free for Acme (k)")
    store.add_all([_sheet(1, [_offer(i) for i in range(1, 5)]), _sheet(2, rows)])
    with store.session() as db:
        report, = capacity.reports(db)
    assert report["months"][0]["conflict"]
    assert report["observed_free_units"] is None
    assert all(r["planning_ceiling_units"] is None and r["blockers"] for r in report["months"])


def test_duplicate_rows_and_missing_tab_never_borrow_another_workbooks_balance(master):
    store.add_all([_sheet(1, [_offer(1), _offer(1), _offer(2)]),
                   _sheet(2, [_balance(1), _balance(2)], BOOK.replace("schedule", "other"))])
    with store.session() as db:
        report, = capacity.reports(db)
    assert report["status"] == "incomplete"
    assert report["observed_available_units"] is None and report["observed_free_units"] is None
    assert all(row["planning_ceiling_units"] is None for row in report["months"])
    assert any("Found 2" in b for b in report["blockers"])


def test_full_consistent_schedule_still_requires_written_capacity(master):
    store.add_all([_sheet(2, [_balance(i, 36.5, 23.5) for i in range(1, 13)]),
                   _sheet(1, [_offer(i, 36.5) for i in range(1, 13)])])
    with store.session() as db:
        report, = capacity.reports(db)
    assert report["status"] == "indicative" and report["annual_capacity_units"] is None
    assert report["observed_free_units"] == 438000
    assert not capacity.allocation_blockers(report, 438000)
    assert capacity.allocation_blockers(report, 480000)


def test_ambiguous_item_identity_does_not_assign_the_same_pool_twice(master):
    store.add_all([m.Material(component_id="Z", description=BOARD, uom="PC"),
                   m.SupplierPartMap(supplier_id="V1", component_id="Z"),
                   _sheet(1, [_offer(1)]), _sheet(2, [_balance(1)])])
    with store.session() as db:
        assert not capacity.reports(db)


def test_distinct_years_and_retired_evidence(master):
    store.add_all([_sheet(1, [_offer(1), dict(_offer(1, 150), Month="2028-01")]),
                   _sheet(2, [_balance(1)])])
    with store.session() as db:
        first, second = capacity.reports(db)
    assert first["award_year"] == 2027 and first["observed_free_units"] == 36000
    assert second["award_year"] == 2028 and second["observed_free_units"] is None
    assert second["status"] == "incomplete"
    store.add_all([m.PortalFile(path=BOOK, removed=True)])
    with store.session() as db:
        assert not capacity.reports(db) and not list(capacity.opportunities(db))
    assert len(store.all_rows(m.Document)) == 2


def test_capacity_endpoint_and_buyer_monitor_revise_the_same_alert(master):
    from fastapi.testclient import TestClient
    from backend.app.main import app

    store.add_all([_sheet(1, [_offer(1)]), _sheet(2, [_balance(1)])])
    client = TestClient(app)
    report, = client.get("/api/sourcing/capacity").json()["data"]
    monitor = "/api/sourcing/opportunities/refresh"
    first = client.post(monitor).json()["data"]
    alert, = [a for a in first["opportunities"] if a["reason"] == "capacity"]
    assert alert["evidence"] == report["evidence"] and alert["id"] in first["last_change"]["opened"]
    store.add_all([_sheet(2, [_balance(1, 42, 18)])])
    changed = client.post(monitor).json()["data"]
    assert alert["id"] in changed["last_change"]["revised"]
    assert client.post(monitor).json()["data"]["last_change"] == changed["last_change"]
    assert not store.all_rows(m.OutboxMessage)


def test_annual_landed_bid_cannot_override_contradictory_monthly_capacity(monkeypatch):
    from datetime import date
    from fastapi.testclient import TestClient
    from backend.app.main import app
    from backend.core import bids

    monkeypatch.setattr(bids, "today", lambda: date(2027, 1, 1))
    monkeypatch.setattr(bids, "current_bids", lambda db: [
        dict(case_id="C", supplier_id="V1", part_id="X", quantity=684000, unit_price=8,
             currency="EUR", capacity=684000, lead_days=28, specification="rev B",
             evidence="verified annual bid", valid_until="2027-12-31")])
    store.add_all([m.Material(component_id="X", description=BOARD, uom="PC"),
                   m.Supplier(supplier_id="V1", qualification_status="qualified", country="DE"),
                   m.Supplier(supplier_id="V2", qualification_status="qualified", country="PL"),
                   m.SupplierPartMap(supplier_id="V1", component_id="X", share=0, unit_price=8,
                                     currency="EUR", lead_time_days=28),
                   m.SupplierPartMap(supplier_id="V2", component_id="X", share=1, unit_price=10,
                                     currency="EUR", lead_time_days=36)])
    client = TestClient(app)
    def assess():
        return client.post("/api/sourcing/advisor/X", json={"parts": {"X": dict(
            annual_units=684000, ramp_weeks=0, current_landed={
                "V2": dict(unit_price=10, currency="EUR", source="invoice")})}}).json()["data"]

    def ready(assessment):
        return any(row["status"] == "buyer_review" for row in assessment["roadmap"]["alternatives"])

    assert ready(assess())
    store.add_all([_sheet(1, [_offer(1)]), _sheet(2, [_balance(1)])])
    blocked = assess()
    assert not ready(blocked)
    full, = [p for p in blocked["option"]["proposals"] if p["allocation"]["V1"] == 684000]
    assert any("21,000 above" in reason for reason in full["blockers"])
    assert f"{BOOK}#sheet2.xml" in full["evidence"]
    assert any(a["reason"] == "capacity" for a in blocked["next_actions"])
    store.add_all([_sheet(1, [_offer(i) for i in range(1, 13)]),
                   _sheet(2, [_balance(i, free=60, committed=0) for i in range(1, 13)])])
    assert ready(assess())
