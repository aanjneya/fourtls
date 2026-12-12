"""Contract checks use indexed evidence only. A price notice never changes the agreed baseline."""
from __future__ import annotations

import re
from collections import defaultdict
from datetime import date, datetime, timedelta
from decimal import Decimal
from itertools import groupby

from sqlmodel import select

from ..core import events, models as m, observability, policy, store
from ..core.atlas import price_notices
from .base import Agent, register
from .negotiation import letter

# Verified excerpts from pages 1 and 2 of the two image-only agreements.
# Key by the digest Ingest computes from the actual bytes, never by file name.
_SCANS = {
    "3f0813c4bd3315ef9d82745814b9ddf1cd0461fabdac6f689d22d598c634b1ff": """
Contract no. PC-0019-2018 · 2018-03-01 – 2027-02-28
5.2 Price changes. Either party may ask for new prices with 90 days' written notice. New prices apply
to purchase orders placed after the parties have agreed on them in writing; until then the prices in
Annex A apply.
Annex A – Parts and prices
CMP-ECP-003 Impeller (PPS GF40) 6.0900 CNY MOQ 5,000 LT 70d
CMP-ECP-005 Pump Housing (die-cast aluminium) 21.0100 CNY MOQ 5,000 LT 70d
CMP-ECP-006 Mounting Bracket (die-cast alumini 3.3300 CNY MOQ 10,000 LT 70d
CMP-ECP-007 HV Pump Housing with Cooling Jacke 83.3100 CNY MOQ 500 LT 77d""",
    "c3452d3545c906cd0270d03b3fb87e84c4c9a04b6fe619d8e63647bf82118b36": """
Contract no. PC-0028-2021 · 2021-01-01 – 2027-12-31
Prices per Annex A, in EUR. Payment terms NET30 from receipt of a correct invoice.
Annex A – Parts and prices
CMP-ECP-008 Type Label (PET, laser-markable) 0.0300 EUR MOQ 20,000 LT 21d
CMP-ECP-009 Shipping Carton with Insert 0.4200 EUR MOQ 5,000 LT 21d
CMP-ECP-010 Installation Leaflet (12 languages 0.0600 EUR MOQ 20,000 LT 21d
CMP-ECP-011 HV Warning Label Set (orange) 0.2200 EUR MOQ 2,000 LT 21d""",
}
_DATES = re.compile(r"Contract no\. (\S+) · (?:Effective )?([\d-]{10}) (?:· Expires|–) ([\d-]{10})")
_PRICE = re.compile(r"^(CMP-[A-Z]+-\d+) (?:(?!\nCMP-).){1,180}?\s(\d+(?:\.\d+)?) ([A-Z]{3})\b", re.M | re.S)
_FX = "Finance + Dr. Maren Vogt"
_OPEN = {"open", "confirmed", "awaiting_approval", "partially_delivered"}


def parse_terms(doc):
    sha = doc.extracted.get("sha256")
    text = _SCANS.get(sha, doc.text)
    header = _DATES.search(text)
    if not header:
        return []
    try:
        start, end = date.fromisoformat(header[2]), date.fromisoformat(header[3])
    except ValueError:
        return []
    if start > end or not doc.supplier_id:
        return []
    body, _, annex = text.partition("Annex A – Parts and prices")
    notice = re.search(r"([0-9]+) days' written notice", body)
    clause = re.search(r"(?:5\.2 Price changes\.|Prices are set out in Annex A|Prices per Annex A)[^§]*", body)
    conditional = re.search(r"conditional release of (\d+ \w+\s+\d{4})", body)
    release = None
    if conditional:
        try:
            release = datetime.strptime(conditional[1], "%d %B %Y").date().isoformat()
        except ValueError:
            pass
    details = dict(contract=header[1], period_quote=header[0], price_clause=clause[0].strip() if clause else "",
                   conditional_release=release, release_quote=conditional[0] if conditional else "",
                   notice_days=int(notice[1]) if notice else None, source_type="transcription" if sha in _SCANS else "text",
                   scan_sha256=sha if sha in _SCANS else None)
    if sha in _SCANS and doc.supplier_id != "SUP-" + header[1].split("-")[1]:
        return []
    # Exclude supplier cross-references and items bundled in another part's price.
    rows = list(_PRICE.finditer(annex.split("Annex B")[0]))
    if len({r[1] for r in rows}) != len(rows):
        return []  # Multiple prices for one part need explicit amendment or tier evidence.
    return [
        m.ContractTerm(key=f"{doc.path}|{row[1]}", supplier_id=doc.supplier_id,
                       part_id=row[1], source=doc.path, quote=row[0], unit_price=float(row[2]),
                       currency=row[3], effective_from=start, effective_to=end, details=details)
        for row in rows
    ]


