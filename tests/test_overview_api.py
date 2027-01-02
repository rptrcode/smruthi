"""API tests for the Today Command Center overview module."""

from __future__ import annotations

from datetime import date, timedelta

from fastapi.testclient import TestClient

from app.main import app


def _make_client(tmp_path, monkeypatch) -> TestClient:
    monkeypatch.setenv("SMRUTHI_DB_PATH", str(tmp_path / "overview_test.db"))
    monkeypatch.setenv("SMRUTHI_MEDIA_DIR", str(tmp_path / "media"))
    monkeypatch.setenv("SMRUTHI_AUTH_ENABLED", "false")
    monkeypatch.setenv("SMRUTHI_SEED_STARTER_DATA", "false")
    return TestClient(app)


def test_today_overview_aggregates_all_modules(tmp_path, monkeypatch) -> None:
    anchor = date(2027, 1, 2)
    anchor_iso = anchor.isoformat()
    overdue_iso = (anchor - timedelta(days=2)).isoformat()
    expiring_iso = (date.today() + timedelta(days=10)).isoformat()

    with _make_client(tmp_path, monkeypatch) as client:
        # 1. Create tasks (one due today, one overdue, one completed)
        t_today = client.post(
            "/api/tasks",
            json={"title": "Buy coffee beans", "due_date": anchor_iso, "priority": 1},
        )
        assert t_today.status_code == 201
        t_overdue = client.post(
            "/api/tasks",
            json={"title": "Pay broadband bill", "due_date": overdue_iso, "priority": 2},
        )
        assert t_overdue.status_code == 201

        # 2. Create two habits and check in one on anchor date
        h1 = client.post("/api/habits", json={"name": "Morning Walk", "color": "#14b8a6"})
        h2 = client.post("/api/habits", json={"name": "Read 20m", "color": "#6366f1"})
        assert h1.status_code == 201 and h2.status_code == 201
        checkin = client.post(
            f"/api/habits/{h1.json()['id']}/checkins",
            json={"check_date": anchor_iso},
        )
        assert checkin.status_code == 200

        # 3. Create one currently reading book and one wishlist book
        b_reading = client.post(
            "/api/books",
            json={
                "title": "Malegalalli Madumagalu",
                "author": "Kuvempu",
                "status": "reading",
                "current_page": 120,
                "total_pages": 600,
            },
        )
        b_wish = client.post(
            "/api/books",
            json={"title": "Sapiens", "author": "Harari", "status": "wishlist"},
        )
        assert b_reading.status_code == 201 and b_wish.status_code == 201

        # 4. Create an expiring record
        rec = client.post(
            "/api/records",
            json={
                "record_type": "document",
                "title": "Car Insurance",
                "subtitle": "Policy #42",
                "expiry_or_next_date": expiring_iso,
            },
        )
        assert rec.status_code == 201

        # 5. Create a Today note and two On This Day notes from prior years
        j_today = client.post(
            "/api/journal/entries",
            json={
                "journal_id": "daily",
                "title": "Starting 2027 strong",
                "body": "Focused on Expansion Phase 1.",
                "entry_date": anchor_iso,
                "time_label": "09:15",
            },
        )
        j_2025 = client.post(
            "/api/journal/entries",
            json={
                "journal_id": "daily",
                "title": "Coorg mist",
                "body": "Woke up to coffee estate fog.",
                "entry_date": "2025-01-02",
                "time_label": "07:30",
            },
        )
        j_2026 = client.post(
            "/api/journal/entries",
            json={
                "journal_id": "daily",
                "title": "New Year walk",
                "body": "Long walk around Lalbagh.",
                "entry_date": "2026-01-02",
                "time_label": "08:00",
            },
        )
        assert j_today.status_code == 201 and j_2025.status_code == 201 and j_2026.status_code == 201

        res = client.get(f"/api/overview/today?date={anchor_iso}")
        assert res.status_code == 200
        data = res.json()

        assert data["date"] == anchor_iso
        assert data["counts"]["habits_total"] == 2
        assert data["counts"]["habits_completed_today"] == 1
        assert data["counts"]["books_reading"] == 1
        assert data["counts"]["records_expiring_soon"] == 1
        assert data["counts"]["today_notes_count"] == 1
        assert data["counts"]["on_this_day_count"] == 2
        assert data["counts"]["tasks_overdue"] == 1

        task_titles = [t["title"] for t in data["tasks"]]
        assert "Buy coffee beans" in task_titles
        assert "Pay broadband bill" in task_titles
        assert data["reading_books"][0]["title"] == "Malegalalli Madumagalu"
        assert data["reading_books"][0]["progress_percent"] == 20
        assert data["expiring_records"][0]["title"] == "Car Insurance"
        assert data["today_notes"][0]["title"] == "Starting 2027 strong"
        # Newest prior year first
        assert [n["entry_date"] for n in data["on_this_day"]] == ["2026-01-02", "2025-01-02"]
        assert [n["years_ago"] for n in data["on_this_day"]] == [1, 2]


def test_today_overview_requires_owner_auth_when_enabled(tmp_path, monkeypatch) -> None:
    monkeypatch.setenv("SMRUTHI_DB_PATH", str(tmp_path / "overview_auth.db"))
    monkeypatch.setenv("SMRUTHI_MEDIA_DIR", str(tmp_path / "media"))
    monkeypatch.setenv("SMRUTHI_AUTH_ENABLED", "true")
    monkeypatch.setenv("SMRUTHI_SEED_STARTER_DATA", "false")
    with TestClient(app) as client:
        res = client.get("/api/overview/today")
        assert res.status_code == 401
