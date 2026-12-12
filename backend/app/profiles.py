"""Supplier evidence, anonymized workspace comparisons and buyer strategy feedback."""
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict, Field, StrictBool
from sqlmodel import select

from .. import system
from ..agents.profiler import update_difficulty
from ..core import events, observability, policy, store, trace
from ..core.benchmarks import BenchmarkStore
from ..core.models import ContactProfile, CustomerProfile, SupplierProfile
from .main import ok

router = APIRouter(prefix="/api/profiles")


class StrategyOutcome(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    strategy: str = Field(min_length=1, max_length=500)
    worked: StrictBool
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
    with store.session() as db:
        # Serialize read-modify-write on the JSON strategy lists.
        db.connection().exec_driver_sql("BEGIN IMMEDIATE")
        profile, contacts = _records(db, supplier_id)
        candidates = [c for c in contacts if not outcome.contact_email or c.email == outcome.contact_email.lower()]
        if not candidates:
            raise HTTPException(404, "No matching contact for this supplier")
        if len(candidates) != 1:
            raise HTTPException(422, "Specify contact_email for this supplier")
        contact = candidates[0]
        for field, selected in (("worked_strategies", outcome.worked), ("avoid_strategies", not outcome.worked)):
            values = [s for s in getattr(contact, field) if s.casefold() != outcome.strategy.casefold()]
            setattr(contact, field, values + ([outcome.strategy] if selected else []))
        update_difficulty(profile, contacts)
        db.commit()

    run_id = trace.new_run_id()
    with observability.start_run_trace(run_id, "profiler.strategy"):
        observability.record_score(run_id, "tactic_outcome", float(outcome.worked))
        observability.record_dataset_item("negotiation-tactics",
                                          {"supplier_id": supplier_id, "strategy": outcome.strategy},
                                          {"worked": outcome.worked},
                                          {"trace_id": run_id, "contact_email": contact.email})
    system.emit(events.PROFILE_UPDATED, {"supplier_ids": [supplier_id]}, source="profiler")
    return ok(contact)


@router.get("/customer")
def customer():
    with store.session() as db:
        return ok(db.get(CustomerProfile, policy.setup().customer))


@router.get("/benchmarks")
def benchmarks():
    profiles = store.all_rows(SupplierProfile)
    cohort = BenchmarkStore()
    cohort.ingest_tenant_metrics(policy.setup().customer, [p.model_dump() for p in profiles])
    return ok({"scope": "current workspace", "statistic": "median of supplier metrics",
               "global": cohort.market_average(),
               "categories": {c: cohort.market_average(c) for c in sorted({p.category for p in profiles})}})
