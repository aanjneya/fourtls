"""Watcher agent.

Notices what changed on the customer portal and hands exactly those files to the Ingest agent. No AI.

- Live (MOCK_MODE=false + PORTAL_API_TOKEN): GET /api/v1/files (path + SHA-256 per file), compare with the manifest
  in `portal_files`, repair PORTAL_MIRROR and send only manifest changes to system.process_drop(...).
  Runs on a timer inside the backend when WATCH_INTERVAL_MIN > 0, or via POST /api/watch/check.
- Offline / demo: drops can be replayed from git history (core/replay.py, POST /api/replay/step).
"""
from __future__ import annotations

import hashlib
import json
import re
import ssl
import urllib.parse
import urllib.request
from pathlib import Path
from tempfile import TemporaryDirectory

from sqlmodel import select

from ..core import events, trace
from ..core.config import get_settings
from ..core.models import PortalFile, utcnow
from ..core.parsing import safe_rel
from ..core.store import session
from .base import Agent, register


def _ssl_ctx():
    for ca in ("/etc/ssl/cert.pem", "/private/etc/ssl/cert.pem"):
        if Path(ca).exists():
            return ssl.create_default_context(cafile=ca)
    return ssl.create_default_context()


def _mirror_path(root: Path, path: str) -> Path:
    rel = safe_rel(path)
    if rel.as_posix() != path or "\\" in path or rel.parts[0].casefold().startswith(".portal-"):
        raise ValueError(f"Invalid portal path: {path!r}")
    dest = root / rel
    if dest.resolve() != dest or dest.is_symlink() or (dest.exists() and not dest.is_file()):
        raise ValueError(f"Invalid mirror destination for {path!r}")
    return dest


def _digest(path: Path) -> str:
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


