"""One buyer, one contact and one material per brief. Read current projections at review time."""
from __future__ import annotations

from sqlmodel import select

from ..core import events, models as m, policy
from ..core.store import session
from .base import Agent, register
from .headroom import HeadroomScenario, headroom
from .negotiation import letter
from .risk_scoring import GRADE_TO_RATING


def _best(paths):
    """Prefer a viable fallback to an apparently lucrative, blocked switch."""
    grades = {rating: i for i, rating in GRADE_TO_RATING.items()}

    def rank(row):
        return (bool(row.details.get("blockers")), row.details.get("qualification") != "qualified",
                grades.get(row.risk_rating, 7),
                row.net_12m_eur is None, -(row.net_12m_eur or 0), row.path != "dual_source_70_30",
                row.part_id, row.alternative_id)
    return min((p for p in paths if p.path != "hold_renegotiate" and p.alternative_id
                and (p.details.get("annual_units_moved") is None or p.details["annual_units_moved"] > 0)),
               key=rank, default=None)


def _draft(contact, part, order, notice, audit):
    name = contact.name if contact and contact.name else "supplier team"
    line = f"PO {order.po_number}/{order.po_line}" if order and order.po_line is not None else ""
    reference = " on ".join(filter(None, (part, line))) or "our current orders"
    if notice:
        ask = (f"Your {notice['issued']} notice proposes a {notice['increase']:g}% change from "
               f"{notice['effective']}. Please share a cost breakdown for this item and the signed "
               "basis for any change. Can you maintain the current terms on existing orders?")
    elif audit:
        ask = ("Please reconcile the order and agreement against your confirmation and provide "
               "the applicable signed price, currency and effective dates.")
    else:
        ask = "Could you confirm the current unit price, currency, lead time and validity period in writing?"
    return (f"Dear {name},\n\nI am reviewing {reference}. {ask} "
            f"This request does not accept a change to any order.\n\nRegards,\n{policy.setup().demo_buyer or 'Procurement'}")


