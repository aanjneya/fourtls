"""Only buyer-verified, exact-lot, current proposals can price a sourcing scenario."""
from datetime import date
import re
from zoneinfo import ZoneInfo

from sqlmodel import select

from . import models as m, policy
from .config import get_settings


def today():
    return m.utcnow().astimezone(ZoneInfo(policy.setup().timezone)).date()


def append(case, action, **data):
    case.timeline = [*case.timeline, {"action": action, "at": m.utcnow().isoformat(), **data}]


def case_for_outbox(db, outbox_id):
    review = db.get(m.OutboxReview, outbox_id) if outbox_id else None
    if review and review.history and (cid := review.history[0].get("case_id")):
        return db.get(m.SourcingRound, cid)
    return None


def offers(case):
    terms = case.terms
    rows = [e for e in case.timeline if e["action"] == "verified"]
    # A new reply invalidates earlier terms pending a new review, even on the same thread.
    latest = {e["supplier_id"]: e["inbox_id"] for e in case.timeline if e["action"] == "received"}
    result = []
    for row in rows:
        reasons = []
        if latest.get(row["supplier_id"]) != row["inbox_id"]:
            reasons.append("Newer supplier reply")
        if date.fromisoformat(row["valid_until"]) < today():
            reasons.append("Expired quote")
        if row["capacity"] < row["quantity"]:
            reasons.append("Insufficient written capacity")
        if terms.get("max_unit_price") and row["unit_price"] > terms["max_unit_price"]:
            reasons.append("Above buyer price ceiling")
        if terms.get("max_lead_days") and row["lead_days"] > terms["max_lead_days"]:
            reasons.append("Outside required lead time")
        result.append(dict(row, blockers=reasons, annual_cost=round(row["quantity"] * row["unit_price"], 2)))
    return result


def current_bids(db):
    """Keep the newest dated verification per lot. Never revert to an invalidated price."""
    by_lot = {}
    for case in db.exec(select(m.SourcingRound).where(m.SourcingRound.mock == get_settings().mock_mode)):
        for row in offers(case):
            key = (case.part_id, row["supplier_id"], row["specification"], row["quantity"], row["currency"])
            if key in by_lot and by_lot[key]["inbox_id"] >= row["inbox_id"]:
                continue
            if case.status == "closed" and not case.decision.get("preferred_inbox_id"):
                row["blockers"].append("Buyer closed without proposal")
            by_lot[key] = dict(row, case_id=case.id, part_id=case.part_id,
                               evidence=f"inbox/{row['inbox_id']} • verified by {row['buyer']}")
    return [r for r in by_lot.values() if not r["blockers"]]


def ingest_negotiation_reply(db, msg):
    """Route bid mail away from PO update extraction, including disputed or late replies."""
    case = case_for_outbox(db, msg.outbox_id)
    if not case:
        review = db.get(m.OutboxReview, msg.outbox_id) if msg.outbox_id else None
        if not review or review.category in {"routine_status", "legacy"}:
            return False
        # A negotiation reply is commercial evidence, never authority to revise an OA or PO.
        out = db.get(m.OutboxMessage, msg.outbox_id)
        if out and msg.supplier_id == out.supplier_id and msg.from_email.casefold() == out.to_email.casefold():
            if (get_settings().mock_mode and out.status == "approved") or (msg.transport_message_id and out.sent_at):
                out.status = "replied"
        msg.processed = True
        msg.result = {"note": "Commercial correspondence. Buyer review required."}
        db.commit()
        return True
    out = db.get(m.OutboxMessage, msg.outbox_id)
    eligible = (msg.supplier_id == out.supplier_id and msg.from_email.strip().casefold() == out.to_email.casefold()
                and case.mock == get_settings().mock_mode
                and ((case.mock and out.status in {"approved", "replied"}) or
                     (not case.mock and msg.transport_message_id and out.sent_at)))
    msg.processed = True
    msg.result = {"case_id": case.id, "note": "Buyer verification required" if eligible else "Unmatched bid"}
    latest = next((e for e in reversed(case.timeline) if e["action"] in {"invite", "counter"}
                   and e["supplier_id"] == out.supplier_id), {})
    if eligible and latest.get("outbox_id") != out.id:
        append(case, "late_reply", supplier_id=out.supplier_id, outbox_id=out.id, inbox_id=msg.id)
        msg.result = {"case_id": case.id, "note": "Superseded thread. Check manually."}
    elif eligible:
        out.status = "replied"
        append(case, "received", supplier_id=out.supplier_id, outbox_id=out.id, inbox_id=msg.id)
        if case.status == "closed":
            msg.result["note"] = "New correspondence after closure. Recheck the proposal in a new inquiry."
    db.commit()
    return True


