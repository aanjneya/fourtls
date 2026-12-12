"""One case from approval to learning and a later planning run, using isolated mail."""
from datetime import timedelta
from unittest.mock import Mock

import pytest
from fastapi.testclient import TestClient

from backend import system
from backend.app.main import app
from backend.core import bids, config, events, llm, mail, models as m, store

ROOT = "/api/negotiation/cases"
FUTURE = str(bids.today() + timedelta(days=60))
BUYER = {"buyer": "Procurement"}
S1, S2 = "V1", "V2"


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setenv("CHASER_MIN_GAP_MIN", "0")
    config.reset_settings()
    store.add_all([m.Supplier(supplier_id=s, contact_email=f"{s}@example.test",
                              country=country, qualification_status="qualified")
                   for s, country in [(S1, "DE"), (S2, "PL")]] + [
        m.SupplierPartMap(supplier_id=s, component_id="X", share=float(s == S1),
                          lead_time_days=25, unit_price=10, currency="EUR") for s in [S1, S2]
    ] + [m.PurchaseOrder(supplier_id=S1, material_id="X", quantity=100, po_number="P", po_line=10,
                         currency="EUR", unit_price=10)])
    assert not system.emit(events.TRUTH_UPDATED, {})["failures"]
    return TestClient(app)


def _post(c, path, status=200, **body):
    r = c.post(path, json=body)
    assert r.status_code == status, r.text[:700]
    return r.json().get("data")


def _open(c):
    obj = _post(c, ROOT, **BUYER, part_id="X", specification="Rev D", supplier_ids=[S1, S2],
                quantity=52000, additional_quantities=[70000], currency="EUR", deadline=FUTURE)
    return ROOT + "/" + obj["id"]


def _send(c, url, sid, counter=None):
    row = _post(c, url + ("/counter" if counter else "/invite"), **(counter or {"supplier_id": sid}))
    assert row["status"] == "draft"
    assert (S1 if sid == S2 else S2) not in row["body"]
    assert "CONFIRMED | X | Rev D" in row["body"]
    _post(c, f"/api/chaser/drafts/{row['id']}/review", **BUYER, action="approve")
    return row


def _line(n, price):
    return f"CONFIRMED | X | Rev D | units={n} | landed=EUR {price} | days=14 | capacity=75000 | until={FUTURE}"


def _reply(c, row, price, sender=None, custom=None):
    response = _post(c, "/api/inbox", supplier_id=row["supplier_id"], from_email=sender or row["to_email"],
                     outbox_id=row["id"], body=custom or (_line(52000, price)+"\n"+_line(70000, price-1)))
    assert not response["failures"]
    return response["inbox_id"]


def _verify(c, url, row, price):
    inbox = _reply(c, row, price)
    case = c.get(url).json()["data"]
    act = next(a for a in case["actions"] if a["supplier_id"] == row["supplier_id"])
    assert len(act["candidates"]) == 2
    for candidate in act["candidates"]:
        assert candidate["inbox_id"] == inbox
        body = dict(candidate, **BUYER, confirmed_landed=True)
        for change in ({"currency": "USD"}, {"quantity": 100}, {"lead_days": 15}, {"specification": "Rev C"},
                       {"capacity": 52000}, {"unit_price": 14}, {"evidence": "changed price"}):
            _post(c, url + "/offers", 422, **{**body, **change})
        case = _post(c, url + "/offers", **body)
        _post(c, url + "/offers", 409, **body)
    return case


def test_private_counteroffer_to_portfolio_and_next_negotiation(client, monkeypatch):
    url = _open(client)
    first = _send(client, url, S1)
    _post(client, url + "/invite", 409, supplier_id=S1)
    assert not _verify(client, url, first, 10)["recommendation"]
    second = _send(client, url, S2)
    result = _verify(client, url, second, 9)
    assert result["recommendation"]["inbox_id"] == 2
    monkeypatch.setitem(llm._MOCKS, "choose_tactic", lambda **kwargs: {"index": 0})
    advice = _post(client, url + "/advice", supplier_id=S2)
    assert advice["source"] == "model_selection" and advice["headroom"]["part_id"] == "X"
    counter = advice["counter"]
    assert counter["target_price"] == 8
    _post(client, url + "/counter", 422, **dict(counter, target_price=11))
    third = _send(client, url, S2, counter)
    assert "8.0 EUR" in third["body"] and counter["strategy"] not in third["body"]
    _reply(client, second, 1)  # late response cannot close or change an active counteroffer
    current = client.get(url).json()["data"]
    assert not current["recommendation"] and current["actions"][1]["outbox_id"] == third["id"]
    _post(client, url + "/close", 409, **BUYER, reason="Timeout")
    result = _verify(client, url, third, 8)
    assert result["recommendation"]["inbox_id"] == 4
    _post(client, url + "/close", 409, **BUYER, reason="Old price", preferred_inbox_id=2)
    decision = dict(**BUYER, reason="Check PPAP before any award", preferred_inbox_id=4,
                    outcomes=[dict(supplier_id=S2, strategy=counter["strategy"], worked=True)])
    closed = _post(client, url + "/close", **decision)
    assert closed["status"] == "closed" and not closed["refresh"]["failures"]
    _post(client, url + "/close", 409, **decision)
    profile = client.get("/api/profiles/suppliers/V2").json()["data"]
    memory = profile["metrics"]["materials"]["X"]
    assert memory["flexibility_pct"] == 100 and memory["median_price_reduction_pct"] == 11.11
    assert memory["score_inputs"]["price_flexibility"]["successes"] == 1
    assert "reviewed_negotiations" not in memory["score_inputs"]
    assert counter["strategy"] in memory["playbook"][0]
    assert counter["strategy"] in _post(client, _open(client) + "/advice", supplier_id=S2)["playbook"][0]
    assert len(store.all_rows(m.NegotiationOutcome)) == 1
    assert store.all_rows(m.PurchaseOrder)[0].unit_price == 10
    projection = _post(client, "/api/sourcing/optimize", parts={"X": {"annual_units": 52000,
          "current_landed": {S1: dict(unit_price=10, currency="EUR", source="accounting")}}},
          annual_revenue_eur=1000000)
    option = projection["proposals"]["cheapest"]
    assert option["net_12m_eur"] > 0 and option["margin_delta_pp"] > 0
    assert option["changes"][0]["case_ids"] == [closed["id"]]


