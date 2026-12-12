from backend.core import config
from backend.examples import check_integrations as checks


def test_preflight_hides_values_and_offline_never_connects(monkeypatch, capsys):
    monkeypatch.setenv("PORTAL_API_TOKEN", "test-token")
    config.reset_settings()
    calls = []
    def fail(_):
        calls.append(True)
        raise ValueError("test-token")
    monkeypatch.setattr(checks, "_portal", fail)
    assert checks.main(["--connect", "portal"]) == 1
    assert not calls
    monkeypatch.setenv("MOCK_MODE", "false")
    config.reset_settings()
    assert checks.main([]) == 0 and not calls
    assert checks.main(["--connect", "portal"]) == 1 and calls
    assert "test-token" not in capsys.readouterr().out


def test_compare_listing(tmp_path):
    tmp_path = tmp_path / "snapshot"
    tmp_path.mkdir()
    (tmp_path / "old").write_bytes(b"old")
    (tmp_path / "a").write_bytes(b"a")
    assert checks.compare_manifest(tmp_path, [{"path": "a", "sha256": "changed"},
                                              {"path": "b", "sha256": "new"}]) == dict(
        portal=2, local=2, added=1, changed=1, only_local=1)


def test_copy_env_region_and_legacy_host(monkeypatch):
    monkeypatch.setenv("LANGFUSE_BASE_URL", "https://regional.example/")
    monkeypatch.setenv("LANGFUSE_HOST", "https://old.example")
    config.reset_settings()
    assert config.get_settings().langfuse_host == "https://regional.example"
    monkeypatch.setenv("LANGFUSE_BASE_URL", "")
    config.reset_settings()
    assert config.get_settings().langfuse_host == "https://old.example"


def test_local_portal_analysis_disables_model_and_outreach(monkeypatch):
    from backend.core import llm, store, models as m
    from backend.app import _chaser
    monkeypatch.setenv("MOCK_MODE", "false")
    config.reset_settings()
    token = llm.local_analysis.set(True)
    try:
        assert llm.complete("example", agent="test", task="offline_test") is None
        assert _chaser().chase(issue_id=None, supplier_id="V")["status"] == "skipped"
        assert not store.all_rows(m.OutboxMessage)
    finally:
        llm.local_analysis.reset(token)
