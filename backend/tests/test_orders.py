"""Tests for Walter's real competitive multi-supplier SMTP/IMAP New Order workflow.

Like test_chaser_autonomy.py, SMTP/IMAP transport and LLM calls are stubbed so tests exercise
100% of the real live code paths without sending external emails.
"""
from datetime import date
from unittest.mock import Mock

import pytest
from fastapi.testclient import TestClient

from backend.app.main import app
from backend.core import config, llm, mail, store
from backend.core.mail import IncomingMail
from backend.core.models import (
    EngineeringChange,
    Material,
    OutboxMessage,
    PurchaseOrder,
    RiskScore,
    Supplier,
    SupplierPartMap,
    SupplierProfile,
)


@pytest.fixture
def seed_acme():
    store.add_all([
        Material(component_id="CMP-ECP-003", description="Impeller (PPS GF40)", category="Motor Parts", drawing_rev="C", source="acme/master/components.csv"),
        Material(component_id="CMP-ECP-001", description="Motor Control Board MCB-48 (ECP-48 / ECP-HV)", category="Electronics", drawing_rev="A", source="acme/master/components.csv"),
        Material(component_id="CMP-ECP-009", description="Shipping Carton with Insert", category="Packaging & Print", drawing_rev="A", source="acme/master/components.csv"),
        EngineeringChange(change_id="ECN-2026-118", child_id="CMP-ECP-003", rev_old="B", rev_new="C", effective_from=date(2026, 12, 14), source="acme/context/engineering_change_ECN-2026-118_119.pdf"),
        Supplier(supplier_id="SUP-0019", name="Dongguan Precision Housings", city="Dongguan", country="CN", currency="CNY", qualification_status="qualified", contact_name="Chen Jie", contact_email="chen.jie.dg-precision@suppliers.juliansibbing.de"),
        Supplier(supplier_id="SUP-0029", name="Guangzhou ProRotor", city="Guangzhou", country="CN", currency="CNY", qualification_status="qualified", contact_name="Lin Hui", contact_email="lin.hui.prorotor@suppliers.juliansibbing.de"),
        Supplier(supplier_id="SUP-0010", name="Hwaseong Electronics", city="Hwaseong", country="KR", currency="USD", qualification_status="qualified", contact_name="Seo-yeon Kim", contact_email="sy.kim.hwaseong-electronics@suppliers.juliansibbing.de"),
        Supplier(supplier_id="SUP-0011", name="Boise Semi", city="Boise", country="US", currency="USD", qualification_status="qualified", contact_name="Megan Ortiz", contact_email="m.ortiz.boise-semi@suppliers.juliansibbing.de"),
        Supplier(supplier_id="SUP-0028", name="Karton Nowak", city="Krakow", country="PL", currency="EUR", qualification_status="qualified", contact_name="Agnieszka Nowak", contact_email="a.nowak.karton-nowak@suppliers.juliansibbing.de"),
        SupplierPartMap(supplier_id="SUP-0019", component_id="CMP-ECP-003", lead_time_days=70, unit_price=6.09, currency="CNY", share=0.6),
        SupplierPartMap(supplier_id="SUP-0029", component_id="CMP-ECP-003", lead_time_days=56, unit_price=5.72, currency="CNY", share=0.4),
        SupplierPartMap(supplier_id="SUP-0010", component_id="CMP-ECP-001", lead_time_days=63, unit_price=9.80, currency="USD", share=0.7),
        SupplierPartMap(supplier_id="SUP-0011", component_id="CMP-ECP-001", lead_time_days=28, unit_price=10.20, currency="USD", share=0.3),
        SupplierPartMap(supplier_id="SUP-0028", component_id="CMP-ECP-009", lead_time_days=21, unit_price=0.42, currency="EUR", share=1.0),
        SupplierProfile(supplier_id="SUP-0019", on_time_pct=86.0, avg_slip_days=2.1),
        SupplierProfile(supplier_id="SUP-0029", on_time_pct=78.8, avg_slip_days=4.3),
        SupplierProfile(supplier_id="SUP-0010", on_time_pct=91.0, avg_slip_days=1.2),
        SupplierProfile(supplier_id="SUP-0011", on_time_pct=94.5, avg_slip_days=0.6),
        RiskScore(entity_type="supplier", entity_id="SUP-0019", grade=3, rating="A"),
        RiskScore(entity_type="supplier", entity_id="SUP-0029", grade=4, rating="BBB"),
        RiskScore(entity_type="supplier", entity_id="SUP-0010", grade=2, rating="AA"),
        RiskScore(entity_type="supplier", entity_id="SUP-0011", grade=2, rating="AA"),
    ])


