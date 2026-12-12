"""Buyer-owned assumptions for ongoing review of a single part. No purchasing authority."""
from __future__ import annotations

from datetime import date, datetime, timezone

from pydantic import BaseModel, ConfigDict, Field, ValidationError
from sqlalchemy import JSON, Column, UniqueConstraint
from sqlmodel import Field as DBField, SQLModel, func, select

from ..core import bids, models as m
from ..core.config import get_settings
from .portfolio import PortfolioInputs, Source, optimize


class SourcingWatchRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    owner: Source
    source: Source
    valid_until: date
    inputs: PortfolioInputs | None
    version: int | None = Field(default=None, gt=0, strict=True)


class WatchRecord(SQLModel, table=True):
    """Append-only so a review can always point to the inputs that produced it."""
    __tablename__ = "sourcing_watches"
    __table_args__ = (UniqueConstraint("mock", "part_id", "version"),)
    id: int | None = DBField(default=None, primary_key=True)
    part_id: str
    mock: bool
    version: int
    owner: str
    source: str
    valid_until: date
    recorded_at: datetime = DBField(default_factory=m.utcnow)
    inputs: dict | None = DBField(sa_column=Column(JSON))


class WatchConflict(ValueError):
    pass


def _view(record):
    if not record:
        return None
    status = "retired" if record.inputs is None else "expired" if record.valid_until < bids.today() else "active"
    # SQLite stores our UTC timestamps without timezone information.
    recorded_at = record.recorded_at.replace(tzinfo=timezone.utc).isoformat()
    return dict(id=record.id, part_id=record.part_id, version=record.version, status=status,
                owner=record.owner, source=record.source, valid_until=record.valid_until.isoformat(),
                recorded_at=recorded_at, inputs=record.inputs)


def current(db, part_id):
    return _view(db.exec(select(WatchRecord).where(
        WatchRecord.mock == get_settings().mock_mode, WatchRecord.part_id == part_id
    ).order_by(WatchRecord.version.desc()).limit(1)).first())


def save(db, part_id, request: SourcingWatchRequest):
    """Call under BEGIN IMMEDIATE so the version check and insert share one writer."""
    previous = current(db, part_id)
    if request.version != (previous["version"] if previous else None):
        raise WatchConflict("Reload the latest watch and submit its version before replacing it.")
    inputs = None
    if request.inputs is None:
        if not previous or previous["status"] == "retired":
            raise WatchConflict("There is no current watch to retire.")
    else:
        if request.valid_until < bids.today():
            raise ValueError("The watch needs a current or future validity date.")
        if request.inputs.change_parts and request.inputs.change_parts != [part_id]:
            raise ValueError("Only the watched part can change in this scenario.")
        scenario = request.inputs.model_copy(update={"change_parts": [part_id]})
        optimize(db, scenario)
        inputs = scenario.model_dump(mode="json", exclude_unset=True)
    record = WatchRecord(part_id=part_id, mock=get_settings().mock_mode, version=(request.version or 0) + 1,
                         owner=request.owner, source=request.source, valid_until=request.valid_until, inputs=inputs)
    db.add(record)
    db.commit()
    return _view(record)


def _plans(report, option, watch):
    """Only constrained portfolio winners with current landed evidence qualify."""
    for goal, reason in (("cheapest", "cost"), ("fastest", "time"), ("leanest", "overhead")):
        plan = report["proposals"][goal]
        if not plan["changes"] or option["memo_status"] == "expired":
            continue
        change, = plan["changes"]
        if change["basis"] != "landed" or change["blockers"]:
            continue
        net = plan["net_12m_eur"]
        days = change["lead_days_saved"]
        cut = report["baseline"]["supplier_count"] - plan["supplier_count"]
        hours = plan["buyer_hours_saved_12m"]
        if reason == "cost" and (net is None or net <= 0):
            continue
        if reason == "time" and (days is None or days <= 0):
            continue
        if reason == "overhead" and cut <= 0 and hours <= 0:
            continue
        allocation = ", ".join(f"{sid} {units:,}" for sid, units in change["allocation"].items() if units)
        due = [watch["valid_until"]]
        due.extend(str(t["valid_until"]) for t in change["current_terms"] + change["target_terms"]
                   if t.get("valid_until"))
        due.extend(r["valid_until"] for r in option["release_checks"]
                   if r["valid_until"] and change["allocation"].get(r["supplier_id"]))
        yield reason, dict(
            allocation=change["allocation"], case_ids=change["case_ids"],
            supplier_id=change["receiving_supplier"], annual_gross=change["annual_savings_native"],
            case_id=str(change["case_ids"][0]) if len(change["case_ids"]) == 1 else None,
            action=f"Review the {reason} alternative for {watch['part_id']} ({allocation} annual units). "
                   "Compare each alternative separately. Recheck shared capacity and obtain buyer approval.",
            due_on=min(due), blockers=[], evidence=list(dict.fromkeys([watch["source"], *change["evidence"]])),
            lead_days_saved=days, projected_net_12m_eur=net, projected_margin_delta_pp=plan["margin_delta_pp"],
            projected_buyer_hours_saved_12m=hours, projected_supplier_count=plan["supplier_count"],
            suppliers_removed=plan["suppliers_removed"],
        )


def _review(db, watch):
    if watch["status"] == "expired":
        yield "expired", dict(action="Renew or retire the expired sourcing assumptions.",
                              blockers=["Buyer assumptions expired."])
        return
    try:
        report = optimize(db, PortfolioInputs.model_validate(watch["inputs"]))
    except ValidationError:
        yield "blocked", dict(action="Update the saved scenario before using its projections.",
                              blockers=["Saved planning inputs no longer pass validation."])
        return
    except ValueError as exc:
        yield "blocked", dict(action="Update the saved scenario against current purchasing records.",
                              blockers=[str(exc)])
        return
    option = next(o for o in report["options"] if o["part_id"] == watch["part_id"])
    plans = list(_plans(report, option, watch))
    if plans:
        yield from plans
        return
    blockers = list(option["blockers"])
    nearest = min(option["proposals"], key=lambda p: len(p["blockers"]), default=None)
    if nearest:
        blockers.extend(nearest["blockers"])
    if not blockers:
        blockers.append("No eligible change improves the watched objectives within shared capacity.")
    yield "blocked", dict(action="Keep current allocations. Review constraints and refresh written landed terms.",
                          blockers=list(dict.fromkeys(blockers)),
                          evidence=list(dict.fromkeys([watch["source"], *option["sources"]])))


def opportunities(db):
    ids = select(func.max(WatchRecord.id)).where(WatchRecord.mock == get_settings().mock_mode).group_by(
        WatchRecord.part_id)
    for record in db.exec(select(WatchRecord).where(WatchRecord.id.in_(ids)).order_by(WatchRecord.part_id)):
        watch = _view(record)
        if watch["status"] == "retired":
            continue
        for reason, details in _review(db, watch):
            item = dict(id=f"{record.part_id}/watch/{reason}", part_id=record.part_id, reason=f"watch_{reason}",
                        watch_id=record.id, owner=record.owner, due_on=watch["valid_until"],
                        evidence=[record.source], buyer_approval_required=True)
            yield {**item, **details}
