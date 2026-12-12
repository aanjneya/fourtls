"""Real autonomous order agent: live LLM parsing, parallel SMTP RFQs, IMAP polling,
competitive counter-offers, and buyer-approved PO confirmation emails.

No simulated supplier replies. Requires live LLM + SMTP/IMAP configuration in .env.
"""
from __future__ import annotations

import re
import threading
import time
from datetime import date, datetime, timedelta, timezone
from typing import Any, Literal, Optional
from uuid import uuid4

from pydantic import BaseModel, Field
from sqlalchemy.orm.attributes import flag_modified
from sqlmodel import select

from ..core import events, fx, llm, mail, models as m, policy, trace
from ..core.config import get_settings
from ..core.store import latest_by, session
from . import revisions

COMPETITIVE_WAIT_SECONDS = 90
POLL_INTERVAL_SECONDS = 15
MAX_NEGOTIATION_ROUNDS = 4

_poller_lock = threading.Lock()
_reply_poll_lock = threading.Lock()
_poller_started = False


class LiveConfigError(RuntimeError):
    """Raised when live LLM or SMTP/IMAP settings are missing."""

    def __init__(self, message: str, missing: list[str]):
        super().__init__(message)
        self.missing = missing


class UnmatchedCatalogError(ValueError):
    """Raised when a prompt does not match an Acme catalog part and no custom email is given."""

    def __init__(self, message: str, catalog_parts: list[dict[str, str]]):
        super().__init__(message)
        self.catalog_parts = catalog_parts


# ---------------------------------------------------------------------------
# Structured LLM schemas
# ---------------------------------------------------------------------------
class ParsedOrderLLM(BaseModel):
    part_id: Optional[str] = None
    part_name: str
    category: str = "Component"
    quantity: int = Field(gt=0)
    target_unit_price: Optional[float] = None
    currency: str = "EUR"
    max_lead_days: Optional[int] = None
    target_date: Optional[str] = None
    urgency: Literal["standard", "urgent"] = "standard"


class ParsedSupplierReplyLLM(BaseModel):
    unit_price: Optional[float] = None
    currency: Optional[str] = None
    lead_days: Optional[int] = None
    revision_confirmed: Optional[bool] = None
    accepted_terms: bool = False
    final_offer: bool = False
    needs_clarification: bool = False
    clarification_question: str = ""
    summary: str = ""


# ---------------------------------------------------------------------------
# Parsing helpers
# ---------------------------------------------------------------------------
_SYNONYMS: dict[str, list[str]] = {
    "CMP-ECP-001": ["mcb-48", "mcb48", "mcb 48", "48v board", "48v control", "ecp-48", "ecp-hv", "high voltage board", "control board"],
    "CMP-ECP-002": ["mcb-12", "mcb12", "mcb 12", "12v board", "12v control", "ecp-12"],
    "CMP-ECP-003": ["impeller", "impellers", "pps gf40", "gf40"],
    "CMP-ECP-004": ["rotor", "rotors", "rotor assembly"],
    "CMP-ECP-005": ["pump housing", "housings", "housing", "die-cast housing"],
    "CMP-ECP-006": ["mounting bracket", "mounting brackets"],
    "CMP-ECP-007": ["hv pump housing", "cooling jacket", "hv housing"],
    "CMP-ECP-008": ["type label", "type labels", "pet label"],
    "CMP-ECP-009": ["shipping carton", "shipping cartons", "carton", "cartons", "box", "boxes"],
    "CMP-ECP-010": ["leaflet", "leaflets", "installation leaflet", "manual"],
    "CMP-ECP-011": ["warning label", "warning labels", "hv warning"],
    "CMP-MAG-005": ["magnet", "magnets", "ndfeb", "n42sh"],
}

_MONTHS = {
    "jan": 1, "january": 1, "feb": 2, "february": 2, "mar": 3, "march": 3,
    "apr": 4, "april": 4, "may": 5, "jun": 6, "june": 6, "jul": 7, "july": 7,
    "aug": 8, "august": 8, "sep": 9, "sept": 9, "september": 9,
    "oct": 10, "october": 10, "nov": 11, "november": 11, "dec": 12, "december": 12,
}

_QTY_RE = re.compile(r"\b(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?\s*[kK]|\d{2,7})\b")
_PRICE_RE = re.compile(
    r"(?:under|below|max|at|target|<=|around|~|price\s+of|offer\s+of)?\s*"
    r"(CNY|USD|EUR|PLN|INR|GBP|RMB|€|\$|¥)\s*(\d{1,3}(?:,\d{3})*(?:\.\d+)?|\d+(?:\.\d+)?)|"
    r"(\d{1,3}(?:,\d{3})*(?:\.\d+)?|\d+(?:\.\d+)?)\s*(CNY|USD|EUR|PLN|INR|GBP|RMB|€|\$|¥)",
    re.I,
)
_DAYS_RE = re.compile(r"(?:under|within|in|max|<=|less than|lead\s*time\s*(?:of|:)?)?\s*(\d{1,3})\s*(?:days?|d\b)", re.I)
_WEEKS_RE = re.compile(r"(?:under|within|in|max|<=|less than)?\s*(\d{1,2})\s*(?:weeks?|wks?)", re.I)
_ISO_DATE_RE = re.compile(r"\b(20\d{2}-\d{2}-\d{2})\b")
_MONTH_DAY_RE = re.compile(
    r"\bby\s+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|"
    r"jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)"
    r"\s+(\d{1,2})(?:st|nd|rd|th)?(?:\s+(20\d{2}))?\b",
    re.I,
)
_DAY_MONTH_RE = re.compile(
    r"\bby\s+(\d{1,2})(?:st|nd|rd|th)?\s+"
    r"(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|"
    r"jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)"
    r"(?:\s+(20\d{2}))?\b",
    re.I,
)
_ORDER_TAG_RE = re.compile(r"\[(ORD-\d{8}-[A-Z0-9]+)\]")
_CURRENCY_MAP = {"€": "EUR", "$": "USD", "¥": "CNY", "RMB": "CNY"}
_RISK_ORDER = {"AAA": 1, "AA": 2, "A": 3, "BBB": 4, "BB": 5, "B": 6, "CCC": 7}


def _now_iso() -> str:
    return m.utcnow().isoformat()


def _new_order_id() -> str:
    return f"ORD-{date.today().strftime('%Y%m%d')}-{uuid4().hex[:6].upper()}"


def _to_eur(amount: float, currency: str, rates: dict[str, float]) -> float:
    cur = (currency or "EUR").upper()
    rate = rates.get(cur)
    if not rate or rate <= 0:
        return round(amount, 2)
    return round(amount / rate, 2)


def _extract_quantity(prompt: str, default_qty: int = 10000) -> int:
    cleaned = re.sub(r"\b(?:CMP|MCB|ECP|SUP|ECN|PO|WLT|ORD)[-\s]?\w+\b", " ", prompt, flags=re.I)
    cleaned = _PRICE_RE.sub(" ", cleaned)
    cleaned = _DAYS_RE.sub(" ", cleaned)
    cleaned = _WEEKS_RE.sub(" ", cleaned)
    cleaned = _ISO_DATE_RE.sub(" ", cleaned)
    cleaned = _MONTH_DAY_RE.sub(" ", cleaned)
    cleaned = _DAY_MONTH_RE.sub(" ", cleaned)
    cleaned = re.sub(r"\b\d+\s*[x×]\s*\d+(?:\s*[x×]\s*\d+)*\b", " ", cleaned, flags=re.I)
    for match in _QTY_RE.finditer(cleaned):
        raw = match.group(1).replace(",", "").strip()
        try:
            val = int(round(float(raw[:-1]) * 1000)) if raw.lower().endswith("k") else int(float(raw))
            if 1 <= val <= 10_000_000:
                return val
        except ValueError:
            continue
    return default_qty


def _extract_price_and_currency(text: str) -> tuple[Optional[float], Optional[str]]:
    match = _PRICE_RE.search(text)
    if not match:
        return None, None
    if match.group(1) and match.group(2):
        cur_raw, num_raw = match.group(1), match.group(2)
    else:
        num_raw, cur_raw = match.group(3), match.group(4)
    cur = _CURRENCY_MAP.get(cur_raw.upper(), cur_raw.upper())
    try:
        return float(num_raw.replace(",", "")), cur
    except ValueError:
        return None, cur


def _extract_deadline(text: str) -> tuple[Optional[str], Optional[int]]:
    today = date.today()
    max_days: Optional[int] = None
    target_date: Optional[str] = None

    days_match = _DAYS_RE.search(text)
    if days_match:
        max_days = max(1, min(365, int(days_match.group(1))))
        target_date = (today + timedelta(days=max_days)).isoformat()
    else:
        weeks_match = _WEEKS_RE.search(text)
        if weeks_match:
            max_days = max(7, min(365, int(weeks_match.group(1)) * 7))
            target_date = (today + timedelta(days=max_days)).isoformat()

    iso_match = _ISO_DATE_RE.search(text)
    if iso_match:
        target_date = iso_match.group(1)
        try:
            delta = (date.fromisoformat(target_date) - today).days
            if delta > 0 and max_days is None:
                max_days = delta
        except ValueError:
            pass
    else:
        md_match = _MONTH_DAY_RE.search(text)
        dm_match = _DAY_MONTH_RE.search(text)
        if md_match or dm_match:
            if md_match:
                month = _MONTHS[md_match.group(1).lower()]
                day = int(md_match.group(2))
                explicit_year = int(md_match.group(3)) if md_match.group(3) else None
            else:
                day = int(dm_match.group(1))
                month = _MONTHS[dm_match.group(2).lower()]
                explicit_year = int(dm_match.group(3)) if dm_match.group(3) else None
            day = min(28 if month == 2 else 30, max(1, day))
            year = explicit_year or (today.year if (month, day) >= (today.month, today.day) else today.year + 1)
            parsed = date(year, month, day)
            target_date = parsed.isoformat()
            delta = (parsed - today).days
            if delta > 0 and max_days is None:
                max_days = delta

    return target_date, max_days


