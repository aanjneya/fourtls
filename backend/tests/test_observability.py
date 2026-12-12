"""Offline and simulated Langfuse integration tests. No real credentials required."""
from contextlib import contextmanager
from unittest.mock import Mock, create_autospec

import pytest

from backend.core import observability as obs, trace
from backend.core.config import reset_settings


def test_mock_feedback_stays_local(monkeypatch):
    client = Mock()
    monkeypatch.setattr(obs, "_client", client)
    monkeypatch.setenv("LANGFUSE_PUBLIC_KEY", "demo")
    monkeypatch.setenv("LANGFUSE_SECRET_KEY", "demo")
    reset_settings()
    with obs.start_run_trace("local", "process"):
        with obs.span("guard", "audit", {"files": ["private.pdf"]}):
            obs.log_generation("guard", "check", "mock", "text", "result", 25)
            obs.record_score(None, "no_silent_fx", 1, "review requested")
            obs.record_score(None, "buyer_approved", 0)
            obs.record_dataset_item("procurement-draft-feedback", {"draft": "draft"},
                                    {"edited_body": "new"}, {"action": "edit"})
    client.assert_not_called()
    scores = obs.recent_scores()
    assert [s["name"] for s in scores] == ["buyer_approved", "no_silent_fx"]
    assert scores[0]["trace_id"] == "local"
    assert scores[1]["comment"] == "review requested"
    assert obs.recent_scores(1) == scores[:1]
    assert trace.recent(agent="observability")[0].data["expected_output"] == {"edited_body": "new"}


def test_missing_credentials_do_not_initialize_langfuse(monkeypatch):
    monkeypatch.setenv("MOCK_MODE", "false")
    monkeypatch.setenv("LANGFUSE_SECRET_KEY", "")
    reset_settings()
    client = Mock()
    monkeypatch.setattr(obs, "_client", client)
    with obs.start_run_trace("live", "process"):
        obs.record_score(None, "quote_grounding", 0)
    client.assert_not_called()
    assert obs.recent_scores()[0]["value"] == 0


def test_nested_export_is_bound_to_run_and_redacted(monkeypatch):
    from langfuse import Langfuse

    stack = []
    client = create_autospec(Langfuse, instance=True)

    @contextmanager
    def enter(**kwargs):
        stack.append(kwargs)
        yield Mock()
        stack.pop()

    client.start_as_current_observation.side_effect = enter
    monkeypatch.setattr(obs, "_remote", lambda: client)
    with obs.start_run_trace("abc", "run", {"customer": "private"}):
        with obs.span("guard", "check", {"note": "private"}):
            obs.log_generation("guard", "parse", "model", "private", "private", 15, {"output": 3})
            assert [item["name"] for item in stack] == ["run", "guard.check"]
            trace_id = stack[0]["trace_context"]["trace_id"]
            assert len(trace_id) == 32
            assert client.start_observation.call_args.kwargs["usage_details"] == {"output": 3}
            obs.record_score(None, "buyer_approved", 1, "private")
            obs.record_dataset_item("procurement-draft-feedback", {"draft": "private"},
                                    {"action": "edit", "edited_body": "private"}, {"by": "private"})
    assert not stack
    assert client.create_score.call_args.kwargs["trace_id"] == trace_id
    item = client.create_dataset_item.call_args.kwargs
    assert item["source_trace_id"] == trace_id
    assert item["expected_output"] == {"action": "edit", "edited_body_length": 7}
    assert "private" not in repr(client.mock_calls)


def test_sdk_failure_never_retries_or_swallows_handler(monkeypatch):
    client = Mock()
    client.start_as_current_observation.side_effect = RuntimeError("unavailable")
    client.create_score.side_effect = RuntimeError("unavailable")
    monkeypatch.setattr(obs, "_remote", lambda: client)
    with pytest.raises(ValueError, match="bad handler"):
        with obs.start_run_trace("bad", "run"):
            with obs.span("guard", "check"):
                obs.record_score(None, "quote_grounding", 0)
                raise ValueError("bad handler")
    assert client.create_score.call_count == 1
    assert len(obs.recent_scores()) == 1
    assert not obs._run.get()
