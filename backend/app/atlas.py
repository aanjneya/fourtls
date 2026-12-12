"""Private batch import. Files from the browser never overwrite the customer's mirror."""
from __future__ import annotations

import hashlib
import io
import json
import os
import sqlite3
import zipfile
from contextlib import closing
from pathlib import Path, PurePosixPath
from tempfile import NamedTemporaryFile, TemporaryDirectory

from fastapi import APIRouter, HTTPException, UploadFile
from fastapi.responses import FileResponse
from sqlmodel import select

from .. import system
from ..agents.handoff import latest_watch, prepare
from ..agents import negotiation
from ..core.atlas import snapshot
from ..core.config import get_settings
from ..core.models import AgentLog, DropRecord, SourceVersion
from ..core.intake import request_context
from ..core.store import session
from ..core.versions import vault

router = APIRouter(prefix="/api/atlas")
SUPPORTED = {".csv", ".xlsx", ".pdf", ".docx", ".txt", ".md", ".jpg", ".jpeg", ".png", ".json"}
MB = 1024 * 1024


def demo_baseline():
    cfg = get_settings()
    configured = os.environ.get("ECP48_DEMO_BASELINE")
    if not configured or not cfg.mock_mode or cfg.chaser_send or cfg.replay_db_path:
        return None
    path = Path(configured).resolve()
    target = cfg.db_path.resolve()
    if path.name == "baseline.db" and target.name == "demo.db" and path.parent == target.parent and path.is_file():
        return path
    return None


def response(data):
    return {"ok": True, "data": data, "mocked": get_settings().mock_mode}


def new_finding_ids(activity):
    return sorted({row.data["issue_id"] for row in activity
                   if row.action == "raise_issue" and row.data.get("issue_id")})


def atlas_snapshot():
    data = snapshot()
    enabled = demo_baseline() is not None
    data["ecp48_demo_reset"] = enabled
    if enabled:
        with session() as db:
            imports = select(DropRecord.run_id).where(DropRecord.label == "File import")
            data["ecp48_demo_finding_ids"] = new_finding_ids(db.exec(select(AgentLog).where(
                AgentLog.run_id.in_(imports), AgentLog.action == "raise_issue"
            )))
    return data


@router.get("")
def atlas():
    with system._lock:
        return response(atlas_snapshot())


@router.post("/demo/reset-ecp48")
def reset_ecp48_demo():
    baseline = demo_baseline()
    if baseline is None:
        raise HTTPException(404, "ECP-48 demo reset is unavailable.")
    target = get_settings().db_path
    with system._lock, NamedTemporaryFile(dir=target.parent, prefix="before-reset-", suffix=".db", delete=False) as backup:
        backup_path = backup.name
    with system._lock, closing(sqlite3.connect(target)) as active:
        with closing(sqlite3.connect(backup_path)) as saved:
            active.backup(saved)
        with closing(sqlite3.connect(baseline.as_uri() + "?mode=ro", uri=True)) as source:
            source.backup(active)
        return response(atlas_snapshot())


@router.get("/negotiation")
def negotiation_case():
    with system._lock:
        return response(negotiation.prepare())


@router.post("/handoff")
def handoff():
    intake = request_context()
    if not intake:
        raise HTTPException(409, "No unique container in the logistics request.")
    with system._lock:
        plan = prepare(intake, latest_watch())
        if not plan:
            raise HTTPException(409, "Cannot verify a single order line and supplier confirmation for this reference.")
        return response(plan)


@router.get("/handoff")
def current_handoff():
    with system._lock:
        watch = latest_watch()
        return response(watch.get("plan") if watch.get("intake") else None)


@router.get("/sources/{version_id}")
def download(version_id: int):
    with session() as db:
        item = db.get(SourceVersion, version_id)
        if not item or not (vault() / "bytes" / item.sha256).is_file():
            raise HTTPException(404, "Version unavailable")
        return FileResponse(vault() / "bytes" / item.sha256, filename=Path(item.path).name,
                            media_type="application/octet-stream")


def latest():
    with session() as db:
        return {x.path: x for x in db.exec(select(SourceVersion).order_by(SourceVersion.id))}


