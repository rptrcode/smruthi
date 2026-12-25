# `app/modules/tasks/` Module Plan

Blueprint for folding **Sankalpa's** Projects + Tasks + Subtasks + Labels model into **Smruthi** as a first-class backend module under `app/modules/tasks/`.

> **Scope note (pre-live development):** Single-owner personal design—no `users` table or multi-workspace switcher, and **no migration of existing `sankalpa.db` data**. Follow [AGENTS.md](../AGENTS.md) and prefer clean, direct schema and API definitions.

---

## Module Layout

Matches `app/modules/journal/` conventions:

```text
app/modules/tasks/
├── __init__.py       # Exports router and initialize_schema(path)
├── models.py         # Frozen dataclasses: TaskProject, TaskLabel, Subtask, Task
├── schemas.py        # Pydantic request/response contracts
├── repository.py     # SQLite schema + TasksRepository protocol & SQLite implementation
├── service.py        # Business rules (recurrence advancement, validation, ordering)
├── router.py         # FastAPI routes under /api/tasks, /api/task-projects, /api/task-labels
└── dependencies.py   # Dependency wiring using request.app.state.database_path
```

Register in `app/main.py`:
- Call `tasks.initialize_schema(path)` inside `lifespan` (after `journal.initialize_schema(path)` so `journal_entries` exists for the foreign key).
- Include `tasks.router` via `app.include_router(tasks.router)`.

---

## SQLite Schema (`data/smruthi_core.db`)

Uses `TEXT PRIMARY KEY` (UUID/slug IDs, consistent with `journal_*` tables) and `PRAGMA foreign_keys = ON`.

```sql
CREATE TABLE IF NOT EXISTS task_projects (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE COLLATE NOCASE,
    color TEXT NOT NULL DEFAULT '#38bdf8',
    is_favorite INTEGER NOT NULL DEFAULT 0,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS task_labels (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE COLLATE NOCASE,
    color TEXT NOT NULL DEFAULT '#c084fc',
    is_favorite INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tasks (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    due_date TEXT, -- YYYY-MM-DD (NULL = Inbox / Someday)
    priority INTEGER NOT NULL DEFAULT 4 CHECK (priority BETWEEN 1 AND 4),
    project_id TEXT REFERENCES task_projects(id) ON DELETE SET NULL,
    source_entry_id TEXT REFERENCES journal_entries(id) ON DELETE SET NULL,
    is_completed INTEGER NOT NULL DEFAULT 0,
    completed_at TEXT,
    recurrence TEXT NOT NULL DEFAULT 'none'
        CHECK (recurrence IN ('none', 'daily', 'weekly', 'monthly')),
    position INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS task_label_links (
    task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    label_id TEXT NOT NULL REFERENCES task_labels(id) ON DELETE CASCADE,
    PRIMARY KEY (task_id, label_id)
);

CREATE TABLE IF NOT EXISTS task_subtasks (
    id TEXT PRIMARY KEY,
    task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    is_completed INTEGER NOT NULL DEFAULT 0,
    position INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_tasks_due_date ON tasks(due_date);
CREATE INDEX IF NOT EXISTS idx_tasks_project_id ON tasks(project_id);
CREATE INDEX IF NOT EXISTS idx_tasks_source_entry_id ON tasks(source_entry_id);
CREATE INDEX IF NOT EXISTS idx_tasks_completed ON tasks(is_completed);
CREATE INDEX IF NOT EXISTS idx_task_subtasks_task_id ON task_subtasks(task_id);
```

---

## API Contract

### Projects (`/api/task-projects`)
- `GET /api/task-projects` — List projects with active `task_count`, ordered by `sort_order`, `name`.
- `POST /api/task-projects` — Create project (`name`, `color`, `is_favorite`).
- `PUT /api/task-projects/{project_id}` — Update project metadata or `sort_order`.
- `DELETE /api/task-projects/{project_id}` — Delete project (tasks remain with `project_id = NULL`).

### Labels (`/api/task-labels`)
- `GET /api/task-labels` — List labels with active `task_count`.
- `POST /api/task-labels` — Create label (`name`, `color`, `is_favorite`).
- `PUT /api/task-labels/{label_id}` — Update label.
- `DELETE /api/task-labels/{label_id}` — Delete label.

### Tasks (`/api/tasks`)
- `GET /api/tasks` — Filterable by `view` (`inbox`, `today`, `upcoming`, `someday`, `overdue`, `completed`), `project_id`, `label_id`, `source_entry_id`, `priority`, `q` (search), and `include_completed`. Returns tasks with nested `label_ids` and ordered `subtasks`.
- `GET /api/tasks/summary` — Counts for `inbox`, `today`, `upcoming`, `someday`, `overdue`, `completed`.
- `POST /api/tasks` — Create task (supports initial `subtasks: list[str]`, `label_ids`, `project_id`, `source_entry_id`, `priority`, `due_date`, `recurrence`).
- `GET /api/tasks/{task_id}` — Fetch single task with subtasks and labels.
- `PUT /api/tasks/{task_id}` — Update task fields (including `clear_due_date`, `clear_project`).
- `POST /api/tasks/{task_id}/toggle` — Toggle completion; for recurring tasks, advance `due_date` (daily/weekly/monthly) and reset subtasks unless `force_complete=true`.
- `POST /api/tasks/{task_id}/move` — Reschedule (`due_date` / `clear_due_date`), move `project_id`, and update `position` (supports desktop drag-and-drop).
- `DELETE /api/tasks/{task_id}` — Delete task and cascade its subtasks/label links.

### Subtasks (`/api/tasks/{task_id}/subtasks`)
- `POST /api/tasks/{task_id}/subtasks` — Add subtask to a task.
- `PUT /api/tasks/{task_id}/subtasks/{subtask_id}` — Update `title`, `is_completed`, or `position`.
- `DELETE /api/tasks/{task_id}/subtasks/{subtask_id}` — Delete subtask.

---

## Journal ↔ Tasks Integration

- **Ideas stay in Journal:** Capture rough thoughts, voice notes, and photos in Journal (e.g., an `Ideas` book or `#idea` tag).
- **Promote idea to task:** Calling `POST /api/tasks` with `source_entry_id` creates an actionable task (and optional subtasks/project) linked back to the journal note.
- **Reverse lookup:** `GET /api/tasks?source_entry_id=<entry_id>` lets a Journal entry show all implementation tasks spawned from it without tight coupling between repositories.

---

## Client Presentation Split

- **Android (Phase 3):** Compact `Today` / `Upcoming` / `Someday` list + project filter chip; priority-tinted completion ring and `done/total` subtask badge on rows; full subtask checklist, description, labels, project, recurrence, and Journal back-link inside the task detail sheet.
- **Desktop Web (Phase 5):** Full Sankalpa-style workspace under `static/js/modules/tasks/` with project sidebar, `Board` / `List` toggle, priority/label filters, and drag-and-drop day rescheduling.

---

## Verification Plan (When Implementing)

- Add `tests/test_tasks_api.py` covering:
  - Project & label CRUD and unique-name conflict (`409`) handling.
  - Task CRUD, filtering (`today`, `upcoming`, `someday`, `project_id`, `source_entry_id`), and `source_entry_id` `ON DELETE SET NULL` behavior when a journal entry is deleted.
  - Subtask CRUD, ordering, and cascade deletion.
  - Recurring task completion advancing `due_date` vs. `force_complete=true`.
