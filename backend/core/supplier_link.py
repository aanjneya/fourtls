"""Zero-Login Native-Language Supplier Magic-Link (Challenge Direction #9 — Kill the PDF Forever).

Generates HMAC-signed, zero-login magic links for every outgoing Chaser message (`OutboxMessage`)
so suppliers confirm PO lines, drawing revisions, delivery ETAs, or express quotes in 2 taps in
their native language (PL/KO/ZH/DE/EN) — writing 100% structured `DeliveryAdvice` or `SupplierQuote`
directly into `system.receive_reply()` with zero PDF scraping and zero LLM hallucination.
"""
from __future__ import annotations

import hashlib
import hmac
import os
import re
from datetime import datetime, timedelta, timezone
from typing import Any, Optional

from sqlmodel import select

from . import policy
from .models import (
    DecisionCard,
    Issue,
    Material,
    OutboxMessage,
    PurchaseOrder,
    Shipment,
    Supplier,
)
from .store import session

PO_RE = re.compile(r"\b(45\d{8})\b")
SHP_RE = re.compile(r"\b(SHP-\d{4}-\d{5})\b")
PART_RE = re.compile(r"\b(CMP-[A-Z]{3}-\d{3})\b")


def _secret() -> bytes:
    return os.environ.get("SUPPLIER_LINK_SECRET", "start-hack-titans-magic-link-v1").encode("utf-8")


def sign_outbox_token(outbox_id: int, supplier_id: str) -> str:
    msg = f"{outbox_id}:{supplier_id}".encode("utf-8")
    return hmac.new(_secret(), msg, hashlib.sha256).hexdigest()[:16]


def verify_outbox_token(outbox_id: int, supplier_id: str, token: str) -> bool:
    if not token:
        return False
    expected = sign_outbox_token(outbox_id, supplier_id)
    return hmac.compare_digest(expected, token.strip())


def _normalize_lang(raw: str, country: str) -> str:
    v = (raw or "").strip().upper()
    if v in ("PL", "POLISH"):
        return "PL"
    if v in ("KO", "KR", "KOREAN"):
        return "KO"
    if v in ("ZH", "CN", "CHINESE"):
        return "ZH"
    if v in ("DE", "GERMAN"):
        return "DE"
    if v in ("EN", "ENGLISH"):
        return "EN"
    return {"PL": "PL", "KR": "KO", "CN": "ZH", "DE": "DE"}.get((country or "").upper(), "EN")