def _match_material(materials: list[m.Material], prompt: str) -> Optional[m.Material]:
    lower = prompt.casefold()
    for mat in materials:
        if mat.component_id.casefold() in lower:
            return mat
    best_id, best_len = None, 0
    for comp_id, phrases in _SYNONYMS.items():
        for phrase in phrases:
            if phrase in lower and len(phrase) > best_len:
                best_id, best_len = comp_id, len(phrase)
    if best_id:
        for mat in materials:
            if mat.component_id == best_id:
                return mat
    prompt_tokens = {
        tok for tok in re.findall(r"[a-z0-9]{3,}", lower)
        if tok not in {"order", "need", "want", "units", "pcs", "for", "from", "under", "hamburg", "plant", "acme", "urgently", "fast", "days"}
    }
    best_mat, best_hits = None, 0
    for mat in materials:
        desc_tokens = set(re.findall(r"[a-z0-9]{3,}", mat.description.casefold()))
        hits = len(prompt_tokens & desc_tokens)
        if hits > best_hits:
            best_mat, best_hits = mat, hits
    return best_mat if best_hits >= 2 else None


def _custom_item_title(prompt: str) -> str:
    cleaned = re.sub(r"^\s*(?:please\s+)?(?:order|source|buy|procure|get|we\s+need|i\s+need)\s+", "", prompt.strip(), flags=re.I)
    cleaned = _PRICE_RE.sub("", cleaned)
    cleaned = _DAYS_RE.sub("", cleaned)
    cleaned = _WEEKS_RE.sub("", cleaned)
    cleaned = _ISO_DATE_RE.sub("", cleaned)
    cleaned = _MONTH_DAY_RE.sub("", cleaned)
    cleaned = re.sub(r"\b\d{1,3}(?:,\d{3})+|\b\d+(?:\.\d+)?\s*[kK]\b|\b\d+\b", "", cleaned)
    cleaned = re.sub(r"\b(?:for|by|under|below|at|with|in|urgently|asap|fast|units?|pcs?|pieces?)\b.*$", "", cleaned, flags=re.I)
    cleaned = " ".join(cleaned.split()).strip(" ,.-")
    return (cleaned[:1].upper() + cleaned[1:80]) if cleaned else "Custom Order"


# ---------------------------------------------------------------------------
# Live configuration status (strict — no silent mock fallback)
# ---------------------------------------------------------------------------
def live_status() -> dict[str, Any]:
    s = get_settings()
    llm_ready = bool(s.openai_api_key or s.anthropic_api_key)
    mail_ready = mail.is_configured()
    missing: list[str] = []
    if s.mock_mode:
        missing.append("MOCK_MODE=false")
    if not s.chaser_send:
        missing.append("CHASER_SEND=true")
    if not llm_ready:
        missing.append("OPENAI_API_KEY (or ANTHROPIC_API_KEY)")
    if not s.mail_address:
        missing.append("MAIL_ADDRESS")
    if not s.mail_password:
        missing.append("MAIL_PASSWORD")
    if not s.smtp_host:
        missing.append("SMTP_HOST")
    if not s.imap_host:
        missing.append("IMAP_HOST")

    with session() as db:
        materials = latest_by(db.exec(select(m.Material)).all(), "component_id")
        catalog_parts = [{"id": x.component_id, "name": x.description} for x in materials]

    return {
        "ready": not missing,
        "mock_mode": s.mock_mode,
        "chaser_send": s.chaser_send,
        "llm_ready": llm_ready,
        "llm_provider": llm.provider() if llm_ready else "none",
        "mail_ready": mail_ready,
        "mail_address": s.mail_address or "",
        "missing": missing,
        "catalog_parts": catalog_parts,
    }


def _require_live() -> None:
    status = live_status()
    if not status["ready"]:
        raise LiveConfigError(
            "Live ordering requires real LLM and SMTP/IMAP email credentials in .env. Missing: "
            + ", ".join(status["missing"]),
            status["missing"],
        )


def _append_notification(order: m.AutonomousOrder, stage: str, title: str, detail: str, tone: str = "info") -> None:
    items = list(order.notifications or [])
    items.append({
        "id": f"ntf-{uuid4().hex[:8]}",
        "at": _now_iso(),
        "stage": stage,
        "title": title,
        "detail": detail,
        "tone": tone,
    })
    order.notifications = items
    order.unread = True


# ---------------------------------------------------------------------------
# Stage 1 & 2: Parse prompt against Acme catalog & evaluate real suppliers
# ---------------------------------------------------------------------------
def parse_order_prompt(db, prompt: str, *, custom_email: Optional[str] = None) -> dict[str, Any]:
    materials = latest_by(db.exec(select(m.Material)).all(), "component_id")
    matched = _match_material(materials, prompt)
    parser_source = "rules"

    qty = _extract_quantity(prompt, default_qty=25000 if matched else 500)
    target_price, currency = _extract_price_and_currency(prompt)
    target_date, max_lead_days = _extract_deadline(prompt)
    urgency: Literal["standard", "urgent"] = (
        "urgent"
        if any(w in prompt.casefold() for w in ("urgent", "urgently", "asap", "rush", "fast", "expedite"))
        or (max_lead_days is not None and max_lead_days <= 40)
        else "standard"
    )

    # Only spend an LLM parse call if deterministic matching didn't already identify an Acme BOM part
    if not llm.is_mock() and not matched:
        catalog = "\n".join(f"- {x.component_id}: {x.description} ({x.category}, rev {x.drawing_rev})" for x in materials)
        llm_prompt = (
            f"Procurement request:\n{prompt}\n\n"
            f"Acme indexed BOM materials:\n{catalog}\n\n"
            "Extract the structured order spec. Set part_id to an exact Acme component_id ONLY if it clearly matches; "
            "otherwise leave part_id null and give a concise part_name."
        )
        try:
            extracted = llm.extract(
                llm_prompt,
                ParsedOrderLLM,
                agent="order_agent",
                task="order_parse",
                system="You are Walter, a precise manufacturing procurement analyst.",
            )
            if extracted:
                parser_source = "llm"
                if extracted.part_id:
                    found = next((x for x in materials if x.component_id == extracted.part_id), None)
                    if found:
                        matched = found
                qty = extracted.quantity or qty
                target_price = extracted.target_unit_price if extracted.target_unit_price is not None else target_price
                currency = extracted.currency or currency
                max_lead_days = extracted.max_lead_days if extracted.max_lead_days is not None else max_lead_days
                target_date = extracted.target_date or target_date
                urgency = extracted.urgency
        except Exception:
            pass

    if not matched and not (custom_email and "@" in custom_email):
        catalog_parts = [{"id": x.component_id, "name": x.description} for x in materials]
        raise UnmatchedCatalogError(
            "This request didn't match an indexed Acme component. Describe an Acme part (e.g. impellers, MCB-48 boards, shipping cartons) or provide a real supplier email address.",
            catalog_parts,
        )

    policy_checks: list[dict[str, Any]] = []
    evidence: list[str] = []
    required_revision: Optional[str] = None

    if matched:
        is_custom = False
        part_id = matched.component_id
        part_name = matched.description
        category = matched.category or "Component"
        required_revision = matched.drawing_rev or None
        if matched.source:
            evidence.append(matched.source)

        if not currency:
            spm = db.exec(select(m.SupplierPartMap).where(m.SupplierPartMap.component_id == part_id)).first()
            currency = (spm.currency if spm and spm.currency else "EUR").upper()

        ecns = revisions.revisions(db).get(part_id, [])
        check_date = date.fromisoformat(target_date) if target_date else (date.today() + timedelta(days=30))
        active_ecn = revisions.required(ecns, max(check_date, date(2026, 12, 14)))
        if active_ecn:
            required_revision = active_ecn.rev_new
            policy_checks.append({
                "code": active_ecn.change_id,
                "label": f"{active_ecn.change_id} mandates rev. {active_ecn.rev_new}",
                "detail": (
                    f"Effective {active_ecn.effective_from.isoformat()}, all new {part_id} orders require "
                    f"drawing rev. {active_ecn.rev_new}. Enforced in all outbound RFQs."
                ),
                "severity": "warning",
                "source": active_ecn.source,
            })
            if active_ecn.source:
                evidence.append(active_ecn.source)
    else:
        is_custom = True
        part_name = _custom_item_title(prompt)
        slug = re.sub(r"[^A-Z0-9]+", "-", part_name.upper()).strip("-")[:18] or "CUSTOM"
        part_id = f"CUSTOM-{slug}"
        category = "Direct Email RFQ"
        currency = (currency or "EUR").upper()

    return {
        "raw_prompt": prompt.strip(),
        "part_id": part_id,
        "part_name": part_name,
        "category": category,
        "is_custom_item": is_custom,
        "quantity": qty,
        "target_unit_price": target_price,
        "currency": currency,
        "target_date": target_date,
        "max_lead_days": max_lead_days,
        "required_revision": required_revision,
        "urgency": urgency,
        "policy_checks": policy_checks,
        "evidence": list(dict.fromkeys(e for e in evidence if e)),
        "parser_source": parser_source,
        "phase": "rfq",  # rfq -> counter -> ready
        "first_reply_at": None,
        "threads": {},  # supplier_id -> {email, name, contact_name, message_ids, outbox_ids, last_reply_mid, reply_count, offer}
    }


