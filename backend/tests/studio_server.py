"""A disposable copy of the real pilot for the browser checks. Run from the repo root."""
import os
from pathlib import Path
from tempfile import TemporaryDirectory

import uvicorn

if __name__ == "__main__":
    with TemporaryDirectory() as work:
        os.environ.update(DB_PATH=str(Path(work) / "test.db"), MOCK_MODE="true", CHASER_SEND="false",
                          REPLAY_DB_PATH="", DATA_ROOT="challenge/acme-data")
        from backend import system
        from backend.app.studio import app

        result = system.run_full()
        assert result["status"] == "completed", result
        uvicorn.run(app, host="127.0.0.1", port=8019)
