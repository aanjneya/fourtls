"""Small independent fixtures model one shared part and two production lines."""
import pytest
from fastapi.testclient import TestClient

from backend import system
from backend.app.main import app
from backend.app.atlas import sync_folder
from backend.core.config import get_settings


@pytest.fixture
def client(monkeypatch, tmp_path):
    root = tmp_path / "mirror"
    root.mkdir()
    monkeypatch.setenv("DATA_ROOT", str(root))
    monkeypatch.setenv("REPLAY_DB_PATH", "")
    monkeypatch.setenv("CHASER_SEND", "false")
    get_settings.cache_clear()
    system.reset()
    with TestClient(app) as service:
        yield service


def send(client, **files):
    return client.post("/api/atlas/import", files=[("files", (name, value)) for name, value in files.items()])


def atlas(client):
    return client.get("/api/atlas").json()["data"]


def test_revised_stock_recalculates_both_lines_and_preserves_every_version(client):
    stock = "snapshot_date,site,material_id,batch,quantity\n2026-12-11,H,M-1,LOT,81\n2026-12-11,H,M-2,OTHER,80\n"
    batch = {"master/products.csv": "product_id,name,plan_weekly_units\nA,Motor A,60\nB,Motor B,40\n",
             "master/parts.csv": "component_id,description,category,drawing_rev\nM-1,Case,Metal,A\nM-2,Cap,Metal,A\n",
             "master/bom.csv": "parent_id,child_id,qty_per\nA,M-1,1\nB,M-1,1\nB,M-2,1\n",
             "stock.csv": stock}
    result = send(client, **batch).json()["data"]
    assert result["added"] == 4 and result["status"] == "completed" and not result["review"]
    data = atlas(client)
    assert sum(p["forecast"]["shortfall"] for p in data["products"]) == 19
    assert {p["forecast"]["details"]["first_shortage_date"] for p in data["products"]} == {"2026-12-18"}
    assert send(client, **{"copy.csv": stock}).json()["data"]["skipped"] == 1
    revised = "Snapshot Date,Material ID,Batch,Quantity\n2026-12-12,M-1,LOT,100\n"
    assert send(client, **{"stock.csv": revised}).json()["data"]["changed"] == 1
    data = atlas(client)
    assert all(p["forecast"]["shortfall"] == 0 for p in data["products"])
    assert not [i for i in data["issues"] if i["type"] == "forecast_exposure" and i["status"] != "resolved"]
    vs = [v for v in data["sources"] if v["path"] == "imports/stock.csv"]
    assert len(vs) == 2 and vs[0]["sha256"] != vs[1]["sha256"]
    assert client.get(f"/api/atlas/sources/{vs[1]['id']}").content.decode() == stock
    assert send(client, **{"stock.csv": revised.replace("100", "80")}).json()["data"]["changed"] == 1
    data = atlas(client)
    assert sum(p["forecast"]["shortfall"] for p in data["products"]) == 20
    assert any(c["field"] == "quantity" and c["new_value"] == "80.0" for c in data["changes"])


def test_folder_incremental_sync_and_unchanged_files(client):
    root = get_settings().data_root
    doc = root / "evidence.md"
    doc.write_text("A note from receiving.")
    assert sync_folder()["added"] == 1
    assert sync_folder() is None
    doc.write_text("Revised note from receiving.")
    assert sync_folder()["changed"] == 1
    assert len(atlas(client)["sources"]) == 2


def test_ambiguous_documents_and_invalid_uploads(client):
    assert send(client, **{"unknown.csv": "one,two\nA,5"}).json()["data"]["review"] == ["imports/unknown.csv"]
    assert send(client, **{"broken.xlsx": "invalid"}).status_code == 422
    assert send(client, **{"../escaped.csv": "a,b\nx,y"}).status_code == 422
    assert send(client, **{"bad.bin": "bad"}).status_code == 415
    assert len(atlas(client)["sources"]) == 1


def test_column_reuse_binds_new_header_spellings(client):
    for name, text in [("a.csv", "material_id,batch,quantity,snapshot_date\nM,L,80,2026-12-11"),
                       ("b.csv", "Snapshot date;Quantity;Material ID;Batch\n2026-12-11;101;M;L")]:
        result = send(client, **{name: text}).json()["data"]
        assert result["status"] == "completed" and not result["review"]
    assert atlas(client)["changes"][0]["new_value"] == "101.0"


def test_json_row_array_is_mapped_without_a_filename_hint(client):
    payload = '[{"component_id":"M-7","description":"Shell","drawing_rev":"C"}]'
    result = send(client, **{"new-source.json": payload}).json()["data"]
    assert not result["review"]
    data = atlas(client)
    assert data["parts"][0]["id"] == "M-7"
    assert data["sources"][0]["links"] == ["M-7"]
