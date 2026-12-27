"""Smoke tests for Smruthi's React + TypeScript + Vite PWA build artifacts."""

from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.main import FRONTEND_DIST_DIR, app


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> TestClient:
    monkeypatch.setenv("SMRUTHI_DB_PATH", str(tmp_path / "web_test.db"))
    with TestClient(app) as test_client:
        yield test_client


@pytest.mark.parametrize(
    "asset_path",
    [
        "/",
        "/manifest.webmanifest",
        "/sw.js",
        "/icons/icon.svg",
        "/icons/icon-192.png",
        "/icons/icon-512.png",
        "/icons/icon-maskable-512.png",
    ],
)
def test_pwa_shell_and_manifest_assets_are_served(client: TestClient, asset_path: str) -> None:
    resp = client.get(asset_path)
    assert resp.status_code == 200
    assert resp.content


def test_pwa_manifest_has_standalone_display_and_icons(client: TestClient) -> None:
    resp = client.get("/manifest.webmanifest")
    assert resp.status_code == 200
    data = resp.json()
    assert data["display"] == "standalone"
    assert data["short_name"] == "Smruthi"
    assert len(data["icons"]) >= 3


def test_workbox_runtime_and_hashed_assets_are_served(client: TestClient) -> None:
    workbox_files = list(FRONTEND_DIST_DIR.glob("workbox-*.js"))
    assert workbox_files, "Expected generated workbox-*.js in frontend/dist/"
    resp = client.get(f"/{workbox_files[0].name}")
    assert resp.status_code == 200
    assert "workbox" in resp.text.lower() or len(resp.content) > 1000

    js_assets = list((FRONTEND_DIST_DIR / "assets").glob("*.js"))
    assert js_assets, "Expected hashed JS assets in frontend/dist/assets/"
    asset_resp = client.get(f"/assets/{js_assets[0].name}")
    assert asset_resp.status_code == 200
    assert asset_resp.content
