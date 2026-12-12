"""Approval authority follows the customer's dated records, including historical replay."""
from datetime import date

import pytest
from sqlmodel import select

from backend import system
from backend.agents import contract_guard
from backend.core import events, models as m, store
from backend.core.config import REPO_ROOT
from backend.core.coordinator import Coordinator
from .test_contract_guard import contract, order, run_guard

DEC13 = date(2026, 12, 13)
DEC14 = date(2026, 12, 14)
PP07 = "acme/context/approval_policy_PP-07.pdf"
CHART = "acme/context/org_chart_procurement.pdf"


@pytest.fixture
def acme(monkeypatch):
    monkeypatch.setattr(contract_guard.bids, "today", lambda: DEC14)
    result = system.process_drop(added=[PP07, CHART, "acme/context/contacts.csv"],
                                 data_root=REPO_ROOT / "challenge/acme-data")
    assert result["status"] == "completed"
    store.add_all([contract(), m.Material(component_id="CMP-ECP-001", category="Castings")])


def test_current_and_historic_castings_review_are_separate(acme, monkeypatch):
    store.add_all([order(po_number="open", quantity=20000, order_date=DEC13),
                   order(po_number="delivered", quantity=20000, order_date=DEC13, status="delivered")])
    monkeypatch.setattr(contract_guard.bids, "today", lambda: DEC13)
    for check in run_guard():
        assert check.approver == "Head of Procurement"
        assert check.details["approver_names"] == ["Dr. Maren Vogt"]
    monkeypatch.setattr(contract_guard.bids, "today", lambda: DEC14)
    bus = Coordinator()
    contract_guard.ContractGuardAgent(bus)
    before = sum(e.action == "contracts_reviewed" for e in store.all_rows(m.AgentLog))
    for _ in range(2):
        bus.emit(events.STRATEGY_REFRESH_REQUESTED)
        bus.run_until_idle()
    assert sum(e.action == "contracts_reviewed" for e in store.all_rows(m.AgentLog)) == before + 1
    audits = {a.po_number: a for a in store.all_rows(m.ContractAudit)}
    opened = audits["open"]
    assert opened.approver == "Category Lead" and not opened.details["vacant_role"]
    assert opened.details["approver_names"] == ["Arjun Krishnan"]
    assert opened.details["at_placement"]["approver_names"] == ["Dr. Maren Vogt"]
    assert opened.details["at_placement"]["approval_as_of"] == str(DEC13)
    assert {PP07, CHART} <= {e["path"] for e in opened.evidence}
    assert audits["delivered"].details["approver_names"] == ["Dr. Maren Vogt"]
    assert not store.all_rows(m.OutboxMessage)


def test_release_needs_quality_and_dated_lead_independent_of_value(acme):
    agreement = store.all_rows(m.Document)
    with store.session() as db:
        doc = db.get(m.Document, next(d.id for d in agreement if d.kind == "contract"))
        doc.text = doc.text.replace("Annex A", "conditional release of 01 August 2026\nAnnex A")
        db.commit()
    store.add_all([order(order_date=DEC13, buyer="Mei Lin"),
                   m.Supplier(supplier_id="SUP-0001", qualification_status="conditional")])
    release = next(r for r in run_guard() if r.kind == "conditional_release")
    assert release.approver == "Category Lead Castings"
    assert release.details["approver_names"] == ["Arjun Krishnan"]
    assert release.details["quality_approver_name"] == "Daniel Okafor"
    assert release.details["value_approver"] == "Buyer"
    assert release.details["blocked"] and release.details["conditional_expiry"] == "2026-10-30"


def test_replay_uses_drop_date_and_rejects_conflicting_or_undated_authority(acme):
    store.add_all([m.DropRecord(mode="replay", label="2026-12-13T04-00"),
                   order(quantity=20000, order_date=DEC13)])
    audit, = run_guard()
    assert audit.details["approver_names"] == ["Dr. Maren Vogt"]
    store.add_all([m.Document(kind="policy", path="conflict", text="PP-07 Effective 2025-04-01\nUnknown revision")])
    audit, = run_guard()
    assert audit.details["blocked"] and audit.details["routing_unverified"]
    assert audit.approver == "Verify effective PP-07"
    assert not audit.details["policy_source"]


def test_new_policy_changes_only_its_effective_period_and_joint_threshold(acme):
    original = next(d.text for d in store.all_rows(m.Document) if d.path == PP07)
    revised = original.replace("2025-04-01", "2026-12-14").replace("50,000", "90,000")
    store.add_all([m.Document(kind="policy", path="revision", text=revised),
                   order(po_number="open", quantity=20000, order_date=DEC13, buyer="Mei Lin"),
                   order(po_number="joint", quantity=1000000, unit_price=5, order_date=DEC13)])
    audits = {a.po_number: a for a in run_guard()}
    assert audits["open"].details["approver_names"] == ["Mei Lin"]
    assert audits["open"].details["policy_source"] == "revision"
    assert audits["open"].details["at_placement"]["value_approver"] == "Head of Procurement"
    assert audits["joint"].details["approver_names"] == ["Jonas Lindqvist", "Henrik Dahl"]


def test_chart_conflict_never_invents_a_signer_from_undated_contacts(acme):
    original = next(d.text for d in store.all_rows(m.Document) if d.path == CHART)
    store.add_all([m.Document(kind="org_chart", path="conflict", text=original.replace("Vogt", "Example")),
                   order(quantity=20000, order_date=DEC13)])
    check, = run_guard()
    assert check.details["blocked"] and check.details["routing_unverified"]
    assert check.details["org_source"] is None
    assert check.details["approver_names"] == ["Category Lead Castings"]


