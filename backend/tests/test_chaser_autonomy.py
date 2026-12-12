"""No test can deliver mail. Even live-mode tests stub SMTP and Sent filing."""
from concurrent.futures import ThreadPoolExecutor
from dataclasses import replace
from datetime import timedelta
from unittest.mock import Mock

import pytest
from fastapi.testclient import TestClient

from backend.app.main import app
from backend.core import config, mail, observability, policy, store, trace
from backend.core.models import (
    OutboxMessage, OutboxReview, PurchaseOrder, Supplier, SupplierProfile, utcnow,
)

OUTREACH = "/api/chaser/outreach"
REVIEW = "/api/chaser/drafts/{}/review"


@pytest.fixture(autouse=True)
def transport(monkeypatch):
    sender = Mock()
    monkeypatch.setattr(mail, "send", sender)
    monkeypatch.setattr(mail, "file_sent", Mock())
    monkeypatch.setattr(mail, "is_configured", lambda: True)
    store.add_all([Supplier(supplier_id="S", contact_email="one@example.test", language="en"),
                   PurchaseOrder(supplier_id="S", po_number="P", material_id="M", po_line=1)])
    return sender


@pytest.fixture
def live(monkeypatch):
    monkeypatch.setenv("CHASER_SEND", "true")
    monkeypatch.setenv("MOCK_MODE", "false")
    config.reset_settings()
    setup = replace(policy.setup(), autonomy_mode="auto")
    monkeypatch.setattr(policy, "setup", lambda: setup)
    return TestClient(app)


def _benchmark(faster):
    window = {"start": "2026-01-01", "end": "2026-04-04", "observations": 30}
    store.add_all([SupplierProfile(supplier_id=sid, metrics={"materials": {"M": {
        "on_time_pct": value, "delivery_window": window}}})
        for sid, value in [("S", 98 if faster else 60), ("Peer1", 80), ("Peer2", 85)]])



@pytest.mark.parametrize("category", ["routine_status", "quote_request", "positive_benchmark"])
def test_auto_only_for_whitelisted_templates_with_thread_and_gap_checks(category, live, transport):
    if category == "positive_benchmark":
        _benchmark(True)
    request = {"supplier_id": "S", "category": category, "po_number": "P", "part_id": "M"}
    row = live.post(OUTREACH, json=request).json()["data"]
    assert row["status"] == "sent" and row["sent_at"] and row["sent_copy_pending"] is False
    assert "PO P" in row["body"]
    if category == "positive_benchmark":
        assert "above the peer median" in row["body"]
        assert not any(token in row["body"] for token in ("Peer1", "Peer2", "80%", "85%", "98%"))
    assert live.post(OUTREACH, json=request).status_code == 409
    with store.session() as db:
        msg = db.get(OutboxMessage, row["id"])
        msg.status = "replied"
        db.commit()
    assert live.post(OUTREACH, json=request).status_code == 429
    transport.assert_called_once_with("one@example.test", row["subject"], row["body"], message_id=row["message_id"])
    assert observability.recent_scores()[0]["name"] == "tiered_autonomy_compliance"


@pytest.mark.parametrize("category", ["commercial_dispute", "price_pushback", "escalation", "slower_benchmark"])
def test_sensitive_templates_require_attributable_review(category, live, transport):
    if category == "slower_benchmark":
        _benchmark(False)
    row = live.post(OUTREACH, json={"supplier_id": "S", "category": category, "part_id": "M"}).json()["data"]
    assert row["status"] == "draft"
    url = REVIEW.format(row["id"])
    assert live.post(url, json={"action": "approve", "buyer": " "}).status_code == 422
    edit = {"buyer": "Felix", "action": "edit", "body": "Please review this line."}
    assert live.post(url, json={**edit, "action": "approve"}).status_code == 422
    assert live.post(url, json=edit).json()["data"]["status"] == "draft"
    transport.assert_not_called()
    approve = {"buyer": "Felix", "action": "approve"}
    assert live.post(url, json=approve).json()["data"]["status"] == "sent"
    assert live.post(url, json=approve).status_code == 409
    transport.assert_called_once()
    assert transport.call_args.args[2] == edit["body"]
    review, = store.all_rows(OutboxReview)
    assert review.buyer == "Felix" and [h["action"] for h in review.history] == ["draft", "edit", "approve"]
    assert observability.recent_scores()[0]["name"] == "buyer_approved"
    assert trace.recent(agent="observability")[0].detail == "procurement-draft-feedback"


def test_product_outreach_reserves_a_reviewable_draft_even_with_auto_send(live, transport):
    row = live.post(OUTREACH, json={"supplier_id": "S", "category": "routine_status",
                                   "po_number": "P", "part_id": "M", "draft_only": True}).json()["data"]
    assert row["status"] == "draft"
    transport.assert_not_called()
    assert [message["id"] for message in live.get("/api/outbox?part_id=M").json()["data"]] == [row["id"]]
    assert live.get("/api/outbox?part_id=OTHER").json()["data"] == []
    review = REVIEW.format(row["id"])
    edited = live.post(review, json={"buyer": "Felix", "action": "edit", "body": "Please review PO P."})
    assert edited.json()["data"]["body"] == "Please review PO P."
    transport.assert_not_called()
    approved = live.post(review, json={"buyer": "Felix", "action": "approve"})
    assert approved.json()["data"]["status"] == "sent"
    transport.assert_called_once()