@pytest.fixture
def live_env(monkeypatch, seed_acme):
    monkeypatch.setenv("MOCK_MODE", "false")
    monkeypatch.setenv("CHASER_SEND", "true")
    monkeypatch.setenv("OPENAI_API_KEY", "test-key")
    monkeypatch.setenv("MAIL_ADDRESS", "buyer@acme.test")
    monkeypatch.setenv("MAIL_PASSWORD", "app-pass")
    monkeypatch.setenv("SMTP_HOST", "smtp.test")
    monkeypatch.setenv("IMAP_HOST", "imap.test")
    config.reset_settings()

    sent_emails = []

    def fake_send(to, subject, body, *, message_id, in_reply_to=""):
        sent_emails.append({"to": to, "subject": subject, "body": body, "message_id": message_id, "in_reply_to": in_reply_to})

    monkeypatch.setattr(mail, "send", fake_send)
    monkeypatch.setattr(mail, "file_sent", Mock())
    monkeypatch.setattr(llm, "extract", lambda *a, **k: None)
    monkeypatch.setattr(llm, "complete", lambda *a, **k: "")
    return TestClient(app), sent_emails


def test_blocks_when_live_env_not_configured(seed_acme):
    client = TestClient(app)
    status = client.get("/api/orders/status").json()["data"]
    assert status["ready"] is False
    assert "MOCK_MODE=false" in status["missing"]
    assert "CHASER_SEND=true" in status["missing"]

    res = client.post("/api/orders", json={"prompt": "Order 50,000 impellers"})
    assert res.status_code == 503


def test_competitive_multi_supplier_live_email_negotiation_and_po_approval(live_env, monkeypatch):
    client, sent = live_env

    # 1. Create order -> sends 2 real parallel SMTP RFQs (Dongguan + ProRotor)
    res = client.post("/api/orders", json={"prompt": "Order 50,000 impellers by Feb 20 under CNY 6.00", "sync": True})
    assert res.status_code == 200
    order = res.json()["data"]
    assert order["stage"] == "negotiating"
    assert order["part_id"] == "CMP-ECP-003"
    assert order["spec"]["required_revision"] == "C"
    assert len(sent) == 2
    recipients = {e["to"] for e in sent}
    assert recipients == {
        "chen.jie.dg-precision@suppliers.juliansibbing.de",
        "lin.hui.prorotor@suppliers.juliansibbing.de",
    }

    dg_mail = next(e for e in sent if "dg-precision" in e["to"])
    pr_mail = next(e for e in sent if "prorotor" in e["to"])

    # 2. Both suppliers reply via IMAP -> Walter automatically picks winner & sends threaded counter-offer
    monkeypatch.setattr(
        mail,
        "fetch_replies",
        lambda mids, contacts, stored=None: [
            IncomingMail(
                uid="1",
                message_id="<reply-dg-1@suppliers.juliansibbing.de>",
                in_reply_to=dg_mail["message_id"],
                references=dg_mail["message_id"],
                from_email=dg_mail["to"],
                subject="Re: " + dg_mail["subject"],
                body="We confirm rev. C compliance at CNY 6.30 per unit with 68 days lead time.",
            ),
            IncomingMail(
                uid="2",
                message_id="<reply-pr-1@suppliers.juliansibbing.de>",
                in_reply_to=pr_mail["message_id"],
                references=pr_mail["message_id"],
                from_email=pr_mail["to"],
                subject="Re: " + pr_mail["subject"],
                body="We can quote CNY 6.10 per unit in 60 days, but rev B only — cannot confirm rev C yet.",
            ),
        ],
    )
    poll1 = client.post("/api/orders/poll").json()["data"]
    assert poll1["matched"] == 2
    assert len(sent) == 3  # 2 RFQs + 1 threaded counter-offer to winner (Dongguan)
    counter_mail = sent[-1]
    assert counter_mail["to"] == dg_mail["to"]
    assert counter_mail["in_reply_to"] == "<reply-dg-1@suppliers.juliansibbing.de>"

    # 3. Winner replies to counter-offer -> Walter moves to awaiting_approval with real savings
    monkeypatch.setattr(
        mail,
        "fetch_replies",
        lambda mids, contacts, stored=None: [
            IncomingMail(
                uid="3",
                message_id="<reply-dg-2@suppliers.juliansibbing.de>",
                in_reply_to=counter_mail["message_id"],
                references=counter_mail["message_id"],
                from_email=dg_mail["to"],
                subject="Re: " + counter_mail["subject"],
                body="Agreed. We can confirm CNY 5.95 per unit for rev. C with 60 days lead time.",
            )
        ],
    )
    poll2 = client.post("/api/orders/poll").json()["data"]
    assert poll2["matched"] == 1
    ready = client.get(f"/api/orders/{order['id']}").json()["data"]
    assert ready["stage"] == "awaiting_approval"
    assert ready["unread"] is True
    assert ready["proposal"]["negotiated_unit_price"] == 5.95
    assert ready["proposal"]["savings_pct"] > 0

    # 4. Buyer approves -> sends real PO confirmation email over SMTP and records Walter PO in /api/atlas
    approved = client.post(f"/api/orders/{order['id']}/approve", json={"buyer": "Felix Brunner"}).json()["data"]
    assert approved["stage"] == "approved"
    assert approved["po_number"].startswith("WLT-")
    assert len(sent) == 4
    assert approved["po_number"] in sent[-1]["subject"]

    atlas = client.get("/api/atlas").json()["data"]
    impeller = next(p for p in atlas["parts"] if p["id"] == "CMP-ECP-003")
    assert any(po["number"] == approved["po_number"] and po["source"] == "walter_order" for po in impeller["orders"])

    # 5. Supplier sends formal PO acknowledgement after approval -> still fetched & appended to email thread
    po_mail = sent[-1]
    monkeypatch.setattr(
        mail,
        "fetch_replies",
        lambda mids, contacts, stored=None: [
            IncomingMail(
                uid="4",
                message_id="<reply-dg-po-ack@suppliers.juliansibbing.de>",
                in_reply_to=po_mail["message_id"],
                references=po_mail["message_id"],
                from_email=dg_mail["to"],
                subject="Re: " + po_mail["subject"],
                body=f"PO {approved['po_number']} formally acknowledged. Production slot booked.",
            )
        ],
    )
    poll3 = client.post("/api/orders/poll").json()["data"]
    assert poll3["matched"] == 1
    acked = client.get(f"/api/orders/{order['id']}").json()["data"]
    assert acked["stage"] == "approved"
    assert "acknowledged" in acked["status_message"].lower()
    assert any("formally acknowledged" in m["text"] for m in acked["messages"])