def current_text(body):
    """Only the supplier's new content. Ignore previous messages pasted under reply headers."""
    return re.split(r"(?im)^[ \t]*(?:>|On .+wrote:|Am .+schrieb .+:|"
                    r"--+\s*(?:Original Message|Forwarded message|Ursprüngliche Nachricht|原始邮件)|"
                    r"(?:From|Sent|Von|发件人)\s*[:：]|在.+写道[:：])", body, 1)[0].strip()


_WITHDRAWN = re.compile(
    r"(?<!not )\b(?:withdraw(?:ing|n)?|retract(?:ing|ed)?|no longer valid|"
    r"cannot (?:supply|quote)|decline (?:this|the) (?:request|inquiry))\b|"
    r"\b(?:ziehen (?:wir )?(?:hiermit )?(?:unser|das) Angebot zurück|"
    r"Angebot (?:wurde zurückgezogen|ist nicht mehr gültig)|wir können (?:leider )?nicht liefern)\b|"
    r"(?:我们|我司)(?:现|决定|正式)?(?:撤回|撤销|取消)(?:本次|该|此|原|之前的)?报价|"
    r"报价(?:已撤回|已撤销|不再有效)|(?:我司|我们)(?:无法|不能)(?:供货|供应|报价)", re.I)
_CONDITIONAL = re.compile(r"\b(?:indicative|tentative|provisional|unconfirmed|not binding|"
                          r"cannot confirm|unable to confirm|not confirmed|not a firm|do not rely|"
                          r"subject to (?:internal |management |factory |final )?(?:review|confirmation|approval)|"
                          r"unverbindlich(?:es|e)?|freibleibend|unter Vorbehalt|noch nicht bestätigt|"
                          r"vorbehaltlich (?:der )?(?:Freigabe|Bestätigung))\b|"
                          r"仅供参考|暂定|尚未确认|待确认|(?:无法|不能)确认|须经.{0,30}(?:批准|确认)", re.I)
_EXCLUSIONS = re.compile(
    r"(?<![A-Z])(?:FOB|EXW|FCA)(?![A-Z])|(?:freight|duty|transport).{0,80}(?:excluded|not included)|"
    r"(?:exclude[sd]?|excluding) (?:ocean )?(?:freight|duty|transport)|"
    r"(?:Fracht|Versand|Transport|Zoll|Zölle).{0,60}(?:nicht enthalten|nicht inbegriffen|separat berechnet)|"
    r"(?:ohne|zzgl\.|zuzüglich|exkl\.) (?:Fracht|Versand|Transport|Zoll)|"
    r"(?:不含|不包括|不包含)(?:海|陆)?(?:运费|运输费|关税|保险)|"
    r"(?:运费|关税|保险费)[^。\n]{0,60}(?:不含|不包含|不包括|另计|另付)", re.I)
QUOTED_REVISION = re.compile(
    r"(?:\b(?:applies to|quoted (?:to|for)|produced to|manufactured to|priced for)"
    r"(?: the)?(?: drawing)? rev(?:ision)?\.?\s+|"
    r"\b(?:gilt für|bezieht sich auf|basiert auf|gefertigt nach) (?:die |den )?"
    r"(?:Zeichnungsstand|Zeichnungsrevision|(?:Zeichnung )?Rev(?:ision)?\.?)\s*|"
    r"(?<!不)适用于图纸版本\s*|报价(?:基于|适用于)(?:图纸)?版本\s*|已按\s*(?:rev\.|图纸版本)\s*)"
    r"([A-Z0-9]+)(?![A-Z0-9])", re.I)