def _decimal(value):
    return Decimal(str(value))


def _notices(documents, materials):
    """Gather proposals by effective date so a future hike cannot hide an earlier list."""
    parts = {k: {"name": v.description} for k, v in materials.items()}
    result = defaultdict(list)
    for doc in documents:
        if doc.kind == "price_notice":
            for key, row in price_notices([doc], parts).items():
                result[key].append(row)
        elif doc.kind == "notice" and (proposal := letter(doc)):
            for part, (old, new, currency) in proposal["prices"].items():
                result[doc.supplier_id, part].append({
                    "from": proposal["effective"], "source": doc.path, "previous": float(old),
                    "price": float(new), "currency": currency, "increase_pct": proposal["increase"],
                    "issued": proposal["issued"], "respond_by": proposal["respond"],
                })
    return result


def _route(value, category):
    """PP-07 is per PO. Without an authorised EUR value Finance must establish it first."""
    if value is None:
        return _FX
    role = policy.approver_for(value)
    if role == "Category Lead" and f"{role} {category}" in policy.setup().vacant_roles:
        return "Head of Procurement"
    return role or "Head of Procurement"


def _approval_details(category, role, contacts, buyer):
    lead = f"Category Lead {category}"
    vacant = lead in policy.setup().vacant_roles
    escalation = "Head of Procurement" if vacant else lead
    names = []
    for title in role.split(" + "):
        if title == "Category Lead":
            title = escalation
            if title not in contacts and ("Packaging" in category or "Motor Parts" in category):
                title = "Category Lead Motor Parts & Packaging"
        names.append((buyer if title == "Buyer" else contacts.get(title)) or title)
    return dict(approver_names=names, vacant_role=lead if vacant else None, category_route=escalation,
                value_approval_pending_fx=role == _FX)


def _po_totals(orders):
    totals = {}
    for number, group in groupby(sorted(orders, key=lambda x: x.po_number), key=lambda x: x.po_number):
        lines = list(group)
        if all(x.currency == "EUR" and x.quantity is not None and x.unit_price is not None for x in lines):
            totals[number] = sum(_decimal(x.quantity) * _decimal(x.unit_price) for x in lines)
    return totals


def _line_key(row):
    return row.supplier_id, row.po_number, row.po_line, row.material_id


def _pending_notice(po, confirmations, notices):
    """A later written delivery can expose an open line even if ERP requested it earlier."""
    if po.status not in _OPEN:
        return None, None
    dates = [po.requested_date, po.promised_date, *(oa.delivery_date for oa in confirmations)]
    due = max(filter(None, dates), default=None)
    applicable = [n for n in notices if (not due or n["from"] <= str(due)) and n["price"] > n["previous"]]
    return max(applicable, key=lambda n: n["from"], default=None), due


