from __future__ import annotations

from fastapi.testclient import TestClient

from app.main import create_app


def test_static_dir_served_when_set(tmp_path, monkeypatch):
    (tmp_path / "index.html").write_text("<!doctype html><title>sgs</title>")
    monkeypatch.setenv("SGS_STATIC_DIR", str(tmp_path))
    client = TestClient(create_app())
    assert "sgs" in client.get("/").text
    assert client.get("/api/health").status_code == 200


def test_no_static_mount_by_default(monkeypatch):
    monkeypatch.delenv("SGS_STATIC_DIR", raising=False)
    assert TestClient(create_app()).get("/").status_code == 404


def _client_with_index(tmp_path, monkeypatch):
    (tmp_path / "index.html").write_text("<!doctype html><title>sgs</title>")
    monkeypatch.setenv("SGS_STATIC_DIR", str(tmp_path))
    return TestClient(create_app())


def test_deep_link_answers_the_index(tmp_path, monkeypatch):
    r = _client_with_index(tmp_path, monkeypatch).get("/some/route")
    assert r.status_code == 200
    assert "sgs" in r.text


def test_unknown_api_path_keeps_its_404(tmp_path, monkeypatch):
    r = _client_with_index(tmp_path, monkeypatch).get("/api/does-not-exist")
    assert r.status_code == 404
    assert "error" in r.json()


def test_missing_asset_stays_404(tmp_path, monkeypatch):
    assert _client_with_index(tmp_path, monkeypatch).get("/assets/missing.js").status_code == 404
