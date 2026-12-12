"""Serve a private production build and a disposable Acme workspace on one port."""
import os
from pathlib import Path
from tempfile import TemporaryDirectory

import uvicorn
from starlette.staticfiles import StaticFiles
from starlette.responses import FileResponse


def main():
    root = Path(__file__).resolve().parents[1]
    dist = root / "frontend/dist"
    if not (dist / "launch/Walter.mp4").is_file() or not (dist / "index.html").is_file():
        raise SystemExit("Build the film player first with npm --prefix frontend run build")
    master = root / "launch/build/Walter-Launch-1080p.mp4"
    track = root / "frontend/public/launch/Walter.vtt"
    static = StaticFiles(directory=dist, html=True)
    with TemporaryDirectory() as work:
        # Set the data source and disable external delivery before loading the app.
        os.environ.update(DB_PATH=str(Path(work) / "preview.db"), REPLAY_DB_PATH="",
                          DATA_ROOT=str(root / "challenge/acme-data"), CUSTOMER_SETUP="acme",
                          MOCK_MODE="true", CHASER_SEND="false", LANGFUSE_ENABLED="false")
        from backend import system
        from backend.app.studio import app
        from backend.core import store

        async def serve(scope, receive, send):
            # Keep the original /api paths and the studio's lifespan intact.
            if scope["type"] == "http" and not scope["path"].startswith("/api/"):
                # Use the local high-bitrate version only if it includes this caption edit.
                if (scope["path"] == "/launch/Walter.mp4" and master.is_file()
                        and track.is_file() and master.stat().st_mtime >= track.stat().st_mtime):
                    return await FileResponse(master, media_type="video/mp4")(scope, receive, send)
                return await static(scope, receive, send)
            return await app(scope, receive, send)

        try:
            if system.run_full()["status"] != "completed":
                raise SystemExit("Cannot index Acme. Check the local challenge files.")
            print("Open http://127.0.0.1:5197/?launch=1", flush=True)
            uvicorn.run(serve, host="127.0.0.1", port=5197)
        finally:
            store.dispose_engine()


if __name__ == "__main__":
    main()
