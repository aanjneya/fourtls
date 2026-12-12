"""Reconcile supplier notices with the buyer's current sources. Never revise an ERP record."""
from collections import defaultdict
from datetime import date
from hashlib import sha256
import re

from sqlmodel import select

from ..core import models as m
from ..core.store import latest_by


def _supplier(doc):
    folder = re.search(r"(?:^|/)suppliers/(SUP-\d+)(?:_|/)", doc.path, re.I)
    supplier = doc.supplier_id or (folder[1].upper() if folder else "")
    if not supplier or (folder and supplier != folder[1].upper()):
        return ""
    return supplier


def _number(value):
    raw = str(value).strip()
    if re.fullmatch(r"[0-9]{1,11}", raw) and int(raw) > 0:
        return int(raw)


def _date(value):
    try:
        return date.fromisoformat(str(value))
    except ValueError:
        return None


def _base(doc, part, supplier, kind):
    fingerprint = sha256(doc.path.encode()).hexdigest()[:12]
    return dict(id=f"{part}/{supplier}/{kind}/{fingerprint}", kind=kind, source=doc.path,
                part_id=part, supplier_id=supplier, evidence=[doc.path], blockers=[],
                status="review", buyer_approval_required=True)


def _schedule(doc, row, orders, confirmations):
    po = str(row.get("customer_po") or "").strip()
    item, qty = _number(row.get("item")), _number(row.get("qty"))
    part, supplier = str(row.get("part_no") or "").strip(), _supplier(doc)
    old, new = _date(row.get("confirmed_old")), _date(row.get("confirmed_new"))
    result = _base(doc, part, supplier, "revised_schedule")
    result.update(id=f"{result['id']}/{po}/{item}", po_number=po, supplier_item=item, po_line=None,
                  match="unresolved", quantity=qty, confirmed_old=str(old) if old else None,
                  confirmed_new=str(new) if new else None, delta_days=(new - old).days if old and new else None,
                  sap_promised=None, oa_delivery=None, confirmation_id=None, remark=str(row.get("remark") or ""),
                  action="Reconcile the supplier item with the SAP line and written confirmation before planning.")
    blockers, evidence = result["blockers"], result["evidence"]
    if not all((po, item, part, supplier, qty, old, new)):
        blockers.append("Missing or conflicting supplier, PO, item, material, quantity or schedule dates.")
        return result

    # An external item 10 may mean SAP line 10 or line 1. Never choose on position alone.
    lines = [item] + ([item // 10] if item % 10 == 0 else [])
    candidates = [orders[po, line] for line in lines if (po, line) in orders]
    evidence.extend(order.source for order in candidates if order.source)
    matching = [o for o in candidates if (o.supplier_id, o.material_id, o.quantity) == (supplier, part, qty)
                and o.promised_date in (old, new)]
    if len(matching) != 1:
        blockers.append("Multiple SAP lines fit the supplier item." if matching else
                        "No SAP line matches the supplier, part, quantity and old or revised promise.")
        return result
    order, = matching
    if order.status.lower() in {"void", "cancelled", "canceled", "deleted", "closed", "delivered"} or order.actual_delivery_date:
        blockers.append("Check the PO status. This line is no longer an open delivery.")
        return result
    acknowledgments = confirmations.get((po, order.po_line), [])
    evidence.extend(oa.source for oa in acknowledgments if oa.source)
    if len(acknowledgments) != 1:
        blockers.append("A unique written order confirmation is required for this SAP line.")
        return result
    oa, = acknowledgments
    if ((oa.supplier_id, oa.material_id, oa.quantity) != (supplier, part, qty)
            or oa.delivery_date not in (old, new)):
        blockers.append("Order confirmation disagrees with supplier, material, quantity or schedule dates.")
        return result
    result.update(po_line=order.po_line, match="exact" if item == order.po_line else "scaled",
                  sap_promised=str(order.promised_date), oa_delivery=str(oa.delivery_date),
                  confirmation_id=oa.confirmation_id or None)
    if order.promised_date == new and oa.delivery_date == new:
        result.update(status="aligned", action="SAP and the written confirmation already reflect the revised date.")
        return result
    line = f"PO {po}/{order.po_line}"
    if order.promised_date != new:
        blockers.append("SAP still shows the earlier promise.")
    if oa.delivery_date != new:
        blockers.append("The written confirmation still shows the earlier promise.")
    if order.promised_date == new:
        result.update(status="confirmation_pending",
                      action=f"Request a corrected confirmation for {line} covering {qty:,} units on {new}. "
                             "SAP already reflects this date. Check production coverage.")
    else:
        result.update(status="sap_pending",
                      action=f"Reconcile {line} with the buyer before changing SAP from {old} to {new}. "
                             "Verify written acceptance and production coverage.")
    return result


# Require both the dated rule and protection of confirmed orders. Upstream material
# names and a magnet supplier's own delay are not Acme component identifiers.
_LEAD = re.compile(
    r"\bFor (?:new )?(?:purchase )?orders placed from (\d{4}-\d{2}-\d{2})[ ,]+"
    r"(?:our |the )?lead time for ([A-Z0-9_-]+) is (?:therefore )?(\d{1,4}) days instead of (\d{1,4})\b", re.I)
_PROTECTED = re.compile(r"\b(?:purchase )?orders already confirmed keep their confirmed dates\b|"
                        r"\b(?:already )?confirmed orders (?:remain unchanged|are not affected)\b", re.I)


def _notice(doc, links, aliases):
    supplier = _supplier(doc)
    text = " ".join(doc.text.split())
    rules = set(_LEAD.findall(text))
    valid = len(rules) == 1
    effective, ref, new, old = next(iter(rules)) if valid else ("", "", "", "")
    effective, new, old = _date(effective), _number(new), _number(old)
    ref = ref.upper()
    known = aliases.get(ref, {})
    candidates = {key: link for key, link in links.items() if key[0] == supplier and ref
                  and (key[1] in known or key[1].upper() == ref or link.supplier_ref.upper() == ref)}
    link = next(iter(candidates.values())) if len(candidates) == 1 else None
    part = link.component_id if link else ""
    result = _base(doc, part, supplier, "lead_time_notice")
    result.update(supplier_ref=ref, effective_from=str(effective) if effective else None, new_days=new,
                  old_days=old, delta_days=new - old if new and old else None,
                  master_days=link.lead_time_days if link else None, scope="unverified",
                  action="Review the notice, material mapping and effective order date before using the lead time.")
    blockers = result["blockers"]
    if not supplier or not link:
        blockers.append("No unique trusted part mapping for the notice supplier.")
    else:
        result["evidence"].extend([link.source, *known.get(part, [])])
    if not all((effective, new, old)) or not _PROTECTED.search(text):
        blockers.append("Require an unambiguous effective date, old and new lead times and confirmed-order exception.")
    if valid:
        table = re.findall(rf"\b{re.escape(ref)}\b.{{0,100}}?\b(\d+) (?:天 / )?days (\d+) (?:天 / )?days "
                           r"(\d{4}-\d{2}-\d{2})", text, re.I)
        if any((_number(a), _number(b), _date(d)) != (old, new, effective) for a, b, d in table):
            blockers.append("The table and written lead-time rule disagree.")
    if not blockers:
        result.update(scope="new_orders_only", status="planning_change",
                      action=f"Plan {new} days instead of {old} for new {part} orders with {supplier} "
                             f"placed from {effective}. Keep dates for previously confirmed orders.")
    return result


def reports(db):
    """Emit the latest version per source. Skip files removed from the live manifest."""
    docs = latest_by(db.exec(select(m.Document).where(
        m.Document.path.ilike("%revised_schedule%") | m.Document.path.ilike("%lead_time_notice%"))), "path")
    removed = set(db.exec(select(m.PortalFile.path).where(m.PortalFile.removed)))
    schedules, notices = [], []
    for doc in sorted(docs, key=lambda d: d.path):
        if doc.path in removed:
            continue
        name = doc.path.rsplit("/", 1)[-1].lower()
        if doc.kind == "table" and name.startswith("revised_schedule") and name.endswith(".csv"):
            rows = doc.extracted.get("rows")
            if isinstance(rows, list):
                schedules.extend((doc, row) for row in rows if isinstance(row, dict))
        elif doc.kind == "notice" and name.startswith("lead_time_notice") and name.endswith(".pdf"):
            notices.append(doc)
    output = []
    if schedules:
        numbers = {str(r.get("customer_po") or "").strip() for _, r in schedules}
        orders = {(o.po_number, o.po_line): o for o in latest_by(db.exec(select(m.PurchaseOrder).where(
            m.PurchaseOrder.po_number.in_(numbers))), "po_number", "po_line") if o.source not in removed}
        confirmations = defaultdict(list)
        for oa in latest_by(db.exec(select(m.OrderConfirmation).where(m.OrderConfirmation.po_number.in_(numbers))),
                            "po_number", "po_line", "confirmation_id"):
            if oa.source not in removed:
                confirmations[oa.po_number, oa.po_line].append(oa)
        by_item = {}
        for doc, row in schedules:
            result = _schedule(doc, row, orders, confirmations)
            prior = by_item.setdefault(result["id"], result)
            if any(prior[k] != result[k] for k in ("confirmed_old", "confirmed_new", "quantity")):
                prior.update(status="review", match="unresolved", po_line=None, quantity=None,
                             confirmed_old=None, confirmed_new=None, delta_days=None,
                             sap_promised=None, oa_delivery=None, confirmation_id=None,
                             blockers=["Conflicting rows for the same supplier schedule item."],
                             action="Obtain a single corrected supplier schedule for this PO item.")
        output.extend(by_item.values())
    if notices:
        links = {(row.supplier_id, row.component_id): row for row in latest_by(db.exec(select(m.SupplierPartMap)),
                 "supplier_id", "component_id") if row.source not in removed}
        aliases = defaultdict(lambda: defaultdict(list))
        for alias in db.exec(select(m.Alias).where(m.Alias.kind == "part")):
            if (alias.confirmed or alias.confidence == 1) and alias.source not in removed:
                aliases[alias.alias.upper()][alias.canonical_id].append(alias.source)
        output.extend(_notice(doc, links, aliases) for doc in notices)
    for result in output:
        result["evidence"] = list(dict.fromkeys(source for source in result["evidence"] if source))
    return output


def opportunities(db):
    for update in reports(db):
        if update["status"] != "aligned":
            yield dict(update, reason=update["kind"])