@register
class Watcher(Agent):
    name = "watcher"
    subscriptions = {}  # triggered by timer / API / replay, not by events

    def _get(self, url: str) -> bytes:
        s = get_settings()
        target = urllib.parse.urljoin(s.portal_base_url.rstrip("/") + "/", url)
        endpoint, portal = urllib.parse.urlsplit(target), urllib.parse.urlsplit(s.portal_base_url)
        if endpoint.scheme not in {"https", "http"}:
            raise ValueError("Expected an HTTP portal download.")
        req = urllib.request.Request(target)
        if (endpoint.scheme, endpoint.netloc) == (portal.scheme, portal.netloc):
            req.add_unredirected_header("Authorization", f"Bearer {s.portal_api_token}")
        with urllib.request.urlopen(req, timeout=60, context=_ssl_ctx()) as r:
            return r.read()

    def list_portal(self) -> list[dict]:
        """[{path, bytes, sha256, url}] from the portal API."""
        s = get_settings()
        return json.loads(self._get(f"{s.portal_base_url}/api/v1/files"))["files"]

    def diff(self, files: list[dict]) -> tuple[list[dict], list[dict], list[str]]:
        """Compare the portal list with our manifest -> (added, changed, removed paths)."""
        with session() as s:
            known = {f.path: f for f in s.exec(select(PortalFile)).all() if not f.removed}
        now = {f["path"]: f for f in files}
        added = [f for p, f in now.items() if p not in known]
        changed = [f for p, f in now.items() if p in known and known[p].sha256 != f["sha256"]]
        removed = [p for p in known if p not in now]
        return added, changed, removed

    def _sync_mirror(self, files: list[dict], removed: list[str]) -> None:
        """Verify the entire batch before publishing any file. Repair drift without a new drop."""
        settings = get_settings()
        root = settings.portal_mirror.resolve()
        root.mkdir(parents=True, exist_ok=True)
        destinations = {}
        for f in files:
            dest = _mirror_path(root, f["path"])
            if dest in destinations or not re.fullmatch(r"[a-f0-9]{64}", f["sha256"]):
                raise ValueError("Invalid or duplicate portal manifest entry")
            destinations[dest] = f
        if any(parent in destinations for dest in destinations for parent in dest.parents):
            raise ValueError("Portal path is both a file and directory")
        retired = [_mirror_path(root, path) for path in removed]
        history = root / ".portal-history"
        if retired and (history.is_symlink() or (history.exists() and not history.is_dir())):
            raise ValueError("Invalid portal archive")

        # Hidden, private temporary files stay on the mirror filesystem for atomic replacement.
        with TemporaryDirectory(dir=root, prefix=".portal-stage-") as folder:
            pending = []
            for dest, f in destinations.items():
                digest = f["sha256"]
                if dest.is_file() and _digest(dest) == digest:
                    continue
                cached = settings.data_root / f["path"]
                data = None
                if cached.is_file() and cached.resolve().is_relative_to(settings.data_root.resolve()):
                    content = cached.read_bytes()
                    if hashlib.sha256(content).hexdigest() == digest:
                        data = content
                if data is None:
                    url = f.get("url") or f"{settings.portal_base_url}/api/v1/files/{urllib.parse.quote(f['path'])}"
                    data = self._get(url)
                staged = Path(folder) / f".{len(pending)}"
                staged.write_bytes(data)
                staged.chmod(0o600)
                if _digest(staged) != digest:
                    self.log("error", f"checksum mismatch for {f['path']}", [{"path": f["path"]}])
                    raise ValueError(f"checksum mismatch for {f['path']}")
                pending.append((staged, dest))
            for _, dest in pending:
                dest.parent.mkdir(parents=True, exist_ok=True)
            for staged, dest in pending:
                staged.replace(dest)
            # Retain bytes even for older files ingested before the source-version vault existed.
            for path in retired:
                if path.is_file():
                    history.mkdir(mode=0o700, exist_ok=True)
                    path.replace(history / f".{_digest(path)}")

    def check(self) -> dict:
        """One live check (T1.1–T1.4). Returns a summary; in MOCK mode or without a token it does nothing."""
        s = get_settings()
        run_id = trace.new_run_id()
        if s.mock_mode or not (s.portal_api_token and s.portal_base_url):
            self.log("skip", "live portal check skipped (MOCK_MODE or no PORTAL_API_TOKEN); use the replay")
            return {"skipped": True}
        files = self.list_portal()
        if not isinstance(files, list):
            raise ValueError("Invalid portal manifest")
        added, changed, removed = self.diff(files)
        mirror = s.portal_mirror
        self._sync_mirror(files, removed)
        label = f"portal check +{len(added)} ~{len(changed)} -{len(removed)}"
        self.log("check", label, data={"added": len(added), "changed": len(changed), "removed": len(removed)})
        if not (added or changed or removed):
            return {"added": 0, "changed": 0, "removed": 0}
        from .. import system  # local import: system imports the agents

        result = system.process_drop(added=[f["path"] for f in added], changed=[f["path"] for f in changed],
                                   removed=removed, label=label, data_root=mirror, mode="live", watcher_run=run_id)

        if result["status"] != "completed":
            # Keep the last successful manifest so the next poll delivers these files again.
            return result

        # Advance the manifest only once downstream processing has succeeded.
        with session() as db:
            for f in added + changed:
                rows = db.exec(select(PortalFile).where(PortalFile.path == f["path"])).all()
                row = rows[-1] if rows else PortalFile(path=f["path"])
                for previous in rows[:-1]:
                    previous.removed = True
                    db.add(previous)
                row.sha256, row.bytes, row.removed, row.seen_at = f["sha256"], f.get("bytes"), False, utcnow()
                db.add(row)
            for path in removed:
                for row in db.exec(select(PortalFile).where(PortalFile.path == path)).all():
                    row.removed, row.seen_at = True, utcnow()
                    db.add(row)
            db.commit()
        return result

    def replay_manifest(self, payload):
        """Hand the actual Git manifest to the same subscribers used after a live portal diff."""
        self.log("replay_manifest", f"Read historical portal drop: +{len(payload['added'])} files, "
                 f"{len(payload['changed'])} changed, {len(payload['removed'])} removed.",
                 data={"drop_id": payload["drop_id"]})
        self.emit(events.FILES_CHANGED, payload)
