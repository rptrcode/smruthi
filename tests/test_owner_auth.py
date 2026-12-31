"""Tests for single-owner authentication, sessions, throttling, and route protection."""

from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.modules.auth import configure_auth


def test_owner_auth_provision_sign_in_protect_and_sign_out(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    db_file = tmp_path / "auth_smruthi.db"
    monkeypatch.setenv("SMRUTHI_DB_PATH", str(db_file))
    configure_auth(db_file).provision("my-strong-smruthi-owner-passphrase")

    with TestClient(app) as client:
        # /api/health and /api/auth/status remain public
        assert client.get("/api/health").status_code == 200
        status_unauth = client.get("/api/auth/status").json()
        assert status_unauth == {
            "auth_enforced": True,
            "owner_provisioned": True,
            "authenticated": False,
        }

        # Every feature route rejects unauthenticated requests with 401
        for path in (
            "/api/journal/entries",
            "/api/tasks",
            "/api/habits",
            "/api/settings",
            "/api/media",
            "/api/voice-notes",
            "/api/backups/status",
        ):
            assert client.get(path).status_code == 401, f"Expected 401 on {path}"

        assert client.post("/api/system/restart", json={}).status_code == 401

        # Wrong password rejected
        bad = client.post("/api/auth/sign-in", json={"password": "wrong-password-attempt"})
        assert bad.status_code == 401

        # Valid password returns bearer token
        ok = client.post(
            "/api/auth/sign-in", json={"password": "my-strong-smruthi-owner-passphrase"}
        )
        assert ok.status_code == 200
        token = ok.json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        assert client.get("/api/auth/status", headers=headers).json()["authenticated"] is True
        assert client.get("/api/journal/entries", headers=headers).status_code == 200
        assert client.get("/api/tasks", headers=headers).status_code == 200
        assert client.get("/api/backups/status", headers=headers).status_code == 200

        # Sign out revokes session immediately
        assert client.post("/api/auth/sign-out", headers=headers).status_code == 204
        assert client.get("/api/tasks", headers=headers).status_code == 401


def test_sign_in_throttling_and_auth_enabled_without_owner(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    db_file = tmp_path / "throttled.db"
    monkeypatch.setenv("SMRUTHI_DB_PATH", str(db_file))
    monkeypatch.setenv("SMRUTHI_AUTH_ENABLED", "true")

    with TestClient(app) as client:
        # Even without a provisioned owner, auth.enabled=true blocks protected routes
        assert client.get("/api/tasks").status_code == 401

        # 5 attempts allowed per minute, 6th returns 429
        for _ in range(5):
            resp = client.post("/api/auth/sign-in", json={"password": "nope-not-provisioned"})
            assert resp.status_code == 401
        throttled = client.post("/api/auth/sign-in", json={"password": "nope-not-provisioned"})
        assert throttled.status_code == 429