def evaluate_suppliers(db, spec: dict[str, Any], *, custom_email: Optional[str] = None) -> list[dict[str, Any]]:
    rates, _, _ = fx.get_ecb_rates()
    part_id = spec["part_id"]
    max_lead = spec.get("max_lead_days")
    urgency = spec.get("urgency", "standard")
    req_rev = spec.get("required_revision")

    if spec["is_custom_item"] and custom_email:
        email_addr = custom_email.strip()
        cur = spec.get("currency") or "EUR"
        base_price = float(spec.get("target_unit_price") or 10.0)
        return [{
            "supplier_id": "DIRECT-EMAIL",
            "name": email_addr.split("@")[0].replace(".", " ").title(),
            "city": "",
            "country": "",
            "contact_name": email_addr.split("@")[0],
            "contact_email": email_addr,
            "on_time_pct": None,
            "avg_slip_days": None,
            "lead_days": max_lead or 30,
            "unit_price": base_price,
            "currency": cur,
            "unit_price_eur": _to_eur(base_price, cur, rates),
            "risk_rating": "N/A",
            "qualification": "direct_email",
            "score": 80.0,
            "selected": True,
            "rationale": f"Direct live RFQ recipient ({email_addr}).",
            "warnings": [],
            "is_discovered": False,
        }]

    links = db.exec(select(m.SupplierPartMap).where(m.SupplierPartMap.component_id == part_id)).all()
    suppliers = {s.supplier_id: s for s in db.exec(select(m.Supplier)).all()}
    profiles = {p.supplier_id: p for p in db.exec(select(m.SupplierProfile)).all()}
    risks: dict[str, m.RiskScore] = {}
    for row in db.exec(select(m.RiskScore).where(m.RiskScore.entity_type == "supplier").order_by(m.RiskScore.id)).all():
        risks[row.entity_id] = row

    documents = latest_by(db.exec(select(m.Document)).all(), "path")
    link_map = {part_id: {l.supplier_id: l for l in links}}
    quote_warns = revisions.quote_checks(db, documents, link_map, revisions.revisions(db)).get(part_id, [])
    warn_by_supplier: dict[str, list[str]] = {}
    for sup_id, _, _, text in quote_warns:
        warn_by_supplier.setdefault(sup_id, []).append(text)

    raw_candidates: list[dict[str, Any]] = []
    for link in links:
        sup = suppliers.get(link.supplier_id)
        if not sup or not sup.contact_email:
            continue
        prof = profiles.get(link.supplier_id)
        risk = risks.get(link.supplier_id)

        unit_price = link.unit_price
        currency = link.currency or sup.currency or spec["currency"] or "EUR"
        if not unit_price or unit_price <= 0:
            po = db.exec(
                select(m.PurchaseOrder)
                .where(m.PurchaseOrder.supplier_id == sup.supplier_id, m.PurchaseOrder.material_id == part_id)
                .order_by(m.PurchaseOrder.order_date.desc())
            ).first()
            if po and po.unit_price:
                unit_price = po.unit_price
                currency = po.currency or currency
        unit_price = round(float(unit_price or 10.0), 4)
        unit_price_eur = _to_eur(unit_price, currency, rates)
        lead_days = int(link.lead_time_days or 45)
        on_time = round(float(prof.on_time_pct), 1) if prof and prof.on_time_pct is not None else None
        avg_slip = round(float(prof.avg_slip_days), 1) if prof and prof.avg_slip_days is not None else None
        risk_rating = risk.rating if risk and risk.rating else "BBB"

        warnings: list[str] = list(warn_by_supplier.get(sup.supplier_id, []))
        if sup.qualification_status and sup.qualification_status.lower() != "qualified":
            warnings.append(f"Qualification: {sup.qualification_status}")
        if max_lead is not None and lead_days > max_lead:
            warnings.append(f"Standard lead time ({lead_days}d) > {max_lead}d target")
        if sup.supplier_id == "SUP-0029" and part_id == "CMP-ECP-003" and req_rev == "C" and not warnings:
            warnings.append("2027 quote is rev. B; ECN-2026-118 mandates rev. C")

        raw_candidates.append({
            "supplier_id": sup.supplier_id,
            "name": sup.name,
            "city": sup.city or "",
            "country": sup.country or "",
            "contact_name": sup.contact_name or "Sales Team",
            "contact_email": sup.contact_email,
            "on_time_pct": on_time,
            "avg_slip_days": avg_slip,
            "lead_days": lead_days,
            "unit_price": unit_price,
            "currency": currency,
            "unit_price_eur": unit_price_eur,
            "risk_rating": risk_rating,
            "qualification": sup.qualification_status or "qualified",
            "warnings": warnings,
            "is_discovered": False,
        })

    if not raw_candidates:
        raise ValueError(f"No mapped suppliers with a real email address found for {part_id}.")

    min_eur = min(c["unit_price_eur"] for c in raw_candidates)
    for cand in raw_candidates:
        score = 65.0 + 16.0 * (min_eur / max(cand["unit_price_eur"], 0.0001))
        if cand["on_time_pct"] is not None:
            score += (cand["on_time_pct"] - 70.0) * 0.4
        if max_lead is not None:
            if cand["lead_days"] <= max_lead:
                score += 20.0 if urgency == "urgent" else 12.0
            else:
                score -= min(28.0, (cand["lead_days"] - max_lead) * (0.7 if urgency == "urgent" else 0.3))
        score += (4 - _RISK_ORDER.get(cand["risk_rating"], 4)) * 3.0
        if cand["qualification"].lower() != "qualified":
            score -= 15.0
        if any("rev." in w.lower() or "ecn" in w.lower() for w in cand["warnings"]):
            score -= 12.0
        cand["score"] = round(max(10.0, min(99.0, score)), 1)
        cand["selected"] = False
        cand["rationale"] = f"Emailed live RFQ ({cand['contact_email']})"

    raw_candidates.sort(key=lambda c: (-c["score"], c["unit_price_eur"]))
    return raw_candidates


# ---------------------------------------------------------------------------
# Real Email Drafting & SMTP Dispatch
# ---------------------------------------------------------------------------
def _draft_rfq_body(order_id: str, spec: dict[str, Any], cand: dict[str, Any]) -> str:
    rev = spec.get("required_revision")
    rev_clause = f" to drawing rev. {rev}" if rev else ""
    raw_prompt = (spec.get("raw_prompt") or "").strip()
    target_p = spec.get("target_unit_price")
    price_clause = f" Our target unit price is around {spec['currency']} {target_p:g}." if target_p else ""
    date_clause = f" Required delivery by {spec['target_date']}." if spec.get("target_date") else ""
    lead_clause = (
        f" We need delivery within {spec['max_lead_days']} days."
        if spec.get("max_lead_days") and not spec.get("target_date")
        else ""
    )
    notes_clause = f"\nAdditional buyer requirements: {raw_prompt}" if raw_prompt else ""

    fallback = (
        f"Hello {cand['contact_name']},\n\n"
        f"Acme Corporation GmbH (Hamburg plant) is requesting a firm quotation for "
        f"{spec['quantity']:,} units of {spec['part_name']} ({spec['part_id']}){rev_clause}."
        f"{price_clause}{date_clause}{lead_clause}{notes_clause}\n\n"
        f"Please reply with your firm unit price, currency, lead time in days, and written confirmation "
        f"that you can meet all requested specifications{f' (including drawing rev. {rev})' if rev else ''}.\n\n"
        f"Reference: {order_id}\n"
        f"Best regards,\n"
        f"Acme Procurement Team (via Walter)"
    )
    if llm.is_mock():
        return fallback
    target_price_str = f"{spec['currency']} {target_p:g}" if target_p else "request best commercial rate"
    try:
        drafted = llm.complete(
            (
                f"Write a concise, professional procurement RFQ email from Acme Corporation GmbH (Hamburg plant) "
                f"to {cand['contact_name']} at {cand['name']}.\n"
                f"Order reference: {order_id}\n"
                f"Original buyer request (preserve ALL real specs like dimensions, materials, quantities, and dates, "
                f"but silently fix obvious spelling or date typos — e.g. '1st geb 2027' -> '1 February 2027'): {raw_prompt}\n"
                f"Matched catalog item: {spec['quantity']:,} units of {spec['part_name']} ({spec['part_id']})\n"
                f"Required drawing revision: {rev or 'current'}\n"
                f"Target price: {target_price_str}\n"
                f"Required delivery date: {spec.get('target_date') or 'earliest available'}\n"
                "Explicitly include any custom specifications (such as dimensions) from the buyer request with typos cleaned up, "
                "and ask for firm unit price, currency, lead time in days, and confirmation of all specs. "
                "Keep it under 130 words, plain text, no subject line."
            ),
            agent="order_agent",
            task="order_rfq_draft",
            system="You are Walter, Acme's procurement agent. Be concise, accurate, and never drop buyer specifications.",
        )
        return drafted.strip() if drafted and drafted.strip() else fallback
    except Exception:
        return fallback


def _draft_counter_body(
    order_id: str,
    spec: dict[str, Any],
    winner: dict[str, Any],
    winner_offer: dict[str, Any],
    competing_offer: Optional[dict[str, Any]],
    target_price: float,
    target_days: int,
    instruction: str = "",
    history: Optional[list[dict[str, Any]]] = None,
) -> str:
    cur = winner_offer.get("currency") or winner["currency"]
    offered_p = winner_offer.get("unit_price") or winner["unit_price"]
    offered_d = winner_offer.get("lead_days") or winner["lead_days"]
    rev = spec.get("required_revision")
    raw_prompt = (spec.get("raw_prompt") or "").strip()
    target_date = spec.get("target_date")
    same_lead = target_days >= offered_d

    leverage = []
    if competing_offer and competing_offer.get("unit_price"):
        leverage.append(
            f"a competing quotation at {competing_offer.get('currency', cur)} {competing_offer['unit_price']:g}/unit"
            + (f" ({competing_offer['lead_days']}d)" if competing_offer.get("lead_days") else "")
        )
    if winner.get("on_time_pct") is not None and winner["on_time_pct"] < 92:
        leverage.append(f"historical on-time delivery of {winner['on_time_pct']:.1f}%")
    if rev:
        leverage.append(f"mandatory drawing rev. {rev} compliance")
    leverage_str = ", ".join(leverage) if leverage else "our consolidated volume commitment"

    lead_clause = (
        f"Your {offered_d}-day lead time works well for our {target_date} deadline."
        if same_lead and target_date
        else (f"Your {offered_d}-day lead time works for us." if same_lead else f"Could you also pull delivery in to {target_days} days?")
    )
    spec_note = f" Please also confirm all requested details ({raw_prompt})." if raw_prompt else ""

    fallback = (
        f"Hello {winner['contact_name']},\n\n"
        f"Thank you for your reply on {spec['quantity']:,} × {spec['part_name']} ({order_id}). {lead_clause}\n\n"
        f"Given {leverage_str}, could you meet {cur} {target_price:g}/unit?{spec_note} "
        f"If you can confirm these terms in writing, we are ready to move straight to buyer PO approval.\n\n"
        f"Best regards,\nAcme Procurement Team (via Walter)"
    )
    if llm.is_mock():
        return fallback
    convo_lines = []
    for turn in (history or [])[-4:]:
        convo_lines.append(f"[{turn.get('actor_name', turn.get('sender'))}]: {(turn.get('text') or '')[:450]}")
    convo_block = "\n\n".join(convo_lines) if convo_lines else "(no prior turns)"
    try:
        drafted = llm.complete(
            (
                f"Write a concise, natural, polite procurement counter-offer email to {winner['contact_name']} at {winner['name']}.\n"
                f"Order: {order_id} · {spec['quantity']:,} × {spec['part_name']} ({spec['part_id']})\n"
                f"Original buyer request (fix any obvious typos like '1st geb 2027' -> '1 February 2027'): {raw_prompt}\n"
                f"Buyer deadline: {target_date or 'standard'}\n"
                f"Recent email thread:\n{convo_block}\n\n"
                f"Supplier's current standing offer: {cur} {offered_p:g}/unit, {offered_d} days.\n"
                f"Lead time stance: {lead_clause}\n"
                f"Negotiation leverage: {leverage_str}\n"
                f"{f'Tactic for this round: {instruction}' if instruction else ''}\n"
                f"Counter target: {cur} {target_price:g}/unit and {target_days} days.\n"
                "IMPORTANT: Directly answer any open questions the supplier asked in their last email (such as clarifying a date typo or confirming units in mm). "
                "Do NOT repeat the exact wording of previous rounds, do NOT mention other suppliers by name, and do NOT ask for a shorter lead time if their lead time already meets our deadline. "
                "Keep it under 130 words, plain text, no subject line."
            ),
            agent="order_agent",
            task="order_counter_draft",
            system="You are Walter, Acme's procurement negotiator. Read the thread carefully, answer supplier questions directly, and never repeat yourself.",
        )
        return drafted.strip() if drafted and drafted.strip() else fallback
    except Exception:
        return fallback


