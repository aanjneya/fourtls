"""Find new supplier leads locally. Do not send customer queries to the directory."""
from __future__ import annotations

from collections import Counter
from typing import Annotated
from urllib.parse import urlsplit

import httpx
from pydantic import BaseModel, ConfigDict, Field, model_validator
from sqlmodel import select

from ..core import llm, models as m
from ..core.config import get_settings
from ..core.store import latest_by, session
from . import public_directory

Text = Annotated[str, Field(min_length=1, max_length=400)]
Country = Annotated[str, Field(pattern=r"^[A-Z]{2}$")]
Units = Annotated[int, Field(gt=0, le=10**12, strict=True)]
Days = Annotated[int, Field(gt=0, le=3650, strict=True)]


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class DirectorySupplier(Input):
    supplier_id: Text
    name: Text
    country: Country
    source: Text
    part_ids: list[Text] = Field(default_factory=list, max_length=500)
    categories: list[Text] = Field(default_factory=list, max_length=100)
    annual_capacity: Units | None = None
    lead_days: Days | None = None
    certifications: list[Text] = Field(default_factory=list, max_length=100)

    @model_validator(mode="after")
    def has_scope(self):
        if not (self.part_ids or self.categories):
            raise ValueError("Provide at least one supported part or category.")
        return self


class SupplierCatalogue(Input):
    suppliers: list[DirectorySupplier] = Field(max_length=5000)

    @model_validator(mode="after")
    def distinct_ids(self):
        if len({s.supplier_id.casefold() for s in self.suppliers}) != len(self.suppliers):
            raise ValueError("Duplicate directory supplier ID.")
        return self


class DiscoveryQuery(Input):
    part_id: Text
    public_capability: public_directory.Capability | None = None
    catalogue: SupplierCatalogue | None = None
    countries: list[Country] = Field(default_factory=list, max_length=250)
    annual_units: Units | None = None
    max_lead_days: Days | None = None
    required_certifications: list[Text] = Field(default_factory=list, max_length=100)

    @model_validator(mode="after")
    def single_source(self):
        if self.public_capability and self.catalogue is not None:
            raise ValueError("Select either a public search or a buyer catalogue.")
        return self


def _download(url: str) -> SupplierCatalogue:
    parsed = urlsplit(url)
    if parsed.scheme != "https" or not parsed.hostname or parsed.username is not None:
        raise ValueError("Expected an HTTPS directory.")
    payload = bytearray()
    with httpx.stream("GET", url, headers={"Accept": "application/json"}, follow_redirects=False,
                      timeout=8) as response:
        response.raise_for_status()
        for block in response.iter_bytes():
            if len(payload) + len(block) > 5_000_000:
                raise ValueError("Catalogue size limit exceeded.")
            payload.extend(block)
    return SupplierCatalogue.model_validate_json(payload)


def _catalogue(query):
    if query.catalogue is not None:
        return query.catalogue.suppliers, "buyer", None
    settings = get_settings()
    if llm.is_mock():
        return [], "unavailable", "Offline mode. Supply a catalogue in the request."
    if not settings.supplier_catalog_url:
        return [], "unavailable", "Configure SUPPLIER_CATALOG_URL or supply a catalogue."
    try:
        return _download(settings.supplier_catalog_url).suppliers, "external", None
    except (ValueError, httpx.HTTPError, httpx.InvalidURL):
        # Provider errors can contain private URLs or response text.
        return [], "unavailable", "The directory failed to load or returned an invalid catalogue."


def _context(part_id):
    with session() as db:
        material = latest_by(db.exec(select(m.Material).where(m.Material.component_id == part_id)),
                             "component_id")
        mapped = set(db.exec(select(m.SupplierPartMap.supplier_id).where(
            m.SupplierPartMap.component_id == part_id)))
        if not material and not mapped:
            raise LookupError("Unknown part. Ingest the material or supplier mapping first.")
        names = {name.casefold() for supplier in db.exec(select(m.Supplier).where(m.Supplier.supplier_id.in_(mapped)))
                 for name in (supplier.name, supplier.legal_name) if name}
    return (material[0] if material else None), {sid.casefold() for sid in mapped}, names


def discover(query: DiscoveryQuery) -> dict:
    material, mapped, names = _context(query.part_id)
    category = material.category if material else ""
    drawing = material.drawing_rev if material else ""
    summaries = {}
    if query.public_capability:
        if not material or query.public_capability not in public_directory.suggestions(material.description, category):
            raise ValueError("Public capability does not match the material description or category.")
        leads, warning = public_directory.search(query.public_capability)
        origin = "public_search" if leads else "unavailable"
        entries = []
        for lead in leads:
            summaries[lead["supplier_id"]] = lead["summary"]
            entries.append(DirectorySupplier(**{k: v for k, v in lead.items() if k != "summary"}))
    else:
        entries, origin, warning = _catalogue(query)
    excluded = Counter()
    candidates = []
    required = {cert.casefold() for cert in query.required_certifications}
    for entry in entries:
        exact = query.part_id in entry.part_ids
        if entry.supplier_id.casefold() in mapped or entry.name.casefold() in names:
            excluded["mapped"] += 1
        elif not query.public_capability and not exact and category.casefold() not in {c.casefold() for c in entry.categories}:
            excluded["scope"] += 1
        elif query.countries and entry.country not in query.countries:
            excluded["country"] += 1
        elif query.annual_units and (entry.annual_capacity or 0) < query.annual_units:
            excluded["capacity"] += 1
        elif query.max_lead_days and (entry.lead_days is None or entry.lead_days > query.max_lead_days):
            excluded["lead_days"] += 1
        elif not required.issubset({cert.casefold() for cert in entry.certifications}):
            excluded["certifications"] += 1
        else:
            if query.public_capability:
                match, reasons = "capability", [summaries[entry.supplier_id]]
            elif exact:
                match, reasons = "part", [f"Lists {query.part_id}."]
            else:
                match, reasons = "category", [f"Lists category {category}. Confirm capability for {query.part_id}."]
            if query.annual_units:
                reasons.append(f"Lists annual capacity of {entry.annual_capacity:,} against {query.annual_units:,} required.")
            if query.max_lead_days:
                reasons.append(f"Lists {entry.lead_days} days against a limit of {query.max_lead_days}.")
            if required:
                reasons.append("Lists all requested certifications.")
            checks = [
                f"Verify identity, certificates, samples and quality release for {query.part_id}"
                + (f" revision {drawing}." if drawing else " against the released drawing."),
                "Confirm dedicated capacity, origin, route and delivery date in writing.",
                "Obtain a comparable landed quote including freight, duties and tooling before allocation.",
            ]
            candidates.append(dict(**entry.model_dump(), status="unverified", match=match,
                                   reasons=reasons, verification_required=checks))
    candidates.sort(key=lambda c: (c["match"] != "part", c["lead_days"] or 3651, c["supplier_id"]))
    return dict(part_id=query.part_id, category=category, origin=origin, warning=warning,
                public_capability=query.public_capability,
                searched=len(entries), excluded=dict(excluded), candidates=candidates)
