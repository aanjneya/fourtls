from datetime import date

from fastapi.testclient import TestClient
from sqlmodel import select

from backend import system
from backend.agents.contract_guard import ContractGuardAgent
from backend.app.main import app
from backend.core import events, models as m, observability, store
from backend.core.config import REPO_ROOT
from backend.core.coordinator import Coordinator

AGREEMENT = """Contract no. PC-0001-2026 · Effective 2026-01-01 · Expires 2026-12-31
Annex A – Parts and prices
CMP-ECP-001 Casting 4.20 EUR 500 75"""


def run_guard():
    bus = Coordinator()
    ContractGuardAgent(bus)
    bus.emit(events.TRUTH_UPDATED)
    bus.run_until_idle()
    assert not [e for e in store.all_rows(m.AgentLog) if e.action == "error"]
    return store.all_rows(m.ContractAudit)


def order(line=1, **overrides):
    data = dict(supplier_id="SUP-0001", po_number="PO-7", po_line=line, material_id="CMP-ECP-001",
                order_date=date(2026, 6, 1), currency="EUR", quantity=1000, unit_price=4.25,
                status="open", source="orders.csv")
    return m.PurchaseOrder(**{**data, **overrides})


def contract():
    return m.Document(path="agreement.pdf", kind="contract", text=AGREEMENT, supplier_id="SUP-0001")


def test_zero_tolerance_pp07_per_po_and_recheck():
    store.add_all([contract(), order(), order(2, quantity=11000, unit_price=4.20),
                   m.Material(component_id="CMP-ECP-001", category="Castings")])
    audit, = run_guard()
    assert audit.kind == "unit_price_drift" and audit.exposure == 50
    assert audit.details["unit_delta"] == .05
    assert audit.approver == "Head of Procurement"
    assert audit.details["po_value_eur"] == 50450
    run_guard()
    assert len(store.all_rows(m.Issue)) == 1
    with store.session() as db:
        po = db.get(m.PurchaseOrder, 1)
        po.unit_price = 4.20
        db.commit()
    assert not run_guard()
    assert store.all_rows(m.Issue)[0].status == "resolved"


def test_currency_hold_for_confirmation_and_order():
    store.add_all([contract(), order(unit_price=4.2), order(2, currency="USD"),
                   m.OrderConfirmation(po_number="PO-7", po_line=1, supplier_id="SUP-0001", material_id="CMP-ECP-001",
                                       unit_price=4.25, currency="USD", source="oa.pdf")])
    audits = run_guard()
    assert {row.po_line for row in audits} == {1, 2}
    assert all(row.kind == "currency_mismatch" and row.exposure is None and
               row.approver == "Finance + Dr. Maren Vogt" for row in audits)
    assert next(s for s in observability.recent_scores() if s["name"] == "no_silent_fx")["value"] == 1


def test_expired_term_and_distinct_confirmation_lines():
    store.add_all([contract(), order(unit_price=4.2), order(2, order_date=date(2027, 1, 1)),
                   m.OrderConfirmation(po_number="PO-7", po_line=1, supplier_id="SUP-0001", material_id="CMP-ECP-001",
                                       unit_price=4.2001, currency="EUR", source="oa.pdf")])
    audits = {a.po_line: a for a in run_guard()}
    assert audits[1].kind == "confirmation_price_drift" and audits[1].exposure == .1
    assert audits[2].kind == "term_review" and audits[2].exposure is None


