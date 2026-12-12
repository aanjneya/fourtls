"""Langfuse transport carries only allow-listed aggregate measures. Local audit always available."""

import json
import os
import sqlite3
import time
import uuid
from contextlib import ExitStack, closing, contextmanager
from functools import lru_cache

from .signals import CACHE, utc


@lru_cache(maxsize=1)
def remote():
    if os.getenv("WALTER_LANGFUSE") != "1" or not all(
        os.getenv(k) for k in ("LANGFUSE_PUBLIC_KEY", "LANGFUSE_SECRET_KEY", "LANGFUSE_BASE_URL")
    ):
        return None
    import urllib.parse

    from langfuse import Langfuse

    host = os.environ["LANGFUSE_BASE_URL"]
    url = urllib.parse.urlparse(host)
    if url.scheme != "https" and not (url.scheme == "http" and url.hostname in ("localhost", "127.0.0.1")):
        return None
    return Langfuse(
        base_url=host,
        public_key=os.environ["LANGFUSE_PUBLIC_KEY"],
        secret_key=os.environ["LANGFUSE_SECRET_KEY"],
        timeout=3,
    )


class Run:
    def __init__(self, path=None, preview=False):
        self.preview = preview
        self.id = uuid.uuid4().hex
        self.path = path or CACHE / "traces.sqlite3"
        self.steps = []
        self.scores = {}
        self.started = utc().isoformat()
        self.status = "Local only"
        try:
            self.client = None if preview else remote()
        except Exception:  # noqa: BLE001 - optional SDK faults cannot block the local review or reveal data.
            self.client = None
        if self.client:
            self.status = "Langfuse enabled"

    @contextmanager
    def span(self, name, kind="agent"):
        stack = ExitStack()
        started = time.monotonic()
        if self.client:
            try:
                observation = stack.enter_context(
                    self.client.start_as_current_observation(name=name, as_type=kind)
                )
                if kind == "chain":
                    self.id = observation.trace_id
            except Exception:  # noqa: BLE001 - optional SDK faults cannot block the local review or reveal data.
                self.status = "Local fallback"
        ok = False
        try:
            yield
            ok = True
        finally:
            # Close without passing a handler exception, which may contain a private input.
            try:
                stack.close()
            except Exception:  # noqa: BLE001 - optional SDK faults cannot block the local review or reveal data.
                self.status = "Local fallback"
            self.steps.append(
                {"agent": name, "ms": round((time.monotonic() - started) * 1000, 2), "ok": ok}
            )

    def save(self, metrics):
        self.scores = metrics
        if self.client:
            try:
                for key, value in metrics.items():
                    self.client.create_score(
                        trace_id=self.id, name=key, value=float(value), data_type="NUMERIC"
                    )
            except Exception:  # noqa: BLE001 - optional SDK faults cannot block the local review or reveal data.
                self.status = "Local fallback"
        result = {
            "id": self.id,
            "started": self.started,
            "steps": self.steps,
            "scores": self.scores,
            "transport": self.status,
        }
        if self.preview:
            return None
        self.path.parent.mkdir(exist_ok=True, parents=True, mode=0o700)
        with closing(sqlite3.connect(self.path, timeout=3)) as db, db:
            db.execute("create table if not exists runs(id text primary key, created text, report text)")
            db.execute("insert into runs values(?,?,?)", (self.id, self.started, json.dumps(result)))
        return result


def recent(path=None):
    f = path or CACHE / "traces.sqlite3"
    if not f.exists():
        return []
    with closing(sqlite3.connect(f)) as db:
        if not db.execute("select 1 from sqlite_master where name='runs'").fetchone():
            return []
        return [
            json.loads(row[0])
            for row in db.execute("select report from runs order by created desc limit 8")
        ]
