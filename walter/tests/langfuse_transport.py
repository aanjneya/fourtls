"""Integration test using the real SDK pointed exclusively to an ephemeral loopback receiver."""

import gzip
import json
import os
import sys
import tempfile
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from unittest.mock import patch

from opentelemetry.proto.collector.trace.v1.trace_service_pb2 import (
    ExportTraceServiceRequest,
)

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root))
from agents.planning import plan
from agents.telemetry import Run, recent, remote

requests = []


class Capture(BaseHTTPRequestHandler):
    def do_POST(self):
        blob = self.rfile.read(int(self.headers["content-length"]))
        if self.headers.get("content-encoding") == "gzip":
            blob = gzip.decompress(blob)
        requests.append((self.path, blob))
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        if "ingestion" in self.path:
            self.wfile.write(b'{"successes":[],"errors":[]}')

    def log_message(self, *a):
        pass


def check():
    with tempfile.TemporaryDirectory() as d, ThreadingHTTPServer(("127.0.0.1", 0), Capture) as httpd:
        worker = threading.Thread(target=httpd.serve_forever, daemon=True)
        worker.start()
        try:
            with patch.dict(
                os.environ,
                {
                    "WALTER_LANGFUSE": "1",
                    "LANGFUSE_BASE_URL": f"http://127.0.0.1:{httpd.server_port}",
                    "LANGFUSE_PUBLIC_KEY": "pk-lf-local-integration",
                    "LANGFUSE_SECRET_KEY": "sk-lf-fake-for-loopback",
                    "NO_PROXY": "localhost,127.0.0.1",
                    "LANGFUSE_TRACING_ENABLED": "true",
                },
                clear=True,
            ):
                remote.cache_clear()
                trace = Run(Path(d) / "traces.sqlite3")
                assert trace.client is not None
                data = json.loads((root / "src/current.json").read_text())

                def mock_model(facts, choices, stage):
                    return {"plan": "drawing", "check": "hold", "strategy": "separate"}[stage]

                result = plan(data, "CMP-ECP-003", [], [], trace=trace, use_model=True, predict=mock_model)
                trace.client.flush()
                trace.client.shutdown()
                assert recent(trace.path)[0] == result["trace"]
        finally:
            httpd.shutdown()
            worker.join()
            remote.cache_clear()
    spans = []
    scores = []
    for path, body in requests:
        assert not any(
            word in body
            for word in (
                b"ProRotor",
                b"4500318971",
                b"SUP-00",
                b"Acme",
                b"Chen Jie",
                b"Cambrian",
                b"CNY",
                b"REDACT_ME",
                b"CMP-ECP",
                b"sk-lf-fake",
            )
        )
        if path.endswith("/traces"):
            trace_data = ExportTraceServiceRequest.FromString(body)
            for batch in trace_data.resource_spans:
                for scope in batch.scope_spans:
                    spans.extend(scope.spans)
        if path.endswith("/ingestion"):
            scores.extend(x["body"] for x in json.loads(body)["batch"] if x["type"] == "score-create")
    print(
        "Langfuse loopback", len(spans), "spans", len(scores), "scores", [(p, len(b)) for p, b in requests]
    )
    assert len(spans) == len(trace.steps)
    assert all(s.trace_id.hex() == trace.id for s in spans)
    assert len([s for s in spans if not s.parent_span_id]) == 1
    assert {s.name for s in spans} == {s["agent"] for s in trace.steps}
    assert {s["name"]: s["value"] for s in scores if s["traceId"] == trace.id} == trace.scores
    print("One trace, correct step names and scores, no sampled private values.")


if __name__ == "__main__":
    check()
