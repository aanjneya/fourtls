"""Buyer-only review of explicitly unsigned supplier amendments. Never writes commercial terms."""
from datetime import datetime, timedelta
from decimal import Decimal
import re

from sqlmodel import select

from ..core import models as m, store


def unsigned(doc):
    """Require a visible draft label. A filename or a reference to an old draft is insufficient."""
    header = "\n".join(doc.text.strip().splitlines()[:6])
    return bool(re.search(r"(?:^|[·(])\s*(?:draft\b|unsigned\b|supplier redline\b)", header, re.M | re.I))


def is_draft(doc):
    return unsigned(doc) and bool(re.search(r"\bamendment\b", "\n".join(doc.text.strip().splitlines()[:6]), re.I))


def _date(value):
    for fmt in ("%Y-%m-%d", "%d %B %Y", "%d %b %Y"):
        try:
            return datetime.strptime(" ".join(value.split()), fmt).date()
        except ValueError:
            continue
    return None


def _find(source, evidence, label, pattern):
    """Keep verbatim excerpts, allowing for line wrapping in indexed PDF text."""
    if not source:
        return None
    matches = list(re.finditer(pattern.replace(" ", r"\s+"), source.text, re.I))
    if len(matches) != 1:
        return None
    match, = matches
    evidence.append(dict(path=source.path, locator=label, quote=match[0]))
    return match


def _prices(doc, original, evidence, deadline):
    header = _find(doc, evidence, "§2 tier headings",
                   r"Price until (\d{4}-\d\d-\d\d) From (\d{4}-\d\d-\d\d), signed after (\d+ \w+) "
                   r"From (\d{4}-\d\d-\d\d), signed by (\d+ \w+) Currency")
    if not header or not deadline:
        return []
    until, start = _date(header[1]), _date(header[2])
    if (not until or not start or start - until != timedelta(days=1) or header[2] != header[4]
            or any(_date(f"{day} {deadline.year}") != deadline for day in (header[3], header[5]))):
        return []
    section = re.split(r"(?m)^3\.\s+Capacity\s*$", doc.text[header.end():], maxsplit=1)
    if len(section) != 2:
        return []
    rows = re.split(r"(?m)(?=^CMP-)", section[0].strip())
    prices = {}
    for text in filter(None, rows):
        row = re.fullmatch(r"(CMP-[A-Z]+-\d+)\s+.{1,200}?\s+(\d{1,12}(?:\.\d{1,8})?)\s+"
                           r"(\d{1,12}(?:\.\d{1,8})?)\s+(\d{1,12}(?:\.\d{1,8})?)\s+([A-Z]{3})", text.strip(), re.S)
        if not row or row[1] in prices or re.search(r"\d+\.\d+\s*$", row[0][:row.start(2)]):
            return []
        part, currency = row[1], row[5]
        current, late, early = map(Decimal, row.group(2, 3, 4))
        if min(current, late, early) <= 0:
            return []
        baseline = original.get(part)
        matches = (baseline.currency == currency and Decimal(str(baseline.unit_price)) == current
                   and baseline.effective_to == until) if baseline else None
        prices[part] = dict(part_id=part, currency=currency, current_until=str(until), effective_from=str(start),
                            current=float(current), signed_after=float(late), signed_by=float(early),
                            spread_per_unit=float(late - early),
                            spread_pct=round(float((late - early) * 100 / early), 4), matches_baseline=matches)
        evidence.append(dict(path=doc.path, locator=f"§2 {part}", quote=row[0]))
        if baseline:
            evidence.append(dict(path=baseline.source, locator=f"Annex A {part}", quote=baseline.quote))
    return list(prices.values())


