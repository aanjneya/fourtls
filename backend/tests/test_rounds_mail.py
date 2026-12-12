"""Non-mock negotiation with local SMTP and IMAP adapters. No socket may connect."""
from datetime import timedelta
from email.message import EmailMessage
import socket
from unittest.mock import MagicMock, Mock

from fastapi.testclient import TestClient

from backend.app.main import app
from backend.core import bids, config, llm, mail, models as m, store


def _mailbox(monkeypatch):
    for key, value in {
        "MOCK_MODE": "false", "CHASER_SEND": "true", "CHASER_MIN_GAP_MIN": "30",
        "MAIL_ADDRESS": "buyer@example.test", "MAIL_PASSWORD": "fake", "CHASER_POLL_MIN": "0",
        "SMTP_HOST": "smtp.example.test", "SMTP_SECURITY": "ssl", "IMAP_HOST": "imap.example.test",
        "CHASER_ESCALATE_H": "4", "WATCH_INTERVAL_MIN": "0", "RISK_REFRESH_INTERVAL_MIN": "0",
    }.items():
        monkeypatch.setenv(key, value)
    config.reset_settings()
    monkeypatch.setattr(socket.socket, "connect", Mock(side_effect=AssertionError("unexpected network")))
    monkeypatch.setattr(llm, "_generate", Mock(return_value=None))
    smtp, imap = MagicMock(), MagicMock()
    monkeypatch.setattr(mail.smtplib, "SMTP_SSL", smtp)
    monkeypatch.setattr(mail.imaplib, "IMAP4_SSL", imap)
    box = imap.return_value.__enter__.return_value
    box.list.return_value = ("OK", [b'(\\Sent) "/" Sent'])
    box.select.return_value = ("OK", [])
    box.append.return_value = ("OK", [])
    messages = {}

    def uid(action, key, *args):
        if action == "search":
            return "OK", [b"" if args[0] == "HEADER" else b" ".join(messages)]
        assert action == "fetch" and "BODY.PEEK" in args[0]
        return "OK", [(b"RFC822", messages[key])]

    def receive(parent, sender, content):
        key = str(len(messages) + 1)
        message = EmailMessage()
        message["From"] = f"Purchasing <{sender}>"
        message["Message-ID"] = f"<response-{key}@example.test>"
        message["In-Reply-To"] = parent
        message["Subject"] = "Re: quotation request"
        message.set_content(content)
        messages[key.encode()] = message.as_bytes()

    box.uid.side_effect = uid
    return smtp.return_value.__enter__.return_value.send_message, box, receive


def test_live_inquiry_transport_and_withdrawal(monkeypatch):
    send, box, receive = _mailbox(monkeypatch)
    address = "supplier@example.test"
    store.add_all([m.Supplier(supplier_id="V", contact_email=address),
                   m.SupplierPartMap(supplier_id="V", component_id="P"),
                   m.PurchaseOrder(supplier_id="V", material_id="P", quantity=30, po_number="PO42",
                                   po_line=2, unit_price=10, currency="EUR")])
    before = store.all_rows(m.PurchaseOrder)[0].model_dump()
    client = TestClient(app)

    def post(path, **body):
        response = client.post(path, json=body)
        assert response.status_code == 200, response.text[:500]
        assert not response.json()["mocked"]
        return response.json()["data"]

    def approve(draft):
        sent = post(f"/api/chaser/drafts/{draft['id']}/review", action="approve", buyer="Eva")
        assert sent["status"] == "sent" and sent["sent_copy_pending"] is False
        envelope = send.call_args.args[0]
        assert envelope["To"] == address and envelope["Message-ID"] == draft["message_id"]
        assert envelope.get_content().strip() == draft["body"].strip()
        return sent["message_id"]

    def poll(expected):
        report = post("/api/chaser/poll")
        assert report["polled"] and report["matched"] == expected, report
        return client.get(url).json()["data"]

    until = str(bids.today() + timedelta(days=30))
    root = "/api/negotiation/cases"
    case = post(root, buyer="Eva", part_id="P", supplier_ids=["V"], specification="Rev D",
                quantity=100, currency="EUR", deadline=until)
    url = f"{root}/{case['id']}"
    invite = post(url + "/invite", supplier_id="V")
    send.assert_not_called()
    original = approve(invite)
    send.assert_called_once()
    box.append.assert_called_once()
    tier = f"CONFIRMED | P | Rev D | units=100 | landed=EUR 9.5 | days=12 | capacity=200 | until={until}"
    receive(original, "other@example.test", tier)
    assert poll(0)["actions"][0]["status"] == "sent"
    assert not store.all_rows(m.InboxMessage)
    receive(original, address, tier)
    candidate, = poll(1)["actions"][0]["candidates"]
    assert candidate["quantity"] == 100 and candidate["unit_price"] == 9.5
    assert poll(0)["actions"][0]["candidates"] == [candidate]
    message, = store.all_rows(m.InboxMessage)
    assert message.processed and message.transport_message_id == "<response-2@example.test>"
    result = post(url + "/offers", **candidate, buyer="Eva", confirmed_landed=True)
    assert result["recommendation"]["inbox_id"] == message.id
    counter = dict(supplier_id="V", target_price=9, target_lead_days=12, strategy="Private plan")
    assert client.post(url + "/counter", json=counter).status_code == 429
    send.assert_called_once()
    with store.session() as db:
        db.get(m.OutboxMessage, invite["id"]).sent_at -= timedelta(minutes=31)
        db.commit()
    draft = post(url + "/counter", **counter)
    assert "Private plan" not in draft["body"]
    follow_up = approve(draft)
    assert send.call_count == 2 and follow_up != original
    receive(follow_up, address, "We withdraw our quotation.\n> " + tier)
    withdrawn = poll(1)
    assert not withdrawn["recommendation"] and not withdrawn["actions"][0]["candidates"]
    assert not poll(0)["recommendation"]
    assert len(store.all_rows(m.InboxMessage)) == 2
    with store.session() as db:
        assert not bids.current_bids(db)
    assert [o.model_dump() for o in store.all_rows(m.PurchaseOrder)] == [before]
    socket.socket.connect.assert_not_called()
