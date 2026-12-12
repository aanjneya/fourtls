"""Reconcile supplier offer and commitment sheets. Never annualize partial capacity evidence."""
from collections import defaultdict
from decimal import Decimal
import re

from sqlmodel import select

from ..core import models as m, policy
from ..core.store import latest_by


def _norm(text):
    return " ".join(str(text).casefold().split())


def _column(header):
    """Keep the product's model and revision suffixes. Strip only an explicit unit annotation."""
    match = re.fullmatch(r"(.+?)\s*\((k(?: units)?|units)\)", _norm(header))
    if match:
        return match[1], 1000 if match[2].startswith("k") else 1
    return _norm(header), None


def _count(value, scale):
    text = str(value).strip()
    if not scale or not re.fullmatch(r"\d{1,12}(?:\.\d{1,6})?", text):
        return None
    units = Decimal(text) * scale
    return int(units) if units == int(units) and units <= 10**12 else None


def _rows(doc, product, customer):
    """A missing or ambiguous header cannot establish a capacity figure."""
    columns = defaultdict(list)
    for header in doc.extracted.get("headers", []):
        key, scale = _column(header)
        columns[key].append((header, scale))
    if "month" not in columns:
        return
    offered = product in columns and "status" in columns
    if not offered and "nameplate" not in columns:
        return
    names = {customer, re.sub(r"(?: (?:corporation|gmbh|inc\.?|ltd\.?|ag|llc))+$", "", customer)}
    for row in doc.extracted.get("rows", []):
        if not isinstance(row, dict):
            continue

        def read(key, number=False):
            if len(columns[key]) == 1:
                header, scale = columns[key][0]
                value = row.get(header)
                if number:
                    return _count(value, scale)
                return str(value).strip() if value is not None else None

        month = read("month")
        if not month or not re.fullmatch(r"20\d\d-(?:0[1-9]|1[0-2])", month):
            continue
        if offered:
            data = dict(line=read("line"), lead_days=_count(read("lead time (days)"), 1),
                        available_units=read(product, True) if _norm(read("status")) == "available" else None)
            yield month, "offer", data
        else:
            free = [f"free for {n}" for n in names if n and f"free for {n}" in columns]
            yield month, "commitments", dict(
                nameplate_units=read("nameplate", True),
                committed_units=read("committed to other customers", True),
                free_units=read(free[0], True) if len(free) == 1 else None,
                comment=read("comment") or None)


def _reconcile(month, sheets):
    row = dict(month=month, available_units=None, line=None, lead_days=None, nameplate_units=None,
               committed_units=None, free_units=None, comment=None)
    blockers, evidence = [], []
    for kind in ("offer", "commitments"):
        entries = sheets[kind]
        evidence.extend(doc for doc, data in entries)
        if len(entries) != 1:
            blockers.append(f"{month} requires one {kind} row. Found {len(entries)}.")
        else:
            row.update(entries[0][1])
    offered, free = row["available_units"], row["free_units"]
    total, committed = row["nameplate_units"], row["committed_units"]
    ceiling, conflict = None, False
    if None in (offered, free, total, committed):
        blockers.append(f"{month} lacks an unambiguous available, nameplate, committed or customer-free quantity.")
    elif committed + free != total:
        conflict = True
        blockers.append(f"{month} committed plus free units do not reconcile to nameplate.")
    else:
        ceiling = min(offered, free)
        if offered > free:
            conflict = True
            blockers.append(f"{month} lists {offered:,} available but only {free:,} free after "
                            f"{committed:,} committed elsewhere. Confirm the {offered - free:,}-unit difference.")
    return dict(**row, conflict=conflict, planning_ceiling_units=ceiling, blockers=blockers,
                evidence=sorted(set(evidence)))


