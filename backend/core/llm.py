"""One shared AI helper for all agents: OpenAI (default) or Claude, same two functions.

- `complete(...)` -> text answer. `extract(...)` -> validated Pydantic object (structured output).
  `extract(..., files=[...])` also sends images/PDFs (e.g. scanned delivery notes for OCR).
- MOCK_MODE=true (default): no network. Agents register deterministic mock answers with
  `register_mock(task, fn)`; unregistered tasks return None so callers can fall back to rules.
- LLM_PROVIDER=openai or auto prefers OpenAI and falls back to Claude if only the Anthropic
  key is configured. LLM_PROVIDER=anthropic explicitly selects Claude. Select once before
  sending: never forward a refusal or a failed request to a second vendor.
- Every call is written to the agent log (provider, model, task, tokens). Any failure raises LLMError,
  which callers treat as "no answer" (the drop never fails because the AI is down).
"""
from __future__ import annotations

import base64
from contextvars import ContextVar
from pathlib import Path
from time import perf_counter
from typing import Any, Callable, Optional, Sequence, TypeVar

from pydantic import BaseModel

from . import observability, trace
from .config import get_settings

M = TypeVar("M", bound=BaseModel)

_MOCKS: dict[str, Callable[..., Any]] = {}
_clients: dict[str, Any] = {}

# Let the portal verifier run real downloads with local analysis, without changing server settings.
local_analysis = ContextVar("local_analysis", default=False)

FALLBACK_BETA = "server-side-fallback-2026-07-01"
_MEDIA = {".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".gif": "image/gif",
          ".webp": "image/webp", ".pdf": "application/pdf"}


class LLMError(RuntimeError):
    pass


def register_mock(task: str, fn: Callable[..., Any]) -> None:
    """fn(prompt=..., system=..., schema=..., files=[...]) -> str (complete) or schema instance/dict (extract).
    Accept **kwargs in your mock so new arguments never break it."""
    _MOCKS[task] = fn


def is_mock() -> bool:
    return get_settings().mock_mode or local_analysis.get()


def provider() -> str:
    s = get_settings()
    if s.llm_provider == "anthropic" or (s.anthropic_api_key and not s.openai_api_key):
        return "anthropic"
    return "openai"


def reset_clients() -> None:
    _clients.clear()


def _anthropic_client():
    if "anthropic" not in _clients:
        import anthropic

        s = get_settings()
        # explicit key + base URL from .env, so a shell's ANTHROPIC_BASE_URL can't redirect calls
        _clients["anthropic"] = anthropic.Anthropic(api_key=s.anthropic_api_key or None,
                                                    base_url=s.anthropic_base_url or "https://api.anthropic.com")
    return _clients["anthropic"]


def _openai_client():
    if "openai" not in _clients:
        from openai import OpenAI

        s = get_settings()
        _clients["openai"] = OpenAI(api_key=s.openai_api_key or None, base_url=s.openai_base_url or None)
    return _clients["openai"]


def _b64(path: Path) -> tuple[str, str]:
    media = _MEDIA.get(Path(path).suffix.lower())
    if media is None:
        raise ValueError(f"unsupported file type for the AI: {path}")
    return media, base64.standard_b64encode(Path(path).read_bytes()).decode()


def _content(prompt: str, files: Sequence[Path] = ()) -> list[dict] | str:
    """Claude message content: file blocks (images/PDFs, base64) followed by the text."""
    if not files:
        return prompt
    blocks: list[dict] = []
    for f in files:
        media, data = _b64(f)
        kind = "document" if media == "application/pdf" else "image"
        blocks.append({"type": kind, "source": {"type": "base64", "media_type": media, "data": data}})
    blocks.append({"type": "text", "text": prompt})
    return blocks


def _openai_content(prompt: str, files: Sequence[Path] = ()) -> list[dict] | str:
    """OpenAI chat content: image_url / file parts (data URLs) followed by the text."""
    if not files:
        return prompt
    parts: list[dict] = []
    for f in files:
        media, data = _b64(f)
        url = f"data:{media};base64,{data}"
        if media == "application/pdf":
            parts.append({"type": "file", "file": {"filename": Path(f).name, "file_data": url}})
        else:
            parts.append({"type": "image_url", "image_url": {"url": url}})
    parts.append({"type": "text", "text": prompt})
    return parts


