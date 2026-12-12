"""Read-only interpretation of the latest linked reply. No prose can establish an offer."""
from __future__ import annotations

import re
from datetime import datetime, timezone
from itertools import chain
from zoneinfo import ZoneInfo

from ..core import bids, models as m, policy
from . import revisions

_AMOUNT = r"(?P<currency>[A-Z]{3})\s*(?P<amount>(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)(?![\d,]|\.\d)"
_TOOL = r"\btool(?:ing)?(?: insert| fee| cost| charge| mould| mold)?\b"
_DE_TOOL = r"\b(?:Werkzeug(?:einsatz|kosten)?|Formeinsatz)\b"
_ZH_TOOL = r"模具(?:镶件)?"
_TOOL_PRICE = (
    re.compile(_TOOL + r"[^\d\n.]{0,40}" + _AMOUNT, re.I),
    re.compile(_ZH_TOOL + r"(?:费用|成本|费)(?:为|是|约为|[:：])?\s*" + _AMOUNT),
    re.compile(_ZH_TOOL + r"(?:费用|成本|费)(?:为|是|约为|[:：])?\s*"
               r"(?P<amount>[\d,]+(?:\.\d+)?)\s*(?P<currency>美元|欧元|人民币)"),
    re.compile(_DE_TOOL + r"(?: betragen| kostet| kosten| von|:)?\s+"
               r"(?:(?P<prefix>EUR|USD|CNY)\s*)?(?P<amount>(?:\d{1,3}(?:\.\d{3})+|\d+)(?:,\d{1,2})?)"
               r"(?![\d,]|\.\d)(?:\s*(?P<currency>EUR|USD|CNY)\b)?", re.I),
)
_UNIT_PRICE = re.compile(r"(?:\b(?:price|quote|offer)(?: per unit)?(?: is| of| at|:)?\s+)" + _AMOUNT +
                         r"\s*(?:per (?:unit|piece)|/(?:pc|unit))\b", re.I)
_WORDS = {word: n for words in ("one two three four five six seven eight nine ten eleven twelve",
                                "eine zwei drei vier fünf sechs sieben acht neun zehn elf zwölf",
                                "一 二 三 四 五 六 七 八 九 十 十一 十二")
          for n, word in enumerate(words.split(), 1)}
_WEEKS = (
    re.compile(r"(?:" + _TOOL + "|" + _DE_TOOL + r")[^.\n]{0,95}?\b(" + "|".join(_WORDS)
               + r"|\d{1,3})[ -](?:weeks?|Wochen?)\b", re.I),
    re.compile(_ZH_TOOL + r"[^。\n]{0,45}?(?:需要|耗时|增加|需|工期为)\s*(?:约)?\s*"
               r"([一二三四五六七八九十]{1,2}|\d{1,3})\s*周"),
)
_DE_MONTHS = "Januar Februar März April Mai Juni Juli August September Oktober November Dezember".lower().split()
_DE_DATE = r"(\d{4}-\d\d-\d\d|\d{1,2}\.\s*(?:\d{1,2}\.(?:\d{4})?|[A-Za-zä]+(?: \d{4})?))"
_REPLY = (
    re.compile(r"\b(?:will|shall)\s+(?:reply|respond|revert|send (?:our |a )?(?:reply|quote|response))\b"
               r"[^.\n?]{0,75}?\b(?:by|on)\s+(\d{4}-\d\d-\d\d|(?:\d{1,2} [A-Za-z]+|[A-Za-z]+ \d{1,2})"
               r"(?:,? \d{4})?)\b(?!\s*\?)", re.I),
    re.compile(r"\b(?:wir melden uns|ich melde mich|wir antworten|ich antworte)(?: Ihnen)?"
               r"(?: spätestens)? (?:bis(?: zum)?|am) " + _DE_DATE + r"(?![\d?])", re.I),
    re.compile(r"\b(?:wir werden|ich werde)(?: Ihnen)?(?: spätestens)? (?:bis(?: zum)?|am) "
               + _DE_DATE + r" (?:antworten|Rückmeldung geben|eine Rückmeldung senden)\b", re.I),
    re.compile(r"(?:我们|我司|我)(?:会|将)(?:在|于)\s*((?:\d{4}\s*年\s*)?\d{1,2}\s*月\s*\d{1,2}\s*日)"
               r"\s*(?:之?前)?(?:以您要求的格式)?(?:正式|给您)?(?:回复|答复)(?![?？])"),
)
_DELIVERY = re.compile(r"(?<![A-Z])(FOB|CIF|EXW|FCA|DDP|DAP|DPU|CPT|CIP|FAS|CFR)(?![A-Z])", re.I)
_TERMS = ["landed_price", "capacity", "lead_days", "valid_until", "specification"]


