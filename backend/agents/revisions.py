"""Cross-check explicitly stated quotation revisions against published engineering changes."""
import re
from collections import defaultdict
from datetime import date

from sqlmodel import select

from ..core import models as m
from ..core.store import latest_by

REV = re.compile(r"\brev(?:ision)?\b\.?\s*([A-Z0-9]+)\b", re.I)
QUOTE = re.compile(r"\b([\w-]+)\s+(?:is\s+)?quoted\s+to\s+drawing\s+rev(?:ision)?\.?\s*([A-Z0-9]+)\b", re.I)


def matches(specification, revision):
    return {s.upper() for s in REV.findall(specification)} == {revision.upper()}


def revisions(db):
    result = defaultdict(list)
    for row in latest_by(db.exec(select(m.EngineeringChange)), "change_id", "child_id"):
        if row.effective_from and row.rev_new:
            result[row.child_id].append(row)
    return result


def required(rows, as_of):
    return max((r for r in rows if r.effective_from <= as_of),
               key=lambda r: r.effective_from, default=None)


def quote_checks(db, documents, links, changes):
    aliases = defaultdict(set)
    for row in db.exec(select(m.Alias).where(m.Alias.kind == "part")):
        if row.confirmed or row.confidence == 1:
            aliases[row.alias.upper()].add(row.canonical_id)
    warnings = defaultdict(list)
    for doc in documents:
        if not doc.supplier_id or doc.kind == "reply":
            continue
        text = " ".join(doc.text.split())
        year = re.search(r"\bQuotation\s+(20\d\d)\b", text, re.I)
        if not year:
            continue
        for code, revision in QUOTE.findall(text):
            ids = aliases[code.upper()] | ({code} if code in links else set())
            if len(ids) != 1:
                continue
            part, = ids
            if doc.supplier_id not in links.get(part, {}):
                continue
            change = required(changes[part], date(int(year[1]), 1, 1))
            if change and change.rev_new.upper() != revision.upper():
                warnings[part].append((doc.supplier_id, doc.path, change.source,
                    f"{doc.supplier_id} quotes {code} at rev. {revision}. {change.change_id} requires "
                    f"rev. {change.rev_new} from {change.effective_from} for new orders. "
                    "Obtain revised written terms before relying on this price."))
    return warnings