def _send_and_record_email(
    db,
    *,
    supplier_id: str,
    to_email: str,
    subject: str,
    body: str,
    in_reply_to: str = "",
) -> m.OutboxMessage:
    msg_id = mail.new_message_id()
    mail.send(to_email, subject, body, message_id=msg_id, in_reply_to=in_reply_to)
    row = m.OutboxMessage(
        supplier_id=supplier_id,
        to_email=to_email,
        language="EN",
        subject=subject,
        body=body,
        body_en=body,
        status="sent",
        sent_at=m.utcnow(),
        message_id=msg_id,
        run_id=trace.current_run_id() or trace.new_run_id(),
    )
    db.add(row)
    db.flush()
    return row


def _parse_supplier_reply(body: str, fallback_currency: str, fallback_price: float, fallback_days: int) -> dict[str, Any]:
    # Split sentences so negated buyer counter-offers ("I cannot accept EUR 0.3948 or 19 days")
    # are not mistaken for the supplier's actual active quotation ("Our quotation remains EUR 0.42... 21 days").
    sentences = [s.strip() for s in re.split(r"(?<=[.!?\n])\s+", body.strip()) if s.strip()]
    neg_re = re.compile(r"\b(?:cannot|can't|unable to|decline|declined|reject|not able to|won't|will not)\b", re.I)
    tooling_re = re.compile(r"\b(?:tool(?:ing)?|insert|mould|mold|nre|setup|one[-\s]?time)\b", re.I)
    active_sentences = [s for s in sentences if not neg_re.search(s) and not tooling_re.search(s)]
    search_text = " ".join(active_sentences) if active_sentences else ""

    price, cur = _extract_price_and_currency(search_text) if search_text else (None, None)
    _, days = _extract_deadline(search_text or body)
    lower = body.casefold()
    has_explicit_price = price is not None
    asks_question = ("?" in body) or any(
        w in lower for w in ("please confirm whether", "could you clarify", "please clarify", "did you mean", "please confirm if", "please send the rev")
    )
    needs_clarification = asks_question and not has_explicit_price
    clarification_q = next((s for s in sentences if "?" in s or "confirm" in s.lower() or "clarify" in s.lower() or "please send" in s.lower()), "") if needs_clarification else ""
    rejected = bool(neg_re.search(body))
    accepted = (not rejected) and (not needs_clarification) and any(
        w in lower for w in ("we accept", "we can confirm", "agreed", "approved", "confirm the", "can meet", "best and final")
    )
    final_offer = any(
        w in lower for w in ("best and final", "final offer", "firm and final", "floor price", "lowest we can", "quotation remains", "price remains")
    )
    rev_ok: Optional[bool] = None
    if "rev" in lower:
        rev_blocked = any(
            p in lower for p in ("have not received", "haven't received", "rev b only", "rev. b only", "to acme drawing rev. b", "cannot confirm rev", "not available")
        )
        rev_ok = not rev_blocked

    summary = sentences[0][:180] if sentences else "Supplier replied"

    if not llm.is_mock():
        try:
            res = llm.extract(
                (
                    f"Extract the supplier's ACTUAL active per-unit commercial offer from this email reply:\n\n{body}\n\n"
                    f"CRITICAL:\n"
                    f"- Do NOT extract numbers from rejected buyer counter-offers (e.g. 'I cannot accept EUR 0.3948 or 19 days').\n"
                    f"- Do NOT confuse one-time tooling / mold / insert / NRE charges (e.g. 'tool insert cost is USD 18,000') with a per-unit price!\n"
                    f"- If the supplier has NOT quoted a per-unit price yet (e.g. asks for drawings/clarification first), leave unit_price=null and set needs_clarification=true.\n"
                    f"- Set revision_confirmed=false if they do not have or cannot yet build to the required drawing revision.\n"
                    f"- Set accepted_terms=true if they accepted the buyer's counter-offer.\n"
                    f"- Set final_offer=true ONLY if they explicitly state this is their final/floor price or firmly refuse any further discount.\n"
                    f"Default currency if implied: {fallback_currency}."
                ),
                ParsedSupplierReplyLLM,
                agent="order_agent",
                task="order_parse_reply",
                system="Extract only the supplier's active per-unit commercial terms. Never confuse tooling costs with unit prices.",
            )
            if res:
                price = res.unit_price
                has_explicit_price = res.unit_price is not None
                cur = (res.currency or cur or fallback_currency).upper()
                days = res.lead_days if res.lead_days is not None else days
                rev_ok = res.revision_confirmed if res.revision_confirmed is not None else rev_ok
                accepted = res.accepted_terms
                final_offer = res.final_offer
                needs_clarification = res.needs_clarification or (not has_explicit_price and asks_question)
                clarification_q = res.clarification_question or clarification_q
                summary = res.summary or summary
        except Exception:
            pass

    return {
        "unit_price": round(float(price), 4) if price is not None else (None if needs_clarification else fallback_price),
        "has_price": has_explicit_price,
        "currency": (cur or fallback_currency).upper(),
        "lead_days": int(days) if days is not None else fallback_days,
        "revision_confirmed": rev_ok,
        "accepted_terms": accepted,
        "final_offer": final_offer,
        "needs_clarification": needs_clarification,
        "clarification_question": clarification_q,
        "summary": summary,
    }


def _draft_clarification_body(order_id: str, spec: dict[str, Any], cand: dict[str, Any], supplier_email: str) -> str:
    raw_prompt = (spec.get("raw_prompt") or "").strip()
    rev = spec.get("required_revision")
    fallback = (
        f"Hello {cand['contact_name']},\n\n"
        f"Thank you for flagging that. To clarify our request for {spec['quantity']:,} × {spec['part_name']} ({spec['part_id']}, {order_id}): "
        f"{raw_prompt}{f' (drawing rev. {rev})' if rev else ''}.\n\n"
        f"Please let us know your firm unit price, currency, and lead time once confirmed.\n\n"
        f"Best regards,\nAcme Procurement Team (via Walter)"
    )
    if llm.is_mock():
        return fallback
    try:
        drafted = llm.complete(
            (
                f"A supplier ({cand['contact_name']} at {cand['name']}) asked a clarification question on our RFQ:\n\n"
                f"{supplier_email}\n\n"
                f"Our order context:\n"
                f"- Order ref: {order_id}\n"
                f"- Part: {spec['quantity']:,} × {spec['part_name']} ({spec['part_id']}), drawing rev. {rev or 'current'}\n"
                f"- Original buyer request (note: fix any obvious typos like '1st geb 2027' -> '1 February 2027'): {raw_prompt}\n\n"
                "Write a concise, helpful reply directly answering every clarification question (e.g. confirming the intended date/spec), "
                "and ask them to send their firm unit price and lead time. Under 110 words, plain text, no subject line."
            ),
            agent="order_agent",
            task="order_clarification",
            system="You are Walter, Acme's procurement agent. Answer supplier clarification questions directly and accurately.",
        )
        return drafted.strip() if drafted and drafted.strip() else fallback
    except Exception:
        return fallback


def _build_proposal(spec: dict[str, Any], winner: dict[str, Any], opening_price: float, final_offer: dict[str, Any], evidence: list[str]) -> dict[str, Any]:
    rates, _, _ = fx.get_ecb_rates()
    cur = (final_offer.get("currency") or winner["currency"]).upper()
    qty = int(spec["quantity"])
    neg_price = float(final_offer.get("unit_price") or winner["unit_price"])
    lead_days = int(final_offer.get("lead_days") or winner["lead_days"])
    total_cost = round(neg_price * qty, 2)
    total_cost_eur = _to_eur(total_cost, cur, rates)
    savings_amount = round(max(0.0, (opening_price - neg_price) * qty), 2)
    savings_pct = round(max(0.0, ((opening_price - neg_price) / opening_price) * 100.0), 1) if opening_price > 0 else 0.0
    promised = (date.today() + timedelta(days=lead_days)).isoformat()
    approvers = policy.approvers_for(total_cost_eur) or ["Buyer"]

    return {
        "supplier_id": winner["supplier_id"],
        "supplier_name": winner["name"],
        "part_id": spec["part_id"],
        "part_name": spec["part_name"],
        "revision": spec.get("required_revision"),
        "quantity": qty,
        "opening_unit_price": opening_price,
        "negotiated_unit_price": neg_price,
        "currency": cur,
        "total_cost": total_cost,
        "total_cost_eur": total_cost_eur,
        "savings_amount": savings_amount,
        "savings_pct": savings_pct,
        "lead_days": lead_days,
        "promised_date": promised,
        "approvers": approvers,
        "policy_basis": f"PP-07 ({', '.join(approvers)} required for €{total_cost_eur:,.0f})",
        "evidence": list(dict.fromkeys([*spec.get("evidence", []), *evidence])),
        "po_number": None,
    }