def _reply_date(match, received):
    """Keep requests, alternatives and hypothetical replies out of the follow-up clock."""
    before = re.split(r"[.!?。！？\n]", match.string[max(0, match.start() - 150):match.start()])[-1]
    after = match.string[match.end():match.end() + 100]
    if (re.search(r"\b(?:if|perhaps|maybe|not|falls|wenn|vielleicht|eventuell|nicht)\b|如果|假如|可能|也许",
                  before + match[0], re.I)
            or re.match(r"\s*(?:[?？]|(?:or|oder|if|falls|wenn)\b|或|如果)", after, re.I)):
        return None
    return _promise(match[1], received)


def _promise(raw, received):
    """Use the next occurrence after receipt for an undated day and month."""
    text = raw.replace(",", "")
    chinese = re.fullmatch(r"(?:(\d{4})年)?(\d{1,2})月(\d{1,2})日", text.replace(" ", ""))
    german = re.fullmatch(r"(\d{1,2})\.\s*(\d{1,2}|[a-zä]+)\.?\s*(\d{4})?", text.lower())
    if chinese or german:
        if chinese:
            year, month, day = chinese.groups()
        else:
            day, month, year = german.groups()
            if month in _DE_MONTHS:
                month = _DE_MONTHS.index(month) + 1
        try:
            d = received.replace(year=int(year or received.year), month=int(month), day=int(day))
            if not year and d < received:
                d = d.replace(year=d.year + 1)
            return d.isoformat() if d >= received else None
        except ValueError:
            return None
    for fmt in ("%Y-%m-%d", "%d %B %Y", "%B %d %Y", "%d %b %Y", "%b %d %Y"):
        try:
            explicit = bool(re.search(r"\d{4}", text))
            d = datetime.strptime(text if explicit else f"{text} {received.year}", fmt).date()
            if not explicit and d < received:
                d = d.replace(year=d.year + 1)
            if d >= received:
                return d.isoformat()
        except ValueError:
            continue
    return None


def _amount(match):
    if "prefix" in match.groupdict():
        if bool(match["prefix"]) == bool(match["currency"]):
            return None
        currency = match["prefix"] or match["currency"]
        number = float(match["amount"].replace(".", "").replace(",", "."))
    else:
        currency = {"美元": "USD", "欧元": "EUR", "人民币": "CNY"}.get(match["currency"], match["currency"])
        if not re.fullmatch(r"(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?", match["amount"]):
            return None
        number = float(match["amount"].replace(",", ""))
    if 0 < number <= 10**12 and currency.isupper():
        return dict(currency=currency, amount=number)


def interpret(body, specification, received):
    """Evidence excerpts retain the source wording. Conflicting amounts stay unknown."""
    text = bids.current_text(body)
    evidence = bids.review_flags(text)

    def single(patterns, name, action, parse):
        values = []
        if isinstance(patterns, re.Pattern):
            patterns = (patterns,)
        for match in chain.from_iterable(pattern.finditer(text) for pattern in patterns):
            value = parse(match)
            if value is not None and value not in values:
                evidence.append(dict(check=name, excerpt=match[0][:500], action=action))
                values.append(value)
        return values[0] if len(values) == 1 else None

    delivery = single(_DELIVERY, "term", "Check the named place and cost exclusions.", lambda m: m[1].upper())
    quoted = single(bids.QUOTED_REVISION, "revision", "Verify the released revision against the supplier reply.",
                    lambda m: m[1].upper())
    promised = single(_REPLY, "promise", "Recheck the thread on the promised date.",
                      lambda m: _reply_date(m, received))
    price = single(_UNIT_PRICE, "indicative", "Verify the matched lot and firm landed unit cost.", _amount)
    cost = single(_TOOL_PRICE, "tool_cost", "Check the tooling invoice and who pays.", _amount)

    def duration(match):
        if match[1].isdigit():
            return int(match[1])
        return _WORDS.get(match[1].lower())

    weeks = single(_WEEKS, "tool_time", "Verify ramp duration separately from production lead time.", duration)
    tooling = None
    if cost or weeks is not None or any(e["check"] == "tooling" for e in evidence):
        tooling = dict(currency=None, amount=None, additional_weeks=weeks)
        tooling.update(cost or {})
    required = {r.upper() for r in revisions.REV.findall(specification)}
    return dict(promised_reply_by=promised, requested_revision=next(iter(required)) if len(required) == 1 else None,
                quoted_revision=quoted, tooling=tooling, delivery_term=delivery, indicative_price=price,
                evidence=evidence)


def inspect_message(db, case, inbox_id):
    msg = db.get(m.InboxMessage, inbox_id) if inbox_id else None
    received = bids.today()
    if msg:
        when = msg.received_at
        if not when.tzinfo:
            when = when.replace(tzinfo=timezone.utc)
        received = when.astimezone(ZoneInfo(policy.setup().timezone)).date()
    facts = interpret(msg.body if msg else "", case.terms["specification"], received)
    facts["drawing_record_id"] = None
    if msg and facts["requested_revision"] and any(e["check"] in {"drawing", "revision"} for e in facts["evidence"]):
        from .releases import drawing_handoff
        facts["drawing_record_id"] = drawing_handoff(db, case, msg, facts["requested_revision"])
    return facts