def test_conditional_status_without_release_date_never_clears_the_hold(acme):
    store.add_all([order(order_date=DEC13, buyer="Mei Lin"),
                   m.Supplier(supplier_id="SUP-0001", qualification_status="conditional")])
    release = next(r for r in run_guard() if r.kind == "conditional_release")
    assert release.details["routing_unverified"] and release.details["blocked"]
    assert release.details["quality_approver_name"] == "Daniel Okafor"
    assert "conditional_expiry" not in release.details


CHANGE_SHEET = "acme/context/approval_policy_PP-07_v3.3_change_sheet.pdf"
ADDITIONS = """Procurement Policy PP-07
Version 3.3 · Effective 2026-12-14 · Owner: Head of Procurement · Change: §5 amended
5. New suppliers (amended)
Added: While the position of the responsible Category Lead is vacant, a conditional release is extended by the
Head of Procurement together with the Supplier Quality Lead.
Added: A conditional release that has expired may be extended retroactively within 60 days of its expiry. POs in
status 'awaiting approval' are then released by the buyer.
Castings Arjun Krishnan (from 2026-12-14) Dr. Maren Vogt
All other sections unchanged from v3.2."""


@pytest.fixture
def held_order(acme):
    with store.session() as db:
        doc = db.exec(select(m.Document).where(m.Document.kind == "contract")).one()
        doc.text = doc.text.replace("Annex A", "conditional release of 1 August 2026\nAnnex A")
        db.commit()
    store.add_all([m.Document(path=CHANGE_SHEET, kind="policy", text=ADDITIONS),
                   order(order_date=DEC13, quantity=20000, buyer="Mei Lin", status="awaiting_approval"),
                   m.Supplier(supplier_id="SUP-0001", qualification_status="conditional")])


def _hold():
    return next(r for r in run_guard() if r.kind == "conditional_release")


def test_amendment_keeps_base_value_limits_and_original_expiry(held_order, monkeypatch):
    monkeypatch.setattr(contract_guard.bids, "today", lambda: DEC13)
    before = _hold().details
    assert before["amendment_source"] is None and "retroactive_deadline" not in before
    assert before["approver_names"] == ["Dr. Maren Vogt"]
    monkeypatch.setattr(contract_guard.bids, "today", lambda: DEC14)
    case = _hold()
    details = case.details
    assert details["approver_names"] == ["Arjun Krishnan"]
    assert details["quality_approver_name"] == "Daniel Okafor"
    assert details["buyer_after_extension"] == "Mei Lin"
    assert details["value_approver"] == "Category Lead"
    assert details["policy_source"] == PP07 and details["amendment_source"] == CHANGE_SHEET
    assert details["at_placement"]["amendment_source"] is None
    assert {PP07, CHANGE_SHEET, CHART} <= {e["path"] for e in case.evidence}
    assert details["conditional_expiry"] == "2026-10-30"
    assert details["retroactive_deadline"] == "2026-12-29"
    assert details["retroactive_window_open"] and details["extension_limit_days"] == 90
    assert details["maximum_extensions"] == 1 and details["extension_requires_written_approval"]
    assert details["blocked"] and details["approval_required"] and not details["routing_unverified"]
    assert store.all_rows(m.PurchaseOrder)[0].status == "awaiting_approval"


@pytest.mark.parametrize("day,within", [(29, True), (30, False)])
def test_extension_cutoff_never_releases_an_order(held_order, monkeypatch, day, within):
    monkeypatch.setattr(contract_guard.bids, "today", lambda: date(2026, 12, day))
    details = _hold().details
    assert details["retroactive_window_open"] is within
    assert ("buyer_after_extension" in details) is within
    assert details["blocked"] and store.all_rows(m.PurchaseOrder)[0].status == "awaiting_approval"
    assert not store.all_rows(m.OutboxMessage)


def test_current_vacancy_still_requires_quality_and_head(held_order):
    chart = next(d.text for d in store.all_rows(m.Document) if d.path == CHART)
    chart = chart.replace("2026-12-11", "2026-12-14").replace("Arjun Krishnan (from 2026-12-14)", "Vacant")
    store.add_all([m.Document(kind="org_chart", path="updated chart", text=chart)])
    case = _hold()
    assert case.approver == "Head of Procurement"
    assert case.details["approver_names"] == ["Dr. Maren Vogt"]
    assert case.details["quality_approver_name"] == "Daniel Okafor"
    assert case.details["blocked"]


def test_change_sheet_without_matching_base_cannot_authorize_value(held_order):
    with store.session() as db:
        base = db.exec(select(m.Document).where(m.Document.path == PP07)).one()
        base.text = base.text.replace("Version 3.2", "Version 3.1")
        db.commit()
    details = _hold().details
    assert details["routing_unverified"] and details["blocked"]
    assert details["value_approver"] == "Verify effective PP-07"
    assert "retroactive_window_open" not in details


def test_dated_change_sheet_assignment_can_replace_stale_undated_contact(held_order):
    documents = [doc for doc in store.all_rows(m.Document) if doc.kind != "org_chart"]
    authority = contract_guard._Routing(documents)
    route, assignment = authority.assign(85000, "Castings", "Mei Lin", DEC14, release=True)
    assert route == "Category Lead Castings"
    assert assignment["approver_names"] == ["Arjun Krishnan"]
    assert assignment["quality_approver_name"] == "Daniel Okafor"
    assert assignment["amendment_source"] == CHANGE_SHEET
