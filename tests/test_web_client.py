"""Smoke tests for Smruthi's Phase 5 Desktop Web Client static assets."""

from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> TestClient:
    monkeypatch.setenv("SMRUTHI_DB_PATH", str(tmp_path / "web_test.db"))
    with TestClient(app) as test_client:
        yield test_client


@pytest.mark.parametrize(
    "asset_path",
    [
        "/",
        "/static/css/styles.css",
        "/static/js/app.js",
        "/static/js/core/apiClient.js",
        "/static/js/modules/journal/journalApi.js",
        "/static/js/modules/journal/journalController.js",
        "/static/js/modules/journal/journalMapController.js",
        "/static/js/modules/journal/journalMapView.js",
        "/static/js/modules/journal/journalCityController.js",
        "/static/js/modules/journal/journalCityView.js",
        "/static/js/modules/records/recordsApi.js",
        "/static/js/modules/records/recordsController.js",
        "/static/js/modules/books/booksApi.js",
        "/static/js/modules/books/booksController.js",
        "/static/js/modules/search/searchApi.js",
        "/static/js/modules/search/searchModal.js",
        "/static/js/modules/tasks/tasksApi.js",
        "/static/js/modules/tasks/tasksController.js",
        "/static/js/modules/habits/habitsApi.js",
        "/static/js/modules/habits/habitsController.js",
        "/static/js/modules/voice/voiceApi.js",
        "/static/js/modules/voice/voiceController.js",
        "/static/js/modules/settings/settingsApi.js",
        "/static/js/modules/settings/settingsController.js",
    ],
)
def test_desktop_web_assets_are_served(client: TestClient, asset_path: str) -> None:
    resp = client.get(asset_path)
    assert resp.status_code == 200
    assert resp.text.strip()
