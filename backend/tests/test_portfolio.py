from datetime import timedelta

from fastapi.testclient import TestClient
import pytest

from backend import system
from backend.app.main import app
from backend.core import bids, models as m
from backend.core.config import REPO_ROOT
from backend.core.store import add_all

URL = "/api/sourcing/optimize"


def _seed():
    add_all([m.Supplier(supplier_id=s, qualification_status="qualified", country=country)
             for s, country in [("A", "DE"), ("B", "PL")]] + [
        m.SupplierPartMap(supplier_id=s, component_id=part, share=share, unit_price=price,
                          currency="EUR", lead_time_days=days, primary=bool(share))
        for part in ["X", "Y"] for s, share, price, days in [("A", 1, 10, 21), ("B", 0, 8, 14)]
    ] + [m.Product(product_id="FG", weekly_plan_qty=1000),
         m.BomLine(parent_id="FG", child_id="X"), m.BomLine(parent_id="FG", child_id="Y")])


def _bid(part, **kwargs):
    return dict(dict(case_id=part, supplier_id="B", part_id=part, quantity=52000, unit_price=8,
                     currency="EUR", capacity=52000, lead_days=13, specification="rev B",
                     evidence="written quote", valid_until=str(m.utcnow().date() + timedelta(days=30))), **kwargs)


def _part():
    return dict(current_landed={"A": dict(unit_price=10, currency="EUR", source="Freight audit")},
                specification="rev B")


def test_portfolio_counts_distinct_suppliers_only_after_last_transition(monkeypatch):
    _seed()
    # Both vendors have other customers but A currently supplies every part in this scope.
    offers = [_bid("X")]
    monkeypatch.setattr(bids, "current_bids", lambda db: offers)
    with TestClient(app) as client:
        inputs = dict(parts={p: _part() for p in ["X", "Y"]}, annual_revenue_eur=1000000)
        data = client.post(URL, json=inputs).json()["data"]
        result = data["proposals"]["cheapest"]
        assert result["suppliers_removed"] == [] and result["supplier_count"] == 2
        assert result["weighted_lead_days_saved"] == 4  # only X moves, equal volumes
        assert result["buyer_hours_saved_12m"] == -64
        change, = result["changes"]
        assert change["case_ids"] == ["X"] and change["basis"] == "landed"
        assert change["annual_savings_eur"] == 104000
        assert change["switching_cost_eur"] == 10000 + 64 * 60 + 1600
        assert change["net_12m_eur"] == 104000 * 36 / 52 - change["switching_cost_eur"]
        assert change["margin_delta_pp"] == pytest.approx(change["net_12m_eur"] / 10000)
        assert change["break_even_eur_per_unit"] > 8
        offers.append(_bid("Y"))
        data = client.post(URL, json=inputs).json()["data"]
        assert data["proposals"]["cheapest"]["suppliers_removed"] == ["A"]
        assert data["proposals"]["cheapest"]["weighted_lead_days_saved"] == 8
        assert data["proposals"]["cheapest"]["supplier_count"] == 1


def test_consolidation_and_shared_admin_savings(monkeypatch):
    _seed()
    add_all([m.SupplierPartMap(supplier_id="B", component_id="Z", share=1, unit_price=9,
                               currency="EUR", lead_time_days=11),
             m.BomLine(parent_id="FG", child_id="Z")])
    offers = [_bid("X"), _bid("Y")]
    monkeypatch.setattr(bids, "current_bids", lambda db: offers)
    with TestClient(app) as client:
        inputs = dict(parts={p: _part() for p in ["X", "Y"]}, annual_admin_hours_per_supplier=260)
        inputs["parts"]["X"]["avoided_charges"] = {"eur": 1000, "source": "invoice A"}
        data = client.post(URL, json=inputs).json()["data"]
        lean = data["proposals"]["leanest"]
        assert lean["supplier_count"] == 1 and data["baseline"]["supplier_count"] == 2
        assert lean["buyer_hours_saved_12m"] == 180 - 2*64
        assert lean["net_12m_eur"] == 180*60 + 1000 + 2*(72000 - 15440)
        assert lean["margin_delta_pp"] is None
        inputs["parts"]["Y"]["avoided_charges"] = {"eur": 1000, "source": "invoice A"}
        assert client.post(URL, json=inputs).status_code == 422


