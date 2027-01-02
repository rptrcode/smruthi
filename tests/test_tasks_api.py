"""API tests for Smruthi Tasks, Projects, Labels, and Subtasks."""

from __future__ import annotations

from datetime import date, timedelta
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> TestClient:
    db_file = tmp_path / "test_smruthi_tasks.db"
    monkeypatch.setenv("SMRUTHI_DB_PATH", str(db_file))
    with TestClient(app) as test_client:
        yield test_client


def test_projects_and_labels_crud_and_conflicts(client: TestClient) -> None:
    proj = client.post("/api/task-projects", json={"name": "Smruthi App", "color": "#4f46e5"})
    assert proj.status_code == 201
    proj_id = proj.json()["id"]

    dup = client.post("/api/task-projects", json={"name": "smruthi app"})
    assert dup.status_code == 409

    updated = client.put(f"/api/task-projects/{proj_id}", json={"is_favorite": True, "sort_order": 5})
    assert updated.status_code == 200
    assert updated.json()["is_favorite"] is True
    assert updated.json()["sort_order"] == 5

    lbl = client.post("/api/task-labels", json={"name": "idea", "color": "#c084fc"})
    assert lbl.status_code == 201
    lbl_id = lbl.json()["id"]

    dup_lbl = client.post("/api/task-labels", json={"name": "IDEA"})
    assert dup_lbl.status_code == 409

    assert client.delete(f"/api/task-labels/{lbl_id}").status_code == 204
    assert client.delete(f"/api/task-projects/{proj_id}").status_code == 204


def test_task_lifecycle_views_subtasks_and_summary(client: TestClient) -> None:
    today = date.today()
    yesterday = (today - timedelta(days=1)).isoformat()
    today_iso = today.isoformat()
    tomorrow = (today + timedelta(days=1)).isoformat()

    proj_id = client.post("/api/task-projects", json={"name": "Phase 3"}).json()["id"]
    lbl_id = client.post("/api/task-labels", json={"name": "backend"}).json()["id"]

    t_today = client.post(
        "/api/tasks",
        json={
            "title": "Build tasks API",
            "description": "Projects + subtasks",
            "due_date": today_iso,
            "priority": 1,
            "project_id": proj_id,
            "label_ids": [lbl_id],
            "subtasks": ["Write schema", "Write router"],
        },
    )
    assert t_today.status_code == 201
    task_data = t_today.json()
    task_id = task_data["id"]
    assert len(task_data["subtasks"]) == 2
    assert task_data["label_ids"] == [lbl_id]

    t_overdue = client.post(
        "/api/tasks",
        json={"title": "Overdue errand", "due_date": yesterday, "priority": 2},
    ).json()
    t_upcoming = client.post(
        "/api/tasks",
        json={"title": "Next step", "due_date": tomorrow, "project_id": proj_id},
    ).json()
    t_someday = client.post(
        "/api/tasks",
        json={"title": "Someday idea"},
    ).json()

    summary = client.get("/api/tasks/summary").json()
    assert summary == {
        "inbox": 2,  # overdue + someday have no project_id
        "today": 2,  # overdue + today
        "upcoming": 1,
        "someday": 1,
        "overdue": 1,
        "completed": 0,
    }

    assert [t["id"] for t in client.get("/api/tasks", params={"view": "someday"}).json()] == [t_someday["id"]]
    assert [t["id"] for t in client.get("/api/tasks", params={"view": "upcoming"}).json()] == [t_upcoming["id"]]
    assert [t["id"] for t in client.get("/api/tasks", params={"view": "overdue"}).json()] == [t_overdue["id"]]
    assert len(client.get("/api/tasks", params={"project_id": proj_id}).json()) == 2
    assert [t["id"] for t in client.get("/api/tasks", params={"label_id": lbl_id}).json()] == [task_id]

    # Subtask CRUD
    sub3 = client.post(f"/api/tasks/{task_id}/subtasks", json={"title": "Add tests"}).json()
    sub3_done = client.put(
        f"/api/tasks/{task_id}/subtasks/{sub3['id']}",
        json={"is_completed": True},
    ).json()
    assert sub3_done["is_completed"] is True
    assert client.delete(f"/api/tasks/{task_id}/subtasks/{sub3['id']}").status_code == 204

    # Move task to someday and clear project
    moved = client.post(
        f"/api/tasks/{task_id}/move",
        json={"clear_due_date": True, "clear_project": True, "position": 0},
    ).json()
    assert moved["due_date"] is None
    assert moved["project_id"] is None

    # Complete task
    toggled = client.post(f"/api/tasks/{task_id}/toggle").json()
    assert toggled["recurring_advanced"] is False
    assert toggled["task"]["is_completed"] is True
    assert client.get("/api/tasks/summary").json()["completed"] == 1


