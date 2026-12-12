"""Search for backup suppliers when the opportunity scan finds a single source."""
from datetime import timedelta, timezone
import logging
import re

from sqlmodel import select

from ..core import llm, models as m, trace
from ..core.config import get_settings, offline_request
from ..core.store import latest_by, session
from . import opportunities, public_directory
from .discovery import DirectorySupplier, DiscoveryQuery, SupplierCatalogue, _context, discover

AGENT = "backup_scout"


def _targets():
    return {row["part_id"]: row["id"] for row in opportunities.latest()["opportunities"]
            if row["reason"] == "single_source"}


def _last_scan(db, part_id, trigger):
    return db.exec(select(m.AgentLog).where(
        m.AgentLog.agent == AGENT, m.AgentLog.action == "searched",
        m.AgentLog.data["part_id"].as_string() == part_id,
        m.AgentLog.data["trigger"].as_string() == trigger,
        m.AgentLog.data["mock"].as_boolean() == get_settings().mock_mode,
    ).order_by(m.AgentLog.id.desc()).limit(1)).first()


def status(part_id):
    if offline_request.get():
        return None
    trigger = _targets().get(part_id)
    if not trigger:
        return None
    with session() as db:
        result = _last_scan(db, part_id, trigger)
    if not result:
        return dict(state="pending", checked_at=None, internal_records_checked=0,
                    external_status="pending", candidates=[])
    return dict(state="complete", checked_at=result.ts.replace(tzinfo=timezone.utc), **result.data["report"])


def _search(part_id):
    material, _, _ = _context(part_id)
    with session() as db:
        suppliers = latest_by(db.exec(select(m.Supplier)), "supplier_id")
    catalogue = SupplierCatalogue(suppliers=[
        DirectorySupplier(supplier_id=row.supplier_id, name=row.name or row.legal_name,
                          country=row.country.upper(), source=row.source, categories=[row.category])
        for row in suppliers if row.category and row.source and (row.name or row.legal_name)
        and all(len(value) <= 400 for value in (row.supplier_id, row.name or row.legal_name, row.source, row.category))
        and re.fullmatch(r"[A-Za-z]{2}", row.country)
    ])
    local = discover(DiscoveryQuery(part_id=part_id, catalogue=catalogue))
    candidates = {row["name"].casefold(): row for row in local["candidates"]}
    external_status = "unavailable"
    settings = get_settings()
    if not llm.is_mock():
        capabilities = public_directory.suggestions(material.description, material.category) if material else []
        queries = []
        if settings.supplier_catalog_url:
            queries.append(DiscoveryQuery(part_id=part_id))
        if capabilities and settings.openai_api_key:
            queries.append(DiscoveryQuery(part_id=part_id, public_capability=capabilities[0]))
        for query in queries:
            result = discover(query)
            if result["origin"] != "unavailable" or result["warning"] == public_directory.NO_PUBLIC_LEADS:
                external_status = "searched"
            for lead in result["candidates"]:
                candidates.setdefault(lead["name"].casefold(), lead)
    ordered = sorted(candidates.values(), key=lambda row: (row["match"] != "part", row["name"].casefold()))
    return dict(internal_records_checked=local["searched"], external_status=external_status, candidates=ordered)


def scan():
    if offline_request.get():
        return
    for part_id, trigger in sorted(_targets().items()):
        with session() as db:
            previous = _last_scan(db, part_id, trigger)
        if previous and m.utcnow() - previous.ts.replace(tzinfo=timezone.utc) < timedelta(hours=24):
            continue
        try:
            with trace.working(AGENT, "search.backup_suppliers"):
                report = _search(part_id)
        except LookupError:
            continue  # The part can be withdrawn after the opportunity was recorded.
        trace.new_run_id()
        trace.log(AGENT, "searched", f"Found {len(report['candidates'])} backup supplier leads",
                  data=dict(part_id=part_id, trigger=trigger, mock=get_settings().mock_mode, report=report))


def work(stop):
    while not stop.is_set():
        try:
            scan()
        except Exception:
            logging.exception("Could not search for backup suppliers")
        stop.wait(15)
