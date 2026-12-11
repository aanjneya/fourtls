"""Tests for Zero-Login Native-Language Supplier Magic-Link (Kill the PDF Forever — Direction #9)."""
from __future__ import annotations

from fastapi.testclient import TestClient

from backend import system
from backend.app.main import app
from backend.core import trace
from backend.core.models import InboxMessage, OutboxMessage
from backend.core.store import all_rows, session


def _seed_outbox_message() -> OutboxMessage:
    system.replay_step()
    rows = list(all_rows(OutboxMessage))
    if rows:
        return rows[0]
    with session() as s:
        msg = OutboxMessage(
            supplier_id="SUP-0028",
            to_email="agnieszka@kartonnowak.pl",
            language="pl",
            subject="PO 4500318775/2 rev C confirmation",
            body="Prosimy o potwierdzenie rewizji C dla PO 4500318775.",
            body_en="Please confirm revision C for PO 4500318775.",
            status="sent",
        )
        s.add(msg)
        s.commit()
        s.refresh(msg)
        return msg


def test_supplier_magic_link_context_and_tamper_rejection():
    msg = _seed_outbox_message()
    client = TestClient(app)

    # Valid GET returns pre-filled PO/shipment/part/language and HMAC token
    res = client.get(f"/api/supplier-link/{msg.id}")
    assert res.status_code == 200
    data = res.json()["data"]
    assert data["outbox_id"] == msg.id
    assert data["supplier_id"] == msg.supplier_id
    assert data["token"] and len(data["token"]) == 16
    assert data["magic_path"].startswith(f"/s/{msg.id}?t=")
    assert data["language"] in ("PL", "KO", "ZH", "DE", "EN")

    # Tampered token rejected with 403
    bad = client.get(f"/api/supplier-link/{msg.id}?t=0000000000000000")
    assert bad.status_code == 403

    bad_post = client.post(f"/api/supplier-link/{msg.id}/respond", json={
        "token": "deadbeefdeadbeef",
        "response_type": "confirm",
        "po_number": data["po_number"],
        "po_line": data["po_line"],
        "shipment_id": data["shipment_id"],
        "revision": data["required_revision"],
        "quantity": data["default_quantity"],
        "arrival": data["default_arrival_iso"],
    })
    assert bad_post.status_code == 403


def test_supplier_magic_link_confirm_and_quote_roundtrip():
    msg = _seed_outbox_message()
    client = TestClient(app)
    ctx = client.get(f"/api/supplier-link/{msg.id}").json()["data"]

    before_inbox = len(all_rows(InboxMessage))
    resp = client.post(f"/api/supplier-link/{msg.id}/respond", json={
        "token": ctx["token"],
        "response_type": "confirm",
        "po_number": ctx["po_number"],
        "po_line": ctx["po_line"],
        "shipment_id": ctx["shipment_id"],
        "revision": ctx["required_revision"],
        "quantity": ctx["default_quantity"],
        "arrival": ctx["default_arrival_iso"],
        "note": "Confirmed on phone, zero PDF",
    })
    assert resp.status_code == 200
    body = resp.json()
    assert body["ok"] is True
    assert body["data"]["outbox_status"] == "replied"
    assert len(all_rows(InboxMessage)) == before_inbox + 1

    # Outbox message marked replied and logged in trace
    with session() as s:
        updated = s.get(OutboxMessage, msg.id)
        assert updated is not None and updated.status == "replied"
    logs = [e for e in trace.recent(limit=50) if e.agent == "supplier_link" and e.action == "structured_reply"]
    assert logs

    # Also test structured quote submission
    quote_resp = client.post(f"/api/supplier-link/{msg.id}/respond", json={
        "token": ctx["token"],
        "response_type": "quote",
        "po_number": ctx["po_number"],
        "po_line": ctx["po_line"],
        "shipment_id": ctx["shipment_id"],
        "revision": ctx["required_revision"],
        "quantity": 8000,
        "arrival": ctx["default_arrival_iso"],
        "quote_mode": "expedite",
        "incremental_cost_eur": 1215.0,
    })
    assert quote_resp.status_code == 200
    assert quote_resp.json()["ok"] is True