# ---------------------------------------------------------------------------
# Competitive selection & counter-offer transition
# ---------------------------------------------------------------------------
def _advance_to_counter(db, order: m.AutonomousOrder) -> None:
    spec = dict(order.spec)
    threads = dict(spec.get("threads") or {})
    rates, _, _ = fx.get_ecb_rates()
    max_lead = spec.get("max_lead_days")
    urgency = spec.get("urgency", "standard")

    responded = []
    for cand in order.candidates:
        t = threads.get(cand["supplier_id"])
        if t and t.get("offer") and t["offer"].get("unit_price") is not None:
            offer = t["offer"]
            p_eur = _to_eur(float(offer["unit_price"]), offer["currency"], rates)
            d = int(offer["lead_days"])
            score = 70.0
            if cand.get("on_time_pct") is not None:
                score += (cand["on_time_pct"] - 70.0) * 0.35
            if max_lead is not None:
                score += (20.0 if urgency == "urgent" else 10.0) if d <= max_lead else -min(25.0, (d - max_lead) * 0.5)
            if offer.get("revision_confirmed") is False:
                score -= 35.0
            if not offer.get("has_price", True):
                score -= 40.0
            responded.append((cand, offer, p_eur, score))

    if not responded:
        raise ValueError("No supplier quotes received yet.")

    min_eur = min(x[2] for x in responded)
    ranked = sorted(
        [(cand, offer, score + 18.0 * (min_eur / max(p_eur, 0.0001))) for cand, offer, p_eur, score in responded],
        key=lambda x: -x[2],
    )
    winner, winner_offer, _ = ranked[0]
    competing_offer = ranked[1][1] if len(ranked) > 1 else None

    # Mark winner in candidates
    updated_candidates = []
    for cand in order.candidates:
        c = dict(cand)
        c["selected"] = c["supplier_id"] == winner["supplier_id"]
        if c["selected"]:
            c["rationale"] = f"Selected after live quotes: {winner_offer['currency']} {winner_offer['unit_price']:g}/unit, {winner_offer['lead_days']}d."
        updated_candidates.append(c)
    order.candidates = updated_candidates
    order.selected_supplier_id = winner["supplier_id"]
    order.selected_supplier_name = winner["name"]

    cur = winner_offer["currency"]
    offered_p = float(winner_offer["unit_price"])
    offered_d = int(winner_offer["lead_days"])
    prec = 2 if offered_p >= 0.1 else 4

    # Compute realistic counter target using competing quote or 6% improvement
    if competing_offer and competing_offer.get("currency") == cur and float(competing_offer["unit_price"]) < offered_p:
        target_p = round(float(competing_offer["unit_price"]) * 0.985, prec)
    else:
        target_p = round(offered_p * 0.94, prec)
    if spec.get("target_unit_price") and float(spec["target_unit_price"]) < offered_p:
        target_p = round(max(offered_p * 0.88, min(target_p, float(spec["target_unit_price"]))), prec)

    # Only push for faster delivery if the supplier misses the buyer's deadline or urgency is requested
    if max_lead is not None and offered_d <= max_lead and urgency != "urgent":
        target_d = offered_d
    elif max_lead is not None and offered_d > max_lead:
        target_d = max_lead
    elif urgency == "urgent":
        target_d = min(offered_d, max(7, int(round(offered_d * 0.88))))
    else:
        target_d = offered_d

    t_win = dict(threads[winner["supplier_id"]])
    subject = f"Re: RFQ — {spec['part_name']} ({spec['part_id']}) [{order.id}]"
    # Commit pending DB changes before calling OpenAI so trace.log never hits a SQLite write lock
    db.commit()
    body = _draft_counter_body(
        order.id, spec, winner, winner_offer, competing_offer, target_p, target_d, history=list(order.messages or [])
    )
    outbox = _send_and_record_email(
        db,
        supplier_id=winner["supplier_id"],
        to_email=winner["contact_email"],
        subject=subject,
        body=body,
        in_reply_to=t_win.get("last_reply_mid", ""),
    )

    t_win["outbox_ids"] = [*t_win.get("outbox_ids", []), outbox.id]
    t_win["message_ids"] = [*t_win.get("message_ids", []), outbox.message_id]
    t_win["opening_price"] = offered_p
    t_win["last_target_price"] = target_p
    t_win["last_target_days"] = target_d
    threads[winner["supplier_id"]] = t_win
    spec["threads"] = threads
    spec["phase"] = "counter"
    order.spec = spec
    flag_modified(order, "spec")
    order.outbox_id = outbox.id

    delta_pct = round(((target_p - offered_p) / offered_p) * 100.0, 1) if offered_p else 0.0
    counter_turn = {
        "id": f"msg-{uuid4().hex[:8]}",
        "round": 2,
        "sender": "walter",
        "actor_name": f"Walter → {winner['name']}",
        "text": body,
        "proposed_price": target_p,
        "currency": cur,
        "proposed_lead_days": target_d,
        "delta_pct": delta_pct,
        "citations": [f"Sent to {winner['contact_email']}"],
        "created_at": _now_iso(),
        "outbox_id": outbox.id,
    }
    order.messages = [*order.messages, counter_turn]
    order.status_message = f"Sent counter-offer to {winner['name']} ({cur} {target_p:g}/unit) — awaiting final reply…"
    order.updated_at = m.utcnow()
    _append_notification(
        order,
        "negotiating",
        f"Counter-offer emailed to {winner['name']}",
        f"Negotiating {cur} {offered_p:g} → {cur} {target_p:g}/unit ({target_d}d).",
        "active",
    )
    db.add(order)
    return ("counter_sent", order.status_message, {"order_id": order.id, "outbox_id": outbox.id})


# ---------------------------------------------------------------------------
# Public API functions
# ---------------------------------------------------------------------------
def _dispatch_rfqs(order_id: str) -> None:
    """Background worker: draft RFQs with live LLM and send real emails via SMTP."""
    try:
        with session() as db:
            order = db.get(m.AutonomousOrder, order_id)
            if not order or order.stage != "processing":
                return
            spec = dict(order.spec)
            candidates = list(order.candidates)

        # Draft & send outside DB write lock so SQLite never blocks concurrent polls
        sent_turns: list[dict[str, Any]] = []
        sent_outbox_specs: list[tuple[dict[str, Any], str, str, str]] = []
        for cand in candidates:
            subject = f"RFQ — {spec['part_name']} ({spec['part_id']}) [{order_id}]"
            body = _draft_rfq_body(order_id, spec, cand)
            msg_id = mail.new_message_id()
            mail.send(cand["contact_email"], subject, body, message_id=msg_id)
            sent_outbox_specs.append((cand, subject, body, msg_id))

        with session() as db:
            order = db.get(m.AutonomousOrder, order_id)
            if not order or order.stage == "cancelled":
                return
            spec = dict(order.spec)
            threads: dict[str, Any] = {}
            first_outbox_id: Optional[int] = None
            for cand, subject, body, msg_id in sent_outbox_specs:
                row = m.OutboxMessage(
                    supplier_id=cand["supplier_id"],
                    to_email=cand["contact_email"],
                    language="EN",
                    subject=subject,
                    body=body,
                    body_en=body,
                    status="sent",
                    sent_at=m.utcnow(),
                    message_id=msg_id,
                    run_id=trace.current_run_id() or trace.new_run_id(),
                )
                db.add(row)
                db.flush()
                if first_outbox_id is None:
                    first_outbox_id = row.id
                threads[cand["supplier_id"]] = {
                    "email": cand["contact_email"],
                    "name": cand["name"],
                    "contact_name": cand["contact_name"],
                    "outbox_ids": [row.id],
                    "message_ids": [msg_id],
                    "last_reply_mid": "",
                    "reply_count": 0,
                    "offer": None,
                    "opening_price": None,
                }
                sent_turns.append({
                    "id": f"msg-{uuid4().hex[:8]}",
                    "round": 1,
                    "sender": "walter",
                    "actor_name": f"Walter → {cand['name']}",
                    "text": body,
                    "proposed_price": spec.get("target_unit_price"),
                    "currency": cand["currency"],
                    "proposed_lead_days": spec.get("max_lead_days"),
                    "delta_pct": None,
                    "citations": [f"Sent to {cand['contact_email']}"],
                    "created_at": _now_iso(),
                    "outbox_id": row.id,
                })

            names = ", ".join(c["name"] for c in candidates)
            spec["threads"] = threads
            order.spec = spec
            order.messages = sent_turns
            order.outbox_id = first_outbox_id
            order.stage = "negotiating"
            order.status_message = f"RFQ emailed to {names} — waiting for supplier reply"
            order.updated_at = m.utcnow()
            _append_notification(
                order,
                "negotiating",
                f"RFQ emailed to {names}",
                f"Sent {len(candidates)} live email{'s' if len(candidates) != 1 else ''} for {spec['quantity']:,} × {spec['part_name']}.",
                "active",
            )
            db.add(order)
            db.commit()
            log_msg = order.status_message
            sup_ids = [c["supplier_id"] for c in candidates]

        trace.log("order_agent", "rfq_sent", log_msg, data={"order_id": order_id, "suppliers": sup_ids})
        ensure_poller_running()
    except Exception as exc:
        err_text = f"{type(exc).__name__}: {exc}"
        with session() as db:
            order = db.get(m.AutonomousOrder, order_id)
            if order and order.stage == "processing":
                order.stage = "failed"
                order.status_message = f"Failed to send RFQ email: {err_text}"
                order.updated_at = m.utcnow()
                _append_notification(order, "failed", "Email send failed", err_text, "warning")
                db.add(order)
                db.commit()
        trace.log("order_agent", "rfq_failed", err_text, data={"order_id": order_id})


def create_order(prompt: str, *, custom_email: Optional[str] = None, sync: bool = False) -> dict[str, Any]:
    _require_live()
    order_id = _new_order_id()

    with session() as db:
        spec = parse_order_prompt(db, prompt, custom_email=custom_email)
        candidates = evaluate_suppliers(db, spec, custom_email=custom_email)
        names = ", ".join(c["name"] for c in candidates)

        order = m.AutonomousOrder(
            id=order_id,
            prompt=prompt.strip(),
            mode="live_email",
            stage="processing",
            status_message=f"Drafting & emailing RFQ to {names}…",
            unread=False,
            is_custom_item=bool(spec["is_custom_item"]),
            part_id=spec["part_id"],
            part_name=spec["part_name"],
            spec=spec,
            candidates=candidates,
            selected_supplier_id=candidates[0]["supplier_id"] if len(candidates) == 1 else "",
            selected_supplier_name=candidates[0]["name"] if len(candidates) == 1 else "",
            messages=[],
            proposal={},
            notifications=[{
                "id": f"ntf-{uuid4().hex[:8]}",
                "at": _now_iso(),
                "stage": "processing",
                "title": f"Order created: {spec['quantity']:,} × {spec['part_name']}",
                "detail": f"Drafting & emailing RFQ to {names}.",
                "tone": "info",
            }],
            outbox_id=None,
            mock=False,
        )
        db.add(order)
        db.commit()
        result = order.model_dump(mode="json")

    if sync:
        _dispatch_rfqs(order_id)
        return get_order(order_id)

    threading.Thread(target=_dispatch_rfqs, args=(order_id,), daemon=True, name=f"order-send-{order_id}").start()
    return result


def poll_order_replies() -> dict[str, Any]:
    """Poll IMAP for real supplier replies to active autonomous orders and advance negotiations."""
    with _reply_poll_lock:
        return _poll_order_replies()