def test_proceed_after_partial_reply_and_push_counter(live_env, monkeypatch):
    client, sent = live_env
    order = client.post("/api/orders", json={"prompt": "20,000 MCB-48 boards in under 35 days", "sync": True}).json()["data"]
    assert len(sent) == 2
    boise_mail = next(e for e in sent if "boise-semi" in e["to"])

    # Only Boise replies
    monkeypatch.setattr(
        mail,
        "fetch_replies",
        lambda mids, contacts, stored=None: [
            IncomingMail(
                uid="10",
                message_id="<reply-boise-1@suppliers.juliansibbing.de>",
                in_reply_to=boise_mail["message_id"],
                references=boise_mail["message_id"],
                from_email=boise_mail["to"],
                subject="Re: " + boise_mail["subject"],
                body="We can supply at USD 10.40 per unit in 28 days.",
            )
        ],
    )
    client.post("/api/orders/poll")
    # Still waiting on Hwaseong (only 1/2 replied) -> buyer clicks Proceed now
    mid = client.get(f"/api/orders/{order['id']}").json()["data"]
    assert mid["spec"]["phase"] == "rfq"

    proceeded = client.post(f"/api/orders/{order['id']}/proceed").json()["data"]
    assert proceeded["selected_supplier_id"] == "SUP-0011"
    assert proceeded["spec"]["phase"] == "counter"
    assert len(sent) == 3

    # Buyer pushes harder -> sends another real counter email
    pushed = client.post(f"/api/orders/{order['id']}/push", json={"instruction": "Push for USD 9.80 in 24 days"}).json()["data"]
    assert pushed["stage"] == "negotiating"
    assert len(sent) == 4


def test_unmatched_prompt_requires_custom_email_for_live_rfq(live_env):
    client, sent = live_env
    res = client.post("/api/orders", json={"prompt": "Order 500 titanium bolts"})
    assert res.status_code == 422

    res2 = client.post("/api/orders", json={"prompt": "Order 500 titanium bolts", "custom_email": "vendor@real.example", "sync": True})
    assert res2.status_code == 200
    assert len(sent) == 1
    assert sent[0]["to"] == "vendor@real.example"


