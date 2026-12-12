"""Studio-only proof, isolated even when the buyer already has a workspace."""
import json
import subprocess

from fastapi.testclient import TestClient

from backend.app import studio
from backend.app.main import app as shared_api
from backend.core import models, store
from backend.core.config import REPO_ROOT

URL = "/api/launch/proof"
LOCAL = {"base_url": "http://127.0.0.1:8017", "client": ("127.0.0.1", 41235)}


def test_studio_proof_matches_film_without_changing_buyer_state():
    store.add_all([models.DropRecord(label="Buyer's workspace", status="completed", run_id="prior")])
    expected = json.loads((REPO_ROOT / "frontend/src/launch/proof.json").read_text())
    with TestClient(studio.app, **LOCAL) as client:
        before = client.get("/api/health").json()["data"]
        response = client.post(URL, headers={"origin": "http://localhost:5177"})
        envelope = response.json()
        assert response.status_code == 200 and envelope["ok"] and envelope["mocked"]
        proof = envelope["data"]
        if not (REPO_ROOT / "backend/data/portal-check/files/suppliers/SUP-0029_Guangzhou_ProRotor"
                / "notices/Quotation_2027_volumes.pdf").is_file():
            expected["portal"] = None
        assert proof == expected
        assert not proof["baseline"]["notice"] and proof["letter"]["increase"] == 6
        assert proof["order"]["unchanged"] and proof["order"]["before"] == proof["order"]["after"]
        assert "@" not in response.text
        after = client.get("/api/health").json()["data"]
        assert after["activity_version"] == before["activity_version"]
        assert after["lastDrop"]["run_id"] == "prior"
        assert not store.all_rows(models.SourceVersion)
        assert not store.all_rows(models.OutboxMessage)


def test_studio_only_and_fixed_inputs():
    with TestClient(shared_api, **LOCAL) as client:
        assert client.post(URL).status_code == 404
    with TestClient(studio.app, base_url=LOCAL["base_url"]) as client:
        assert client.post(URL).status_code == 403
    with TestClient(studio.app, **LOCAL) as client:
        assert client.post(URL, json={"files": []}).status_code == 400
        assert client.post(URL, headers={"origin": "https://example.org"}).status_code == 403
        with studio._proof_lock:
            assert client.post(URL).status_code == 409


def test_studio_replay_failure_keeps_details_private_and_allows_retry(monkeypatch):
    def fail(*args, **kwargs):
        raise subprocess.CalledProcessError(1, ["private-command"], stderr=b"private-error")

    with TestClient(studio.app, **LOCAL) as client:
        monkeypatch.setattr(studio.subprocess, "run", fail)
        for _ in range(2):
            response = client.post(URL)
            assert response.status_code == 503
            assert "private" not in response.text