def tier_lines(case, msg):
    """Only parse exact, affirmative protocol lines. Never infer units from the set of numbers."""
    from decimal import Decimal

    pattern = re.compile(
        r"CONFIRMED \| (?P<part>[^|]+) \| (?P<spec>[^|]+) \| units=(?P<qty>[0-9]{1,11})"
        r" \| landed=(?P<ccy>[A-Z]{3}) (?P<price>[0-9]{1,10}(?:\.[0-9]{1,8})?)"
        r" \| days=(?P<days>[0-9]{1,4}) \| capacity=(?P<cap>[0-9]{1,11})"
        r" \| until=(?P<expiry>[0-9]{4}-[0-9]{2}-[0-9]{2})")
    body = current_text(msg.body)
    terms = case.terms
    # A protocol line cannot override contradictory prose in the same reply.
    revisions = {rev.upper() for rev in QUOTED_REVISION.findall(body)}
    if review_flags(body) or (revisions and any(
        not re.search(rf"\brev(?:ision)?\b\.?\s*{rev}\b", terms["specification"], re.I)
        for rev in revisions
    )):
        return []
    rows = []
    for line in body.splitlines():
        match = pattern.fullmatch(line.strip())
        if not match or match["part"] != case.part_id or match["spec"] != terms["specification"]:
            continue
        try:
            expiry = date.fromisoformat(match["expiry"])
        except ValueError:
            continue
        qty, cap, days = (int(match[k]) for k in ("qty", "cap", "days"))
        price = Decimal(match["price"])
        if (match["ccy"] != terms["currency"] or qty not in [terms["quantity"], *terms["additional_quantities"]]
                or not 0 < days <= 3650 or not 0 < cap <= 10**10 or not 0 < price <= 10**9):
            continue
        rows.append(dict(inbox_id=msg.id, quantity=qty, unit_price=float(price), currency=match["ccy"],
                         capacity=cap, lead_days=days, valid_until=str(expiry), evidence=line.strip(),
                         specification=match["spec"]))
    return [r for r in rows if sum(o["quantity"] == r["quantity"] for o in rows) == 1]


def review_flags(body):
    """Point to missing terms in free-form replies. A match never grants pricing or capacity."""
    patterns = [
        ("drawing", r"(?:not received|please send) (?:the )?(?:rev(?:ision)?\.? \w+ )?drawing|"
                    r"Zeichnung.{0,50}(?:nicht erhalten|liegt (?:uns )?(?:noch )?nicht vor|fehlt)|"
                    r"Bitte (?:senden|schicken) Sie.{0,30}Zeichnung|(?:未收到|请发送|请提供).{0,20}图纸",
         "Check the released drawing with Engineering. Get buyer approval before sharing it or changing an order."),
        ("tooling", r"tool(?:ing)? (?:insert|cost|charge)|new tool\b|Werkzeug(?:einsatz|kosten)|"
                    r"neue[rs]? Werkzeug|模具(?:镶件|费|成本)|新(?:的)?模具",
         "Confirm one-time tooling cost, ownership, approval and extra weeks before using the quote."),
        ("capacity", r"(?:need to confirm|cannot confirm|will check|subject to).{0,140}\bcapacity\b|"
                     r"Kapazität.{0,60}(?:noch prüfen|prüfen|noch bestätigen|nicht bestätigt)|"
                     r"(?:无法确认|不能确认|需要.{0,35}确认|将.{0,20}确认).{0,40}产能|产能.{0,15}待确认",
         "Await written capacity and price at the requested volumes. Keep the existing allocation."),
        ("delivery_basis", _EXCLUSIONS.pattern,
         "Reconcile freight, insurance, duty and inland transport with Logistics before comparing delivered cost."),
        ("withdrawal", _WITHDRAWN.pattern, "Stop this quote and review alternative sources with the buyer."),
        ("conditional", _CONDITIONAL.pattern, "Request firm, comparable terms before relying on any price."),
    ]
    text = current_text(body)
    sentences = re.split(r"(?<=[.!?])\s+(?=[A-Z])|(?<=[。！？])|[\r\n]+", text)
    return [dict(check=name, excerpt=excerpt.strip()[:500], action=action)
            for name, pattern, action in patterns
            for excerpt in [next((s for s in sentences if re.search(pattern, s, re.I)), None)] if excerpt]
