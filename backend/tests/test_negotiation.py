from datetime import date
from types import SimpleNamespace as Record

from fastapi.testclient import TestClient

from backend import system
from backend.agents.ingest_docs import parse_ecn_pdf
from backend.agents.negotiation import _paths, _exact
from backend.app.main import app
from backend.core.config import REPO_ROOT


def test_wrapped_use_up_is_scoped_to_its_own_part():
    text = """Engineering change notice effective 2026-12-14
    ECN-2026-118 CMP-ECP-003 Wheel B C Parts in stock and purchase orders placed
    before the effective date may be
    used up. New purchase orders to rev. C only.
    ECN-2026-119 CMP-ECP-011 Label A B Old labels may not be used up.
    Reason
    ECN-2026-119: Label revised."""
    assert [r["use_up_old_rev"] for r in parse_ecn_pdf(text)] == [True, False]


def test_two_trackers_do_not_create_two_routes():
    a = dict(id="123", supplier_id="firm", source="erp", status="booked", origin="A")
    result = _paths({"inbound": [a, {**a, "source": "tracker", "origin": "B"}]}, {"firm"})
    assert len(result) == 1 and result[0]["origin"] is None
    assert len(result[0]["sources"]) == 2


def test_multiple_or_differently_priced_confirmations_need_review():
    order = dict(currency="USD", quantity=8, date=date(2027, 1, 1), unit_price=3.0)
    pdf = Record(currency="USD", quantity=8, delivery_date=date(2027, 1, 1), unit_price=3.0)
    assert _exact(order, [pdf]) is pdf
    assert not _exact(order, [pdf, pdf])
    assert not _exact({**order, "unit_price": 5}, [pdf])


def test_live_sources_and_price_revision():
    api = TestClient(app)
    assert api.get("/api/atlas/negotiation").json()["data"] is None
    result = system.run_full(data_root=REPO_ROOT / "challenge/acme-data", label="Negotiation test")
    assert result["status"] == "completed"
    case = api.get("/api/atlas/negotiation").json()["data"]
    assert len(case["routes"]) == 7 and all(x["origin"] == "CNYTN" for x in case["routes"])
    assert case["volume"] == 1752000 and case["floor"] == 20
    assert case["renewal"]["deadline"] == "2026-12-15"
    assert case["change"]["useUp"] and case["change"]["revision"] == "C"
    assert sum(x["quantity"] for x in case["prior"] if x["revision"] == "B") == 87000
    claims = case["exposure"]
    assert len(claims) == 25 and sum(x["difference"] for x in claims) == 88628350
    matched = [x for x in claims if x["confirmation"]]
    assert len(matched) == 22 and sum(x["difference"] for x in matched) == 79357450

    from backend.core import models as m
    from backend.core.store import session
    from sqlmodel import select
    with session() as db:
        doc = db.exec(select(m.Document).where(m.Document.path == case["letter"])).one()
        doc.text = doc.text.replace("6.85 CNY", "6.95 CNY")
        db.add(doc)
        db.commit()
    changed = api.get("/api/atlas/negotiation").json()["data"]
    assert sum(x["difference"] for x in changed["exposure"]) == 88628350 + 225500 * 10


def test_use_up_covers_prior_orders_only():
    from backend.agents.reconciler_rules import build_context, check_revision_gate
    from backend.core import models as m
    from backend.core.store import add_all
    rule = """Engineering change notice effective 2026-12-14
    ECN-2026-118 CMP-ECP-003 Wheel B C Parts in stock and purchase orders placed
    before the effective date may be used up. New purchase orders to rev. C only."""
    add_all([m.Document(path="rule.pdf", text=rule),
             m.EngineeringChange(change_id="ECN-2026-118", child_id="CMP-ECP-003", rev_old="B", rev_new="C",
                                 effective_from=date(2026, 12, 14), source="rule.pdf", use_up_old_rev=False)])
    for d, r in [(13, "B"), (14, "B"), (15, "C")]:
        params = dict(po_number=str(d), material_id="CMP-ECP-003", supplier_id="seller", po_line=1)
        add_all([m.PurchaseOrder(**params, order_date=date(2026, 12, d), source="po.csv", status="open"),
                 m.OrderConfirmation(**params, revision=r, source="oa.pdf")])
    assert [r.po_number for r in check_revision_gate(build_context())] == ["14"]
