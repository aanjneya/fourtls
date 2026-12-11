"""Run LineGuard on a laptop with the local mirror and no external side effects."""
import logging
from threading import Event, Thread

import uvicorn

from .. import system
from ..core import versions
from .atlas import sync_folder
from .main import app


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
