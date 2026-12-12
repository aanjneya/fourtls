"""Reproduce portal failure and recovery in an isolated mirror with local-only downstream agents."""
import hashlib
from dataclasses import replace
from types import SimpleNamespace

import pytest

from backend import system
from backend.agents import watcher
from backend.core import config, versions
from backend.core.models import DropRecord, PortalFile, SourceVersion
from backend.core.store import all_rows

FIRST, SECOND = "site/a.txt", "site/b.txt"


def _sha(data):
    return hashlib.sha256(data).hexdigest()


@pytest.fixture
def portal(tmp_path, monkeypatch):
    settings = replace(config.get_settings(), mock_mode=False, portal_api_token="test",
                       portal_base_url="https://portal.example", portal_mirror=tmp_path / "mirror",
                       data_root=tmp_path / "fixture")
    files = {FIRST: b"first", SECOND: b"second"}
    downloads = []

    def listing(self):
        return [dict(path=p, bytes=len(b), sha256=_sha(b), url=p) for p, b in files.items()]

    def fetch(self, url):
        downloads.append(url)
        return files[url]

    monkeypatch.setattr(watcher, "get_settings", lambda: settings)
    monkeypatch.setattr(watcher.Watcher, "list_portal", listing)
    monkeypatch.setattr(watcher.Watcher, "_get", fetch)
    assert system.watch_once()["status"] == "completed"
    downloads.clear()
    return SimpleNamespace(files=files, mirror=settings.portal_mirror, data=settings.data_root,
                           downloads=downloads, fetch=fetch)


@pytest.mark.parametrize("failure", ["network", "checksum"])
def test_late_failure_preserves_every_previous_file_and_retries(portal, monkeypatch, failure):
    portal.files.update({FIRST: b"new first", SECOND: b"new second"})

    def fail_last(self, url):
        if url == SECOND:
            if failure == "network":
                raise TimeoutError()
            return b"partial"
        return portal.fetch(self, url)

    with monkeypatch.context() as broken:
        broken.setattr(watcher.Watcher, "_get", fail_last)
        with pytest.raises(TimeoutError if failure == "network" else ValueError):
            system.watch_once()
    assert (portal.mirror / FIRST).read_bytes() == b"first"
    assert (portal.mirror / SECOND).read_bytes() == b"second"
    assert not list(portal.mirror.glob(".portal-stage-*"))
    assert {row.sha256 for row in all_rows(PortalFile)} == {_sha(b"first"), _sha(b"second")}
    assert len(all_rows(DropRecord)) == 1
    result = system.watch_once()
    assert result["changed"] == 2 and result["status"] == "completed"
    assert all((portal.mirror / p).read_bytes() == b for p, b in portal.files.items())


def test_no_diff_repairs_corrupt_and_missing_files_without_ingestion(portal):
    (portal.mirror / FIRST).write_bytes(b"broken")
    (portal.mirror / SECOND).rename(portal.mirror / ".old")
    local = portal.data / SECOND
    local.parent.mkdir(parents=True)
    local.write_bytes(b"second")
    for _ in range(2):
        assert system.watch_once() == {"added": 0, "changed": 0, "removed": 0}
    assert portal.downloads == [FIRST]
    assert all((portal.mirror / p).read_bytes() == b for p, b in portal.files.items())
    assert len(all_rows(DropRecord)) == 1


def test_removed_file_leaves_active_mirror_but_keeps_evidence(portal):
    data = portal.files.pop(FIRST)
    assert system.watch_once()["removed"] == 1
    assert system.list_data_files(portal.mirror) == [SECOND]
    assert [row.path for row in all_rows(PortalFile) if row.removed] == [FIRST]
    version, = [v for v in all_rows(SourceVersion) if v.path == FIRST]
    assert (versions.vault() / "bytes" / version.sha256).read_bytes() == data
    assert (portal.mirror / ".portal-history" / f".{_sha(data)}").read_bytes() == data
    assert system.watch_once() == {"added": 0, "changed": 0, "removed": 0}
    portal.files[FIRST] = data
    assert system.watch_once()["added"] == 1
    assert len(all_rows(PortalFile)) == 2 and not any(row.removed for row in all_rows(PortalFile))


def test_reject_ambiguous_mirror_destination_before_publishing(portal):
    portal.files[FIRST] = b"new first"
    portal.files["site/./a.txt"] = b"competing export"
    with pytest.raises(ValueError, match="Invalid portal path"):
        system.watch_once()
    assert (portal.mirror / FIRST).read_bytes() == b"first"
    assert not portal.downloads


def test_retry_partial_ingestion_from_already_verified_mirror(portal, monkeypatch):
    portal.files[FIRST] = b"new first"
    with monkeypatch.context() as partial:
        partial.setattr(system, "process_drop", lambda **kwargs: {"status": "partial"})
        assert system.watch_once()["status"] == "partial"
    assert (portal.mirror / FIRST).read_bytes() == b"new first"
    first, = [f for f in all_rows(PortalFile) if f.path == FIRST]
    assert first.sha256 == _sha(b"first")
    retry = system.watch_once()
    assert retry["status"] == "completed" and retry["changed"] == 1
    assert system.watch_once() == {"added": 0, "changed": 0, "removed": 0}
    assert portal.downloads == [FIRST]
