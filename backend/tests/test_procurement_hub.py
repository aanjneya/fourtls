from dataclasses import replace

from fastapi.testclient import TestClient

from backend.app.main import app
from backend.core import policy, trace
from backend.core.coordinator import Coordinator


def test_human_feedback_is_linked_and_cannot_supply_guardrail_results():
    run = trace.new_run_id()
    trace.log("test", "review")
    with TestClient(app) as client:
        payload = {"trace_id": run, "name": "buyer_approved", "value": 1}
        url = "/api/observability/feedback"
        response = client.post(url, json=payload).json()
        assert response["mocked"] and response["data"]["trace_id"] == run
        assert client.get("/api/observability/scores?limit=1").json()["data"] == [response["data"]]
        for field in ({"value": 2}, {"name": "quote_grounding"}):
            assert client.post(url, json=payload | field).status_code == 422
        assert client.post(url, json=payload | {"trace_id": "missing"}).status_code == 404


def test_control_is_default_and_commercial_messages_always_require_review(monkeypatch):
    customer = policy.setup()
    assert not policy.may_auto_send("routine_status")
    tiers = dict(customer.tiered_autonomy, auto_send_categories=["routine_status", "price_pushback"],
                 buyer_approval_required=[])
    monkeypatch.setattr(policy, "setup", lambda: replace(customer, autonomy_mode="auto", tiered_autonomy=tiers))
    assert policy.may_auto_send("routine_status")
    assert not policy.may_auto_send("price_pushback")


def test_legacy_chaser_cannot_send_unreviewed_content(monkeypatch):
    from backend.agents import chaser
    from backend.core import config

    settings = replace(config.get_settings(), mock_mode=False, chaser_send=True)
    monkeypatch.setattr(chaser, "get_settings", lambda: settings)
    monkeypatch.setattr(chaser.llm, "is_mock", lambda: False)
    monkeypatch.setattr(chaser.mailbox, "is_configured", lambda: True)
    monkeypatch.setattr(chaser.mailbox, "send", lambda *a, **kw: (_ for _ in ()).throw(AssertionError()))
    agent = chaser.Chaser(Coordinator())
    monkeypatch.setattr(agent, "contact", lambda sid: {"email": "demo@example.invalid"})
    result = agent.write_mail({"supplier_id": "demo", "decision_id": None, "issue_id": None},
                              "Dispute", "Please reconsider this price.", "")
    assert not result["sent"] and result["outbox_id"]


def test_request_can_only_disable_live_integrations(monkeypatch):
    from backend.core import config

    with TestClient(app) as client:
        assert client.get("/api/health?mock=0").json()["mocked"]
        monkeypatch.setenv("MOCK_MODE", "false")
        config.reset_settings()
        response = client.get("/api/health?mock=1")
        assert response.json()["mocked"] and response.headers["X-Procurement-Mode"] == "mock"
        assert not client.get("/api/health").json()["mocked"]