def _report(workbook, supplier, part, year, periods):
    months = [_reconcile(month, data) for month, data in sorted(periods.items())]
    missing = [f"{year}-{i:02}" for i in range(1, 13) if f"{year}-{i:02}" not in periods]
    blockers = [b for month in months for b in month["blockers"]]
    if missing:
        blockers.append("Obtain a written schedule for missing months " + ", ".join(missing) + ".")

    def observed(field):
        values = [row[field] for row in months]
        return sum(values) if None not in values else None

    available, free = observed("available_units"), observed("free_units")
    conflict = any(month["conflict"] for month in months)
    status = "conflict" if conflict else "incomplete" if blockers else "indicative"
    action = f"Confirm {supplier}'s monthly capacity for {part} in {year}. "
    if available is not None and free is not None:
        action += (f"The {len(months)} reported months list {available:,} available and {free:,} free. "
                   "Reconcile commitments and obtain written approval for any excess. ")
    if any("vp sales approval" in _norm(m["comment"]) for m in months):
        action += "Check the supplier's VP Sales approval requirement before increasing the request. "
    action += "Obtain signed monthly commitments before award."
    return dict(part_id=part, supplier_id=supplier, award_year=year, workbook=workbook, months=months,
                missing_months=missing, status=status, observed_available_units=available,
                observed_free_units=free, annual_capacity_units=None, blockers=blockers, action=action,
                evidence=sorted({path for m in months for path in m["evidence"]}))


def reports(db):
    books = defaultdict(list)
    tables = select(m.Document).where(m.Document.path.contains(".xlsx#"))
    for doc in latest_by(db.exec(tables), "path"):
        if doc.kind == "table":
            books[doc.path.split("#", 1)[0]].append(doc)
    if not books:
        return []
    customer = _norm(policy.setup().customer)
    links = defaultdict(set)
    for link in latest_by(db.exec(select(m.SupplierPartMap)), "supplier_id", "component_id"):
        if "not ordered" not in link.note.lower():
            links[link.supplier_id].add(link.component_id)
    materials = latest_by(db.exec(select(m.Material)), "component_id")
    retired = set(db.exec(select(m.PortalFile.path).where(
        m.PortalFile.removed.is_(True), m.PortalFile.path.in_(books.keys()))))
    results = []
    for path, sheets in sorted(books.items()):
        if path in retired:
            continue
        # Unmapped workbook tabs may lack supplier_id. Resolve the supplier folder only against known mappings.
        ids = {doc.supplier_id for doc in sheets if doc.supplier_id}
        ids.update(sid for sid in links if sid and any(p.startswith(sid + "_") for p in path.split("/")[:-1]))
        if len(ids) != 1:
            continue
        sid, = ids
        headers = {_column(h)[0] for doc in sheets for h in doc.extracted.get("headers", [])}
        matches = [mat for mat in materials if mat.component_id in links[sid]
                   and mat.description and _norm(mat.description) in headers]
        # A workbook-wide free balance must never be applied independently to multiple boards.
        if len(matches) != 1:
            continue
        material, = matches
        years = defaultdict(lambda: defaultdict(lambda: defaultdict(list)))
        for doc in sheets:
            for month, kind, data in _rows(doc, _norm(material.description), customer):
                years[int(month[:4])][month][kind].append((doc.path, data))
        for year, periods in sorted(years.items()):
            if any(rows["offer"] for rows in periods.values()):
                results.append(_report(path, sid, material.component_id, year, periods))
    return results


def allocation_blockers(report, annual_units):
    """A uniform monthly stress test identifies shortfalls. It cannot certify a delivery schedule."""
    if not annual_units:
        return []
    blockers = list(report["blockers"])
    monthly = (annual_units + 11) // 12
    for month in report["months"]:
        ceiling = month["planning_ceiling_units"]
        if ceiling is not None and monthly > ceiling:
            blockers.append(f"{month['month']} would need {monthly:,} units under an even monthly split, "
                            f"{monthly - ceiling:,} above the {ceiling:,}-unit planning ceiling. "
                            "Confirm a feasible schedule or reallocate volume.")
    return blockers


def opportunities(db):
    for report in reports(db):
        part, supplier = report["part_id"], report["supplier_id"]
        yield dict(id=f"{part}/{supplier}/capacity/{report['award_year']}/{report['workbook']}",
                   part_id=part, supplier_id=supplier, reason="capacity", owner="Procurement and Planning",
                   action=report["action"], blockers=report["blockers"], evidence=report["evidence"])