@pytest.mark.parametrize("difference", [
    {"quantity": 51999}, {"capacity": 51000}, {"specification": "rev A"}, {"valid_until": "2000-01-01"},
])
def test_unusable_offers_do_not_reach_priced_proposals(difference, monkeypatch):
    _seed()
    monkeypatch.setattr(bids, "current_bids", lambda db: [_bid("X", **difference)])
    with TestClient(app) as client:
        results = client.post(URL, json={"parts": {"X": _part()}}).json()["data"]
        assert all(not plan["changes"] for plan in results["proposals"].values())


def test_real_portfolio_uses_allocation_memo_without_inventing_fx_or_bids():
    assert system.run_full(REPO_ROOT / "challenge/acme-data")["status"] == "completed"
    with TestClient(app) as client:
        result = client.get(URL).json()["data"]
        assert result["baseline"]["supplier_count"] == 6 and len(result["options"]) == 11  # The rotor magnet is not separately purchased.
        assert not any(plan["changes"] for plan in result["proposals"].values())
        assert result["investigate"]["fastest"]["weighted_lead_days_saved"] > 0
        assert not result["investigate"]["leanest"]["changes"]
        def split(report):
            part, = [o for o in report["options"] if o["part_id"] == "CMP-ECP-003"]
            assert part["annual_units"] == 1752000
            assert min(min(p["allocation"].values()) for p in part["proposals"]) == 350400
            assert all(len(q["quantities"]) >= 2 for q in part["rfq"])
            return next(p for p in part["proposals"] if p["allocation"]["SUP-0029"] == 1226400)
        candidate = split(result)
        assert candidate["annual_savings_eur"] is None and candidate["net_12m_eur"] is None
        assert candidate["annual_savings_native"] == {"currency": "CNY", "amount": 194472}
        assert candidate["units_moved"] == 525600 and candidate["lead_days_saved"] == 4.2
        assert candidate["blockers"] and candidate["basis"] == "reference"
        inputs = {"fx": {"CNY": {"eur_per_unit": .13, "source": "test basis",
                                 "approved_by": "test finance", "as_of": str(m.utcnow().date())}}}
        priced = split(client.post(URL, json=inputs).json()["data"])
        assert priced["annual_savings_eur"] == 25281.36 and priced["net_12m_eur"] > 0
        assert priced["basis"] == "reference" and priced["blockers"]
        assert client.post(URL, json={"parts": {"CMP-ECP-003": {"annual_units": 123}}}).status_code == 422
        assert client.post(URL, json={"fx": {"USD": {"eur_per_unit": .90}}}).status_code == 422


def test_memo_requires_two_written_tiers_each_even_when_baseline_is_supplied():
    # Exercise the actual bid projection, including the inbox version match.
    _seed()
    part = "CMP-ECP-001"
    add_all([m.Document(path="memo", text=f"No source below 20%. ({part}): about 52,000 pieces in 2027"),
             m.SupplierPartMap(supplier_id="A", component_id=part, share=.7, unit_price=10,
                               currency="EUR", lead_time_days=21),
             m.SupplierPartMap(supplier_id="B", component_id=part, share=.3, unit_price=8,
                               currency="EUR", lead_time_days=14)])
    def tier(s, units, i):
        quote = _bid(part, supplier_id=s, quantity=units, unit_price=9 if s == "A" else 7)
        return m.SourcingRound(id=str(i), part_id=part, mock=True, timeline=[
            dict(action="received", supplier_id=s, inbox_id=i),
            dict(action="verified", inbox_id=i, buyer="purchasing", **quote)])
    inputs = _part()
    inputs["current_landed"]["B"] = dict(unit_price=8, currency="EUR", source="Freight audit")
    add_all([tier("A", 15600, 1), tier("B", 36400, 2)])
    with TestClient(app) as client:
        def price():
            result = client.post(URL, json={"parts": {part: inputs}}).json()["data"]
            return result["proposals"]["cheapest"]["changes"]
        assert price() == []
        add_all([tier("A", 36400, 3), tier("B", 15600, 4)])
        proposal, = price()
        assert proposal["allocation"] == {"A": 15600, "B": 36400}
        assert proposal["annual_savings_eur"] == 93600
        assert proposal["case_ids"] == ["1", "2"] and not proposal["blockers"]