def test_unconfirmed_mail_mismatch_and_withdrawal(client):
    url = _open(client)
    row = _send(client, url, S1)
    _reply(client, row, 9, sender="other@example.test")
    assert client.get(url).json()["data"]["actions"][0]["status"] == "approved"
    for text in ["We will try.", "On Mon wrote:\n"+_line(52000, 7), _line(52000, 8)+"\n"+_line(52000, 9)]:
        _reply(client, row, 9, custom=text)
        assert not client.get(url).json()["data"]["actions"][0]["candidates"]
    _verify(client, url, row, 8)
    with store.session() as db:
        assert len(bids.current_bids(db)) == 2
    _reply(client, row, 9, custom="Withdrawing the previous quote.")
    with store.session() as db:
        assert not bids.current_bids(db)


def test_same_brief_is_reviewed_and_offline_cannot_send_live(client, monkeypatch):
    url = "/api/negotiation/brief/V1"
    brief = client.get(url).json()["data"]
    row = _post(client, url + "/draft")
    assert row["body"] == brief["draft"]
    monkeypatch.setenv("MOCK_MODE", "false")
    monkeypatch.setenv("CHASER_SEND", "true")
    monkeypatch.setattr(mail, "send", Mock())
    monkeypatch.setattr(mail, "is_configured", lambda: True)
    config.reset_settings()
    _post(client, f"/api/chaser/drafts/{row['id']}/review", 409, action="approve", **BUYER)
    mail.send.assert_not_called()
    _post(client, ROOT+"?mock=1", 409, **BUYER, part_id="X", supplier_ids=[S1], quantity=100,
          deadline=FUTURE, currency="EUR", specification="X")


def test_use_supplier_memory_and_protect_short_replenishment_window(client):
    _post(client, "/api/profiles/suppliers/V1/strategy", strategy="Agree a rolling forecast", worked=True)
    url = _open(client)
    first = _send(client, url, S1)
    assert "compare offers" in first["body"]
    _verify(client, url, first, 9)
    store.add_all([m.StockLot(material_id="X", snapshot_date=bids.today(), quantity=1, batch="A"),
                   m.BomLine(parent_id="FG", child_id="X", qty_per=1),
                   m.Product(product_id="FG", weekly_plan_qty=100)])
    advice = _post(client, url + "/advice", supplier_id=S1)
    assert "rolling forecast" in advice["playbook"][0]
    assert advice["headroom"]["negotiation_days"] == 0 and not advice["counter"]


def test_new_correspondence_after_closure_retires_standing_price(client):
    url = _open(client)
    first = _send(client, url, S1)
    _verify(client, url, first, 9)
    other = _send(client, url, S2)
    _verify(client, url, other, 11)
    _post(client, url + "/close", **BUYER, reason="Investigate release", preferred_inbox_id=1)
    _reply(client, first, 9, custom="Quote withdrawn")
    with store.session() as db:
        assert {o["supplier_id"] for o in bids.current_bids(db)} == {S2}


def test_memo_choice_opens_a_real_acme_inquiry_but_never_awards(client, monkeypatch):
    from datetime import date
    monkeypatch.setattr(bids, "today", lambda: date(2026, 12, 12))
    from backend.core.config import REPO_ROOT
    assert not system.run_full(data_root=REPO_ROOT / "challenge/acme-data")["failures"]
    report = client.get("/api/sourcing/optimize").json()["data"]
    option = next(o for o in report["options"] if o["part_id"] == "CMP-ECP-003")
    inquiry = dict(option["inquiry"], **BUYER, specification="PPS GF40 planning exercise", deadline="2026-12-18")
    _post(client, ROOT, 422, **dict(inquiry, supplier_ids=["SUP-0029"]))
    _post(client, ROOT, 422, **dict(inquiry, quantity=1))
    _post(client, ROOT, 422, **dict(inquiry, additional_quantities=[]))
    case = _post(client, ROOT, **inquiry)
    row = _post(client, ROOT + "/" + case["id"] + "/invite", supplier_id="SUP-0029")
    assert row["status"] == "draft" and "SUP-0019" not in row["body"]
    assert all(str(n) in row["body"] for n in inquiry["additional_quantities"])


