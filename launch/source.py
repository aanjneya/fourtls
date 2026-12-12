"""Render only the Acme notice for the in-film document inspection."""
import hashlib
import json
from pathlib import Path
import sys
import pypdfium2 as pdfium

root = Path(__file__).resolve().parents[1]
proof = json.loads((root / "frontend/src/launch/proof.json").read_text())
notice, = (root / "challenge/acme-data").rglob(proof['letter']['file'])
if hashlib.sha256(notice.read_bytes()).hexdigest() != proof['letter']['sha256']:
    raise SystemExit("The notice has changed. Check the content and the crop before rendering.")
with pdfium.PdfDocument(notice) as doc:
    page = doc[0]
    page.render(scale=3).to_pil().save(Path(sys.argv[1]) / 'notice.png')