def validate(name: str, data: bytes):
    path = PurePosixPath(name)
    if (path.is_absolute() or any(p.startswith(".") or len(p) > 200 for p in path.parts)
            or any(c in name for c in ("#", "\\", ":", "\0")) or len(name) > 600):
        raise HTTPException(422, "Invalid source path")
    suffix = path.suffix.lower()
    if suffix not in SUPPORTED:
        raise HTTPException(415, f"Unsupported file type for {name}")
    if not data or len(data) > 16 * MB:
        raise HTTPException(413, f"{name} must be non-empty and at most 16 MB")
    try:
        if suffix in {".xlsx", ".docx"}:
            with zipfile.ZipFile(io.BytesIO(data)) as archive:
                required = "xl/workbook.xml" if suffix == ".xlsx" else "word/document.xml"
                if required not in archive.namelist() or sum(f.file_size for f in archive.infolist()) > 60 * MB:
                    raise ValueError
        if suffix == ".json":
            json.loads(data)
        if suffix == ".pdf" and b"%PDF-" not in data[:1024]:
            raise ValueError
        if suffix in {".png", ".jpg", ".jpeg"} and not data.startswith((b"\x89PNG", b"\xff\xd8")):
            raise ValueError
    except (ValueError, zipfile.BadZipFile):
        raise HTTPException(422, f"Unreadable {name}") from None


@router.post("/import")
def ingest(files: list[UploadFile]):
    cfg = get_settings()
    if cfg.chaser_send or cfg.replay_db_path:
        raise HTTPException(409, "Use a local database with automatic mail and replay disabled.")
    if len(files) > 512:
        raise HTTPException(413, "Maximum 512 files per batch")
    with system._lock, TemporaryDirectory() as work:
        root = Path(work)
        known = latest()
        seen = {v.sha256 for v in known.values() if v.state != "failed"}
        total = 0
        added, changed = [], []
        for upload in files:
            name = upload.filename or ""
            data = upload.file.read(16 * MB + 1)
            total += len(data)
            if total > 80 * MB:
                raise HTTPException(413, "Maximum batch size is 80 MB")
            validate(name, data)
            rel = "imports/" + PurePosixPath(name).as_posix()
            sha = hashlib.sha256(data).hexdigest()
            # Identical exports, even under a new filename, must not add stock.
            if sha in seen and (rel not in known or known[rel].sha256 == sha):
                continue
            if (root / rel).exists():
                raise HTTPException(422, "Choose one revision of each file per batch.")
            seen.add(sha)
            (changed if rel in known else added).append(rel)
            (root / rel).parent.mkdir(parents=True, exist_ok=True)
            (root / rel).write_bytes(data)
        skipped = len(files) - len(added) - len(changed)
        if not added and not changed:
            return response(dict(status="unchanged", added=0, changed=0, skipped=skipped, review=[]))
        result = system.process_drop(added=added, changed=changed, label="File import", data_root=root)
        after = latest()
        review = [p for p in added + changed if p not in after or after[p].state in {"review", "failed"}]
        with session() as db:
            activity = list(db.exec(select(AgentLog).where(
                AgentLog.run_id == result["run_id"],
                AgentLog.action.in_(("raise_issue", "mock_send", "demo_email_sent", "dispatch_failed"))
            )))
        return response(dict(**result, skipped=skipped, review=review,
                             new_finding_ids=new_finding_ids(activity),
                             simulated_requests=sum(row.agent == "chaser" and row.action == "mock_send"
                                                    for row in activity),
                             demo_emails_sent=sum(row.action == "demo_email_sent" for row in activity),
                             email_failures=sum(row.action == "dispatch_failed" for row in activity)))


def sync_folder():
    """Index locally added or replaced exports. Removed evidence remains in history."""
    cfg = get_settings()
    if cfg.chaser_send or cfg.replay_db_path or not cfg.mock_mode:
        raise RuntimeError("The local folder watcher requires offline mode, no replay and no automatic mail")
    root = cfg.data_root
    with system._lock:
        known = latest()
        added, changed = [], []
        for name in system.list_data_files(root):
            path = root / name
            if path.suffix.lower() not in SUPPORTED or not path.resolve().is_relative_to(root.resolve()):
                continue
            if name not in known:
                added.append(name)
            elif hashlib.sha256(path.read_bytes()).hexdigest() != known[name].sha256:
                changed.append(name)
        if added or changed:
            return system.process_drop(added=added, changed=changed, label="Local folder", data_root=root)