def test_repeated_case_learns_from_verified_counter_without_extra_feedback(client):
    url = _open(client)
    _verify(client, url, _send(client, url, S1), 10)
    _verify(client, url, _send(client, url, S2), 9)
    target = _post(client, url + "/advice", supplier_id=S2)["counter"]
    _verify(client, url, _send(client, url, S2, target), 8)
    result = _post(client, url + "/close", **BUYER, reason="Review release", preferred_inbox_id=3)
    assert any(e["action"] == "target_checked" and e["worked"] for e in result["timeline"])
    outcome, = store.all_rows(m.NegotiationOutcome)
    assert outcome.supplier_id == S2 and outcome.worked and outcome.strategy == target["strategy"]
    assert "1/1" in _post(client, _open(client) + "/advice", supplier_id=S2)["playbook"][0]


def test_comparable_rfq_prepares_once_and_keeps_threads_private(client, monkeypatch):
    from datetime import date
    from backend.core.config import REPO_ROOT

    monkeypatch.setattr(bids, "today", lambda: date(2026, 12, 12))
    assert not system.run_full(data_root=REPO_ROOT / "challenge/acme-data")["failures"]
    path = "/api/negotiation/comparable-rfq/CMP-ECP-003"
    assert client.get(path).json()["data"]["case_id"] is None
    first = _post(client, path)
    assert first["delivery"] == "offline" and first["assigned"]
    assert any(row["status"] == "draft" for row in first["suppliers"]), first
    assert first == _post(client, path) == client.get(path).json()["data"]
    case = client.get(ROOT + "/" + first["case_id"]).json()["data"]
    assert len(case["supplier_ids"]) == 2 and case["additional_quantities"]
    assert [event["action"] for event in case["timeline"][:2]] == ["opened", "chaser_assigned"]
    assert {event["supplier_id"] for event in case["timeline"][2:]} == set(case["supplier_ids"])
    assert len(case["timeline"]) == 4
    for event in case["timeline"][2:]:
        if event["action"] == "invite_blocked":
            status = next(row for row in first["suppliers"] if row["supplier_id"] == event["supplier_id"])
            assert status["status"] is None and status["next"]
            continue
        assert event["action"] == "invite"
        with store.session() as db:
            row = db.get(m.OutboxMessage, event["outbox_id"])
            assert row.sent_at is None
            assert all(sid not in row.body for sid in case["supplier_ids"])


def test_agent_resumes_only_assigned_requests_after_existing_thread_clears(client):
    from backend.app.rounds import resume_comparable_requests

    url = _open(client)
    path = "/api/negotiation/comparable-rfq/X"
    existing, = store.add_all([m.OutboxMessage(supplier_id=S2, status="sent", subject="Existing request")])

    resume_comparable_requests()
    assert not client.get(path).json()["data"]["assigned"]
    assert len(store.all_rows(m.OutboxMessage)) == 1

    handoff = _post(client, path)
    assert handoff["assigned"]
    assert [row["status"] for row in handoff["suppliers"]] == ["draft", None]
    assert "waiting on the existing supplier conversation" in handoff["suppliers"][1]["next"]
    resume_comparable_requests()
    assert len(store.all_rows(m.OutboxMessage)) == 2

    with store.session() as db:
        db.get(m.OutboxMessage, existing.id).status = "replied"
        db.commit()
    resume_comparable_requests()
    resume_comparable_requests()

    status = client.get(path).json()["data"]
    assert status["case_id"] == handoff["case_id"]
    assert [row["status"] for row in status["suppliers"]] == ["draft", "draft"]
    case = client.get(url).json()["data"]
    assert [event["supplier_id"] for event in case["timeline"] if event["action"] == "invite"] == [S1, S2]


def test_unpriced_reply_creates_review_steps_without_acceptance(client):
    url = _open(client)
    draft = _send(client, url, S1)
    body = ("Please send the revision D drawing. A new tool insert will take four weeks. "
            "We need to confirm annual capacity. We quote FOB only.")
    _reply(client, draft, 0, custom=body)
    case = client.get(url).json()["data"]
    assert not case["offers"] and not case["recommendation"]
    flags = case["actions"][0]["review_flags"]
    assert [f["check"] for f in flags] == ["drawing", "tooling", "capacity", "delivery_basis"]
    assert all(f["excerpt"] in body for f in flags)
    advice = _post(client, url + "/advice", supplier_id=S1)
    assert not advice["counter"] and flags[0]["action"] in advice["rationale"]
    assert not bids.review_flags("Thanks.\n> Please send the revision D drawing.")
