"""Private buyer follow-up. Every test uses a new offline workspace."""
from datetime import date, timedelta

import pytest
from fastapi.testclient import TestClient

from backend.app.main import app
from backend.agents.reply_review import interpret
from backend.core import bids, config, models as m, store


@pytest.fixture
def inquiry(monkeypatch):
    monkeypatch.setenv("CHASER_MIN_GAP_MIN", "0")
    config.reset_settings()
    store.add_all([m.Supplier(supplier_id="A", contact_email="a@example.test"),
                   m.SupplierPartMap(supplier_id="A", component_id="P", share=1,
                                     currency="EUR", lead_time_days=14, unit_price=10)])
    with TestClient(app) as c:
        created = c.post("/api/negotiation/cases", json=dict(part_id="P", specification="Rev D",
            quantity=100, additional_quantities=[200], currency="EUR", buyer="Test",
            deadline=str(bids.today() + timedelta(days=14)), supplier_ids=["A"]))
        url = "/api/negotiation/cases/" + created.json()["data"]["id"]
        row = c.post(url + "/invite", json={"supplier_id": "A"}).json()["data"]
        approve(c, row)
        yield c, url, row


def approve(c, row):
    reviewed = c.post(f"/api/chaser/drafts/{row['id']}/review", json=dict(buyer="Test", action="approve"))
    assert reviewed.json()["data"]["status"] == "approved"


def reply(c, row, text):
    received = c.post("/api/inbox", json=dict(from_email="a@example.test", outbox_id=row["id"],
                                               supplier_id="A", body=text))
    assert not received.json()["data"]["failures"]


def review(c, url):
    data = c.get(url + "/review").json()["data"]
    assert data["buyer_approval_required"]
    supplier, = data["suppliers"]
    return supplier


def tier(units, price):
    return (f"CONFIRMED | P | Rev D | units={units} | landed=EUR {price} | "
            f"days=14 | capacity=500 | until={bids.today()+timedelta(days=30)}")


def test_tooling_and_revision_are_review_only(inquiry):
    c, url, row = inquiry
    text = ("Our offer applies to drawing revision B. We have not received the revision D drawing. "
            "Our quote is EUR 3.50 per unit, FOB Busan. "
            "A new tool insert will take four weeks. The tool insert cost is USD 18,000.")
    reply(c, row, text)
    info = review(c, url)
    assert info["move"] == "engineering" and info["quoted_revision"] == "B"
    assert info["requested_revision"] == "D" and info["delivery_term"] == "FOB"
    assert info["tooling"] == dict(currency="USD", amount=18000, additional_weeks=4)
    assert info["indicative_price"] == dict(currency="EUR", amount=3.5)
    assert all(f["excerpt"] in text for f in info["evidence"])
    assert "drawing_release" in info["missing_terms"]
    assert info["counter"] is None and info["clarification"] is None
    assert c.post(url + "/invite", json={"supplier_id": "A"}).status_code == 409
    assert len(store.all_rows(m.OutboxMessage)) == 1
    assert c.get(url).json()["data"]["offers"] == []


def test_promise_blocks_until_day_after_then_clarifies_privately(inquiry, monkeypatch):
    c, url, row = inquiry
    promised = bids.today() + timedelta(days=3)
    reply(c, row, f"We need to confirm capacity. We will reply by {promised}. FOB only.\n"
                  f"On Monday, someone wrote:\n {tier(100, 8)}")
    assert review(c, url)["move"] == "wait"
    assert c.post(url + "/invite", json={"supplier_id":"A"}).status_code == 409
    monkeypatch.setattr(bids, "today", lambda: promised + timedelta(days=1))
    info = review(c, url)
    assert info["move"] == "clarify" and info["promised_reply_by"] == str(promised)
    msg = c.post(url + "/invite", json={"supplier_id":"A"}).json()["data"]
    assert msg["status"] == "draft" and info["clarification"] in msg["body"]
    assert "annual quantities can your plant reserve" in msg["body"]
    assert "excluded freight" in msg["body"] and "EUR 8" not in msg["body"]
    assert review(c, url)["move"] == "review_draft"


@pytest.mark.parametrize("warning, move", [
    ("We withdraw our proposal.", "stop"), ("Indicative only.", "clarify"),
    ("We still need to confirm capacity.", "clarify"), ("Our offer applies to revision B.", "engineering"),
    ("Please send the revision D drawing.", "engineering"),
    ("Ocean freight is excluded.", "clarify"), ("Subject to management approval.", "clarify")])
def test_conditional_and_withdrawn_protocol_lines_never_verified(inquiry, warning, move):
    c, url, row = inquiry
    reply(c, row, warning + "\n" + tier(100, 7))
    assert not c.get(url).json()["data"]["actions"][0]["candidates"]
    info = review(c, url)
    assert info["move"] == move and "landed_price" in info["missing_terms"]
    if move == "stop":
        assert c.post(url + "/invite", json={"supplier_id":"A"}).status_code == 409


def test_already_answered_counter_is_not_repeated(inquiry):
    c, url, row = inquiry
    for attempt in (1, 2):
        reply(c, row, tier(100, 10) + "\n" + tier(200, 8))
        assert review(c, url)["move"] == "verify"
        for candidate in c.get(url).json()["data"]["actions"][0]["candidates"]:
            assert c.post(url + "/offers", json=dict(candidate, buyer="Test", confirmed_landed=True)).is_success
        info = review(c, url)
        assert info["rounds"] == attempt
        if attempt == 1:
            assert info["move"] == "counter"
            target = info["counter"]
            row = c.post(url + "/counter", json=target).json()["data"]
            approve(c, row)
        else:
            assert info["move"] == "compare" and not info["counter"]
            assert c.post(url + "/counter", json=target).status_code == 409
    assert len(store.all_rows(m.OutboxMessage)) == 2


