from fastapi.testclient import TestClient

from backend import system
from backend.app.main import app
from backend.core import events, models as m, store


def test_change_detection_and_recovery(monkeypatch):
    from backend.agents import opportunities
    client = TestClient(app)
    url = "/api/sourcing/opportunities"

    def read():
        return client.get(url).json()["data"]

    assert read()["state"] == "pending"
    store.add_all([m.SupplierPartMap(supplier_id=s, component_id="P", share=q, unit_price=p,
                                   currency="EUR", lead_time_days=d)
                  for s, q, p, d in [("A", 1, 10, 21), ("B", 0, 9, 14)]] +
                  [m.Product(product_id="FG", weekly_plan_qty=1000),
                   m.BomLine(parent_id="FG", child_id="P")])

    def scan():
        assert not system.emit(events.OFFER_VERIFIED, {})["failures"]
        return read()

    first = scan()
    assert first["state"] == "current"
    assert first["last_change"]["opened"] == ["P/cost", "P/time"]
    assert first["opportunities"][0]["annual_gross"]["amount"] == 52000
    assert scan()["last_change"] == first["last_change"]
    with monkeypatch.context() as patch:
        def fail(*args):
            raise ValueError("Too many combinations")
        patch.setattr(opportunities, "optimize", fail)
        stale = scan()
        assert stale["state"] == "stale" and stale["opportunities"] == first["opportunities"]
    with store.session() as db:
        b = db.exec(store.select(m.SupplierPartMap).where(m.SupplierPartMap.supplier_id == "B")).one()
        b.unit_price = 12
        db.commit()
    latest = scan()
    assert latest["state"] == "current"
    assert latest["last_change"]["withdrawn"] == ["P/cost"]
    assert latest["last_change"]["revised"] == ["P/time"]
    assert not store.all_rows(m.OutboxMessage)


def test_quote_revision_and_engineering_change_in_new_annual_inquiry(monkeypatch):
    from datetime import date
    from backend.core import bids
    monkeypatch.setattr(bids, "today", lambda: date(2026, 12, 12))
    part = "CMP-ABC-012"
    store.add_all([m.SupplierPartMap(supplier_id=s, component_id=part, share=.5, currency="EUR",
                                   lead_time_days=15, unit_price=10) for s in ("A", "B")] + [
        m.EngineeringChange(change_id="CHG-5", child_id=part, rev_new="D", rev_old="C",
                            effective_from=date(2026, 12, 14), use_up_old_rev=True, source="release.pdf"),
        m.Alias(kind="part", alias="W-100", canonical_id=part),
        m.Document(path="quote.pdf", supplier_id="A", text="Quotation 2027 W-100 is quoted to\ndrawing rev. C."),
        m.Document(path="memo", text=f"No source below 20%. ({part}): about 10,000 pieces in 2027")])
    assert not system.emit(events.TRUTH_UPDATED, {})["failures"]
    c = TestClient(app)
    alerts = c.get("/api/sourcing/opportunities").json()["data"]["opportunities"]
    conflict, = [a for a in alerts if a["reason"] == "revision"]
    assert conflict["evidence"] == ["quote.pdf", "release.pdf"]
    req = c.post("/api/sourcing/roadmap", json={}).json()["data"]["requests"][0]
    assert "rev. D" in req["action"]
    proposals = c.get("/api/sourcing/optimize").json()["data"]["options"][0]["proposals"]
    assert proposals and all(p["annual_savings_native"] is None and p["lead_days_saved"] is None
                             and p["margin_delta_pp"] is None for p in proposals)
    body = dict(req["inquiry"], buyer="Buyer", deadline="2026-12-18")
    url = "/api/negotiation/cases"
    assert c.post(url, json=dict(body, specification="Widget rev. C")).status_code == 422
    assert c.post(url, json=dict(body, specification="Widget")).json()["data"]["specification"] == "Widget rev. D"
