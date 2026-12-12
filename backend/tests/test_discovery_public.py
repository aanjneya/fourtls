from types import SimpleNamespace as Record
from unittest.mock import Mock

import pytest
from fastapi.testclient import TestClient

from backend.agents import public_directory as public, risk_scout
from backend.app.main import app
from backend.core import config, models as m
from backend.core.store import add_all, all_rows

URL = "/api/sourcing/discover"
QUERY = {"part_id": "PRIVATE-ID", "public_capability": "aluminium_die_casting"}


def _response(rows):
    annotations, text = [], ""
    for row, url in rows:
        text += row
        if url:
            annotations.append(Record(type="url_citation", url=url, start_index=len(text), end_index=len(text) + 1))
            text += "*"
        text += "\n"
    block = Record(type="output_text", text=text, annotations=annotations)
    return Record(status="completed", output=[
        Record(type="web_search_call", status="completed"), Record(type="message", content=[block]),
    ])


@pytest.fixture()
def search(monkeypatch):
    add_all([m.Material(component_id="PRIVATE-ID", description="Confidential housing", category="Castings"),
             m.Supplier(supplier_id="V", name="Our Foundry"),
             m.SupplierPartMap(supplier_id="V", component_id="PRIVATE-ID")])
    monkeypatch.setenv("MOCK_MODE", "false")
    monkeypatch.setenv("OPENAI_API_KEY", "test")
    config.reset_settings()
    client = Mock()
    monkeypatch.setattr(public.llm, "_openai_client", lambda: client)
    monkeypatch.setattr(public.observability, "log_generation", Mock())
    create = client.with_options.return_value.responses.create
    create.return_value = _response([
        ("Smith | DE | Offers aluminium die casting. ", "https://smith.example/factory"),
        ("Jones | PL | Offers aluminium die casting. ", "https://jones.example"),
        ("Smith II | DE | Offers aluminium die casting. ", "https://www.smith.example/other"),
        ("Unrelated | DE | Makes only labels. ", "https://unrelated.example"),
        ("**Our Foundry** | DE | Offers aluminium die casting. ", "https://ours.example"),
        ("Unsupported | DE | No supporting citation.", None),
        ("Bad code | ZZ | Unrecognized country. ", "https://bad.example"),
        ("Plain | DE | No HTTPS source. ", "http://plain.example"),
    ])
    return create


def test_cited_web_search_is_opt_in_and_keeps_customer_context_local(search):
    client = TestClient(app)
    assert client.post(URL + "?mock=1", json=QUERY).json()["data"]["origin"] == "unavailable"
    for extra in [{"public_capability": "industrial_labels"}, {"public_capability": "secret request"},
                  {"catalogue": {"suppliers": []}}]:
        assert client.post(URL, json=QUERY | extra).status_code == 422
    search.assert_not_called()
    report = client.post(URL, json=QUERY | {"countries": ["DE"]}).json()["data"]
    assert report["origin"] == "public_search"
    assert report["excluded"] == {"country": 1, "mapped": 1}
    lead, = report["candidates"]
    assert lead["source"] == "https://smith.example/factory" and lead["status"] == "unverified"
    assert lead["match"] == "capability" and lead["annual_capacity"] is None
    assert lead["lead_days"] is None and not lead["certifications"]
    kwargs = search.call_args.kwargs
    assert kwargs["store"] is False and kwargs["input"] == "aluminium die casting"
    for private in ["PRIVATE-ID", "Confidential housing", "Our Foundry"]:
        assert private not in str(kwargs)
    assert not all_rows(m.OutboxMessage) and len(all_rows(m.Supplier)) == 1


@pytest.mark.parametrize("constraint", [{"annual_units": 10}, {"required_certifications": ["ISO 9001"]},
                                        {"max_lead_days": 10}])
def test_unverified_search_does_not_invent_proof(search, constraint):
    report = TestClient(app).post(URL, json=QUERY | constraint).json()["data"]
    assert report["searched"] == 3 and not report["candidates"]


def test_public_search_outage_and_missing_support(search):
    c = TestClient(app)
    search.return_value.output.pop(0)
    assert c.post(URL, json=QUERY).json()["data"]["origin"] == "unavailable"
    search.side_effect = public.OpenAIError("private message")
    data = c.post(URL, json=QUERY).json()["data"]
    assert data["warning"] and not data["candidates"] and "private message" not in str(data)


def test_live_risk_playbook_never_invents_supplier_or_risk_improvements(search, monkeypatch):
    monkeypatch.setattr(risk_scout, "collect_external_signals", lambda **kw: ([],))
    supplier, = all_rows(m.Supplier)
    part, = all_rows(m.Material)
    ctx = Record(reference_now=None, materials={part.component_id: part}, suppliers={"V": supplier})
    risk = Record(is_single_source=True, supplier_id="V", entity_id=part.component_id, entity_name="Casting",
                  grade=5, rating="B", score_0_100=80, reasons=[])
    scout, = risk_scout.build_second_source_scouts(ctx, {part.component_id: risk}, [])
    assert not scout["simulated"] and scout["discovery"] == QUERY
    assert not scout["candidates"] and not scout["safe_corridors"]
    assert scout["projected_dual_score"] == scout["current_score"]
    assert "€" not in scout["rfq_body"]
    search.assert_not_called()
