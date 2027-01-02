"""Tests for Phase 5.9C Web Push (VAPID) subscriptions, reminder dispatch, and snooze."""

from __future__ import annotations

from datetime import datetime
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.core.config import PushSettings
from app.main import app
from app.modules.push.service import dispatch_due_reminders


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> TestClient:
    monkeypatch.setenv("SMRUTHI_DB_PATH", str(tmp_path / "push_test.db"))
    monkeypatch.setenv("SMRUTHI_VAPID_PUBLIC_KEY", "test-pub-key")
    monkeypatch.setenv("SMRUTHI_VAPID_PRIVATE_KEY", "test-priv-key")
    with TestClient(app) as test_client:
        yield test_client


def test_push_config_subscribe_unsubscribe_and_snooze(client: TestClient) -> None:
    cfg = client.get("/api/push/config")
    assert cfg.status_code == 200
    assert cfg.json()["enabled"] is True
    assert cfg.json()["vapid_public_key"] == "test-pub-key"
    assert cfg.json()["subscription_count"] == 0

    sub_payload = {
        "endpoint": "https://push.example.test/sub/1",
        "keys": {"p256dh": "key-p256dh", "auth": "key-auth"},
        "user_agent": "Android Chrome",
    }
    sub_resp = client.post("/api/push/subscribe", json=sub_payload)
    assert sub_resp.status_code == 200
    assert sub_resp.json()["status"] == "subscribed"
    assert client.get("/api/push/config").json()["subscription_count"] == 1

    # Create a task and snooze it via /api/push/snooze
    task = client.post(
        "/api/tasks",
        json={"title": "Take vitamins", "due_date": "2026-12-27", "reminder_time": "09:00"},
    ).json()
    snooze = client.post("/api/push/snooze", json={"task_id": task["id"], "mode": "tomorrow"})
    assert snooze.status_code == 200
    assert snooze.json()["status"] == "snoozed"

    unsub = client.post("/api/push/unsubscribe", json={"endpoint": sub_payload["endpoint"]})
    assert unsub.status_code == 200
    assert unsub.json()["status"] == "unsubscribed"
    assert client.get("/api/push/config").json()["subscription_count"] == 0


def test_dispatch_due_reminders_sends_once_per_task_slot(client: TestClient) -> None:
    db_path = client.app.state.database_path
    client.post(
        "/api/push/subscribe",
        json={
            "endpoint": "https://push.example.test/sub/2",
            "keys": {"p256dh": "p", "auth": "a"},
        },
    )
    client.post(
        "/api/tasks",
        json={"title": "Water plants", "due_date": "2026-12-27", "reminder_time": "08:30"},
    )

    delivered: list[dict] = []
    push_cfg = PushSettings(vapid_public_key="pub", vapid_private_key="priv")
    now = datetime(2026, 12, 27, 8, 30)

    first = dispatch_due_reminders(db_path, client.app.state.user_settings_path, push_cfg, now=now, sender=lambda _s, payload, _c: delivered.append(payload))
    assert first == 1
    assert any("Water plants" in p["title"] for p in delivered)

    # Second run in the same minute is deduplicated
    second = dispatch_due_reminders(db_path, client.app.state.user_settings_path, push_cfg, now=now, sender=lambda _s, payload, _c: delivered.append(payload))
    assert second == 0

    # Opt-in daily journal writing reminder dispatches once per day at configured HH:MM
    client.put("/api/settings", json={"journal_reminder_enabled": True, "journal_reminder_time": "21:00"})
    j_delivered: list[dict] = []
    evening = datetime(2027, 1, 2, 21, 0)
    j_first = dispatch_due_reminders(
        db_path,
        client.app.state.user_settings_path,
        push_cfg,
        now=evening,
        sender=lambda _s, payload, _c: j_delivered.append(payload),
    )
    assert j_first == 1
    assert any("Journal" in item["title"] for item in j_delivered)
    j_second = dispatch_due_reminders(
        db_path,
        client.app.state.user_settings_path,
        push_cfg,
        now=evening,
        sender=lambda _s, payload, _c: j_delivered.append(payload),
    )
    assert j_second == 0
