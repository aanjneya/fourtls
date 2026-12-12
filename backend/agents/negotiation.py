"""Rehearse a supplier change using only the indexed customer evidence.

The pilot recognises the current price-letter, volume memo, ECN and renewal
formats. A price letter is an ask, never an update to a purchase order.
"""
from __future__ import annotations

import re
from collections import defaultdict
from datetime import date, datetime
from decimal import Decimal

from sqlmodel import select

from ..core import models as m
from ..core.atlas import snapshot
from ..core.store import session
from .ingest_docs import parse_ecn_pdf

_ID = r"CMP-[A-Z]{3}-\d{3}"
_DAY = r"\d{4}-\d{2}-\d{2}"


def _text(doc):
    return " ".join(doc.text.split())


def letter(doc):
    text = _text(doc)
    header = re.search(rf"Price adjustment notice.*?({_DAY})", text, re.I)
    change = re.search(rf"rise in (.+?) we will raise.*?by ([\d.]+) % with effect from ({_DAY})", text)
    reply = re.search(rf"Please confirm by ({_DAY})", text)
    if not (header and change and reply and doc.supplier_id):
        return None
    prices = {}
    pattern = rf"({_ID}) (?:(?!{_ID}).){{1,180}}? (\d+\.\d{{2}}) (\d+\.\d{{2}}) ([A-Z]{{3}})\b"
    for part, old, new, unit in re.findall(pattern, text):
        if part in prices:
            return None
        prices[part] = (Decimal(old), Decimal(new), unit)
    if not prices or len({p[2] for p in prices.values()}) != 1:
        return None
    try:
        issued, effective, respond = map(date.fromisoformat, (header[1], change[3], reply[1]))
        rate = float(change[2])
    except ValueError:
        return None
    if issued > respond or issued >= effective:
        return None
    return dict(supplier=doc.supplier_id, issued=str(issued), effective=str(effective),
                respond=str(respond), drivers=change[1], increase=rate, letter=doc.path,
                currency=next(iter(prices.values()))[2], prices=prices)


def allocation(doc):
    text = _text(doc)
    minimum = re.search(r"No source below (\d+)\s*%", text)
    entries = re.findall(rf"\(({_ID})\): about ([\d,]+) pieces in (\d{{4}})", text)
    if not minimum or not entries or len({r[2] for r in entries}) != 1 or int(minimum[1]) > 50:
        return None
    return dict(memo=doc.path, year=int(entries[0][2]), floor=int(minimum[1]),
                volumes={part: int(n.replace(",", "")) for part, n, _ in entries})


def _renewal(doc, parts, affected, vendors):
    """Only surface a deadline on another part of an affected assembly."""
    if doc.supplier_id not in vendors:
        return None
    text = _text(doc)
    clause = re.search(r"expires on (\d{1,2} \w+ \d{4})\. Renewal requires a signed amendment "
                       r"no later than (\d{1,2} \w+ \d{4})\. Absent renewal, deliveries after expiry "
                       r".*?list prices.*?\(NET (\d+), no capacity reservation\)", text)
    ids = sorted(set(re.findall(_ID, text)) & parts.keys() & affected)
    if not (ids and clause):
        return None
    try:
        end, deadline = [datetime.strptime(s, "%d %B %Y").date() for s in clause.groups()[:2]]
    except ValueError:
        return None
    return dict(supplier=doc.supplier_id, deadline=str(deadline), expires=str(end),
                current=vendors[doc.supplier_id]["terms"], fallback="NET" + clause[3],
                source=doc.path, parts=ids)


def _paths(part, suppliers):
    # The tracker and ERP can refer to the same container. Preserve disagreements.
    rows = defaultdict(list)
    for s in part["inbound"]:
        if s["supplier_id"] in suppliers and s["id"]:
            rows[s["id"], s["supplier_id"]].append(s)
    result = []
    for (shipment, supplier), observations in rows.items():
        origins = {s["origin"] for s in observations if s["origin"]}
        if all(s["status"] in ("delivered", "cancelled", "closed") for s in observations):
            continue
        result.append(dict(shipment=shipment, supplier=supplier,
                           origin=next(iter(origins)) if len(origins) == 1 else None,
                           sources=sorted({s["source"] for s in observations})))
    return result


def _money(n):
    return Decimal(str(n))


def _exact(order, confirmations):
    if len(confirmations) != 1:
        return None
    c = confirmations[0]
    if (c.quantity == order["quantity"] and str(c.delivery_date) == str(order["date"])
            and c.currency == order["currency"] and c.unit_price == order["unit_price"]):
        return c
    return None


