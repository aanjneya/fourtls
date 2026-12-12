"""Supplier evidence, anonymized workspace comparisons and buyer strategy feedback."""
from uuid import uuid4

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict, Field, StrictBool
from sqlmodel import select

from .. import system
from ..agents.headroom import headroom
from ..core import events, observability, policy, store, trace
from ..core.benchmarks import BenchmarkStore, comparison_hint
from ..core.config import get_settings, offline_request
from ..core.models import ContactProfile, CustomerProfile, NegotiationOutcome, Supplier, SupplierProfile
from . import ok

router = APIRouter(prefix="/api/profiles")


class StrategyOutcome(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    strategy: str = Field(min_length=1, max_length=500)
    worked: StrictBool
    part_id: str | None = Field(default=None, min_length=1, max_length=128)
    observation_id: str | None = Field(default=None, min_length=1, max_length=128)
    evidence: str = Field(default="", max_length=500)
    contact_email: str | None = Field(default=None, min_length=1, max_length=320)


def _records(db, supplier_id):
    profile = db.get(SupplierProfile, supplier_id)
    if not profile:
        raise HTTPException(404, "Unknown supplier profile")
    contacts = db.exec(select(ContactProfile).where(ContactProfile.supplier_id == supplier_id)
                       .order_by(ContactProfile.email)).all()
    return profile, contacts


@router.get("/suppliers")
def suppliers():
    with store.session() as db:
        return ok(db.exec(select(SupplierProfile).order_by(SupplierProfile.supplier_id)).all())


@router.get("/suppliers/{supplier_id}")
def supplier(supplier_id: str):
    with store.session() as db:
        profile, contacts = _records(db, supplier_id)
        return ok({**profile.model_dump(), "contacts": contacts})


@router.post("/suppliers/{supplier_id}/strategy")
def record_strategy(supplier_id: str, outcome: StrategyOutcome):
    if offline_request.get():
        raise HTTPException(409, "Use a separate mock workspace for simulated tactic outcomes.")
    with store.session() as db:
        db.connection().exec_driver_sql("BEGIN IMMEDIATE")
        profile, contacts = _records(db, supplier_id)
        if outcome.part_id and outcome.part_id not in profile.metrics.get("materials", {}):
            raise HTTPException(422, "No evidence this supplier is linked to the material")
        candidates = [c for c in contacts if not outcome.contact_email or c.email == outcome.contact_email.lower()]
        if not candidates:
            raise HTTPException(404, "No matching contact for this supplier")
        if len(candidates) != 1:
            raise HTTPException(422, "Specify contact_email for this supplier")
        contact = candidates[0]
        key = f"feedback:{supplier_id}:{outcome.observation_id or uuid4().hex}"
        values = dict(supplier_id=supplier_id, contact_email=contact.email, part_id=outcome.part_id or "",
                      strategy=outcome.strategy, worked=outcome.worked, evidence=outcome.evidence,
                      mock=get_settings().mock_mode)
        prior = db.get(NegotiationOutcome, key)
        if prior:
            if any(getattr(prior, field) != value for field, value in values.items()):
                raise HTTPException(409, "Observation already recorded with different details")
        else:
            db.add(NegotiationOutcome(key=key, **values))
            db.commit()

    if not prior:
        _score(outcome, supplier_id, contact, key)
    result = system.emit(events.NEGOTIATION_CLOSED, {"supplier_ids": [supplier_id]}, source="profiler")
    if result["failures"]:
        raise HTTPException(503, f"Feedback saved as {key}. Profile refresh needs review.")
    with store.session() as db:
        return ok(db.get(ContactProfile, (supplier_id, contact.email)))


def _score(outcome, supplier_id, contact, key):
    run_id = trace.new_run_id()
    with observability.start_run_trace(run_id, "profiler.strategy"):
        observability.record_score(run_id, "tactic_outcome", float(outcome.worked))
        observability.record_dataset_item("negotiation-tactics",
                                          {"supplier_id": supplier_id, "strategy": outcome.strategy},
                                          {"worked": outcome.worked},
                                          {"trace_id": run_id, "contact_email": contact.email,
                                           "observation": key, "part_id": outcome.part_id})


@router.get("/customer")
def customer():
    with store.session() as db:
        profile = db.get(CustomerProfile, policy.setup().customer)
        return ok({**profile.model_dump(), "headroom": headroom(db)} if profile else None)


@router.get("/benchmarks")
def benchmarks():
    profiles = store.all_rows(SupplierProfile)
    cohort = BenchmarkStore()
    cohort.ingest_tenant_metrics(policy.setup().customer, [p.model_dump() for p in profiles])
    return ok({"scope": "current workspace", "statistic": "median of supplier metrics",
               "global": cohort.market_average(),
               "categories": {c: cohort.market_average(c) for c in sorted({p.category for p in profiles})}})


@router.get("/materials/{part_id}")
def material_peers(part_id: str):
    with store.session() as db:
        vendors = {v.supplier_id: v for v in store.latest_by(db.exec(select(Supplier)), "supplier_id")}
        rows = {p.supplier_id: p.metrics["materials"][part_id] for p in db.exec(select(SupplierProfile))
                if part_id in p.metrics.get("materials", {})}
    if not rows:
        raise HTTPException(404, "No suppliers linked to this material")
    suppliers = []
    for sid, row in sorted(rows.items()):
        vendor = vendors.get(sid)
        comparison = comparison_hint(rows, sid)
        hint = None if not comparison else ("positive_benchmark" if comparison[0] else "slower_benchmark")
        suppliers.append(dict(**row, supplier_id=sid, name=vendor.name if vendor else "",
                              category=vendor.category if vendor else "",
                              qualification=vendor.qualification_status if vendor else "", hint=hint))
    return ok(dict(part_id=part_id, scope="buyer only, exact material in current workspace", suppliers=suppliers,
                   limitations=[
                       "Order spend uses PO terms by currency. Posted quantities include partial receipts and may be held.",
                       "Posted shares use known receipt totals. Past volumes and mapping prices do not guarantee capacity.",
                       "Grades describe attributed faults. Timing describes postings and may include carrier delays.",
                       "Hints require two other suppliers with at least three measurements and six weeks of overlapping history."
                   ]))


@router.get("/materials/{part_id}/activity")
def activity(part_id: str):
    from ..agents.material_activity import material_activity

    with store.session() as db:
        story = material_activity(db, part_id)
        if not story:
            raise HTTPException(404, "No suppliers linked to this material")
        return ok(story)