def reply_gate(facts, deadline, today):
    checks = {e["check"] for e in facts["evidence"]}
    if "withdrawal" in checks:
        return "stop", "The supplier declined or withdrew. Review other qualified sources."
    wrong_revision = "revision" in checks and (
        not facts["quoted_revision"] or facts["quoted_revision"] != facts["requested_revision"])
    if ("drawing" in checks or wrong_revision) and not facts.get("drawing_record_id"):
        return "engineering", "Check drawing release with Engineering and get written terms for the required revision."
    promised = facts["promised_reply_by"]
    if not promised and "promise" in checks:
        return "escalate", "Reply dates conflict. Confirm the timing with the buyer before following up."
    if promised and promised > deadline:
        return "escalate", "The promised response misses the deadline. Review timing with the buyer."
    if promised and promised >= today:
        return "wait", "Await the promised reply. Check the thread before requesting another quote."
    return None


def _move(case, action, facts, advice, checked, today):
    if case.status != "open":
        return "stop", "This case is closed."
    if action["status"] in {"failed", "sending", "escalated"}:
        return "escalate", "Check dispatch or silence with the buyer before any further contact."
    if case.terms["deadline"] < today:
        return "stop", "The deadline passed. Recheck availability and open a fresh inquiry if needed."
    if action["status"] in {"sent", "approved"}:
        return "wait", "Check the existing thread for a reply."
    if action["status"] == "draft":
        return "review_draft", "Review the existing draft before sending."
    if action["status"] != "replied":
        return "invite", "Prepare a private request for comparable terms."
    if action["candidates"]:
        if any(c["valid_until"] < today for c in action["candidates"]):
            return "clarify", "A tier has expired. Ask the supplier to confirm fresh validity."
        return "verify", "Verify each written tier against the original reply."
    if not checked:
        gate = reply_gate(facts, case.terms["deadline"], today)
        if gate:
            return gate
    if advice["counter"]:
        return "counter", "Ask about the supplier's own better tier at unchanged volume."
    if checked and any("Expired quote" in o["blockers"] for o in checked):
        return "stop", "The offer expired. Obtain fresh terms before comparing."
    if checked and len(checked) == 1 + len(case.terms["additional_quantities"]):
        if any(o["blockers"] for o in checked):
            return "escalate", "Resolve the mandate or capacity gap with the buyer. Check other eligible suppliers."
        return "compare", "Compare eligible terms and confirm release before any decision."
    return "clarify", "Request the outstanding tiers in writing and check cost exclusions."


def clarification(facts):
    checks = {e["check"] for e in facts["evidence"]}
    parts = ["Please confirm each outstanding volume tier in writing."]
    if facts.get("drawing_record_id"):
        parts.append("Please acknowledge the controlled drawing issued separately by Engineering and "
                     "confirm the new revision before quoting.")
    if "capacity" in checks:
        parts.append("Which annual quantities can your plant reserve?")
    if "delivery_basis" in checks:
        parts.append("Please identify the delivery point and itemize excluded freight, insurance and duties.")
    if facts["tooling"]:
        parts.append("Please separate one-time tooling, responsibility for payment and extra lead time.")
    if "conditional" in checks:
        parts.append("Which conditions still require approval and when will they be resolved?")
    return " ".join(parts)


def review(db, case):
    from . import rounds

    snapshot = rounds.view(db, case)
    today = bids.today().isoformat()
    result = []
    for action in snapshot["actions"]:
        sid = action["supplier_id"]
        facts = inspect_message(db, case, action["inbox_id"])
        checked = [o for o in snapshot["offers"] if o["inbox_id"] == action["inbox_id"]]
        guidance = rounds.advice(db, case, sid, snapshot=snapshot) if checked else dict(counter=None)
        move, next_step = _move(case, action, facts, guidance, checked, today)
        missing = list(_TERMS) if not checked else []
        if checked and len(checked) < 1 + len(case.terms["additional_quantities"]):
            missing.append("additional_tiers")
        if move == "engineering":
            missing.append("drawing_release")
        if facts["tooling"]:
            missing.append("tooling_approval")
        if any(e["check"] == "delivery_basis" for e in facts["evidence"]):
            missing.append("logistics_costs")
        attempts = {e["outbox_id"] for e in case.timeline if e["action"] == "approve" and
                    e.get("supplier_id") == sid}
        result.append(dict(**facts, supplier_id=sid, inbox_id=action["inbox_id"], outbox_id=action["outbox_id"],
                           status=action["status"], rounds=len(attempts), move=move, next=next_step,
                           missing_terms=missing, clarification=clarification(facts) if move == "clarify" else None,
                           counter=guidance["counter"] if move == "counter" else None))
    return dict(case_id=case.id, part_id=case.part_id, as_of=today, deadline=case.terms["deadline"],
                buyer_approval_required=True, suppliers=result)
