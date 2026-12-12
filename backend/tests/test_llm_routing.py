"""Offline provider routing and one generation per request, including failures."""
from types import SimpleNamespace as Obj
from unittest.mock import Mock

import pytest
from pydantic import BaseModel

from backend.core import config, llm, observability, trace


class Quantity(BaseModel):
    units: int


@pytest.fixture
def generation(monkeypatch):
    spy = Mock()
    monkeypatch.setattr(observability, "log_generation", spy)
    # Stub both clients so a routing regression cannot contact either vendor.
    llm._clients.update(openai=Mock(), anthropic=Mock())
    return spy


@pytest.mark.parametrize("route", ["openai", "auto"])
def test_openai_first_then_anthropic_only_if_key_missing(monkeypatch, generation, route):
    monkeypatch.setenv("MOCK_MODE", "false")
    monkeypatch.setenv("LLM_PROVIDER", route)
    monkeypatch.setenv("OPENAI_API_KEY", "example")
    monkeypatch.setenv("ANTHROPIC_API_KEY", "example")
    config.reset_settings()
    assert llm.provider() == "openai"
    openai = llm._clients["openai"].chat.completions
    openai.create.return_value = Obj(model="test", choices=[
        Obj(finish_reason="stop", message=Obj(content="hello"))],
        usage=Obj(prompt_tokens=5, completion_tokens=1))
    assert llm.complete("hi", agent="t", task="p") == "hello"
    assert generation.call_args.args[:5] == ("t", "p", "test", "hi", "hello")
    assert generation.call_args.args[5] >= 0
    assert generation.call_args.args[6] == {"input": 5, "output": 1}

    monkeypatch.setenv("OPENAI_API_KEY", "")
    config.reset_settings()
    assert llm.provider() == "anthropic"
    anthropic = llm._clients["anthropic"]
    resp = Obj(model="fallback", usage=Obj(input_tokens=6, output_tokens=2),
               stop_reason="end_turn", parsed_output=Quantity(units=12), content=[Obj(type="text", text="twelve")])
    anthropic.messages.parse.return_value = resp
    anthropic.beta.messages.create.return_value = resp
    assert llm.extract("qty", Quantity, agent="t", task="parse").units == 12
    assert anthropic.messages.parse.call_args.kwargs["output_format"] is Quantity
    assert generation.call_args.args[2] == "fallback"
    assert generation.call_args.args[6] == {"input": 6, "output": 2}
    assert llm.complete("qty", agent="t", task="spell") == "twelve"
    assert generation.call_count == 3
    openai.create.assert_called_once()


def test_refusal_and_failure_never_forward_documents(monkeypatch, generation):
    monkeypatch.setenv("MOCK_MODE", "false")
    monkeypatch.setenv("LLM_PROVIDER", "openai")
    monkeypatch.setenv("OPENAI_API_KEY", "example")
    monkeypatch.setenv("ANTHROPIC_API_KEY", "example")
    config.reset_settings()
    openai = llm._clients["openai"].chat.completions
    openai.parse.return_value = Obj(choices=[Obj(finish_reason="stop", message=Obj(refusal="declined"))])
    assert llm.extract("qty", Quantity, agent="t", task="parse") is None
    openai.create.side_effect = RuntimeError("private content in error")
    with pytest.raises(llm.LLMError):
        llm.complete("qty", agent="t", task="spell")
    assert not llm._clients["anthropic"].mock_calls
    assert generation.call_count == 2 and generation.call_args.kwargs["error"]
    assert "private content" not in trace.recent(agent="t")[0].detail


def test_mock_generation_does_not_contact_providers(monkeypatch, generation):
    monkeypatch.setitem(llm._MOCKS, "mock_quantity", lambda **_: {"units": 12})
    assert llm.complete("hi", agent="t", task="missing") is None
    assert llm.extract("qty", Quantity, agent="t", task="mock_quantity").units == 12
    assert generation.call_count == 2
    assert all(call.args[2] == "mock" for call in generation.call_args_list)
    assert not any(client.mock_calls for client in llm._clients.values())