def build(atlas, documents, confirmations):
    # Only the last observed contents of each path participate in the case.
    latest = {d.path: d for d in documents}
    docs = list(latest.values())
    vendors = {v["id"]: v for v in atlas["vendors"]}
    parts = {p["id"]: p for p in atlas["parts"]}
    proposals = [v for d in docs if (v := letter(d))]
    rounds = [v for d in docs if (v := allocation(d))]
    if not proposals or not rounds:
        return None
    ask = max(proposals, key=lambda a: a["issued"])
    plan = max(rounds, key=lambda a: a["year"])
    prices, volumes = ask.pop("prices"), plan.pop("volumes")
    primary = ask["supplier"]
    if (primary not in vendors or not prices.keys() <= parts.keys()
            or any(not any(s["id"] == primary for s in parts[k]["suppliers"]) for k in prices)):
        return None
    by_part = defaultdict(list)
    for product in atlas["products"]:
        for row in product["bom"]:
            by_part[row["part"]].append(product["id"])
    options, components = [], []
    for key, (old, new, _) in prices.items():
        alternatives = []
        for source in parts[key]["suppliers"]:
            sid = source["id"]
            if sid == primary:
                continue
            status = vendors.get(sid, {}).get("qualification") or "unknown"
            alternatives.append(dict(id=sid, status=status))
            if (status == "qualified" and volumes.get(key) and source["share"] is not None
                    and len(parts[key]["suppliers"]) == 2):
                options.append((volumes[key], key, sid, round(100 * source["share"])))
        components.append(dict(id=key, name=parts[key]["name"], current=float(old), requested=float(new),
                               products=by_part[key], alternatives=alternatives))
    if not options:
        return None
    volume, focus, other, share = max(options)
    affected = sorted(set(by_part[focus]))
    companion_parts = {k for k in parts if set(by_part[k]).intersection(affected)}
    renewals = [r for d in docs if (r := _renewal(d, parts, companion_parts, vendors))
                and r["expires"] >= ask["issued"]]
    change = None
    for doc in docs:
        for row in parse_ecn_pdf(doc.text):
            if (row["child_id"] == focus and row["effective_from"]
                    and (not change or row["effective_from"] > change["from"])):
                change = {"from": row["effective_from"], "revision": row["rev_new"],
                          "previous": row["rev_old"], "useUp": row["use_up_old_rev"], "source": doc.path}
    index = defaultdict(list)
    for c in confirmations:
        if c.po_line is not None:
            index[c.supplier_id, c.po_number, c.po_line, c.material_id].append(c)
    exposure, prior = [], []
    for key, (_, new, unit) in prices.items():
        for o in parts[key]["orders"]:
            if (o["status"] not in {"open", "awaiting_approval"} or not o["date"]
                    or not o["quantity"] or o["line"] is None or o["unit_price"] is None):
                continue
            matched = _exact(o, index[o["supplier_id"], o["number"], o["line"], key])
            if (o["supplier_id"] == other and key == focus and matched and o["order_date"]
                    and o["date"].year == plan["year"]):
                prior.append(dict(order=o["number"], source=matched.source, quantity=o["quantity"],
                                  placed=str(o["order_date"]), due=str(o["date"]), revision=matched.revision))
            if o["supplier_id"] != primary or str(o["date"]) < ask["effective"] or o["currency"] != unit:
                continue
            posted = sum(r["quantity"] or 0 for r in o["receipts"])
            qty = o["quantity"] - posted
            if qty <= 0:
                continue
            delta = (_money(qty) * (new - _money(o["unit_price"])) * 100).quantize(Decimal(1))
            exposure.append(dict(order=o["number"], line=o["line"], part=key, quantity=qty,
                                 difference=int(delta), date=str(o["date"]), status=o["status"],
                                 source=o["source"], confirmation=matched.source if matched else None))
    agreement = next((v for v in atlas["sources"] if f"/{primary}_" in v.path and "/contracts/" in v.path), None)
    # OCR is a review lead only. Never infer a term if the scan is unavailable.
    notice = re.search(r"new prices with\s+(\d+) days", agreement.excerpt, re.I) if agreement else None
    return dict(**ask, **plan, components=components, products=affected, volume=volume, focus=focus,
                alternate=other, originalShare=share, exposure=exposure, prior=prior, change=change,
                routes=_paths(parts[focus], {primary, other}), agreement=agreement.path if agreement else None,
                noticeDays=int(notice[1]) if notice else None,
                renewal=min(renewals, key=lambda x: x["deadline"], default=None))


def prepare():
    atlas = snapshot()
    with session() as db:
        documents = db.exec(select(m.Document).where(m.Document.text != "").order_by(m.Document.id)).all()
        confirmations = db.exec(select(m.OrderConfirmation)).all()
        return build(atlas, documents, confirmations)