def test_control_and_mock_modes_never_dispatch(monkeypatch, transport):
    client = TestClient(app)
    request = {"supplier_id": "S", "category": "routine_status"}
    monkeypatch.setenv("CHASER_SEND", "true")
    monkeypatch.setenv("MOCK_MODE", "false")
    config.reset_settings()
    row = client.post(OUTREACH, json=request).json()["data"]
    assert row["status"] == "draft"
    response = client.post(REVIEW.format(row["id"]) + "?mock=1", json={"action": "approve", "buyer": "Mei"})
    assert response.json()["mocked"] and response.json()["data"]["status"] == "approved"
    transport.assert_not_called()


def test_no_arbitrary_text_addresses_mismatched_orders_or_unverified_benchmarks(live, transport):
    request = {"category": "quote_request", "supplier_id": "S"}
    for change in ({"body": "Dispute"}, {"to_email": "another@example.test"}, {"po_number": "X"},
                   {"part_id": "X"}, {"supplier_id": "*"}, {"category": "unknown"}):
        assert live.post(OUTREACH, json={**request, **change}).status_code == 422
    assert live.post(OUTREACH, json={**request, "category": "positive_benchmark"}).status_code == 409
    _benchmark(False)
    assert live.post(OUTREACH, json={**request, "category": "positive_benchmark"}).status_code == 409
    transport.assert_not_called()


def test_review_legacy_drafts_rechecks_recent_mail_and_current_address(live, transport):
    store.add_all([OutboxMessage(id=1, supplier_id="S", to_email="one@example.test", status="draft", body="Text"),
                   OutboxMessage(id=2, supplier_id="S", status="replied", sent_at=utcnow(), decision_id=2)])
    req = {"action": "approve", "buyer": "Pat"}
    assert live.post(REVIEW.format(1), json=req).status_code == 429
    with store.session() as db:
        db.get(OutboxMessage, 2).sent_at = utcnow() - timedelta(days=2)
        db.get(OutboxMessage, 1).to_email = "outdated@example.test"
        db.commit()
    assert live.post(REVIEW.format(1), json=req).status_code == 409
    assert live.post(REVIEW.format(1), json={**req, "action": "reject"}).json()["data"]["status"] == "rejected"
    assert live.post(REVIEW.format(1), json=req).status_code == 409
    assert observability.recent_scores()[0]["value"] == 0
    transport.assert_not_called()


def test_concurrent_requests_only_claim_one_thread(live, transport):
    request = {"supplier_id": "S", "category": "routine_status"}
    with ThreadPoolExecutor(max_workers=2) as pool:
        codes = list(pool.map(lambda _: live.post(OUTREACH, json=request).status_code, range(2)))
    assert sorted(codes) == [200, 409]
    transport.assert_called_once()


def test_uncertain_smtp_failure_is_not_retried(live, transport):
    transport.side_effect = mail.MailError("unavailable")
    request = {"supplier_id": "S", "category": "quote_request"}
    assert live.post(OUTREACH, json=request).json()["data"]["status"] == "failed"
    assert live.post(OUTREACH, json=request).status_code == 429
    transport.assert_called_once()


def test_real_acme_contact_and_legacy_draft_remain_offline(transport, monkeypatch):
    monkeypatch.setenv("DATA_ROOT", str(config.REPO_ROOT / "challenge/acme-data"))
    config.reset_settings()
    client = TestClient(app)
    req = {"supplier_id": "SUP-0019", "category": "routine_status"}
    row = client.post(OUTREACH, json=req).json()["data"]
    assert row["status"] == "draft" and row["to_email"].startswith("chen.jie.")
    old, = store.add_all([OutboxMessage(supplier_id="S", to_email="one@example.test", body="Review this.")])
    approval = client.post(REVIEW.format(old.id), json={"buyer": "Felix", "action": "approve"})
    assert approval.json()["data"]["status"] == "approved"
    assert not approval.json()["data"]["sent_at"]
    transport.assert_not_called()


def test_reviewed_dispatch_closes_the_approved_planner_action(live, transport):
    from backend.core.models import DecisionCard

    card, = store.add_all([DecisionCard(status="approved", decided_at=utcnow(), decided_by="Buyer",
                                        created_by="planner", options=[{"actions": []}], chosen_option=0)])
    row, = store.add_all([OutboxMessage(supplier_id="S", to_email="one@example.test", body="Please confirm.",
                                         decision_id=card.id)])
    result = live.post(REVIEW.format(row.id), json={"buyer": "Pat", "action": "approve"})
    assert result.json()["data"]["status"] == "sent"
    assert store.all_rows(DecisionCard)[0].status == "executed"
    transport.assert_called_once()
