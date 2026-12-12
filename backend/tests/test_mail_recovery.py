"""Restart and outage tests use real persistence with sockets disabled."""
from datetime import timedelta
import smtplib

from fastapi.testclient import TestClient
import pytest

from backend import system
from backend.app.main import app
from backend.core import bids, config, models as m, store
from .test_rounds_mail import _mailbox

ADDRESS = "supplier@example.test"
APPROVE = {"buyer": "Eva", "action": "approve"}


@pytest.fixture
def inquiry(monkeypatch):
    send, box, receive = _mailbox(monkeypatch)
    monkeypatch.setenv("CHASER_MIN_GAP_MIN", "0")
    config.reset_settings()
    store.add_all([m.Supplier(supplier_id="V", contact_email=ADDRESS),
                   m.SupplierPartMap(supplier_id="V", component_id="P")])
    client = TestClient(app)
    path = "/api/negotiation/cases"
    case = post(client, path, buyer="Eva", part_id="P", supplier_ids=["V"], specification="Rev D",
                quantity=100, currency="EUR", deadline=str(bids.today() + timedelta(days=30)))
    url = f"{path}/{case['id']}"
    draft = post(client, url + "/invite", supplier_id="V")
    return client, send, box, receive, url, draft, f"/api/chaser/drafts/{draft['id']}"


def post(client, path, **body):
    response = client.post(path, json=body)
    assert response.status_code == 200, response.text[:500]
    assert not response.json()["mocked"]
    return response.json()["data"]


def provider_copy(box, envelope):
    original = box.uid.side_effect

    def uid(action, key, *args):
        if action == "search" and args[0] == "HEADER":
            return "OK", [b"98"]
        if action == "fetch" and key == b"98":
            assert "BODY.PEEK[HEADER.FIELDS" in args[0]
            return "OK", [(b"", envelope.as_bytes())]
        return original(action, key, *args)

    box.uid.side_effect = uid


def test_crash_after_smtp_recovers_original_and_ingests_reply_once(inquiry):
    client, send, box, receive, url, draft, action = inquiry
    send.side_effect = RuntimeError("interruption before sent commit")
    with pytest.raises(RuntimeError, match="interruption"):
        client.post(action + "/review", json=APPROVE)
    assert store.all_rows(m.OutboxMessage)[0].status == "sending"
    store.dispose_engine()
    system._bus = None
    provider_copy(box, send.call_args.args[0])
    receive(draft["message_id"], ADDRESS, "Please specify the payment terms.")
    report = post(client, "/api/chaser/poll")
    assert report["recovered"] == [draft["id"]] and not report["unresolved"]
    assert report["matched"] == 1
    assert post(client, "/api/chaser/poll")["matched"] == 0
    assert client.post(action + "/review", json=APPROVE).status_code == 409
    assert store.all_rows(m.OutboxMessage)[0].status == "replied"
    assert store.all_rows(m.OutboxReview)[0].history[-1]["source"] == "imap_sent"
    assert client.get(url).json()["data"]["actions"][0]["inbox_id"]
    assert len(store.all_rows(m.InboxMessage)) == 1
    send.assert_called_once()
    box.append.assert_not_called()


@pytest.mark.parametrize("outcome,status", [("confirmed_sent", "sent"), ("confirmed_unsent", "rejected")])
def test_uncertain_smtp_blocks_duplicate_until_buyer_checks_provider(inquiry, outcome, status):
    client, send, box, _, url, draft, action = inquiry
    send.side_effect = smtplib.SMTPException("no acknowledgement")
    assert post(client, action + "/review", **APPROVE)["status"] == "failed"
    assert post(client, "/api/chaser/poll")["unresolved"] == [draft["id"]]
    envelope = send.call_args.args[0]
    envelope.replace_header("To", "other@example.test")
    provider_copy(box, envelope)
    assert post(client, "/api/chaser/poll")["unresolved"] == [draft["id"]]
    assert client.post(url + "/invite", json={"supplier_id": "V"}).status_code == 429
    resolve = action + "/resolve"
    data = {"buyer": "Eva", "outcome": outcome, "evidence": "Checked supplier mail transport log 784"}
    assert client.post(resolve, json={**data, "evidence": ""}).status_code == 422
    assert client.post(resolve + "?mock=1", json=data).status_code == 409
    result = post(client, resolve, **data)
    assert result["status"] == status and bool(result["sent_at"]) == (status == "sent")
    assert client.post(resolve, json=data).status_code == 409
    record = store.all_rows(m.OutboxReview)[0].history[-1]
    assert record["action"] == outcome and record["evidence"] == data["evidence"]
    if status == "rejected":
        assert post(client, url + "/invite", supplier_id="V")["id"] != draft["id"]
    send.assert_called_once()
    box.append.assert_not_called()


def test_mailbox_outage_retry_and_threaded_clarification(inquiry):
    client, send, box, receive, url, draft, action = inquiry
    box.select.return_value = ("NO", [])
    assert post(client, action + "/review", **APPROVE)["sent_copy_pending"]
    receive(draft["message_id"], ADDRESS, "The price is EUR 9. Please specify quantity.")
    assert not post(client, "/api/chaser/poll")["polled"]
    box.select.return_value = ("OK", [])
    box.list.return_value = ("OK", [b'(\\Sent) "/" Sent', b'(\\Junk) "/" Spam'])
    assert post(client, "/api/chaser/poll")["matched"] == 1
    assert post(client, "/api/chaser/poll")["matched"] == 0
    send.assert_called_once()
    box.append.assert_called_once()
    reply, = store.all_rows(m.InboxMessage)
    assert reply.processed
    clarification = post(client, url + "/invite", supplier_id="V")
    post(client, f"/api/chaser/drafts/{clarification['id']}/review", **APPROVE)
    message = send.call_args.args[0]
    assert message["In-Reply-To"] == message["References"] == reply.transport_message_id
    assert message["Message-ID"] != draft["message_id"]
    assert reply.transport_message_id.encode() in box.append.call_args.args[-1]
    assert send.call_count == 2


@pytest.mark.parametrize("restart", [True, False])
def test_saved_reply_recovers_once_even_when_removed_from_imap(inquiry, restart):
    client, send, _, _, url, draft, action = inquiry
    post(client, action + "/review", **APPROVE)
    until = str(bids.today() + timedelta(days=30))
    system.store_reply(
        supplier_id="V", from_email=ADDRESS, outbox_id=draft["id"], transport_message_id="<written@vendor.test>",
        body=f"CONFIRMED | P | Rev D | units=100 | landed=EUR 9.5 | days=12 | capacity=200 | until={until}",
    )
    if restart:
        system._bus = None
    assert post(client, "/api/chaser/poll")["matched"] == 0
    assert post(client, "/api/chaser/poll")["matched"] == 0
    case = store.all_rows(m.SourcingRound)[0]
    assert len([e for e in case.timeline if e["action"] == "received"]) == 1
    candidate, = client.get(url).json()["data"]["actions"][0]["candidates"]
    post(client, url + "/offers", **candidate, buyer="Eva", confirmed_landed=True)
    counter = post(client, url + "/counter", supplier_id="V", target_price=9, target_lead_days=12,
                   strategy="Seek improved terms")
    post(client, f"/api/chaser/drafts/{counter['id']}/review", **APPROVE)
    assert send.call_count == 2
    assert send.call_args.args[0]["In-Reply-To"] == "<written@vendor.test>"