def _poll_order_replies() -> dict[str, Any]:
    from .. import system

    s = get_settings()
    if s.mock_mode or not s.chaser_send or not mail.is_configured():
        return {"polled": False, "matched": 0, "updated_orders": []}

    with session() as db:
        active = db.exec(
            select(m.AutonomousOrder).where(m.AutonomousOrder.stage.in_(["negotiating", "awaiting_approval", "approved"]))
        ).all()
        if not active:
            return {"polled": True, "matched": 0, "updated_orders": []}

        mid_index: dict[str, tuple[str, str]] = {}
        email_index: dict[tuple[str, str], str] = {}
        contacts: set[str] = set()
        for ord_row in active:
            for sup_id, t in (ord_row.spec.get("threads") or {}).items():
                addr = (t.get("email") or "").casefold()
                if addr:
                    contacts.add(addr)
                    email_index[(ord_row.id, addr)] = sup_id
                for mid in t.get("message_ids") or []:
                    mid_index[mid] = (ord_row.id, sup_id)
            if ord_row.outbox_id:
                ob = db.get(m.OutboxMessage, ord_row.outbox_id)
                if ob and ob.message_id and ob.message_id not in mid_index:
                    mid_index[ob.message_id] = (ord_row.id, ob.supplier_id)
                    if ob.to_email:
                        contacts.add(ob.to_email.casefold())

        stored_mids = {
            x for x in db.exec(select(m.InboxMessage.transport_message_id)).all() if x
        }
        order_outboxes = db.exec(select(m.OutboxMessage).where(m.OutboxMessage.message_id.in_(mid_index))).all()
        parents_by_id = {row.id: row.message_id for row in order_outboxes}
        applied_inbox_ids = {message["inbox_id"] for order in active for message in order.messages
                             if message.get("inbox_id") is not None}
        previously_claimed = db.exec(select(m.InboxMessage).where(
            m.InboxMessage.outbox_id.in_(parents_by_id), m.InboxMessage.id.not_in(applied_inbox_ids),
            m.InboxMessage.transport_message_id.is_not(None),
        ).order_by(m.InboxMessage.id)).all()

    incoming = mail.fetch_replies(list(mid_index.keys()), contacts, stored=stored_mids) if mid_index else []
    incoming = [mail.IncomingMail(
        uid="", message_id=row.transport_message_id, in_reply_to=parents_by_id[row.outbox_id],
        references="", from_email=row.from_email, subject=row.subject, body=row.body,
    ) for row in previously_claimed] + incoming
    recovered_ids = {row.transport_message_id: row.id for row in previously_claimed}
    matched_count = 0
    updated_ids: set[str] = set()
    pending_events: list[dict[str, Any]] = []
    pending_traces: list[tuple[str, str, dict[str, Any]]] = []

    with session() as db:
        for inc in incoming:
            if not inc.message_id or inc.message_id in mid_index:
                continue
            parents = (inc.in_reply_to.split() + inc.references.split())
            match = next((mid_index[p] for p in reversed(parents) if p in mid_index), None)
            if not match:
                tag = _ORDER_TAG_RE.search(inc.subject or "")
                if tag:
                    sup_id = email_index.get((tag.group(1), inc.from_email.casefold()))
                    if sup_id:
                        match = (tag.group(1), sup_id)
            if not match:
                continue

            order_id, sup_id = match
            order = db.get(m.AutonomousOrder, order_id)
            if not order or order.stage not in {"negotiating", "awaiting_approval", "approved"}:
                continue

            spec = dict(order.spec)
            threads = dict(spec.get("threads") or {})
            t = dict(threads.get(sup_id) or {})
            if (t.get("email") or "").casefold() != inc.from_email.strip().casefold():
                continue
            cand = next((c for c in order.candidates if c["supplier_id"] == sup_id), order.candidates[0])
            outbox_id = (t.get("outbox_ids") or [None])[-1]

            # Guard against concurrent poll races (manual Check inbox vs 15s background poller)
            if inc.message_id and db.exec(
                select(m.InboxMessage.id).where(m.InboxMessage.transport_message_id == inc.message_id)
            ).first():
                continue

            # Record real InboxMessage and commit BEFORE calling OpenAI so SQLite never locks
            inbox_msg = db.get(m.InboxMessage, recovered_ids[inc.message_id]) if inc.message_id in recovered_ids else m.InboxMessage(
                supplier_id=sup_id,
                outbox_id=outbox_id,
                from_email=inc.from_email,
                subject=inc.subject,
                body=inc.body,
                body_en=inc.body,
                language="EN",
                transport_message_id=inc.message_id,
            )
            db.add(inbox_msg)
            if outbox_id:
                ob = db.get(m.OutboxMessage, outbox_id)
                if ob:
                    ob.status = "replied"
                    db.add(ob)
            try:
                db.commit()
            except Exception:
                db.rollback()
                continue

            parsed = _parse_supplier_reply(
                inc.body,
                cand["currency"],
                float(cand["unit_price"]),
                int(cand["lead_days"]),
            )
            reply_round = int(t.get("reply_count", 0)) + 1
            opening = float(t.get("opening_price") or parsed["unit_price"] or cand["unit_price"])
            delta_pct = (
                round(((parsed["unit_price"] - opening) / opening) * 100.0, 1)
                if opening and parsed["unit_price"] is not None and reply_round > 1
                else 0.0
            )

            sup_turn = {
                "id": f"msg-{uuid4().hex[:8]}",
                "round": reply_round,
                "sender": "supplier",
                "actor_name": f"{cand['contact_name']} · {cand['name']}",
                "text": inc.body,
                "proposed_price": parsed["unit_price"],
                "currency": parsed["currency"],
                "proposed_lead_days": parsed["lead_days"] if parsed["has_price"] else None,
                "delta_pct": delta_pct if (reply_round > 1 and parsed["has_price"]) else None,
                "citations": [f"Email from {inc.from_email}"],
                "created_at": _now_iso(),
                "inbox_id": inbox_msg.id,
            }
            order.messages = [*order.messages, sup_turn]
            t["last_reply_mid"] = inc.message_id

            # If supplier only asked for clarification (no price quoted), answer directly instead of countering!
            if order.stage == "negotiating" and parsed.get("needs_clarification") and not parsed.get("has_price"):
                clarify_body = _draft_clarification_body(order.id, spec, cand, inc.body)
                subject = f"Re: RFQ — {spec['part_name']} ({spec['part_id']}) [{order.id}]"
                outbox = _send_and_record_email(
                    db,
                    supplier_id=cand["supplier_id"],
                    to_email=cand["contact_email"],
                    subject=subject,
                    body=clarify_body,
                    in_reply_to=inc.message_id,
                )
                t["outbox_ids"] = [*t.get("outbox_ids", []), outbox.id]
                t["message_ids"] = [*t.get("message_ids", []), outbox.message_id]
                threads[sup_id] = t
                order.spec = {**spec, "threads": dict(threads)}
                flag_modified(order, "spec")
                order.outbox_id = outbox.id
                order.messages = [
                    *order.messages,
                    {
                        "id": f"msg-{uuid4().hex[:8]}",
                        "round": reply_round,
                        "sender": "walter",
                        "actor_name": f"Walter → {cand['name']} (Clarification)",
                        "text": clarify_body,
                        "proposed_price": None,
                        "currency": parsed["currency"],
                        "proposed_lead_days": None,
                        "delta_pct": None,
                        "citations": [f"Sent to {cand['contact_email']}"],
                        "created_at": _now_iso(),
                        "outbox_id": outbox.id,
                    },
                ]
                order.status_message = f"Answered {cand['name']}'s clarification question — awaiting firm quote…"
                order.updated_at = m.utcnow()
                _append_notification(
                    order,
                    "negotiating",
                    f"Clarified details with {cand['name']}",
                    parsed["summary"][:140],
                    "info",
                )
                db.add(order)
                matched_count += 1
                updated_ids.add(order.id)
                continue

            t["reply_count"] = reply_round
            t["offer"] = parsed
            if t.get("opening_price") is None and parsed["unit_price"] is not None:
                t["opening_price"] = parsed["unit_price"]
            threads[sup_id] = t
            spec["threads"] = threads
            if not spec.get("first_reply_at"):
                spec["first_reply_at"] = _now_iso()
            order.spec = spec
            flag_modified(order, "spec")
            order.updated_at = m.utcnow()

            _append_notification(
                order,
                "negotiating",
                f"Reply received from {cand['name']}",
                f"Quoted {parsed['currency']} {parsed['unit_price']:g}/unit ({parsed['lead_days']}d).",
                "info",
            )
            pending_events.append({"inbox_id": inbox_msg.id, "supplier_id": sup_id, "order_id": order.id})

            # Approved / awaiting_approval orders: append post-PO acknowledgement / follow-up without reopening stage
            if order.stage == "approved":
                order.status_message = f"PO {order.po_number} acknowledged by {cand['name']}"
                _append_notification(
                    order,
                    "approved",
                    f"PO {order.po_number} reply from {cand['name']}",
                    parsed["summary"][:160],
                    "success",
                )
                pending_traces.append(("po_acknowledged", order.status_message, {"order_id": order.id, "po_number": order.po_number}))
            elif order.stage == "awaiting_approval":
                order.status_message = f"New reply from {cand['name']} · review updated email thread"
                _append_notification(
                    order,
                    "awaiting_approval",
                    f"Follow-up email from {cand['name']}",
                    parsed["summary"][:160],
                    "info",
                )
            # Advance state machine based on phase (negotiating orders)
            elif spec.get("phase") == "counter" and sup_id == order.selected_supplier_id:
                last_target_p = float(t.get("last_target_price") or parsed["unit_price"])
                prev_offered_p = float((t.get("offer") or {}).get("unit_price") or opening)
                cur = parsed["currency"]
                offered_p = float(parsed["unit_price"])
                offered_d = int(parsed["lead_days"])
                prec = 2 if offered_p >= 0.1 else 4
                next_target_p = round((offered_p + last_target_p) / 2.0, prec)
                if next_target_p >= offered_p:
                    next_target_p = round(offered_p * 0.97, prec)

                met_target = offered_p <= last_target_p * 1.005
                repeated_target = abs(next_target_p - last_target_p) < 1e-6
                no_movement_twice = reply_round >= 3 and abs(offered_p - prev_offered_p) < 1e-6
                should_finalize = (
                    parsed.get("accepted_terms")
                    or met_target
                    or parsed.get("final_offer")
                    or repeated_target
                    or no_movement_twice
                    or reply_round >= MAX_NEGOTIATION_ROUNDS
                )
                if should_finalize:
                    proposal = _build_proposal(spec, cand, opening, parsed, [f"Inbox #{inbox_msg.id} ({inc.from_email})"])
                    order.proposal = proposal
                    order.stage = "awaiting_approval"
                    order.spec = {**spec, "phase": "ready"}
                    flag_modified(order, "spec")
                    held_firm = (not parsed.get("accepted_terms")) and proposal["savings_pct"] == 0
                    if held_firm:
                        order.status_message = (
                            f"{cand['name']} held firm at {proposal['currency']} {proposal['negotiated_unit_price']:g}/unit "
                            f"({proposal['lead_days']}d) · approve as-is or push harder."
                        )
                        notif_title = f"Supplier held firm · {cand['name']}"
                    else:
                        order.status_message = (
                            f"Deal ready: {cand['name']} at {proposal['currency']} {proposal['negotiated_unit_price']:g}/unit "
                            f"({proposal['lead_days']}d) · awaiting buyer approval."
                        )
                        notif_title = f"Deal ready for approval · {cand['name']}"
                    _append_notification(
                        order,
                        "awaiting_approval",
                        notif_title,
                        f"Standing offer: {proposal['currency']} {proposal['negotiated_unit_price']:g}/unit"
                        + (f" (−{proposal['savings_pct']}%)" if proposal["savings_pct"] > 0 else " (no discount)")
                        + f", {proposal['lead_days']}d delivery.",
                        "warning" if held_firm else "success",
                    )
                    pending_traces.append(("deal_ready", order.status_message, {"order_id": order.id}))
                else:
                    # Adaptive follow-up round (up to MAX_NEGOTIATION_ROUNDS): bridge halfway with fresh commercial leverage
                    next_target_d = int(t.get("last_target_days") or offered_d)
                    if spec.get("max_lead_days") and offered_d <= spec["max_lead_days"] and spec.get("urgency") != "urgent":
                        next_target_d = offered_d
                    next_round = reply_round + 1
                    round_leverage = (
                        "offer faster payment terms (Net-15) or multi-order volume commitment in exchange for meeting our price"
                        if next_round == 3
                        else "make a final split-the-difference offer to close immediately"
                    )
                    subject = f"Re: RFQ — {spec['part_name']} ({spec['part_id']}) [{order.id}]"
                    db.commit()
                    counter_body = _draft_counter_body(
                        order.id,
                        spec,
                        cand,
                        parsed,
                        None,
                        next_target_p,
                        next_target_d,
                        instruction=round_leverage,
                        history=list(order.messages or []),
                    )
                    outbox = _send_and_record_email(
                        db,
                        supplier_id=cand["supplier_id"],
                        to_email=cand["contact_email"],
                        subject=subject,
                        body=counter_body,
                        in_reply_to=inc.message_id,
                    )
                    t["outbox_ids"] = [*t.get("outbox_ids", []), outbox.id]
                    t["message_ids"] = [*t.get("message_ids", []), outbox.message_id]
                    t["last_target_price"] = next_target_p
                    t["last_target_days"] = next_target_d
                    threads[sup_id] = t
                    order.spec = {**spec, "threads": dict(threads)}
                    flag_modified(order, "spec")
                    order.outbox_id = outbox.id
                    delta_next = round(((next_target_p - opening) / opening) * 100.0, 1) if opening else 0.0
                    order.messages = [
                        *order.messages,
                        {
                            "id": f"msg-{uuid4().hex[:8]}",
                            "round": next_round,
                            "sender": "walter",
                            "actor_name": f"Walter → {cand['name']}",
                            "text": counter_body,
                            "proposed_price": next_target_p,
                            "currency": cur,
                            "proposed_lead_days": next_target_d,
                            "delta_pct": delta_next,
                            "citations": [f"Sent to {cand['contact_email']}"],
                            "created_at": _now_iso(),
                            "outbox_id": outbox.id,
                        },
                    ]
                    order.status_message = (
                        f"Round {next_round} counter-offer sent to {cand['name']} ({cur} {next_target_p:g}/unit) — awaiting reply…"
                    )
                    _append_notification(
                        order,
                        "negotiating",
                        f"Round {next_round} counter emailed to {cand['name']}",
                        f"Supplier offered {cur} {offered_p:g}; Walter countered at {cur} {next_target_p:g}/unit.",
                        "active",
                    )
                    pending_traces.append(("counter_sent", order.status_message, {"order_id": order.id, "round": next_round}))
            else:
                replied_count = sum(1 for x in threads.values() if x.get("reply_count", 0) > 0)
                total_count = len(threads)
                order.status_message = f"Received {replied_count}/{total_count} supplier quote{'s' if total_count != 1 else ''}…"
                if replied_count >= total_count:
                    pending_traces.append(_advance_to_counter(db, order))

            db.add(order)
            matched_count += 1
            updated_ids.add(order.id)

        # Also check 90s competitive timeout for any RFQ order with >= 1 reply
        now_dt = datetime.now(timezone.utc)
        for ord_row in db.exec(select(m.AutonomousOrder).where(m.AutonomousOrder.stage == "negotiating")).all():
            spec = dict(ord_row.spec)
            if spec.get("phase") != "rfq" or not spec.get("first_reply_at"):
                continue
            try:
                first_dt = datetime.fromisoformat(spec["first_reply_at"])
                if first_dt.tzinfo is None:
                    first_dt = first_dt.replace(tzinfo=timezone.utc)
            except ValueError:
                continue
            if (now_dt - first_dt).total_seconds() >= COMPETITIVE_WAIT_SECONDS:
                pending_traces.append(_advance_to_counter(db, ord_row))
                updated_ids.add(ord_row.id)

        db.commit()

    for action, detail, data in pending_traces:
        trace.log("order_agent", action, detail, data=data)
    for payload in pending_events:
        try:
            system.bus().emit(events.REPLY_RECEIVED, payload, source="order_agent")
        except Exception:
            pass

    return {"polled": True, "matched": matched_count, "updated_orders": sorted(updated_ids)}