def _compare(doc, documents, terms, day):
    evidence = []
    title = _find(doc, evidence, "draft", r"Amendment No\. (\d{1,6}) to the Long-Term Agreement ([\w-]+)")
    number, contract = (int(title[1]), title[2]) if title else (None, None)
    matched = [term for term in terms if term.supplier_id == doc.supplier_id and term.details["contract"] == contract]
    paths = {term.source for term in matched}
    base = documents.get(next(iter(paths))) if len(paths) == 1 else None
    original = {term.part_id: term for term in matched} if base else {}
    issued = _find(doc, evidence, "draft date", r"Draft (\d{4}-\d\d-\d\d)")
    term = _find(doc, evidence, "§1 proposed term", r"term of the Agreement is extended to (\d+ \w+ \d{4})")
    cutoff = _find(doc, evidence, "§2 signatures",
                   r"Column 5 applies only if this Amendment is signed by both parties no later than "
                   r"(\d+ \w+ \d{4}); otherwise column 4 applies\.")
    renewal = _find(base, evidence, "§12 existing renewal",
                    r"Renewal requires a signed amendment no later than (\d+ \w+ \d{4})\.")
    fallback = _find(base, evidence, "§12 absent renewal",
                     r"Absent renewal, deliveries after expiry are made at Supplier's then-current list prices and "
                     r"standard terms \(NET (\d+), no capacity reservation\)\.")
    draft_date = _date(issued[1]) if issued else None
    expiry = _date(term[1]) if term else None
    deadline = _date(cutoff[1]) if cutoff else None
    renew = _date(renewal[1]) if renewal else None
    review_by = min(filter(None, (deadline, renew)), default=None)
    prices = _prices(doc, original, evidence, deadline)
    capacity = None
    _find(base, evidence, "§2 existing capacity", r"Supplier reserves SMT and test capacity for Acme's rolling "
          r"\d+-month forecast ±\d+ %\. Volumes above the forecast are subject to allocation\.")
    reserve = _find(doc, evidence, "§3 shared capacity",
                    r"Supplier reserves SMT and test capacity for (\d{1,3}(?:,\d{3}){1,3}|\d{1,12}) motor control boards "
                    r"for Acme in the (first|second) half of (\d{4})\.")
    excess = _find(doc, evidence, "§3 allocation", r"Volumes beyond that are subject to allocation\.")
    if reserve and prices and int(reserve[3]) > 0 and int(reserve[1].replace(",", "")) > 0:
        first = reserve[2].lower() == "first"
        capacity = dict(shared=True, units=int(reserve[1].replace(",", "")), part_ids=[p["part_id"] for p in prices],
                        starts=reserve[3] + ("-01-01" if first else "-07-01"),
                        ends=reserve[3] + ("-06-30" if first else "-12-31"), excess_subject_to_allocation=bool(excess))
    old = _find(base, evidence, "§7 existing damages",
                r"For each commenced week of delay beyond the confirmed delivery date, Supplier shall pay liquidated damages "
                r"of (\d{1,3}(?:\.\d+)?) % of the value of the delayed quantity, capped at "
                r"(\d{1,3}(?:\.\d+)?) % of the affected purchase order\.")
    rights = _find(base, evidence, "§7 notice and set-off",
                   r"Acme may set off such amounts against open invoices\. Claims must be notified within (\d+) months of the delivery\.")
    proposed = _find(doc, evidence, "§4 proposed damages",
                     r"§ 7 of the Agreement is replaced as follows: late delivery, (\d{1,3}(?:\.\d+)?) % of the value of the "
                     r"delayed quantity per commenced week, capped at (\d{1,3}(?:\.\d+)?) %\.")
    waiver = _find(doc, evidence, "§4 waiver", r"With the signature of this Amendment all claims of Acme under § 7 "
                   r"for deliveries made before the date of signature are settled and waived\.")
    comment = _find(doc, evidence, "buyer comment", r"§4 new in this version, not discussed\.")
    logistics = _find(doc, evidence, "§5 logistics", r"Delivery term remains ([A-Z]{3} \w+) for sea freight and "
                      r"becomes ([A-Z]{3} \w+) for air freight at Acme's choice per purchase order\.")
    exclusion = _find(doc, evidence, "§5 carrier exclusion", r"Supplier is not liable for capacity decisions of carriers\.")
    missing = [label for label, fact in (
        ("draft identity", title and doc.supplier_id and draft_date), ("original agreement", base),
        ("proposed expiry", expiry), ("signature deadline", deadline), ("existing renewal", renew),
        ("absent renewal", fallback), ("dated tier columns", prices),
        ("Annex A comparison", prices and all(p["matches_baseline"] for p in prices)),
        ("shared capacity", capacity and excess), ("existing damages", old and rights),
        ("replacement damages", proposed), ("claims disposition", waiver), ("logistics", logistics and exclusion),
    ) if not fact]
    blockers = ["Unsigned supplier draft. Verify an executed copy before changing any commercial term."]
    if missing:
        blockers.append("Check source documents for " + ", ".join(missing) + ".")
    if waiver:
        blockers.append("Preserve pre-signature late-delivery claims. Ask Legal to remove the waiver and quantify open claims.")
    if old and proposed:
        blockers.append(f"Review weekly damages ({old[1]}% to {proposed[1]}%) and caps ({old[2]}% to {proposed[2]}%).")
    if comment:
        blockers.append("The buyer marked the new delivery clause as undiscussed.")
    if capacity:
        blockers.append(f"Confirm the shared {capacity['units']:,}-unit pool across parts and secure any excess volume.")
    if exclusion:
        blockers.append("Check carrier capacity exposure and sea versus air responsibilities with Logistics.")
    if fallback:
        blockers.append(f"Absent renewal, check list prices, NET {fallback[1]} and loss of reserved capacity.")
    if deadline and renew and prices and renew <= deadline:
        blockers.append(f"Confirm whether the later price column can apply. The original renewal deadline is {renew}.")
    status = "unknown" if not review_by or not day else "overdue" if day > review_by else "pending"
    action = ("Escalate the elapsed signature deadline. Check executed terms before pricing any order."
              if status == "overdue" else "Review both signatures, claims, capacity and freight with Legal before renewal.")
    return dict(supplier_id=doc.supplier_id, contract=contract, amendment=number, source=doc.path,
                agreement_source=base.path if base else None, status="draft", signed=False, buyer_only=True,
                draft_date=str(draft_date) if draft_date else None, proposed_expiry=str(expiry) if expiry else None,
                signature_deadline=str(deadline) if deadline else None, renewal_deadline=str(renew) if renew else None,
                review_by=str(review_by) if review_by else None, review_status=status, prices=prices, capacity=capacity,
                late_delivery=dict(current_weekly_pct=float(old[1]) if old else None, current_cap_pct=float(old[2]) if old else None,
                                   proposed_weekly_pct=float(proposed[1]) if proposed else None,
                                   proposed_cap_pct=float(proposed[2]) if proposed else None,
                                   waives_prior_claims=True if waiver else None),
                logistics=dict(sea=logistics[1] if logistics else None, air=logistics[2] if logistics else None,
                               carrier_capacity_exclusion=True if exclusion else None),
                evidence=evidence, missing=missing, blockers=blockers, action=action)


def compare(documents, terms, day):
    indexed = {d.path: d for d in documents}
    return [_compare(doc, indexed, terms, day) for doc in sorted(documents, key=lambda d: d.path) if is_draft(doc)]


def reports(db, supplier_id=None):
    from .contract_guard import _review_day, parse_terms

    query = select(m.Document).where((m.Document.kind == "contract") | m.Document.path.contains("/contracts/"))
    if supplier_id:
        query = query.where(m.Document.supplier_id == supplier_id)
    docs = store.latest_by(db.exec(query), "path")
    return compare(docs, [t for d in docs for t in parse_terms(d)], _review_day())


def opportunities(db):
    for row in reports(db):
        parts = [price["part_id"] for price in row["prices"]]
        yield dict(id=f"amendment/{row['source']}", reason="unsigned_amendment", owner="Procurement and Legal",
                   part_id=parts[0] if parts else "", part_ids=parts, supplier_id=row["supplier_id"],
                   due_on=row["review_by"], action=row["action"], blockers=row["blockers"],
                   evidence=list(filter(None, [row["source"], row["agreement_source"]])))