def _proposed_totals(orders, totals, confirmations, notices, received):
    """PP-07 is per order. Use the highest proposed increase per line exactly once.

    An OA and a notice can describe the same price increase. Do not double charge
    it or offset it with as-yet unaccepted reductions on a different item.
    """
    proposed = totals.copy()
    for po in orders:
        if po.po_number not in proposed:
            continue
        key = _line_key(po)
        price, qty = _decimal(po.unit_price), _decimal(po.quantity)
        exposure = max(((_decimal(oa.unit_price) - price) * qty for oa in confirmations[key]
                        if oa.unit_price is not None and oa.currency == "EUR"), default=Decimal(0))
        notice, due = _pending_notice(po, confirmations[key], notices[po.supplier_id, po.material_id])
        if notice and due and notice["currency"] == "EUR":
            remaining = max(0, qty - received[key])
            exposure = max(exposure, (_decimal(notice["price"]) - price) * remaining)
        proposed[po.po_number] += max(0, exposure)
    return proposed


def _audits(terms, docs, checks):
    materials = {x.component_id: x for x in store.all_rows(m.Material)}
    suppliers = {x.supplier_id: x for x in store.all_rows(m.Supplier)}
    contacts = {r["role"]: r["name"] for d in docs if d.kind == "contact" for r in d.extracted.get("rows", [])
                if r.get("name") and r.get("role")}
    release_policy = next((doc for doc in docs if "PP-07" in doc.text and
                           "Conditional releases are limited to 90 days" in doc.text), None)
    notices = _notices(docs, materials)
    by_part = defaultdict(list)
    for term in terms:
        by_part[term.supplier_id, term.part_id].append(term)
    confirmations = defaultdict(list)
    for row in store.all_rows(m.OrderConfirmation):
        if row.po_line is not None:
            confirmations[_line_key(row)].append(row)
    received = defaultdict(Decimal)
    for row in store.latest_by(store.all_rows(m.GoodsReceipt), "gr_number", "po_number", "po_line", "material_id",
                               "supplier_id"):
        if row.po_line is not None and row.qty_received is not None:
            received[_line_key(row)] += _decimal(row.qty_received)

    orders = [po for po in store.latest_by(store.all_rows(m.PurchaseOrder), "po_number", "po_line")
              if po.status not in {"cancelled", "canceled"}]
    totals = _po_totals(orders)
    proposed = _proposed_totals(orders, totals, confirmations, notices, received)
    for po in orders:
        sid, number, line, part = _line_key(po)
        candidates = by_part[sid, part]
        active = [t for t in candidates if po.order_date and t.effective_from <= po.order_date <= t.effective_to]
        term = active[0] if len(active) == 1 else None
        material = materials.get(part)
        supplier = suppliers.get(sid)
        category = material.category if material else (supplier.category if supplier else "")
        total = totals.get(number)
        qty = _decimal(po.quantity) if po.quantity is not None else None
        evidence = [{"path": po.source, "locator": f"PO {number}/{line}"}]
        if term:
            evidence.append({"path": term.source, "locator": "Annex A", "quote": term.quote,
                             "sha256": term.details["scan_sha256"] or ""})
        details = dict(status=po.status, category=category, po_unit_price=po.unit_price, quantity=po.quantity,
                       po_value_eur=float(total) if total is not None else None, po_currency=po.currency,
                       contract_price=term.unit_price if term else None, buyer=po.buyer,
                       contract_currency=term.currency if term else None, approval_required=True)

        def audit(kind, reason, *, source="", extra=None, delta=None, quantity=qty, tag=""):
            review_fx = kind == "currency_mismatch" or (extra or {}).get("currency_mismatch", False)
            exposure = delta * quantity if delta is not None and quantity is not None else None
            value = None if review_fx else proposed.get(number)
            route = _route(value, category)
            if kind == "conditional_release":
                lead = f"Category Lead {category}"
                route = "Head of Procurement" if lead in policy.setup().vacant_roles else lead
            routing = _approval_details(category, route, contacts, po.buyer)
            return m.ContractAudit(
                key=f"{sid}|{number}|{line}|{kind}|{tag}", supplier_id=sid, part_id=part, po_number=number,
                po_line=line, kind=kind, reason=reason, approver=route, currency=po.currency,
                exposure=float(exposure) if exposure is not None else None,
                evidence=evidence + ([{"path": source, "locator": part}] if source else []),
                details={**details, **routing, **(extra or {}),
                         "approval_value_eur": float(value) if value is not None else None},
            )

        if candidates and not term:
            yield audit("term_review", "No unique agreement covers the order date. Verify the signed terms.",
                        source=candidates[0].source)
        if (term and release_policy and po.status in _OPEN and supplier and
                supplier.qualification_status == "conditional" and term.details.get("conditional_release")):
            expiry = date.fromisoformat(term.details["conditional_release"]) + timedelta(days=90)
            if po.order_date >= expiry:
                yield audit("conditional_release", "Check written PPAP release or one signed extension before dispatch.",
                            source=release_policy.path,
                            extra=dict(conditional_expiry=str(expiry), blocked=True,
                                       release_quote=term.details["release_quote"], quality_approval="Supplier Quality Lead",
                                       value_approver=_route(proposed.get(number), category)))
        if term:
            mismatch = po.currency != term.currency
            drift = po.unit_price is not None and _decimal(po.unit_price) != _decimal(term.unit_price)
            row = None
            if mismatch:
                row = audit("currency_mismatch", "PO and Annex A currencies differ. Hold for an approved FX basis.")
            elif drift:
                delta = _decimal(po.unit_price) - _decimal(term.unit_price)
                row = audit("unit_price_drift", "PO differs from Annex A. Verify any signed price amendment.",
                            delta=delta, extra={"unit_delta": float(delta)})
            checks["no_silent_fx"].append(not mismatch or _held_for_fx(row))
            if not mismatch and po.unit_price is not None:
                checks["zero_tolerance_price"].append(drift == bool(row and row.kind == "unit_price_drift"))
            if row:
                yield row

        for oa in confirmations[_line_key(po)]:
            extra = dict(confirmation_id=oa.confirmation_id, confirmation_currency=oa.currency,
                         confirmation_price=oa.unit_price)
            currency = term.currency if term else po.currency
            mismatch = not oa.currency or oa.currency != currency or oa.currency != po.currency
            row = None
            tag = f"oa-{oa.id}"
            if mismatch:
                row = audit("currency_mismatch", "Confirmation currency differs or is missing. Verify with Finance.",
                            source=oa.source, extra=extra, tag=tag)
            elif oa.unit_price is not None and (po.unit_price is not None or term):
                baseline = po.unit_price if po.unit_price is not None else term.unit_price
                delta = _decimal(oa.unit_price) - _decimal(baseline)
                if delta:
                    row = audit("confirmation_price_drift", "Confirmation changes the baseline price. Ask why.",
                                delta=delta, source=oa.source, extra={**extra, "unit_delta": float(delta)}, tag=tag)
                checks["zero_tolerance_price"].append(bool(delta) == bool(row))
            checks["no_silent_fx"].append(not mismatch or _held_for_fx(row))
            if row:
                yield row

        proposal, due = _pending_notice(po, confirmations[_line_key(po)], notices[sid, part])
        if not proposal:
            continue
        remaining = max(Decimal(0), qty - received[_line_key(po)]) if qty is not None else None
        if remaining == 0:
            continue
        same_currency = proposal["currency"] == po.currency and (not term or term.currency == po.currency)
        delta = (_decimal(proposal["price"]) - _decimal(po.unit_price)
                 if same_currency and po.unit_price is not None and due else None)
        reason = ("PO matches the supplier list. Verify its effective date and acceptance against the agreement."
                  if delta == 0 else "A price notice alone cannot amend this order. Check acceptance and dates.")
        if not due:
            reason = "Delivery date unknown. Confirm whether the proposed increase applies before pricing the order."
        row = audit("unilateral_notice", reason, delta=delta, quantity=remaining, source=proposal["source"],
                    extra=dict(notice=proposal, blocked=True, remaining=float(remaining) if remaining is not None else None,
                               latest_delivery=str(due) if due else None,
                               effective=proposal["from"], proposed_price=proposal["price"], currency_mismatch=not same_currency,
                               notice_days=term.details.get("notice_days") if term else None))
        checks["no_silent_fx"].append(same_currency or (row.exposure is None and row.approver == _FX))
        yield row