def test_acme_agreements_and_notices():
    root = REPO_ROOT / "challenge/acme-data"
    # Process actual agreements, notice PDFs, price sheets and PO exports through Ingest.
    paths = [p for p in system.list_data_files(root) if "/contracts/" in p or "/notices/" in p
             or p.endswith(("profile.csv", "components.csv", "purchase_orders_2025H2-2026.csv", "contacts.csv",
                            "approval_policy_PP-07.pdf"))]
    result = system.process_drop(added=paths, data_root=root)
    assert result["status"] == "completed", result
    with TestClient(app) as client:
        terms = client.get("/api/contracts/terms").json()["data"]
        notices = client.get("/api/contracts/audits?kind=unilateral_notice").json()["data"]
        holds = client.get("/api/contracts/audits?kind=conditional_release").json()["data"]
    assert holds and all(h["approver"] == "Head of Procurement" and
                         h["details"]["approver_names"] == ["Dr. Maren Vogt"] for h in holds)
    assert len(terms) == 15
    assert len({t["supplier_id"] for t in terms}) == 6
    assert all(t["part_id"] in t["quote"] and t["effective_from"] < t["effective_to"] for t in terms)
    assert {"SUP-0011", "SUP-0019"} <= {a["supplier_id"] for a in notices}
    assert any(a["details"]["notice"].get("increase_pct") == 6 and
               a["details"]["notice_days"] == 90 and a["details"]["blocked"] for a in notices)
    assert {"no_silent_fx", "zero_tolerance_price", "pp07_compliance"} <= {
        row["name"] for row in observability.recent_scores()}
    with store.session() as db:
        scan = next(d for d in db.exec(select(m.Document))
                    if "/contracts/" in d.path and d.supplier_id == "SUP-0019")
        scan.extracted = {"sha256": "changed"}
        db.commit()
    run_guard()
    assert not any(term.supplier_id == "SUP-0019" for term in store.all_rows(m.ContractTerm))
    assert any(i.type == "contract_unverified" for i in store.all_rows(m.Issue))


def test_notice_uses_open_quantity_and_never_approves_a_new_price():
    proposal = {"material": "CMP-ECP-001", "currency": "EUR", "current_price": 4.20,
                "new_price": 4.25, "valid_from": "2026-07-01"}
    store.add_all([
        contract(), m.Material(component_id="CMP-ECP-001", category="Castings"),
        order(unit_price=4.2, requested_date=date(2026, 8, 1)),
        order(2, unit_price=4.2, requested_date=date(2026, 6, 30)),
        m.Document(path="list.xlsx", source="list.xlsx", kind="price_notice",
                   supplier_id="SUP-0001", extracted={"rows": [proposal]}),
        m.GoodsReceipt(po_number="PO-7", po_line=1, gr_number="gr-5", qty_received=400,
                       supplier_id="SUP-0001", material_id="CMP-ECP-001"),
    ])
    row, = run_guard()
    assert row.po_line == 1 and row.exposure == 30 and row.details["remaining"] == 600
    assert row.details["blocked"] and row.kind == "unilateral_notice"
    assert all(p.unit_price == 4.2 for p in store.all_rows(m.PurchaseOrder))
    assert not store.all_rows(m.OutboxMessage)


def test_pp07_combines_line_increases_without_double_counting_the_same_quote():
    # 49,800 + two increases of 100 reaches the exact 50,000 boundary.
    changes = [m.OrderConfirmation(po_number="PO-7", po_line=line, supplier_id="SUP-0001",
                material_id="CMP-ECP-001", unit_price=25, currency="EUR", source=f"oa-{line}.pdf",
                delivery_date=date(2026, 8, 1)) for line in (1, 2)]
    proposal = {"material": "CMP-ECP-001", "currency": "EUR", "current_price": 24.9,
                "new_price": 25, "valid_from": "2026-07-01"}
    store.add_all([
        m.Material(component_id="CMP-ECP-001", category="Castings"),
        order(unit_price=24.9, requested_date=date(2026, 6, 30)),
        order(2, unit_price=24.9, requested_date=date(2026, 6, 30)),
        *changes,
        m.Document(path="list.xlsx", source="list.xlsx", kind="price_notice",
                   supplier_id="SUP-0001", extracted={"rows": [proposal]}),
    ])
    audits = run_guard()
    assert len(audits) == 4
    assert {row.kind for row in audits} == {"confirmation_price_drift", "unilateral_notice"}
    assert all(row.approver == "Head of Procurement" and row.details["po_value_eur"] == 49800 and
               row.details["approval_value_eur"] == 50000 and row.exposure == 100 for row in audits)
    assert all(row.details["latest_delivery"] == "2026-08-01" for row in audits if row.kind == "unilateral_notice")


def test_undated_notice_needs_review_without_manufacturing_exposure():
    proposal = {"material": "CMP-ECP-001", "currency": "EUR", "current_price": 4.2,
                "new_price": 4.25, "valid_from": "2026-07-01"}
    store.add_all([
        m.Material(component_id="CMP-ECP-001", category="Castings"), order(unit_price=4.2),
        m.Document(path="list.xlsx", source="list.xlsx", kind="price_notice",
                   supplier_id="SUP-0001", extracted={"rows": [proposal]}),
    ])
    row, = run_guard()
    assert row.kind == "unilateral_notice" and row.details["blocked"]
    assert row.details["latest_delivery"] is None and row.exposure is None
