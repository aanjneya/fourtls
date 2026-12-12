"""Translate supplier evidence into a concrete internal task. No generative text can release an order."""

import re


# Features come from the shared thread only. No raw text is sent to any model.
def assess(event, topic):
    text = event.get("text", "").lower()
    fields = event.get("fields") or {}
    fields = fields if isinstance(fields, dict) else {}

    def contains(pattern):
        return bool(re.search(pattern, text))

    evidence = {
        "quantity": contains(r"\b[\d,]+\s*(units?|pieces?|pcs|parts?)\b"),
        "date": contains(
            r"\b20\d\d-\d\d-\d\d\b|\b\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)"
        ),
        "booking": bool(str(fields.get("Carrier & booking") or "").strip())
        or bool(str(event.get("reference") or "").strip()),
        "arrival": bool(str(fields.get("Hamburg ETA") or "").strip()),
        "revision": contains(r"\brev(?:ision)?\.?\s+[a-z0-9]\b"),
        "currency": contains(r"\b(?:eur|cny|usd|gbp)\b"),
        "terms": contains(r"\b(?:fob|exw|ddp|dap|cif|fca)\b"),
        "conditional": contains(
            r"\b(?:if|subject to|pending|unless|could|unconfirmed|cannot|unable|not|might|tentative)\b|can.t"
        ),
    }
    needed = {
        "approval": ["booking"],
        "schedule": ["quantity", "date"],
        "contract": ["currency", "terms", "date"],
        "receipt": ["quantity", "booking"],
        "route": ["booking", "arrival"],
        "quote": ["revision", "currency", "terms", "quantity", "date"],
    }
    absent = [field for field in needed.get(topic, []) if not evidence[field]]
    fields_human = {
        "booking": "supporting reference",
        "arrival": "dock ETA",
        "quantity": "quantity",
        "date": "date",
        "revision": "drawing revision",
        "currency": "currency",
        "terms": "freight terms",
    }
    if evidence["conditional"]:
        result = "The reply contains a condition. Keep the existing commitment in force."
    else:
        result = "Check the reply against its supporting documents."
    if absent:
        result += " Still to verify — " + ", ".join(fields_human[f] for f in absent) + "."
    else:
        result += " The expected fields appear present. Buyer confirmation is still required."
    return {"detail": result, "signals": evidence, "missing": absent}


def correction(supplier, part, q):
    msg = f"Hi {supplier['person']}, "
    if q.get("reviewed"):
        msg += (
            f"your quotation for {q['vendor']} covers rev {q['quoted']}. New orders from {q['effective']} "
            f"require rev {q['required']}. Please send corrected written terms for rev {q['required']} and confirm "
            f"the price at the current {q['currentShare']:.0%} allocation and the proposed {q['minimumShare']:.0%} tier. "
        )
    else:
        msg += f"please confirm the latest released drawing and send a current quotation for {part}. "
    return (
        msg
        + "Include available weekly capacity, price, currency, freight terms, expiry and a route independent of the current origin. No award or order is authorized."
    )