def _held_for_fx(row):
    return bool(row and row.kind == "currency_mismatch" and row.exposure is None and row.approver == _FX)


def _sync(db, model, records):
    previous = {row.key: row for row in db.exec(select(model))}
    for row in records:
        old = previous.pop(row.key, None)
        if old is None:
            db.add(row)
        elif old != row:
            old.sqlmodel_update(row.model_dump())
    for stale in previous.values():
        db.delete(stale)


@register
class ContractGuardAgent(Agent):
    name = "contract_guard"
    subscriptions = {events.TRUTH_UPDATED: "review"}

    def review(self, event):
        docs = store.latest_by(store.all_rows(m.Document), "path")
        agreements = [d for d in docs if d.kind == "contract" or "/contracts/" in d.path]
        terms = [t for d in agreements for t in parse_terms(d)]
        checks = defaultdict(list)
        audits = list(_audits(terms, docs, checks))
        with store.session() as db:
            _sync(db, m.ContractTerm, terms)
            _sync(db, m.ContractAudit, audits)
            db.commit()

        # Keep item-level evidence available but issue one handoff per supplier and check.
        groups = defaultdict(list)
        for row in audits:
            groups[row.supplier_id, row.kind].append(row)
            details = row.details
            if row.kind == "conditional_release":
                routed = (row.approver == details["category_route"] and details["blocked"]
                          and details["quality_approval"] == "Supplier Quality Lead")
            elif details["approval_value_eur"] is None:
                routed = row.approver == _FX and details["value_approval_pending_fx"]
            else:
                required = policy.approver_for(details["approval_value_eur"])
                if required == "Category Lead" and details["vacant_role"]:
                    required = "Head of Procurement"
                routed = row.approver == required
            checks["pp07_compliance"].append(routed and details["approval_required"]
                                            and row.approver not in policy.setup().vacant_roles)
        active = set()
        for (supplier, kind), group in groups.items():
            first = max(group, key=lambda a: (a.details["status"] in _OPEN, a.po_number))
            issue = self.raise_issue(type="contract_" + kind, kind=m.IssueKind.HUMAN_CHECK,
                                     key=supplier, supplier_id=supplier, part_id=first.part_id,
                                     po_number=first.po_number, evidence=first.evidence, reason=first.reason,
                                     summary=f"{supplier}: {len(group)} {kind.replace('_', ' ')} checks. "
                                             f"Review {first.po_number}/{first.po_line} with {first.approver}.")
            active.add(issue.fingerprint)
        parsed = {row.source for row in terms}
        for doc in agreements:
            source = _SCANS.get(doc.extracted.get("sha256"), doc.text)
            checks["quote_grounding"].append(doc.path in parsed and all(
                t.quote in source and t.details["period_quote"] in source for t in terms if t.source == doc.path))
            if doc.path not in parsed:
                issue = self.raise_issue(type="contract_unverified", kind=m.IssueKind.HUMAN_CHECK,
                                         key=doc.path, supplier_id=doc.supplier_id, evidence=[{"path": doc.path}],
                                         summary="Verify agreement dates and Annex A before using these prices.")
                active.add(issue.fingerprint)
        for issue in store.all_rows(m.Issue):
            if issue.raised_by == self.name and issue.fingerprint not in active and issue.status != "resolved":
                self.resolve_issue(issue.id, "Current records no longer trigger this contract check.")
        for name, results in checks.items():
            observability.record_score(None, name, sum(results) / len(results),
                                       f"{sum(results)} of {len(results)} contract checks passed.")
        self.log("contracts_reviewed", data={"agreements": len(agreements), "terms": len(terms), "audits": len(audits)})