def test_single_source_can_negotiate_a_better_price_without_inventing_a_second_vendor(monkeypatch):
    add_all([m.Supplier(supplier_id="A", qualification_status="qualified", country="DE"),
             m.SupplierPartMap(supplier_id="A", component_id="X", share=1, unit_price=10,
                               currency="EUR", lead_time_days=21)])
    monkeypatch.setattr(bids, "current_bids", lambda db: [_bid("X", supplier_id="A")])
    with TestClient(app) as client:
        inputs = dict(parts={"X": dict(_part(), annual_units=52000)})
        data = client.post(URL, json=inputs).json()["data"]
        option, = data["proposals"]["cheapest"]["changes"]
        assert option["units_moved"] == 0 and option["net_12m_eur"] == 104000
        assert option["current_terms"][0]["unit_price"] == 10
        assert option["target_terms"][0]["unit_price"] == 8
        assert option["break_even_eur_per_unit"] is None


def test_shared_capacity_limits_total_and_locks_preserve_the_portfolio(monkeypatch):
    _seed()
    monkeypatch.setattr(bids, "current_bids", lambda db: [_bid("X"), _bid("Y")])
    inputs = dict(parts={p: _part() for p in ["X", "Y"]}, shared_capacity_units={"B": 52000})
    with TestClient(app) as client:
        priced = client.post(URL, json=inputs).json()["data"]["proposals"]["cheapest"]
        assert len(priced["changes"]) == 1  # independently feasible offers compete for one line
        inputs["change_parts"] = ["Y"]
        scoped = client.post(URL, json=inputs).json()["data"]["proposals"]["cheapest"]
        assert scoped["changes"][0]["part_id"] == "Y"
        assert scoped["supplier_count"] == 2  # A still supplies X
        inputs["shared_capacity_units"] = {"unmapped": 1}
        assert client.post(URL, json=inputs).status_code == 422


def test_impeller_simulation_prices_thresholds_only_and_solves_missing_tier(monkeypatch):
    from datetime import date
    import json

    monkeypatch.setattr(bids, "today", lambda: date(2026, 12, 12))
    assert system.run_full(REPO_ROOT / "challenge/acme-data")["status"] == "completed"
    inputs = json.loads((REPO_ROOT / "backend/examples/impeller.json").read_text())
    with TestClient(app) as client:
        def run():
            result = client.post(URL, json=inputs).json()["data"]
            assert not any(plan["changes"] for plan in result["proposals"].values())
            part, = [p for p in result["options"] if p["part_id"] == "CMP-ECP-003"]
            assert part["award_year"] == 2027
            assert part["memo_status"] in {"upcoming", "current"}
            assert any("4500319000/2 dated 2026-12-11" in text and "6.09" in text and "6.46" in text
                       for text in part["cautions"])
            assert any("4500318988/1 dated 2026-12-01" in text and "5.72" in text and "5.95" in text
                       for text in part["cautions"])
            assert 1051200 in part["inquiry"]["additional_quantities"]
            return {p["allocation"]["SUP-0029"]: p for p in part["proposals"]}
        grid = run()
        for units, threshold, savings, days in [(1051200, 6.385, 206736, 2.8),
                                               (1226400, 6.58, 257544, 4.2),
                                               (1401600, 6.97, 308352, 5.6)]:
            p = grid[units]
            assert p["basis"] == "indicative" and p["blockers"] and not p["case_ids"]
            assert p["annual_savings_native"] is None and p["net_12m_eur"] is None
            assert p["lead_days_saved"] == days
            t = p["negotiation_target"]
            assert t["supplier_id"] == "SUP-0019" and t["annual_baseline"] == 10571568
            assert t["break_even_unit_price"] == threshold and t["if_current_rate_held"] == savings
            a, b = p["target_terms"]
            assert a["basis"] == "unquoted" and a["unit_price"] is None
            assert b["unit_price"] == 5.8 and b["transit_days"] == 32
        assert grid[876000]["negotiation_target"] is None  # neither source has a 50% indication
        dongguan = grid[350400]
        assert dongguan["target_terms"][0]["unit_price"] == 6.33
        assert any("validity" in b for b in dongguan["blockers"])
        monkeypatch.setattr(bids, "today", lambda: date(2027, 2, 1))
        assert run()[1051200]["negotiation_target"] is None
        monkeypatch.setattr(bids, "today", lambda: date(2028, 1, 1))
        stale = client.post(URL, json=inputs).json()["data"]
        part, = [p for p in stale["options"] if p["part_id"] == "CMP-ECP-003"]
        assert part["memo_status"] == "expired" and part["inquiry"] is None