def build_supplier_link_context(outbox_id: int) -> Optional[dict[str, Any]]:
    """Build pre-filled structured supplier confirmation context for an OutboxMessage."""
    with session() as s:
        msg = s.get(OutboxMessage, outbox_id)
        if msg is None:
            return None

        sup = s.exec(select(Supplier).where(Supplier.supplier_id == msg.supplier_id)).first()
        issue = s.get(Issue, msg.issue_id) if msg.issue_id else None
        card = s.get(DecisionCard, msg.decision_id) if msg.decision_id else None

        blob = f"{msg.subject}\n{msg.body}\n{msg.body_en}"
        po_number = (issue.po_number if issue and issue.po_number else "")
        po_line: int = 1
        shipment_id = (issue.shipment_id if issue and issue.shipment_id else "")
        part_id = (issue.part_id if issue and issue.part_id else "")

        # Extract exact action metadata from linked DecisionCard when present
        if card and card.options:
            opt_idx = card.chosen_option if card.chosen_option is not None else (card.recommended or 0)
            if 0 <= opt_idx < len(card.options):
                for act in card.options[opt_idx].get("actions") or []:
                    if not po_number and act.get("po_number"):
                        po_number = str(act["po_number"])
                    if act.get("po_line"):
                        try:
                            po_line = int(act["po_line"])
                        except (TypeError, ValueError):
                            pass
                    if not shipment_id and act.get("shipment_id"):
                        shipment_id = str(act["shipment_id"])
                    if not part_id and (act.get("part") or act.get("material_id")):
                        part_id = str(act.get("part") or act.get("material_id"))

        # Regex fallback from email text
        if not po_number:
            m = PO_RE.search(blob)
            if m:
                po_number = m.group(1)
        if not shipment_id:
            m = SHP_RE.search(blob)
            if m:
                shipment_id = m.group(1)
        if not part_id:
            m = PART_RE.search(blob)
            if m:
                part_id = m.group(1)

        # Look up matching PO, Shipment, and Material from truth store
        po_row = None
        if po_number:
            po_rows = list(s.exec(select(PurchaseOrder).where(PurchaseOrder.po_number == po_number)).all())
            po_row = next((p for p in po_rows if p.po_line == po_line), po_rows[0] if po_rows else None)
        if po_row is None and msg.supplier_id:
            po_row = s.exec(
                select(PurchaseOrder)
                .where(PurchaseOrder.supplier_id == msg.supplier_id)
                .order_by(PurchaseOrder.id.desc())
            ).first()
        if po_row:
            po_number = po_number or po_row.po_number
            if po_row.po_line:
                po_line = int(po_row.po_line)
            part_id = part_id or po_row.material_id

        ship_row = None
        if shipment_id:
            ship_row = s.exec(select(Shipment).where(Shipment.shipment_id == shipment_id)).first()
        if ship_row is None and msg.supplier_id:
            ship_row = s.exec(
                select(Shipment)
                .where(Shipment.supplier_id == msg.supplier_id)
                .order_by(Shipment.id.desc())
            ).first()
        if ship_row:
            shipment_id = shipment_id or ship_row.shipment_id

        mat = s.exec(select(Material).where(Material.component_id == part_id)).first() if part_id else None

        country = (sup.country or "").upper() if sup else ""
        lang = _normalize_lang(msg.language or (getattr(sup, "language", "") if sup else ""), country)
        token = sign_outbox_token(msg.id, msg.supplier_id)

        default_qty = int(po_row.quantity) if po_row and po_row.quantity else 8000
        # Default arrival: 12h from now or shipment ETA (clean ISO with timezone)
        if ship_row and ship_row.eta:
            eta_val = ship_row.eta
            if isinstance(eta_val, datetime):
                eta_dt = eta_val if eta_val.tzinfo else eta_val.replace(tzinfo=timezone.utc)
            else:
                eta_dt = datetime(eta_val.year, eta_val.month, eta_val.day, 6, 0, tzinfo=timezone.utc)
            default_arrival = eta_dt.isoformat()
        else:
            default_arrival = (datetime.now(timezone.utc) + timedelta(hours=12)).replace(minute=0, second=0, microsecond=0).isoformat()

        required_rev = (mat.drawing_rev if mat and mat.drawing_rev else "C")

        return {
            "outbox_id": msg.id,
            "token": token,
            "magic_path": f"/s/{msg.id}?t={token}",
            "customer_name": policy.setup().customer or "Acme Corporation GmbH",
            "supplier_id": msg.supplier_id,
            "supplier_name": sup.name if sup else msg.supplier_id,
            "country": country,
            "language": lang,
            "to_email": msg.to_email,
            "po_number": po_number or "PO-PENDING",
            "po_line": po_line,
            "shipment_id": shipment_id or "SHP-DIRECT",
            "part_id": part_id or "CMP-PART",
            "part_name": mat.description if mat and mat.description else part_id,
            "required_revision": required_rev,
            "default_quantity": default_qty,
            "default_arrival_iso": default_arrival,
            "default_quote_cost_eur": 1200.0,
            "original_subject": msg.subject,
            "original_body": msg.body,
            "original_body_en": msg.body_en or msg.body,
            "status": msg.status,
            "already_replied": msg.status == "replied",
            "decision_id": msg.decision_id,
            "issue_id": msg.issue_id,
        }