def proceed_order(order_id: str) -> dict[str, Any]:
    _require_live()
    with session() as db:
        order = db.get(m.AutonomousOrder, order_id)
        if not order:
            raise KeyError(f"Unknown order {order_id}")
        if order.stage != "negotiating" or order.spec.get("phase") != "rfq":
            raise ValueError("Order is not waiting on initial RFQ replies.")
        trace_item = _advance_to_counter(db, order)
        db.commit()
        result = order.model_dump(mode="json")
    trace.log("order_agent", trace_item[0], trace_item[1], data=trace_item[2])
    return result


def push_negotiation(order_id: str, instruction: str) -> dict[str, Any]:
    _require_live()
    with session() as db:
        order = db.get(m.AutonomousOrder, order_id)
        if not order:
            raise KeyError(f"Unknown order {order_id}")
        if order.stage not in {"awaiting_approval", "negotiating"} or not order.selected_supplier_id:
            raise ValueError("Order does not have a selected supplier to counter yet.")

        spec = dict(order.spec)
        threads = dict(spec.get("threads") or {})
        winner = next((c for c in order.candidates if c["supplier_id"] == order.selected_supplier_id), order.candidates[0])
        t_win = dict(threads[winner["supplier_id"]])
        current_offer = t_win.get("offer") or {"unit_price": winner["unit_price"], "currency": winner["currency"], "lead_days": winner["lead_days"]}
        cur = current_offer["currency"]
        offered_p = float(current_offer["unit_price"])
        prec = 4 if offered_p < 1 else 2

        parsed_p, _ = _extract_price_and_currency(instruction)
        _, parsed_d = _extract_deadline(instruction)
        target_p = round(parsed_p, prec) if parsed_p and parsed_p < offered_p else round(offered_p * 0.96, prec)
        target_d = parsed_d if parsed_d else max(7, int(current_offer["lead_days"]) - 5)

        subject = f"Re: RFQ — {spec['part_name']} ({spec['part_id']}) [{order.id}]"
        body = _draft_counter_body(order.id, spec, winner, current_offer, None, target_p, target_d, instruction=instruction.strip())
        outbox = _send_and_record_email(
            db,
            supplier_id=winner["supplier_id"],
            to_email=winner["contact_email"],
            subject=subject,
            body=body,
            in_reply_to=t_win.get("last_reply_mid", ""),
        )

        t_win["outbox_ids"] = [*t_win.get("outbox_ids", []), outbox.id]
        t_win["message_ids"] = [*t_win.get("message_ids", []), outbox.message_id]
        threads[winner["supplier_id"]] = t_win
        spec["threads"] = threads
        spec["phase"] = "counter"
        order.spec = spec
        order.stage = "negotiating"
        order.outbox_id = outbox.id

        opening = float(t_win.get("opening_price") or offered_p)
        delta_pct = round(((target_p - opening) / opening) * 100.0, 1) if opening else 0.0
        next_round = int(t_win.get("reply_count", 1)) + 1
        order.messages = [
            *order.messages,
            {
                "id": f"msg-{uuid4().hex[:8]}",
                "round": next_round,
                "sender": "walter",
                "actor_name": f"Walter → {winner['name']}",
                "text": body,
                "proposed_price": target_p,
                "currency": cur,
                "proposed_lead_days": target_d,
                "delta_pct": delta_pct,
                "citations": [f"Sent to {winner['contact_email']}"],
                "created_at": _now_iso(),
                "outbox_id": outbox.id,
            },
        ]
        order.status_message = f"Sent follow-up counter-offer to {winner['name']} — awaiting reply…"
        order.updated_at = m.utcnow()
        _append_notification(order, "negotiating", f"Follow-up sent to {winner['name']}", instruction.strip()[:120], "active")
        db.add(order)
        db.commit()
        ensure_poller_running()
        return order.model_dump(mode="json")


def _next_walter_po_number(db) -> str:
    prefix = f"WLT-{date.today().year}-"
    existing = db.exec(select(m.PurchaseOrder.po_number).where(m.PurchaseOrder.po_number.like(f"{prefix}%"))).all()
    nums = []
    for po in existing:
        try:
            nums.append(int(str(po).split("-")[-1]))
        except ValueError:
            pass
    return f"{prefix}{(max(nums) if nums else 0) + 1:04d}"