def _openai(prompt, system, schema, files, max_tokens):
    s = get_settings()
    messages = []
    if system:
        messages.append({"role": "system", "content": system})
    messages.append({"role": "user", "content": _openai_content(prompt, files)})
    kwargs: dict[str, Any] = dict(model=s.openai_model, messages=messages,
                                  max_completion_tokens=max_tokens or s.llm_max_tokens)
    if s.openai_reasoning_effort:
        kwargs["reasoning_effort"] = s.openai_reasoning_effort
    client = _openai_client().chat.completions
    resp = client.parse(response_format=schema, **kwargs) if schema else client.create(**kwargs)
    choice = resp.choices[0]
    msg = choice.message
    result = None if getattr(msg, "refusal", None) else (msg.parsed if schema else msg.content)
    usage = getattr(resp, "usage", None)
    return result, dict(model=getattr(resp, "model", None) or s.openai_model,
                        input_tokens=getattr(usage, "prompt_tokens", None),
                        output_tokens=getattr(usage, "completion_tokens", None),
                        finish_reason=choice.finish_reason)


def _anthropic(prompt, system, schema, files, max_tokens, effort):
    s = get_settings()
    client = _anthropic_client()
    kwargs: dict[str, Any] = dict(
        model=s.anthropic_model, max_tokens=max_tokens or s.llm_max_tokens,
        messages=[{"role": "user", "content": _content(prompt, files)}],
        output_config={"effort": effort or s.llm_effort},
    )
    if system:
        kwargs["system"] = system
    if schema:
        resp = client.messages.parse(output_format=schema, **kwargs)
    else:
        resp = client.beta.messages.create(betas=[FALLBACK_BETA], fallbacks="default", **kwargs)
    result = None
    if resp.stop_reason != "refusal":
        result = resp.parsed_output if schema else "".join(
            b.text for b in resp.content if getattr(b, "type", "") == "text")
    return result, dict(model=resp.model, input_tokens=resp.usage.input_tokens,
                        output_tokens=resp.usage.output_tokens, stop_reason=resp.stop_reason)


def _generate(prompt, *, agent, task, system, schema, effort, max_tokens, files=()):
    s = get_settings()
    route = "mock" if is_mock() else provider()
    model = {"openai": s.openai_model, "anthropic": s.anthropic_model, "mock": "mock"}[route]
    start = perf_counter()
    result, metadata, failed = None, {}, False
    try:
        if route == "mock":
            fn = _MOCKS.get(task)
            metadata = dict(mocked=True, has_mock=fn is not None)
            if fn:
                kwargs = dict(prompt=prompt, system=system, schema=schema)
                if schema:
                    kwargs["files"] = list(files)
                result = fn(**kwargs)
                if schema and isinstance(result, dict):
                    result = schema.model_validate(result)
        elif route == "openai":
            result, metadata = _openai(prompt, system, schema, files, max_tokens)
        else:
            result, metadata = _anthropic(prompt, system, schema, files, max_tokens, effort)
    except Exception as exc:
        failed = True
        if route == "mock":
            raise
        # Provider errors can contain fragments of the request. Keep them out of telemetry.
        trace.log(agent, "error", f"llm {task}: {type(exc).__name__}",
                  data={"task": task, "provider": route, "status": getattr(exc, "status_code", None)})
        raise LLMError(str(exc)) from exc
    finally:
        latency_ms = (perf_counter() - start) * 1000
        usage = {k: metadata[k + "_tokens"] for k in ("input", "output")
                 if metadata.get(k + "_tokens") is not None}
        observability.log_generation(agent, task, metadata.get("model", model), prompt, result,
                                     latency_ms, usage or None, error=failed)
    trace.log(agent, "llm_call", f"[mock] {task}" if route == "mock" else task,
              data={"task": task, "provider": route, "model": model, "files": [Path(f).name for f in files],
                    "latency_ms": round(latency_ms, 2), **metadata})
    return result


def complete(prompt: str, *, agent: str, task: str, system: str = "", effort: Optional[str] = None,
             max_tokens: Optional[int] = None) -> Optional[str]:
    """Text answer. Returns None in MOCK mode when no mock is registered, or on a refusal."""
    return _generate(prompt, agent=agent, task=task, system=system, schema=None,
                     effort=effort, max_tokens=max_tokens)


def extract(prompt: str, schema: type[M], *, agent: str, task: str, system: str = "", effort: Optional[str] = None,
            max_tokens: Optional[int] = None, files: Sequence[Path] = ()) -> Optional[M]:
    """Validated structured data, optionally from images or PDFs. None if no mock or refused."""
    return _generate(prompt, agent=agent, task=task, system=system, schema=schema,
                     effort=effort, max_tokens=max_tokens, files=files)
