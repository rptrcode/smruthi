"""API tests for Smruthi Habits and idempotent 7-day check-ins."""

from __future__ import annotations

import sqlite3
from datetime import date, timedelta
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture()
def db_and_client(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> tuple[Path, TestClient]:
    db_file = tmp_path / "test_smruthi_habits.db"
    monkeypatch.setenv("SMRUTHI_DB_PATH", str(db_file))
    with TestClient(app) as test_client:
        yield db_file, test_client


def test_habits_crud_and_seven_day_window(db_and_client: tuple[Path, TestClient]) -> None:
    _, client = db_and_client
    created = client.post("/api/habits", json={"name": "Morning walk", "color": "#10b981"})
    assert created.status_code == 201
    habit = created.json()
    assert habit["checked_today"] is False
    assert len(habit["days"]) == 7
    assert habit["days"][-1]["date"] == date.today().isoformat()
    assert all(not d["completed"] for d in habit["days"])

    dup = client.post("/api/habits", json={"name": "morning walk"})
    assert dup.status_code == 409

    updated = client.put(f"/api/habits/{habit['id']}", json={"name": "Evening walk"})
    assert updated.status_code == 200
    assert updated.json()["name"] == "Evening walk"

    assert client.delete(f"/api/habits/{habit['id']}").status_code == 204
    assert client.get("/api/habits").json() == []


def test_habit_checkin_is_idempotent_and_undoable(
    db_and_client: tuple[Path, TestClient],
) -> None:
    db_file, client = db_and_client
    today_iso = date.today().isoformat()
    two_days_ago = (date.today() - timedelta(days=2)).isoformat()

    habit_id = client.post("/api/habits", json={"name": "Read 20 mins"}).json()["id"]

    # Check in twice for today -> must remain one row in habit_checkins
    first = client.post(f"/api/habits/{habit_id}/checkins")
    second = client.post(f"/api/habits/{habit_id}/checkins", json={"check_date": today_iso})
    assert first.status_code == 200
    assert second.status_code == 200
    assert second.json()["checked_today"] is True
    assert second.json()["days"][-1] == {"date": today_iso, "completed": True}

    with sqlite3.connect(db_file) as conn:
        count = conn.execute(
            "SELECT COUNT(*) FROM habit_checkins WHERE habit_id = ? AND check_date = ?",
            (habit_id, today_iso),
        ).fetchone()[0]
    assert count == 1

    # Check in for an earlier day in the 7-day window
    earlier = client.post(
        f"/api/habits/{habit_id}/checkins", json={"check_date": two_days_ago}
    ).json()
    by_date = {d["date"]: d["completed"] for d in earlier["days"]}
    assert by_date[two_days_ago] is True
    assert by_date[today_iso] is True

    # Undo today's check-in
    undone = client.delete(f"/api/habits/{habit_id}/checkins/{today_iso}")
    assert undone.status_code == 200
    assert undone.json()["checked_today"] is False
    assert undone.json()["days"][-1] == {"date": today_iso, "completed": False}


def test_habits_custom_date_ranges_and_checked_today_accuracy(
    db_and_client: tuple[Path, TestClient],
) -> None:
    _, client = db_and_client
    today = date.today()
    today_iso = today.isoformat()
    habit_id = client.post("/api/habits", json={"name": "Stretch"}).json()["id"]

    # Check in today and on a historical date in a past month
    past_start = date(2025, 1, 1)
    past_end = date(2025, 12, 31)
    past_day = "2025-06-15"
    assert client.post(f"/api/habits/{habit_id}/checkins").status_code == 200
    res_past_checkin = client.post(
        f"/api/habits/{habit_id}/checkins?start_date={past_start.isoformat()}&end_date={past_end.isoformat()}",
        json={"check_date": past_day},
    )
    assert res_past_checkin.status_code == 200
    habit_year = res_past_checkin.json()
    assert len(habit_year["days"]) == 365
    assert habit_year["days"][0]["date"] == "2025-01-01"
    assert habit_year["days"][-1]["date"] == "2025-12-31"
    # checked_today must reflect today even though 2025 does not include today
    if today.year != 2025:
        assert habit_year["checked_today"] is True
    by_date = {d["date"]: d["completed"] for d in habit_year["days"]}
    assert by_date[past_day] is True
    assert by_date["2025-06-14"] is False

    # GET with custom quarterly range
    q2 = client.get("/api/habits?start_date=2025-04-01&end_date=2025-06-30")
    assert q2.status_code == 200
    q2_habit = q2.json()[0]
    assert len(q2_habit["days"]) == 91
    assert {d["date"]: d["completed"] for d in q2_habit["days"]}[past_day] is True
    assert q2_habit["checked_today"] is True

    # Undo historical check-in while preserving custom range
    undone = client.delete(
        f"/api/habits/{habit_id}/checkins/{past_day}?start_date=2025-06-01&end_date=2025-06-30"
    )
    assert undone.status_code == 200
    assert len(undone.json()["days"]) == 30
    assert {d["date"]: d["completed"] for d in undone.json()["days"]}[past_day] is False
    assert undone.json()["checked_today"] is True

    # Invalid range validation
    assert client.get("/api/habits?start_date=2025-01-01").status_code == 422
    assert client.get("/api/habits?start_date=2025-02-01&end_date=2025-01-01").status_code == 422
    assert client.get("/api/habits?start_date=2024-01-01&end_date=2025-12-31").status_code == 422
    assert today_iso  # keep unused check clean