def approve_order(order_id: str, buyer: str) -> dict[str, Any]:
    _require_live()
    buyer_name = buyer.strip()
    if not buyer_name:
        raise ValueError("Buyer name is required.")

    with session() as db:
        db.connection().exec_driver_sql("BEGIN IMMEDIATE")
        order = db.get(m.AutonomousOrder, order_id)
        if not order:
            raise KeyError(f"Unknown order {order_id}")
        if order.stage != "awaiting_approval" or not order.proposal:
            raise ValueError("Order is not awaiting buyer approval.")

        proposal = dict(order.proposal)
        winner = next((c for c in order.candidates if c["supplier_id"] == proposal["supplier_id"]), order.candidates[0])
        t_win = (order.spec.get("threads") or {}).get(winner["supplier_id"], {})
        po_number = _next_walter_po_number(db)
        promised = date.fromisoformat(proposal["promised_date"])
        req_date = date.fromisoformat(order.spec["target_date"]) if order.spec.get("target_date") else promised

        if not order.is_custom_item:
            db.add(
                m.PurchaseOrder(
                    po_number=po_number,
                    po_line=1,
                    supplier_id=proposal["supplier_id"],
                    material_id=order.part_id,
                    plant=policy.setup().site or "PLT-HAM",
                    quantity=float(proposal["quantity"]),
                    unit_price=float(proposal["negotiated_unit_price"]),
                    currency=proposal["currency"],
                    order_date=date.today(),
                    requested_date=req_date,
                    promised_date=promised,
                    status="ordered",
                    buyer=buyer_name,
                    incoterm="",
                    note=f"Walter order {order.id}",
                    source="walter_order",
                    confidence=1.0,
                )
            )

        prop_rev = f" to drawing rev. {proposal['revision']}" if proposal.get("revision") else ""
        confirm_body = (
            f"Hello {winner['contact_name']},\n\n"
            f"Acme Corporation GmbH ({buyer_name}) confirms Purchase Order {po_number} for "
            f"{proposal['quantity']:,} units of {proposal['part_name']} ({proposal['part_id']}){prop_rev}.\n"
            f"Agreed unit price: {proposal['currency']} {proposal['negotiated_unit_price']:g} "
            f"(Total: {proposal['currency']} {proposal['total_cost']:,.2f}).\n"
            f"Confirmed delivery date: {proposal['promised_date']} ({proposal['lead_days']}d lead time).\n\n"
            f"Please reply with your formal order confirmation referencing {po_number}.\n\n"
            f"Best regards,\n{buyer_name}\nAcme Corporation GmbH"
        )
        outbox = _send_and_record_email(
            db,
            supplier_id=winner["supplier_id"],
            to_email=winner["contact_email"],
            subject=f"Purchase Order {po_number} — {proposal['part_name']} [{order.id}]",
            body=confirm_body,
            in_reply_to=t_win.get("last_reply_mid", ""),
        )

        proposal["po_number"] = po_number
        spec = dict(order.spec)
        threads = dict(spec.get("threads") or {})
        t_win_updated = dict(threads.get(winner["supplier_id"]) or {})
        t_win_updated["outbox_ids"] = [*t_win_updated.get("outbox_ids", []), outbox.id]
        t_win_updated["message_ids"] = [*t_win_updated.get("message_ids", []), outbox.message_id]
        threads[winner["supplier_id"]] = t_win_updated
        order.spec = {**spec, "threads": threads}
        flag_modified(order, "spec")
        order.proposal = proposal
        order.buyer = buyer_name
        order.po_number = po_number
        order.outbox_id = outbox.id
        order.stage = "approved"
        order.status_message = f"PO {po_number} emailed to {winner['name']} and recorded."
        order.updated_at = m.utcnow()
        order.messages = [
            *order.messages,
            {
                "id": f"msg-{uuid4().hex[:8]}",
                "round": len([x for x in order.messages if x.get("sender") == "supplier"]) + 1,
                "sender": "walter",
                "actor_name": f"{buyer_name} · PO Confirmation",
                "text": confirm_body,
                "proposed_price": proposal["negotiated_unit_price"],
                "currency": proposal["currency"],
                "proposed_lead_days": proposal["lead_days"],
                "delta_pct": None,
                "citations": [f"PO {po_number} sent to {winner['contact_email']}"],
                "created_at": _now_iso(),
                "outbox_id": outbox.id,
            },
        ]
        _append_notification(
            order,
            "approved",
            f"PO {po_number} sent to {winner['name']}",
            f"Approved by {buyer_name} at {proposal['currency']} {proposal['negotiated_unit_price']:g}/unit.",
            "success",
        )
        db.add(order)
        db.commit()
        approved_msg = order.status_message
        result = order.model_dump(mode="json")
    trace.log("order_agent", "order_approved", approved_msg, data={"order_id": order_id, "po_number": po_number})
    return result


def list_orders() -> list[dict[str, Any]]:
    with session() as db:
        rows = db.exec(select(m.AutonomousOrder).order_by(m.AutonomousOrder.created_at.desc())).all()
        return [r.model_dump(mode="json") for r in rows]


def get_order(order_id: str) -> dict[str, Any]:
    with session() as db:
        row = db.get(m.AutonomousOrder, order_id)
        if not row:
            raise KeyError(f"Unknown order {order_id}")
        return row.model_dump(mode="json")


def cancel_order(order_id: str) -> dict[str, Any]:
    with session() as db:
        order = db.get(m.AutonomousOrder, order_id)
        if not order:
            raise KeyError(f"Unknown order {order_id}")
        if order.stage == "approved":
            raise ValueError("Cannot cancel an approved order.")
        order.stage = "cancelled"
        order.status_message = "Order cancelled."
        order.unread = False
        order.updated_at = m.utcnow()
        _append_notification(order, "cancelled", "Order cancelled", "No PO was placed.", "warning")
        db.add(order)
        db.commit()
        return order.model_dump(mode="json")


def mark_read(order_id: str) -> dict[str, Any]:
    with session() as db:
        order = db.get(m.AutonomousOrder, order_id)
        if not order:
            raise KeyError(f"Unknown order {order_id}")
        if order.unread:
            order.unread = False
            db.add(order)
            db.commit()
        return order.model_dump(mode="json")


def send_benchmark_nudges(*, cadence_days: int = 60, dry_run: bool = False) -> dict[str, Any]:
    """Send a constructive bi-monthly (60-day cooldown) delivery performance follow-up
    to suppliers shipping slower than Acme's anonymous peer median.
    """
    if not dry_run:
        _require_live()

    cutoff = m.utcnow() - timedelta(days=cadence_days)
    sent_items: list[dict[str, Any]] = []
    skipped_items: list[dict[str, Any]] = []

    with session() as db:
        profiles = db.exec(select(m.SupplierProfile)).all()
        suppliers = {s.supplier_id: s for s in db.exec(select(m.Supplier)).all()}
        measured_otd = sorted(p.on_time_pct for p in profiles if p.on_time_pct is not None)
        peer_median_otd = round(measured_otd[len(measured_otd) // 2], 1) if measured_otd else None

        targets = [
            (p, suppliers[p.supplier_id])
            for p in profiles
            if p.benchmark == "slower"
            and p.supplier_id in suppliers
            and suppliers[p.supplier_id].contact_email
        ]

        # Check 60-day cooldown per supplier before sending
        eligible: list[tuple[m.SupplierProfile, m.Supplier]] = []
        for prof, sup in targets:
            recent = db.exec(
                select(m.OutboxMessage)
                .where(
                    m.OutboxMessage.supplier_id == sup.supplier_id,
                    m.OutboxMessage.subject.like("%Delivery Performance Benchmark%"),
                    m.OutboxMessage.sent_at >= cutoff,
                )
            ).first()
            if recent:
                skipped_items.append({
                    "supplier_id": sup.supplier_id,
                    "name": sup.name,
                    "reason": f"Already sent within last {cadence_days} days (outbox #{recent.id})",
                })
            else:
                eligible.append((prof, sup))

    # Draft & send outside DB write lock
    for prof, sup in eligible:
        otd = f"{prof.on_time_pct:.1f}%" if prof.on_time_pct is not None else "below peer median"
        slip = f"{prof.avg_slip_days:.2f} days" if prof.avg_slip_days is not None else "above peer median"
        peer_note = f" (versus our supplier peer median of ~{peer_median_otd:.1f}%)" if peer_median_otd is not None else ""
        subject = f"Bi-Monthly Delivery Performance Benchmark — {sup.name}"
        body = (
            f"Dear {sup.contact_name or sup.name},\n\n"
            f"As part of our bi-monthly supplier performance review at Acme Corporation GmbH (Hamburg plant), "
            f"we are sharing a brief update on your recent delivery performance.\n\n"
            f"Across recorded deliveries in our workspace, {sup.name} is currently tracking at {otd} on-time delivery "
            f"with an average delivery slip of {slip}{peer_note}, which is slower than our peer average.\n\n"
            f"We value our partnership and want to help you qualify for stronger future volume allocation. "
            f"Could you share what steps or scheduling adjustments we can align on over the next two months "
            f"to improve on-time arrival performance?\n\n"
            f"Best regards,\n"
            f"Walter\nProcurement | Acme Corporation GmbH, Hamburg Plant"
        )
        if dry_run:
            sent_items.append({"supplier_id": sup.supplier_id, "name": sup.name, "to_email": sup.contact_email, "subject": subject, "dry_run": True})
            continue

        msg_id = mail.new_message_id()
        mail.send(sup.contact_email, subject, body, message_id=msg_id)
        with session() as db:
            row = m.OutboxMessage(
                supplier_id=sup.supplier_id,
                to_email=sup.contact_email,
                language="EN",
                subject=subject,
                body=body,
                body_en=body,
                status="sent",
                sent_at=m.utcnow(),
                message_id=msg_id,
                run_id=trace.current_run_id() or trace.new_run_id(),
            )
            db.add(row)
            db.commit()
            outbox_id = row.id
        trace.log("order_agent", "benchmark_nudge_sent", f"Sent 60-day delivery benchmark review to {sup.name}", data={"supplier_id": sup.supplier_id, "outbox_id": outbox_id})
        sent_items.append({"supplier_id": sup.supplier_id, "name": sup.name, "to_email": sup.contact_email, "outbox_id": outbox_id, "on_time_pct": prof.on_time_pct, "avg_slip_days": prof.avg_slip_days})

    return {"cadence_days": cadence_days, "sent": sent_items, "skipped": skipped_items}


# ---------------------------------------------------------------------------
# Background live IMAP poller (runs every 15s when live orders are active)
# ---------------------------------------------------------------------------
def _poll_loop() -> None:
    while True:
        time.sleep(POLL_INTERVAL_SECONDS)
        try:
            poll_order_replies()
        except Exception as exc:
            trace.log("order_agent", "poll_error", f"{type(exc).__name__}: {exc}")


def ensure_poller_running() -> None:
    global _poller_started
    s = get_settings()
    if s.mock_mode or not s.chaser_send or not mail.is_configured():
        return
    with _poller_lock:
        if _poller_started:
            return
        _poller_started = True
        threading.Thread(target=_poll_loop, daemon=True, name="order-imap-poller").start()
