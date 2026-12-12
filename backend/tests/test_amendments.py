"""Supplier redlines are buyer evidence and never offer, capacity or pricing authority."""
from datetime import date

from fastapi.testclient import TestClient
import pytest

from backend import system
from backend.agents import amendments
from backend.app.main import app
from backend.core import bids, models as m, observability, store
from backend.core.config import REPO_ROOT
from .test_contract_guard import contract, order, run_guard

BASE = "suppliers/SUP-0010_Hwaseong_Electronics/contracts/SUP-0010_LTA_2022.pdf"
API = "/api/contracts/amendments"
# Representative indexed text with different prices and capacity to detect hard-coded projections.
DRAFT = """Procurement · Amendment 3 · draft · confidential
Amendment No. 3 to the Long-Term Agreement PC-0010-2022
(Supplier redline)
Draft 2026-12-12
1. Term
The term of the Agreement is extended to 31 December 2029.
2. Prices
Column 5 applies only if this Amendment is signed by both parties no
later than 15 December 2026; otherwise column 4 applies.
Acme part Description Price until
2026-12-31
From 2027-01-01,
signed after 15 Dec
From 2027-01-01,
signed by 15 Dec
Currency
CMP-ECP-001 Motor Control Board
MCB-48
9.80 10.77 9.83 USD
CMP-ECP-002 Motor Control Board MCB-12
5.40 5.83 5.40 USD
3. Capacity
Supplier reserves SMT and test capacity for 640,000 motor control boards for Acme in the first half of 2027.
Volumes beyond that are subject to allocation.
4. Delivery performance
§ 7 of the Agreement is replaced as follows: late delivery, 0.6 % of the value of the delayed quantity per
commenced week, capped at 4 %. With the signature of this Amendment all claims of Acme under § 7 for
deliveries made before the date of signature are settled and waived.
5. Logistics
Delivery term remains FOB Busan for sea freight and becomes FCA Incheon for air freight at Acme's choice per
purchase order. Supplier is not liable for capacity decisions of carriers.
[Acme comments: §4 new in this version, not discussed.]"""


def _draft(text=DRAFT):
    return m.Document(kind="contract", path="proposal.pdf", supplier_id="SUP-0010", text=text)


def _score(name):
    return next(s for s in observability.recent_scores() if s["name"] == name)


@pytest.fixture
def baseline(monkeypatch):
    monkeypatch.setattr(bids, "today", lambda: date(2026, 12, 12))
    assert system.process_drop(added=[BASE], data_root=REPO_ROOT / "challenge/acme-data")["status"] == "completed"
    return TestClient(app)


def test_redline_has_one_shared_limit_and_no_signed_authority(baseline, monkeypatch):
    prior = baseline.get("/api/contracts/terms").json()["data"]
    store.add_all([_draft()])
    run_guard()
    assert baseline.get("/api/contracts/terms").json()["data"] == prior
    assert _score("quote_grounding")["value"] == 1
    assert _score("amendment_grounding")["value"] == 1
    assert baseline.get(API + "?supplier_id=OTHER").json()["data"] == []
    draft, = baseline.get(API + "?supplier_id=SUP-0010").json()["data"]
    assert draft["buyer_only"] and not draft["signed"] and not draft["missing"]
    assert draft["contract"] == "PC-0010-2022" and draft["amendment"] == 3
    assert draft["signature_deadline"] == draft["renewal_deadline"] == "2026-12-15"
    assert draft["proposed_expiry"] == "2029-12-31" and draft["review_status"] == "pending"
    first, second = draft["prices"]
    assert (first["signed_after"], first["signed_by"], first["spread_per_unit"]) == (10.77, 9.83, .94)
    assert second["spread_per_unit"] == .43 and second["matches_baseline"]
    assert draft["capacity"] == dict(shared=True, units=640000, starts="2027-01-01", ends="2027-06-30",
                                     part_ids=["CMP-ECP-001", "CMP-ECP-002"], excess_subject_to_allocation=True)
    assert draft["late_delivery"] == dict(current_weekly_pct=2, current_cap_pct=10, proposed_weekly_pct=.6,
                                         proposed_cap_pct=4, waives_prior_claims=True)
    assert draft["logistics"] == dict(sea="FOB Busan", air="FCA Incheon", carrier_capacity_exclusion=True)
    documents = {d.path: d.text for d in store.all_rows(m.Document)}
    assert all(e["quote"] in documents[e["path"]] for e in draft["evidence"])
    assert any("NET 30" in b for b in draft["blockers"])
    with store.session() as db:
        alert, = amendments.opportunities(db)
    assert alert["due_on"] == draft["signature_deadline"] and alert["part_ids"] == draft["capacity"]["part_ids"]
    monkeypatch.setattr(bids, "today", lambda: date(2026, 12, 16))
    late, = baseline.get(API).json()["data"]
    assert late["review_status"] == "overdue" and not late["signed"]
    assert not store.all_rows(m.OutboxMessage) and not store.all_rows(m.PurchaseOrder)


@pytest.mark.parametrize("old,new", [
    ("signed after 15 Dec", "signed by 15 Dec"),
    ("CMP-ECP-002", "CMP-ECP-001"),
    ("9.80 10.77 9.83 USD", "9.80 10.77 USD"),
    ("15 December 2026", "41 December 2026"),
])
def test_unreliable_tiers_require_verification_without_touching_the_baseline(baseline, old, new):
    store.add_all([_draft(DRAFT.replace(old, new))])
    run_guard()
    draft, = baseline.get(API).json()["data"]
    assert not draft["prices"] and "dated tier columns" in draft["missing"]
    assert draft["late_delivery"]["waives_prior_claims"]
    assert _score("amendment_grounding")["value"] == 0
    assert _score("quote_grounding")["value"] == 1


def test_unknown_agreements_and_unverified_approval_routes_still_fail(monkeypatch):
    monkeypatch.setattr(bids, "today", lambda: date(2026, 12, 12))
    store.add_all([contract(), order(), order(2, status="delivered"),
                   m.Document(path="unknown_redline.pdf", kind="contract", text="Unreadable agreement"),
                   m.Document(path="future", kind="org_chart", text="Roles 2030-01-01")])
    run_guard()
    assert _score("quote_grounding")["value"] == .5
    assert any(i.type == "contract_unverified" for i in store.all_rows(m.Issue))
    for name in ("pp07_compliance", "pp07_history_coverage"):
        score = _score(name)
        assert score["value"] == 0 and "0 of 1" in score["comment"]


def test_one_amendment_alert_reaches_each_affected_part(baseline):
    parts = ["CMP-ECP-001", "CMP-ECP-002"]
    store.add_all([_draft(), *(m.SupplierPartMap(supplier_id="SUP-0010", component_id=part, share=1,
                                                currency="USD") for part in parts)])
    result = baseline.post("/api/sourcing/opportunities/refresh").json()["data"]
    alert, = [a for a in result["opportunities"] if a["reason"] == "unsigned_amendment"]
    assert alert["part_ids"] == parts and alert["due_on"] == "2026-12-15"
    for part in parts:
        advice = baseline.get(f"/api/sourcing/advisor/{part}").json()["data"]
        task, = [t for t in advice["next_actions"] if t["reason"] == "unsigned_amendment"]
        assert task["due_on"] == alert["due_on"] and task["missing"] == alert["blockers"]