def test_ambiguous_prices_and_promise_rollover():
    data = interpret("We will respond by 5 January. Price EUR 5 per unit. "
                     "Our offer is EUR 7 per unit.\n> Tool cost is EUR 1500.", "Rev E", date(2026, 12, 27))
    assert data["promised_reply_by"] == "2027-01-05"
    assert data["indicative_price"] is None and data["tooling"] is None


@pytest.mark.parametrize("text, expected", [
    ("Wir melden uns bis zum 18. Dezember 2026.", "2026-12-18"),
    ("Ich werde Ihnen spätestens bis zum 18.12.2026 antworten.", "2026-12-18"),
    ("我们将于2026年12月18日回复。", "2026-12-18"),
    ("收到内部确认后，我会在 12 月 18 日前以您要求的格式回复。\n"
     "Wir antworten bis zum 18. Dezember.\nWe will reply by 18 December.", "2026-12-18"),
    ("我们会在1月5日前答复。", "2027-01-05"),
    ("Wir werden Ihnen bis zum 18.12.2026 nicht antworten.", None),
    ("Wir liefern bis zum 18. Dezember 2026.", None),
    ("Bitte antworten Sie bis zum 18. Dezember.", None),
    ("Falls es klappt, wir melden uns bis zum 18. Dezember.", None),
    ("请在12月18日前回复。我们可能于12月18日答复。", None),
    ("我们会在12月18日前发货。", None),
    ("如果获批，我们会在12月18日前回复。", None),
    ("我们将于2026年12月35日回复。", None),
    ("We will send the shipment by 18 December.", None),
    ("Danke.\nAm 10.12.2026 schrieb Frau Meyer:\nWir melden uns bis 18. Dezember.", None),
])
def test_multilingual_response_dates_only_from_supplier_commitments(text, expected):
    info = interpret(text, "Rev D", date(2026, 12, 12))
    assert info["promised_reply_by"] == expected
    assert len([e for e in info["evidence"] if e["check"] == "promise"]) == int(bool(expected))


@pytest.mark.parametrize("text, currency", [
    ("Unser Angebot gilt für Zeichnungsstand B. Wir haben die Zeichnung D noch nicht erhalten. "
     "Der Werkzeugeinsatz dauert vier Wochen. Die Werkzeugkosten betragen 18.000,00 EUR. "
     "Fracht und Zoll sind nicht enthalten.", "EUR"),
    ("我们的报价适用于图纸版本B。我们尚未收到版本D图纸。版本D需要新的模具镶件，预计需要约四周。"
     "模具镶件费用为USD 18,000。运费另计。", "USD"),
    ("报价基于图纸版本B。请发送版本D图纸。模具费为18,000美元。模具镶件需4周。不含运费。", "USD"),
])
def test_revision_tooling_and_excluded_costs_block_protocol_verification(inquiry, text, currency):
    c, url, row = inquiry
    reply(c, row, text + "\n" + tier(100, 8))
    info = review(c, url)
    assert info["move"] == "engineering" and info["quoted_revision"] == "B"
    assert info["tooling"] == {"amount": 18000, "currency": currency, "additional_weeks": 4}
    assert {"drawing_release", "tooling_approval", "logistics_costs"} <= set(info["missing_terms"])
    assert not c.get(url).json()["data"]["actions"][0]["candidates"]


@pytest.mark.parametrize("text, move", [
    ("Wir ziehen unser Angebot zurück.", "stop"), ("我们撤回本次报价。", "stop"),
    ("Unser Angebot gilt für Zeichnungsrevision B.", "engineering"),
    ("我们的报价适用于图纸版本B。", "engineering"),
    ("Frachtkosten sind nicht enthalten.", "clarify"), ("不包含海运费。", "clarify"),
    ("价格仅供参考。", "clarify"), ("Angebot freibleibend.", "clarify"),
])
def test_multilingual_warning_blocks_candidate(inquiry, text, move):
    c, url, row = inquiry
    reply(c, row, text + "\n" + tier(100, 8))
    assert review(c, url)["move"] == move
    assert not c.get(url).json()["data"]["actions"][0]["candidates"]


def test_conflicting_bilingual_dates_hold_outreach(inquiry):
    c, url, row = inquiry
    first = bids.today() + timedelta(days=1)
    second = first + timedelta(days=1)
    reply(c, row, f"Wir melden uns bis zum {first:%d.%m.%Y}.\n我们会在{second:%Y年%m月%d日}前回复。")
    info = review(c, url)
    assert info["move"] == "escalate" and info["promised_reply_by"] is None
    assert c.post(url + "/invite", json={"supplier_id": "A"}).status_code == 409


def test_conflicting_tooling_and_unknown_prose_stay_unverified(inquiry):
    info = interpret("Werkzeugkosten: 9.000 EUR. 模具费为18,000美元。", "Rev D", bids.today())
    assert info["tooling"]["amount"] is None and info["tooling"]["currency"] is None
    c, url, row = inquiry
    reply(c, row, "Wir bestätigen 100 Einheiten für 8 EUR.\n我们不会撤回报价。")
    assert review(c, url)["move"] == "clarify"
    assert not c.get(url).json()["data"]["offers"]