def test_preserves_dimensions_and_respects_day_month_deadline_without_unneeded_expedite(live_env, monkeypatch):
    client, sent = live_env
    res = client.post(
        "/api/orders",
        json={"prompt": "we need 5000 shipping cartons by 1st feb 2027 of dimension 100x100x100", "sync": True},
    )
    assert res.status_code == 200
    order = res.json()["data"]
    assert order["part_id"] == "CMP-ECP-009"
    assert order["spec"]["quantity"] == 5000
    assert order["spec"]["target_date"] == "2027-02-01"
    assert "100x100x100" in sent[0]["body"]
    assert "2027-02-01" in sent[0]["body"]

    # Karton Nowak replies with 21d lead time (already well before 2027-02-01) -> counter keeps 21d & asks clean EUR 0.39
    monkeypatch.setattr(
        mail,
        "fetch_replies",
        lambda mids, contacts, stored=None: [
            IncomingMail(
                uid="99",
                message_id="<reply-karton-1@suppliers.juliansibbing.de>",
                in_reply_to=sent[0]["message_id"],
                references=sent[0]["message_id"],
                from_email=sent[0]["to"],
                subject="Re: " + sent[0]["subject"],
                body="For 5,000 pcs CMP-ECP-009, our unit price is EUR 0.42 per piece. Standard lead time is 21 days.",
            )
        ],
    )
    client.post("/api/orders/poll")
    updated = client.get(f"/api/orders/{order['id']}").json()["data"]
    counter_turn = updated["messages"][-1]
    assert counter_turn["proposed_lead_days"] == 21
    assert counter_turn["proposed_price"] == 0.39
    assert "100x100x100" in sent[-1]["body"]

    # Supplier declines the counter-offer and holds firm at EUR 0.42 / 21 days -> must NOT extract 0.39 or 19d!
    monkeypatch.setattr(
        mail,
        "fetch_replies",
        lambda mids, contacts, stored=None: [
            IncomingMail(
                uid="100",
                message_id="<reply-karton-2@suppliers.juliansibbing.de>",
                in_reply_to=sent[-1]["message_id"],
                references=sent[-1]["message_id"],
                from_email=sent[0]["to"],
                subject="Re: " + sent[-1]["subject"],
                body=(
                    "Dzień dobry,\n\n"
                    "I cannot accept EUR 0.39 per unit or reduce the standard lead time to 19 days for this quantity. "
                    "Our quotation remains EUR 0.42 per piece with 21 days from PO acknowledgement, DAP Hamburg."
                ),
            )
        ],
    )
    client.post("/api/orders/poll")
    final = client.get(f"/api/orders/{order['id']}").json()["data"]
    assert final["stage"] == "awaiting_approval"
    assert final["proposal"]["negotiated_unit_price"] == 0.42
    assert final["proposal"]["lead_days"] == 21
    assert final["proposal"]["savings_pct"] == 0.0
    assert "held firm" in final["status_message"].lower()


def test_adaptive_multi_round_negotiation_beyond_two_rounds(live_env, monkeypatch):
    client, sent = live_env
    order = client.post(
        "/api/orders",
        json={"prompt": "Order 5000 shipping cartons by 1st feb 2027", "sync": True},
    ).json()["data"]
    assert len(sent) == 1

    # Round 1: Karton quotes EUR 0.46 -> Walter counters at ~0.43 (Round 2)
    monkeypatch.setattr(
        mail,
        "fetch_replies",
        lambda mids, contacts, stored=None: [
            IncomingMail("201", "<k-r1@s>", sent[0]["message_id"], sent[0]["message_id"], sent[0]["to"], "Re: RFQ",
                         "Our quote is EUR 0.46 per piece with 21 days lead time.")
        ],
    )
    client.post("/api/orders/poll")
    assert len(sent) == 2

    # Round 2: Karton partially concedes to EUR 0.45 (not final, not at target) -> Walter automatically sends Round 3 counter!
    monkeypatch.setattr(
        mail,
        "fetch_replies",
        lambda mids, contacts, stored=None: [
            IncomingMail("202", "<k-r2@s>", sent[1]["message_id"], sent[1]["message_id"], sent[0]["to"], "Re: RFQ",
                         "We can come down slightly to EUR 0.45 per piece, 21 days.")
        ],
    )
    client.post("/api/orders/poll")
    mid = client.get(f"/api/orders/{order['id']}").json()["data"]
    assert mid["stage"] == "negotiating"
    assert len(sent) == 3  # Round 3 counter-offer sent automatically!

    # Round 3: Karton agrees to EUR 0.43 -> finalizes to awaiting_approval
    monkeypatch.setattr(
        mail,
        "fetch_replies",
        lambda mids, contacts, stored=None: [
            IncomingMail("203", "<k-r3@s>", sent[2]["message_id"], sent[2]["message_id"], sent[0]["to"], "Re: RFQ",
                         "Agreed, we can confirm EUR 0.43 per piece with 21 days.")
        ],
    )
    client.post("/api/orders/poll")
    done = client.get(f"/api/orders/{order['id']}").json()["data"]
    assert done["stage"] == "awaiting_approval"
    assert done["proposal"]["negotiated_unit_price"] == 0.43
    assert done["proposal"]["savings_pct"] > 0


