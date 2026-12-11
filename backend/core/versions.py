"""Private, content-addressed evidence store. No source file is modified in place."""
from __future__ import annotations

import hashlib
import re
from collections import defaultdict
from pathlib import Path

from sqlmodel import select

from . import models as m, trace
from .config import get_settings
from .store import session


def vault() -> Path:
    config = get_settings()
    db = config.replay_db_path or config.db_path
    return db.parent / (db.name + ".sources")


def capture(path: str, data: bytes) -> m.SourceVersion:
    sha = hashlib.sha256(data).hexdigest()
    dest = vault() / "bytes" / sha
    if not dest.exists():
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(data)
    return m.SourceVersion(path=path, sha256=sha, bytes=len(data), run_id=trace.current_run_id(),
                           state="indexed", tables=[], links=[], mapping={})


def commit_versions(batch: dict[str, m.SourceVersion]):
    if not batch:
        return
    with session() as db:
        latest = {v.path: v for v in db.exec(select(m.SourceVersion).order_by(m.SourceVersion.id))}
        # Link only identifiers that exist in the customer's own masters and order book.
        ids = {x for col in (m.Material.component_id, m.Product.product_id, m.Supplier.supplier_id,
                            m.Shipment.shipment_id, m.PurchaseOrder.po_number, m.GoodsReceipt.gr_number)
               for x in db.exec(select(col)) if x}
        for path, version in batch.items():
            previous = latest.get(path)
            if previous and (previous.sha256, previous.state) == (version.sha256, version.state):
                continue
            terms = re.findall(r"[\w-]+", path.replace("_", " ") + " " + version.excerpt)
            version.links = sorted(ids.intersection(terms))
            version.excerpt = version.excerpt[:1000]
            version.tables = sorted(set(version.tables))
            db.add(version)
        db.commit()


def current_lots(lots):
    """Treat a new material snapshot as a replacement for that material only."""
    newest = defaultdict(str)
    for lot in lots:
        key = (lot.material_id, lot.site)
        newest[key] = max(newest[key], str(lot.snapshot_date or ""))
    return [lot for lot in lots if str(lot.snapshot_date or "") == newest[lot.material_id, lot.site]]


transcription_enabled = False  # Enabled by the local studio runner only.


def local_transcript(path: Path) -> str:
    """Optional offline scan preview, kept apart from facts used by the agents."""
    import subprocess
    from .config import BACKEND_ROOT
    program = BACKEND_ROOT / "data" / "vision"
    if not transcription_enabled or not program.is_file() or not get_settings().mock_mode:
        return ""
    try:
        return subprocess.run([str(program), str(path.resolve())], capture_output=True, timeout=30,
                              check=True, text=True).stdout.strip()[:12000]
    except (OSError, ValueError, subprocess.SubprocessError):
        return ""
