"""Run Walter on a laptop with the local mirror and no external side effects."""
import json
import logging
import os
import subprocess
import sys
from tempfile import TemporaryDirectory
from threading import Event, Lock, Thread
from urllib.parse import urlsplit

import uvicorn
from fastapi import FastAPI, HTTPException, Request

from .. import system
from ..core import versions
from ..core.config import REPO_ROOT, get_settings
from .atlas import sync_folder
from .main import app as procurement_api, lifespan


# Keep rehearsal routes off the shared API even if a test imports both apps.
app = FastAPI(lifespan=lifespan, openapi_url=None)
_proof_lock = Lock()
_local = {"localhost", "127.0.0.1", "::1"}


@app.post("/api/launch/proof")
def launch_proof(request: Request):
    """Run the same two fixed drops used in the film in an isolated offline process."""
    origin = request.headers.get("origin")
    if (not request.client or request.client.host not in _local or request.url.hostname not in _local
            or (origin and urlsplit(origin).hostname not in _local)):
        raise HTTPException(403, "Available only in the local Walter studio.")
    if (request.query_params or request.headers.get("content-length", "0") != "0"
            or request.headers.get("transfer-encoding")):
        raise HTTPException(400, "The replay takes no inputs.")
    settings = get_settings()
    if not settings.mock_mode or settings.chaser_send:
        raise HTTPException(409, "Start Walter studio in offline mode with mail disabled.")
    if not _proof_lock.acquire(blocking=False):
        raise HTTPException(409, "A replay is already running. Try again shortly.")
    try:
        # A parent-owned temp folder also cleans up if the child times out.
        with TemporaryDirectory() as work:
            result = subprocess.run(
                [sys.executable, str(REPO_ROOT / "launch/proof.py")],
                cwd=REPO_ROOT, env={**os.environ, "TMPDIR": work}, check=True,
                capture_output=True, timeout=90,
            )
        return {"ok": True, "mocked": True, "data": json.loads(result.stdout)}
    except (OSError, subprocess.SubprocessError, ValueError) as exc:
        logging.warning("Acme replay stopped (%s)", type(exc).__name__)
        raise HTTPException(503, "Replay unavailable. Check the local Acme files.") from None
    finally:
        _proof_lock.release()


app.mount("/", procurement_api)


def watch(stop):
    while not stop.wait(15):
        try:
            sync_folder()
        except Exception:
            logging.exception("Could not sync local evidence")


if __name__ == "__main__":
    versions.transcription_enabled = True
    system.bus()
    print("Indexing customer folder…", flush=True)
    print(sync_folder() or "Sources unchanged", flush=True)
    stop = Event()
    Thread(target=watch, args=(stop,), daemon=True).start()
    try:
        uvicorn.run(app, host="127.0.0.1", port=8017)
    finally:
        stop.set()