def test_recurring_task_advances_and_resets_subtasks(client: TestClient) -> None:
    created = client.post(
        "/api/tasks",
        json={
            "title": "Weekly review",
            "due_date": "2026-01-31",
            "recurrence": "monthly",
            "subtasks": ["Check inbox", "Review goals"],
        },
    ).json()
    task_id = created["id"]
    first_sub_id = created["subtasks"][0]["id"]
    client.put(f"/api/tasks/{task_id}/subtasks/{first_sub_id}", json={"is_completed": True})

    advanced = client.post(f"/api/tasks/{task_id}/toggle").json()
    assert advanced["recurring_advanced"] is True
    assert advanced["previous_due_date"] == "2026-01-31"
    assert advanced["task"]["due_date"] == "2026-02-28"
    assert advanced["task"]["is_completed"] is False
    assert all(not s["is_completed"] for s in advanced["task"]["subtasks"])

    forced = client.post(f"/api/tasks/{task_id}/toggle", json={"force_complete": True}).json()
    assert forced["recurring_advanced"] is False
    assert forced["task"]["is_completed"] is True


def test_journal_entry_link_survives_trash(client: TestClient) -> None:
    entry = client.post(
        "/api/journal/entries",
        json={
            "journal_id": "daily",
            "title": "Idea: offline voice notes",
            "body": "Queue recordings on Android when desktop is asleep.",
            "entry_date": "2026-12-25",
            "tags": ["idea"],
        },
    ).json()

    linked = client.post(
        "/api/tasks",
        json={
            "title": "Prototype offline voice queue",
            "source_entry_id": entry["id"],
            "subtasks": ["Define local queue", "Retry upload worker"],
        },
    )
    assert linked.status_code == 201
    task_id = linked.json()["id"]

    by_entry = client.get("/api/tasks", params={"source_entry_id": entry["id"]}).json()
    assert [t["id"] for t in by_entry] == [task_id]

    # Moving the journal entry to Trash preserves the task and its source link.
    assert client.delete(f"/api/journal/entries/{entry['id']}").status_code == 204
    fetched = client.get(f"/api/tasks/{task_id}").json()
    assert fetched["source_entry_id"] == entry["id"]

    # Creating a task referencing a missing journal entry returns 404
    bad_ref = client.post(
        "/api/tasks",
        json={"title": "Orphan link", "source_entry_id": "missing-entry"},
    )
    assert bad_ref.status_code == 404


def test_task_reminder_time_crud_and_validation(client: TestClient) -> None:
    created = client.post(
        "/api/tasks",
        json={
            "title": "Submit passport renewal",
            "due_date": "2026-12-27",
            "reminder_time": "09:30",
        },
    )
    assert created.status_code == 201
    task = created.json()
    assert task["reminder_time"] == "09:30"

    updated = client.put(
        f"/api/tasks/{task['id']}",
        json={"reminder_time": "18:15"},
    )
    assert updated.status_code == 200
    assert updated.json()["reminder_time"] == "18:15"

    cleared = client.put(
        f"/api/tasks/{task['id']}",
        json={"clear_reminder_time": True},
    )
    assert cleared.status_code == 200
    assert cleared.json()["reminder_time"] is None

    invalid = client.post(
        "/api/tasks",
        json={"title": "Bad reminder", "reminder_time": "25:00"},
    )
    assert invalid.status_code == 422


