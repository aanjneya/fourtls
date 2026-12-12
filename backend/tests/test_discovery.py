from contextlib import contextmanager

from fastapi.testclient import TestClient
import httpx
import pytest

from backend.agents import backup_scout, discovery
from backend.app.main import app
from backend.core import config, models as m, trace
from backend.core.store import add_all, all_rows

URL = "/api/sourcing/discover"
FEED = "https://directory.example/approved.json"


def _seed():
    add_all([m.Material(component_id="X", category="Castings", drawing_rev="B"),
             m.Supplier(supplier_id="A", name="Mapped Foundry"),
             m.SupplierPartMap(supplier_id="A", component_id="X")])


def _entry(sid, **extra):
    return dict(dict(supplier_id=sid, name=f"Foundry {sid}", country="DE", categories=["castings"],
                     source="Directory 2026", annual_capacity=400, lead_days=6, certifications=["ISO 9001"]),
                **extra)


def test_scout_runs_from_single_source_opportunity_and_reports_unverified_leads(monkeypatch):
    _seed()
    add_all([m.Supplier(supplier_id="B", name="Backup Foundry", category="castings",
                        country="PL", source="supplier-master.csv"),
             m.Supplier(supplier_id="C", name="Other supplier", category="Electronics",
                        country="DE", source="supplier-master.csv")])
    trace.log("opportunities", "change", data={
        "mock": True, "diff": {},
        "items": [{"id": "X/A/single_source", "part_id": "X", "reason": "single_source"}],
    })
    monkeypatch.setattr(discovery.public_directory, "search", lambda *_: pytest.fail("unexpected network"))
    client = TestClient(app)
    path = "/api/sourcing/scout/X"
    assert client.get(path).json()["data"]["state"] == "pending"
    backup_scout.scan()
    result = client.get(path).json()["data"]
    backup_scout.scan()
    assert client.get(path).json()["data"] == result
    assert result["state"] == "complete" and result["external_status"] == "unavailable"
    assert result["internal_records_checked"] == 2
    assert [(row["supplier_id"], row["status"]) for row in result["candidates"]] == [("B", "unverified")]
    assert len(all_rows(m.SupplierPartMap)) == 1
    assert not all_rows(m.OutboxMessage)


def test_buyer_catalogue_strict_filters_and_no_supplier_changes(monkeypatch):
    _seed()
    monkeypatch.setattr(discovery, "_download", lambda *_: pytest.fail("unexpected network"))
    entries = [_entry("A"), _entry("AA", name="Mapped Foundry"), _entry("B"), _entry("C", lead_days=None),
               _entry("D", categories=["Machining"]), _entry("E", country="PT"), _entry("F", annual_capacity=299),
               _entry("G", certifications=[]), _entry("H", part_ids=["X"], lead_days=8)]
    payload = dict(part_id="X", catalogue={"suppliers": entries}, countries=["DE"], annual_units=300,
                   max_lead_days=8, required_certifications=["iso 9001"])
    with TestClient(app) as client:
        data = client.post(URL, json=payload).json()["data"]
        assert data["origin"] == "buyer" and data["searched"] == len(entries)
        assert data["excluded"] == dict(mapped=2, lead_days=1, scope=1, country=1, capacity=1, certifications=1)
        assert [row["supplier_id"] for row in data["candidates"]] == ["H", "B"]
        part, category = data["candidates"]
        assert part["status"] == "unverified" and part["match"] == "part"
        assert "revision B" in part["verification_required"][0]
        assert category["match"] == "category" and "Castings" in category["reasons"][0]
        assert client.post(URL, json={"part_id": "X"}).json()["data"]["origin"] == "unavailable"
        assert client.post(URL, json={"part_id": "Z"}).status_code == 404
        assert client.post(URL, json={"part_id": "X", "url": FEED}).status_code == 422
        entries.append(_entry("a"))
        assert client.post(URL, json=payload).status_code == 422
    assert len(all_rows(m.SupplierPartMap)) == len(all_rows(m.Supplier)) == 1
    assert not all_rows(m.OutboxMessage)


@pytest.mark.parametrize("response", [200, 302, 503, "schema", "offline"])
def test_external_feed_never_transmits_query(monkeypatch, response):
    _seed()
    calls = []

    @contextmanager
    def fake_stream(method, url, **kwargs):
        calls.append(url)
        assert method == "GET" and url == FEED
        assert kwargs == dict(timeout=8, follow_redirects=False, headers={"Accept": "application/json"})
        if response == "offline":
            raise httpx.ConnectError("private provider error")
        body = {"malformed": True} if response == "schema" else {"suppliers": [_entry("new")]}
        yield httpx.Response(200 if response == "schema" else response,
                             json=body, request=httpx.Request(method, url))

    monkeypatch.setattr(httpx, "stream", fake_stream)
    with TestClient(app) as client:
        monkeypatch.setenv("MOCK_MODE", "false")
        monkeypatch.setenv("SUPPLIER_CATALOG_URL", FEED)
        config.reset_settings()
        assert client.post(URL + "?mock=1", json={"part_id": "X"}).json()["data"]["origin"] == "unavailable"
        assert not calls
        data = client.post(URL, json={"part_id": "X", "annual_units": 399}).json()["data"]
        assert calls == [FEED]
        if response == 200:
            assert data["origin"] == "external" and data["candidates"][0]["supplier_id"] == "new"
        else:
            assert data["origin"] == "unavailable" and not data["candidates"]
            assert data["warning"] and FEED not in data["warning"] and "private" not in data["warning"]