def prepare_brief(supplier_id):
    with session() as db:
        def for_supplier(model):
            return select(model).where(model.supplier_id == supplier_id)

        supplier = db.exec(for_supplier(m.Supplier).order_by(m.Supplier.id.desc())).first()
        if not supplier:
            return None
        profile = db.get(m.SupplierProfile, supplier_id)
        contact = db.get(m.ContactProfile, (supplier_id, supplier.contact_email.strip().lower()))
        if contact is None and (supplier.contact_name or supplier.contact_email):
            contact = m.ContactProfile(supplier_id=supplier_id, name=supplier.contact_name,
                                       email=supplier.contact_email, language=supplier.language)
        docs = db.exec(for_supplier(m.Document).order_by(m.Document.id))
        proposals = [n for d in {d.path: d for d in docs}.values() if (n := letter(d))]
        notice = max(proposals, key=lambda n: n["issued"], default=None)
        audits = db.exec(for_supplier(m.ContractAudit).order_by(m.ContractAudit.key)).all()
        paths = db.exec(for_supplier(m.TransitionPath)).all()
        # Never use an unrelated part's second source as leverage on a price change.
        affected = set(notice["prices"]) if notice else {a.part_id for a in audits if a.part_id}
        candidate = _best([p for p in paths if not affected or p.part_id in affected])
        part = candidate.part_id if candidate else min(affected, default="")
        orders = for_supplier(m.PurchaseOrder).where(m.PurchaseOrder.status.not_in(["cancelled", "canceled"]))
        if part:
            orders = orders.where(m.PurchaseOrder.material_id == part)
        orders = db.exec(orders.order_by(m.PurchaseOrder.order_date.desc(), m.PurchaseOrder.id.desc())).all()
        if not part and orders:
            part = orders[0].material_id
            orders = [o for o in orders if o.material_id == part]
        relevant = [a for a in audits if a.part_id in ("", part)]
        # Lead with the latest open item for each distinct concern.
        relevant.sort(key=lambda a: a.po_number, reverse=True)
        relevant.sort(key=lambda a: (a.kind != "unilateral_notice",
                                     a.details.get("status") not in {"open", "confirmed", "awaiting_approval"}))
        by_kind = {}
        for finding in relevant:
            by_kind.setdefault(finding.kind, finding)
        findings = list(by_kind.values())[:3]
        open_lines = [o for o in orders if o.status in {"open", "confirmed", "partially_delivered"}]
        linked = {(a.po_number, a.po_line) for a in relevant if not notice or a.kind == "unilateral_notice"}
        focus = next((o for o in open_lines if (o.po_number, o.po_line) in linked), None)
        if not focus and not notice and not relevant:
            focus = next(iter(open_lines), None)
        if focus:
            orders = [focus] + [o for o in orders if o.id != focus.id]
        orders = orders[:3]
        # An expiry or conflicting agreement is a review item, never a current price.
        effective = orders[0].order_date if orders else None
        terms = db.exec(for_supplier(m.ContractTerm).where(m.ContractTerm.part_id == part)).all()
        active = [t for t in terms if effective and t.effective_from and t.effective_to
                  and t.effective_from <= effective <= t.effective_to]
        term = active[0] if len(active) == 1 else None
        blockers = candidate.details.get("blockers", []) if candidate else []
        advice = ("Request a volume and route check before using this alternative." if candidate else
                  "Obtain a comparable written quote before proposing a switch.")
        if blockers:
            advice = "Resolve the alternative's constraints first. " + blockers[0]
        if contact and contact.worked_strategies:
            advice += " Previously effective with this contact: " + contact.worked_strategies[-1]
        if contact and contact.avoid_strategies:
            advice += " Avoid: " + contact.avoid_strategies[-1]
        if profile:
            history = profile.metrics.get("materials", {}).get(part) or profile.metrics
            tactics = history if history.get("outcome_count") else profile.metrics
            prompts = tactics.get("playbook", [])[:2]
            checks = history.get("playbook", [])[-1:] if history.get("discrepancy_types") else []
            for prompt in dict.fromkeys(prompts + checks):
                advice += f" {prompt}"
        if not profile or profile.metrics.get("score") is None:
            advice += " Verify a baseline before relying on any performance claim."
        windows = headroom(db, HeadroomScenario(part_id=part, supplier_id=supplier_id)) if part else []
        window = windows[0] if windows else None
        if window:
            advice += " " + window["action"] + " " + window["commercial"]["action"]
        return dict(
            supplier_id=supplier_id, supplier=supplier.name, part_id=part, profile=profile, contact=contact,
            agreement=term, agreement_as_of=effective, audits=findings, audit_count=len(relevant), batna=candidate,
            alternative_status=("unavailable" if not candidate else "blocked" if blockers else "requires_quote"),
            strategy=advice, headroom=window,
            price_history=[dict(po_number=o.po_number, po_line=o.po_line, date=o.order_date,
                                unit_price=o.unit_price, currency=o.currency, source=o.source) for o in orders],
            notice={k: v for k, v in notice.items() if k != "prices"} if notice else None,
            draft=_draft(contact, part, focus, notice, findings),
            requires_approval=True,
        )


@register
class NegotiationPrepAgent(Agent):
    name = "negotiation_prep"
    subscriptions = {events.PROFILE_UPDATED: "prepare", events.PATHS_UPDATED: "prepare"}

    def prepare(self, event):
        suppliers = event.payload.get("supplier_ids", [])
        if not suppliers and event.payload.get("part_ids"):
            with session() as db:
                suppliers = db.exec(select(m.TransitionPath.supplier_id).where(
                    m.TransitionPath.part_id.in_(event.payload["part_ids"])).distinct()).all()
        for sid in sorted(set(suppliers)):
            brief = prepare_brief(sid)
            if brief:
                self.log("brief_ready", brief["strategy"], data={
                    "supplier_id": sid, "part_id": brief["part_id"], "audit_count": brief["audit_count"],
                    "alternative_status": brief["alternative_status"],
                })
