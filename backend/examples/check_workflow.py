"""HTTP smoke test of the synchronized Acme workspace. Work on a private SQLite backup."""
from __future__ import annotations

import argparse
import os
from pathlib import Path
import socket
import sqlite3
from tempfile import TemporaryDirectory
import threading
import time

import httpx
import uvicorn


def run_checks(client):
    def fetch(path, payload=None):
        response = client.get(path) if payload is None else client.post(path, json=payload)
        response.raise_for_status()
        result = response.json()
        if not result["ok"] or result["mocked"]:
            raise RuntimeError(f"Unexpected mode or API error at {path}")
        return result["data"]

    before = len(fetch("/api/outbox"))
    result = fetch("/api/run", {"label": "isolated portal replay"})
    if result["status"] != "completed" or result["failures"]:
        raise RuntimeError(f"Local ingestion failed in {[f['agent'] for f in result['failures']]}")
    print("Portal files processed locally", result["added"], flush=True)
    for route in ("health", "detective/root-causes", "detective/root-causes/SUP-0019",
                  "profiles/suppliers", "profiles/suppliers/SUP-0019", "profiles/benchmarks",
                  "profiles/materials/CMP-ECP-003/activity", "profiles/customer", "contracts/terms",
                  "contracts/audits", "sourcing/paths", "sourcing/paths/CMP-ECP-003", "negotiation/brief/SUP-0019",
                  "observability/scores", "contracts/amendments", "sourcing/capacity",
                  "sourcing/supplier-updates"):
        data = fetch("/api/" + route)
        if not data and route not in ("contracts/amendments", "sourcing/capacity", "sourcing/supplier-updates"):
            raise RuntimeError(f"No data at {route}")
        print(route, len(data) if isinstance(data, list) else "OK", flush=True)
    scan = fetch("/api/sourcing/opportunities/refresh", {})
    if scan["state"] != "current":
        raise RuntimeError("The strategic monitor did not complete")
    print("Sourcing monitor", scan["state"], len(scan["opportunities"]))
    for part in ("CMP-ECP-003", "CMP-ECP-011"):
        result = fetch("/api/sourcing/advisor/" + part)
        if result["part_id"] != part or not result["buyer_approval_required"]:
            raise RuntimeError("Invalid part or approval state")
        print(part, "receipts", result["receipt_counts"], "actions",
              [(a["supplier_id"], a["reason"], a["due_on"]) for a in result["next_actions"]])
        for item in result["reviews"]:
            separate = fetch(f"/api/negotiation/cases/{item['case_id']}/review")
            if item != separate:
                raise RuntimeError("Case review and advisor disagree")
        for plan in result["roadmap"]["alternatives"]:
            if [c["months"] for c in plan["checkpoints"]] != [3, 6, 12]:
                raise RuntimeError("Incomplete sourcing horizon")
            if plan["status"] == "investigate" and any(
                    c["projected_margin_delta_pp"] is not None for c in plan["checkpoints"]):
                raise RuntimeError("Unverified margin in a planning checkpoint")
    matches = fetch("/api/sourcing/receipts/CMP-ECP-003")
    sample = next(row for row in matches if row["gr_number"] == "5000413027")
    if (sample["po_number"], sample["po_line"]) != ("4500318617", 1):
        raise RuntimeError("Recheck the pilot receipt against the latest SAP export")
    print("Pilot receipt", sample["status"], sample["received_units"], "units")
    if len(fetch("/api/outbox")) != before:
        raise RuntimeError("Unexpected draft or message during read-only checks")
    print("HTTP checks passed. Outbox unchanged.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--snapshot", action="store_true", help="Start empty with the bundled challenge files.")
    args = parser.parse_args()
    backend = Path(__file__).resolve().parents[1]
    root = backend / "data" / "portal-check"
    files = backend.parent / "challenge/acme-data" if args.snapshot else root / "files"
    with TemporaryDirectory() as work:
        db = Path(work) / "smoke.db"
        if not args.snapshot:
            source = sqlite3.connect((root / "acme.db").as_uri() + "?mode=ro", uri=True)
            copy = sqlite3.connect(db)
            try:
                source.backup(copy)
            finally:
                source.close()
                copy.close()
        os.environ.update(DB_PATH=str(db), REPLAY_DB_PATH="", DATA_ROOT=str(files),
                          PORTAL_API_TOKEN="", MAIL_PASSWORD="", PORTAL_MIRROR=str(Path(work) / "mirror"),
                          MOCK_MODE="false", WATCH_INTERVAL_MIN="0", RISK_REFRESH_INTERVAL_MIN="0",
                          STRATEGY_REFRESH_INTERVAL_MIN="0", CHASER_SEND="false", CHASER_POLL_MIN="0",
                          LANGFUSE_ENABLED="false", OPENAI_API_KEY="", ANTHROPIC_API_KEY="")
        from backend.core import config, llm, store
        config.reset_settings()
        from backend.app.main import app
        server = uvicorn.Server(uvicorn.Config(app, log_level="error"))

        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            port = sock.getsockname()[1]

            def serve():
                llm.local_analysis.set(True)
                server.run(sockets=[sock])

            thread = threading.Thread(target=serve, daemon=True)
            thread.start()
            try:
                for _ in range(300):
                    if server.started:
                        break
                    if not thread.is_alive():
                        raise RuntimeError("Server startup failed")
                    time.sleep(.05)
                with httpx.Client(base_url=f"http://127.0.0.1:{port}", timeout=60, trust_env=False) as client:
                    run_checks(client)
            finally:
                server.should_exit = True
                thread.join(timeout=10)
                store.dispose_engine()


if __name__ == "__main__":
    main()