def test_supplier_clarification_question_gets_answered_not_countered(live_env, monkeypatch):
    client, sent = live_env
    order = client.post(
        "/api/orders",
        json={"prompt": "we need 5000 shipping cartons by 1st geb 2027", "sync": True},
    ).json()["data"]
    assert len(sent) == 1

    # Supplier asks for clarification without quoting a price
    monkeypatch.setattr(
        mail,
        "fetch_replies",
        lambda mids, contacts, stored=None: [
            IncomingMail(
                "301",
                "<k-clarify@s>",
                sent[0]["message_id"],
                sent[0]["message_id"],
                sent[0]["to"],
                "Re: RFQ",
                "Dzień dobry,\n\nPlease confirm whether '1st geb 2027' means 1 February 2027 before we quote.",
            )
        ],
    )
    client.post("/api/orders/poll")
    mid = client.get(f"/api/orders/{order['id']}").json()["data"]
    assert mid["stage"] == "negotiating"
    assert mid["spec"]["phase"] == "rfq"  # did NOT jump to counter-offer!
    assert "clarification" in mid["status_message"].lower()
    assert len(sent) == 2
    assert "thank you for your quote" not in sent[-1]["body"].lower()


def test_ignores_tooling_cost_and_picks_rev_c_compliant_supplier(live_env, monkeypatch):
    client, sent = live_env
    order = client.post(
        "/api/orders",
        json={"prompt": "50,000 impellers by Feb 20 2027 under CNY 6.00", "sync": True},
    ).json()["data"]
    dg_mail = next(e for e in sent if "dg-precision" in e["to"])
    pr_mail = next(e for e in sent if "prorotor" in e["to"])

    monkeypatch.setattr(
        mail,
        "fetch_replies",
        lambda mids, contacts, stored=None: [
            IncomingMail(
                "401", "<dg-real@s>", dg_mail["message_id"], dg_mail["message_id"], dg_mail["to"], "Re: RFQ",
                "For 50,000 pcs CMP-ECP-003 to drawing Rev. C, our quotation is CNY 6.46 per piece, with a production lead time of 70 days.",
            ),
            IncomingMail(
                "402", "<pr-real@s>", pr_mail["message_id"], pr_mail["message_id"], pr_mail["to"], "Re: RFQ",
                "We currently manufacture PR-IM-0312 to Acme drawing rev. B and have not received a rev. C drawing. "
                "Please send the rev. C drawing. The tool insert cost is USD 18,000 and would normally be chargeable to Acme.",
            ),
        ],
    )
    client.post("/api/orders/poll")
    # ProRotor asked for rev. C drawing (no unit price) -> Dongguan is the only rev. C priced quote; proceed picks Dongguan!
    proceeded = client.post(f"/api/orders/{order['id']}/proceed").json()["data"]
    assert proceeded["selected_supplier_id"] == "SUP-0019"
    assert proceeded["messages"][-1]["currency"] == "CNY"
    assert proceeded["messages"][-1]["proposed_price"] < 6.46


def test_bimonthly_benchmark_nudge_targets_slower_suppliers_and_enforces_cooldown(live_env):
    client, sent = live_env
    with store.session() as db:
        for sid, bench in [("SUP-0019", "slower"), ("SUP-0010", "slower"), ("SUP-0011", "faster")]:
            prof = db.get(SupplierProfile, sid)
            if prof:
                prof.benchmark = bench
                db.add(prof)
        db.commit()

    # Dry run previews without sending
    preview = client.post("/api/orders/benchmark-nudge?cadence_days=60&dry_run=true").json()["data"]
    assert {x["supplier_id"] for x in preview["sent"]} == {"SUP-0019", "SUP-0010"}
    assert len(sent) == 0

    # Live run sends once to slower suppliers only
    first = client.post("/api/orders/benchmark-nudge?cadence_days=60").json()["data"]
    assert {x["supplier_id"] for x in first["sent"]} == {"SUP-0019", "SUP-0010"}
    assert len(sent) == 2

    # Second run within 60 days skips both due to cooldown
    second = client.post("/api/orders/benchmark-nudge?cadence_days=60").json()["data"]
    assert second["sent"] == []
    assert {x["supplier_id"] for x in second["skipped"]} == {"SUP-0019", "SUP-0010"}
    assert len(sent) == 2