def test_project_idea_outline_and_status_lifecycle(client: TestClient) -> None:
    outline = client.post(
        "/api/task-projects/outline",
        json={
            "name": "Home Solar Monitor",
            "status": "idea",
            "description": "ESP32 + MQTT dashboard for rooftop inverter",
            "tasks": [
                {
                    "title": "Research inverter Modbus registers",
                    "priority": 2,
                    "subtasks": ["Download protocol PDF", "Test RS485 adapter"],
                },
                {
                    "title": "Build telemetry collector",
                    "priority": 3,
                    "subtasks": ["Flash ESPHome", "Publish to local broker", "  "],
                },
            ],
        },
    )
    assert outline.status_code == 201
    data = outline.json()
    proj = data["project"]
    assert proj["name"] == "Home Solar Monitor"
    assert proj["status"] == "idea"
    assert proj["description"] == "ESP32 + MQTT dashboard for rooftop inverter"
    assert proj["task_count"] == 2
    assert len(data["tasks"]) == 2
    assert [s["title"] for s in data["tasks"][0]["subtasks"]] == [
        "Download protocol PDF",
        "Test RS485 adapter",
    ]
    assert [s["title"] for s in data["tasks"][1]["subtasks"]] == [
        "Flash ESPHome",
        "Publish to local broker",
    ]

    # Promote project idea to active
    promoted = client.put(
        f"/api/task-projects/{proj['id']}",
        json={"status": "active", "description": "In active build phase"},
    )
    assert promoted.status_code == 200
    assert promoted.json()["status"] == "active"
    assert promoted.json()["description"] == "In active build phase"

    # All tasks appear in unified /api/tasks?view=all
    all_tasks = client.get("/api/tasks", params={"view": "all"}).json()
    assert len(all_tasks) == 2
    assert all(t["project_id"] == proj["id"] for t in all_tasks)


def test_next_action_subtask_reorder_and_checklist_templates(client: TestClient) -> None:
    proj = client.post("/api/task-projects", json={"name": "Coorg Trip"}).json()
    task = client.post(
        "/api/tasks",
        json={
            "title": "Pack gear",
            "project_id": proj["id"],
            "subtasks": ["Rain jacket", "Power bank", "Camera"],
        },
    ).json()

    # Set Next Action on project
    updated_proj = client.put(
        f"/api/task-projects/{proj['id']}",
        json={"next_action_task_id": task["id"]},
    )
    assert updated_proj.status_code == 200
    assert updated_proj.json()["next_action_task_id"] == task["id"]

    # Reorder subtasks (reverse order)
    orig_ids = [s["id"] for s in task["subtasks"]]
    reversed_ids = list(reversed(orig_ids))
    reordered = client.put(
        f"/api/tasks/{task['id']}/subtasks/reorder",
        json={"subtask_ids": reversed_ids},
    )
    assert reordered.status_code == 200
    assert [s["id"] for s in reordered.json()] == reversed_ids

    # Completing the task clears project next_action_task_id automatically
    toggled = client.post(f"/api/tasks/{task['id']}/toggle", json={})
    assert toggled.status_code == 200
    refreshed_projects = client.get("/api/task-projects").json()
    assert next(p for p in refreshed_projects if p["id"] == proj["id"])["next_action_task_id"] is None

    # Checklist templates CRUD + spawn
    tpl = client.post(
        "/api/task-templates",
        json={
            "name": "Weekend Roadtrip Packing",
            "category": "travel",
            "default_priority": 2,
            "items": ["DL & RC", "Charger", "First-aid kit"],
        },
    )
    assert tpl.status_code == 201
    tpl_id = tpl.json()["id"]
    assert len(tpl.json()["items"]) == 3

    listed = client.get("/api/task-templates")
    assert listed.status_code == 200
    assert any(item["id"] == tpl_id for item in listed.json())

    spawned = client.post(
        f"/api/task-templates/{tpl_id}/spawn",
        json={"title": "Coorg Packing", "due_date": "2027-01-10", "project_id": proj["id"]},
    )
    assert spawned.status_code == 201
    s_data = spawned.json()
    assert s_data["title"] == "Coorg Packing"
    assert s_data["priority"] == 2
    assert s_data["due_date"] == "2027-01-10"
    assert [s["title"] for s in s_data["subtasks"]] == ["DL & RC", "Charger", "First-aid kit"]

    deleted = client.delete(f"/api/task-templates/{tpl_id}")
    assert deleted.status_code == 204
