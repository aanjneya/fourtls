"""Local evaluations and optional Langfuse v3 telemetry.

SQLite keeps the original scores and feedback. The remote project receives
measurements and decisions only, never raw procurement documents or drafts.
"""
from __future__ import annotations

import logging
from contextlib import ExitStack, contextmanager
from contextvars import ContextVar
from functools import lru_cache
from hashlib import sha256
from uuid import uuid4

from sqlmodel import select

from . import models, trace
from .config import get_settings
from .store import session

_log = logging.getLogger(__name__)
_run = ContextVar("observed_run", default="")


@lru_cache(maxsize=1)
def _client(host, public_key, secret_key):
    try:
        from langfuse import Langfuse
    except ImportError:
        return None

    # Route OTLP through real-time ingestion for the Cloud v2 observations API.
    return Langfuse(base_url=host, public_key=public_key, secret_key=secret_key, timeout=3,
                    additional_headers={"x-langfuse-ingestion-version": "4"})


def _remote():
    s = get_settings()
    pub = (s.langfuse_public_key or "").strip()
    sec = (s.langfuse_secret_key or "").strip()
    if (
        s.mock_mode
        or not s.langfuse_enabled
        or not pub
        or not sec
        or pub.startswith(("pk-lf-...", "your_", "<"))
        or sec.startswith(("sk-lf-...", "your_", "<"))
    ):
        return None
    return _client(s.langfuse_host, pub, sec)


def _trace_id(run_id: str) -> str:
    # Same mapping as Langfuse.create_trace_id(seed=run_id). Coordinator IDs are 12 hex digits.
    return sha256(run_id.encode()).hexdigest()[:32]


@contextmanager
def _best_effort(operation):
    try:
        yield
    except Exception as exc:
        # Some SDK errors include input text. Keep only the exception type.
        _log.warning("Observability %s failed (%s)", operation, type(exc).__name__)


@contextmanager
def _observation(**kwargs):
    # Keep application exceptions out of the SDK and never suppress or retry a handler.
    stack = ExitStack()
    observation = None
    with _best_effort("start"):
        client = _remote()
        if client:
            observation = stack.enter_context(client.start_as_current_observation(**kwargs))
    try:
        yield observation
    except Exception as exc:
        if observation is not None:
            with _best_effort("error"):
                observation.update(level="ERROR", status_message=type(exc).__name__)
        raise
    finally:
        with _best_effort("end"):
            stack.close()


@contextmanager
def start_run_trace(run_id: str, name: str, metadata: dict | None = None):
    run_id = run_id or uuid4().hex[:12]
    token = _run.set(run_id)
    try:
        with _observation(name=name, trace_context={"trace_id": _trace_id(run_id)},
                          metadata={"run_id": run_id, **_summary(metadata)}) as root:
            yield root
    finally:
        _run.reset(token)


def span(agent_name: str, action: str, input_data=None):
    return _observation(name=f"{agent_name}.{action}", as_type="agent", input=_summary(input_data))


def log_generation(agent: str, task: str, model: str, prompt, output, latency_ms: float,
                   usage: dict | None = None, *, error: bool = False):
    with _best_effort("generation"):
        client = _remote()
        if client:
            client.start_observation(
                name=f"{agent}.{task}", as_type="generation", model=model,
                input=_summary(prompt), output=_summary(output), metadata={"latency_ms": latency_ms},
                usage_details=usage, level="ERROR" if error else "DEFAULT",
            ).end()


def record_score(trace_id: str | None, name: str, value: float, comment: str = "",
                 data_type: str = "NUMERIC") -> dict:
    run = trace_id or _run.get() or trace.current_run_id() or uuid4().hex[:12]
    row = models.GuardrailScore(trace_id=run, name=name, value=float(value), comment=comment, data_type=data_type)
    with _best_effort("local score"):
        with session() as db:
            db.add(row)
            db.commit()
    with _best_effort("score"):
        client = _remote()
        if client:
            client.create_score(trace_id=_trace_id(run), name=name, value=float(value), data_type=data_type)
    return row.model_dump(mode="json")


def recent_scores(limit: int = 100) -> list[dict]:
    with session() as db:
        rows = db.exec(select(models.GuardrailScore).order_by(models.GuardrailScore.id.desc()).limit(limit))
        return [row.model_dump(mode="json") for row in rows]


# Only enumerated decisions may leave the pilot. Any free text is reduced to lengths.
_LABELS = {
    "approve", "edit", "reject", "approved", "edited", "rejected", "worked", "failed",
    "success", "failure", "positive_benchmark", "slower_benchmark", "routine_status",
    "commercial_dispute", "quote_request", "price_pushback", "escalation",
}


def _summary(data) -> dict:
    if data is None:
        return {}
    if isinstance(data, str):
        return {"characters": len(data)}
    if not isinstance(data, dict):
        return {"type": type(data).__name__}
    safe = {}
    for key in ("action", "category", "outcome", "worked", "approved", "edited", "success"):
        value = data.get(key)
        if isinstance(value, bool) or (isinstance(value, str) and value in _LABELS):
            safe[key] = value
    for key in ("draft", "body", "message", "tactic", "strategy", "edited_body", "files"):
        if isinstance(data.get(key), (str, list)):
            safe[f"{key}_length"] = len(data[key])
    return safe


@lru_cache(maxsize=16)
def _ensure_dataset(client, name):
    client.create_dataset(name=name)


def record_dataset_item(dataset_name: str, input_data, expected_output, metadata: dict | None = None):
    meta = metadata or {}
    run = meta.get("trace_id") or _run.get() or trace.current_run_id()
    with _best_effort("local dataset"):
        trace.log("observability", "dataset_item", dataset_name,
                  data={"input": input_data, "expected_output": expected_output, "metadata": meta})
    with _best_effort("dataset"):
        client = _remote()
        if client:
            _ensure_dataset(client, dataset_name)
            client.create_dataset_item(
                dataset_name=dataset_name, input=_summary(input_data),
                expected_output=_summary(expected_output), metadata=_summary(meta),
                source_trace_id=_trace_id(run) if run else None,
            )
