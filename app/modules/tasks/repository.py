"""SQLite persistence for Smruthi projects, labels, tasks, and subtasks."""

from __future__ import annotations

import sqlite3
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Protocol

from app.core.database import connect
from app.core.exceptions import ConflictError, NotFoundError
from app.modules.tasks.models import (
    Subtask,
    Task,
    TaskLabel,
    TaskProject,
    TaskSummary,
    TaskTemplate,
    TaskTemplateItem,
)

SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS task_projects (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE COLLATE NOCASE,
    color TEXT NOT NULL DEFAULT '#38bdf8',
    is_favorite INTEGER NOT NULL DEFAULT 0,
    sort_order INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'active'
        CHECK (status IN ('idea', 'active', 'paused', 'completed')),
    description TEXT NOT NULL DEFAULT '',
    next_action_task_id TEXT,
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
    due_date TEXT,
    reminder_time TEXT,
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

CREATE TABLE IF NOT EXISTS task_templates (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE COLLATE NOCASE,
    category TEXT NOT NULL DEFAULT 'custom',
    default_priority INTEGER NOT NULL DEFAULT 4 CHECK (default_priority BETWEEN 1 AND 4),
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS task_template_items (
    id TEXT PRIMARY KEY,
    template_id TEXT NOT NULL REFERENCES task_templates(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_tasks_due_date ON tasks(due_date);
CREATE INDEX IF NOT EXISTS idx_tasks_project_id ON tasks(project_id);
CREATE INDEX IF NOT EXISTS idx_tasks_source_entry_id ON tasks(source_entry_id);
CREATE INDEX IF NOT EXISTS idx_tasks_completed ON tasks(is_completed);
CREATE INDEX IF NOT EXISTS idx_task_subtasks_task_id ON task_subtasks(task_id);
CREATE INDEX IF NOT EXISTS idx_task_template_items_tpl ON task_template_items(template_id);
"""


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def initialize_schema(path: Path) -> None:
    """Create task tables and indexes if they do not exist."""
    with connect(path) as connection:
        connection.executescript(SCHEMA_SQL)
        cols = {
            row["name"]
            for row in connection.execute("PRAGMA table_info(tasks)").fetchall()
        }
        if "reminder_time" not in cols:
            connection.execute("ALTER TABLE tasks ADD COLUMN reminder_time TEXT")
        proj_cols = {
            row["name"]
            for row in connection.execute("PRAGMA table_info(task_projects)").fetchall()
        }
        if "status" not in proj_cols:
            connection.execute("ALTER TABLE task_projects ADD COLUMN status TEXT NOT NULL DEFAULT 'active'")
        if "description" not in proj_cols:
            connection.execute("ALTER TABLE task_projects ADD COLUMN description TEXT NOT NULL DEFAULT ''")
        if "next_action_task_id" not in proj_cols:
            connection.execute("ALTER TABLE task_projects ADD COLUMN next_action_task_id TEXT")


class TasksRepository(Protocol):
    def list_projects(self) -> list[TaskProject]: ...
    def get_project(self, project_id: str) -> TaskProject | None: ...
    def create_project(
        self,
        *,
        name: str,
        color: str,
        is_favorite: bool,
        status: str = "active",
        description: str = "",
        project_id: str | None = None,
    ) -> TaskProject: ...
    def update_project(
        self,
        project_id: str,
        *,
        name: str | None = None,
        color: str | None = None,
        is_favorite: bool | None = None,
        sort_order: int | None = None,
        status: str | None = None,
        description: str | None = None,
        next_action_task_id: str | None = None,
        clear_next_action: bool = False,
    ) -> TaskProject | None: ...
    def clear_next_action_for_task(self, task_id: str) -> None: ...
    def delete_project(self, project_id: str) -> bool: ...

    def list_labels(self) -> list[TaskLabel]: ...
    def get_label(self, label_id: str) -> TaskLabel | None: ...
    def create_label(self, *, name: str, color: str, is_favorite: bool) -> TaskLabel: ...
    def update_label(
        self,
        label_id: str,
        *,
        name: str | None = None,
        color: str | None = None,
        is_favorite: bool | None = None,
    ) -> TaskLabel | None: ...
    def delete_label(self, label_id: str) -> bool: ...

    def journal_entry_exists(self, entry_id: str) -> bool: ...
    def list_tasks(
        self,
        *,
        today_iso: str,
        view: str | None = None,
        project_id: str | None = None,
        label_id: str | None = None,
        source_entry_id: str | None = None,
        priority: int | None = None,
        query: str | None = None,
        include_completed: bool = False,
    ) -> list[Task]: ...
    def get_task(self, task_id: str) -> Task | None: ...
    def get_summary(self, *, today_iso: str) -> TaskSummary: ...
    def create_task(
        self,
        *,
        title: str,
        description: str,
        due_date: str | None,
        reminder_time: str | None,
        priority: int,
        project_id: str | None,
        source_entry_id: str | None,
        label_ids: list[str],
        recurrence: str,
        subtasks: list[str],
        task_id: str | None = None,
    ) -> Task: ...
    def update_task(
        self,
        task_id: str,
        *,
        fields: dict[str, object],
        label_ids: list[str] | None = None,
        reset_subtasks: bool = False,
    ) -> Task | None: ...
    def delete_task(self, task_id: str) -> bool: ...

    def create_subtask(self, task_id: str, *, title: str, subtask_id: str | None = None) -> Subtask: ...
    def update_subtask(
        self,
        task_id: str,
        subtask_id: str,
        *,
        title: str | None = None,
        is_completed: bool | None = None,
        position: int | None = None,
    ) -> Subtask | None: ...
    def delete_subtask(self, task_id: str, subtask_id: str) -> bool: ...
    def reorder_subtasks(self, task_id: str, subtask_ids: list[str]) -> list[Subtask]: ...

    def list_templates(self) -> list[TaskTemplate]: ...
    def get_template(self, template_id: str) -> TaskTemplate | None: ...
    def create_template(
        self,
        *,
        name: str,
        category: str,
        default_priority: int,
        items: list[str],
        template_id: str | None = None,
    ) -> TaskTemplate: ...
    def delete_template(self, template_id: str) -> bool: ...


class SqliteTasksRepository:
    """SQLite-backed repository for tasks, projects, labels, and subtasks."""

    def __init__(self, path: Path) -> None:
        self._path = path

    # ---- Projects ----

    def list_projects(self) -> list[TaskProject]:
        with connect(self._path) as conn:
            rows = conn.execute(
                """
                SELECT p.id, p.name, p.color, p.is_favorite, p.sort_order, p.status, p.description, p.next_action_task_id, p.created_at,
                       COUNT(t.id) AS task_count
                FROM task_projects p
                LEFT JOIN tasks t ON t.project_id = p.id AND t.is_completed = 0
                GROUP BY p.id
                ORDER BY p.sort_order ASC, p.name COLLATE NOCASE ASC
                """
            ).fetchall()
        return [self._row_to_project(row) for row in rows]

    def get_project(self, project_id: str) -> TaskProject | None:
        with connect(self._path) as conn:
            row = conn.execute(
                """
                SELECT p.id, p.name, p.color, p.is_favorite, p.sort_order, p.status, p.description, p.next_action_task_id, p.created_at,
                       COUNT(t.id) AS task_count
                FROM task_projects p
                LEFT JOIN tasks t ON t.project_id = p.id AND t.is_completed = 0
                WHERE p.id = ?
                GROUP BY p.id
                """,
                (project_id,),
            ).fetchone()
        return self._row_to_project(row) if row else None

    def create_project(
        self,
        *,
        name: str,
        color: str,
        is_favorite: bool,
        status: str = "active",
        description: str = "",
        project_id: str | None = None,
    ) -> TaskProject:
        resolved_id = project_id or f"proj-{uuid.uuid4().hex[:10]}"
        now = _utc_now_iso()
        with connect(self._path) as conn:
            next_order = conn.execute(
                "SELECT COALESCE(MAX(sort_order), -1) + 1 FROM task_projects"
            ).fetchone()[0]
            try:
                conn.execute(
                    """
                    INSERT INTO task_projects (id, name, color, is_favorite, sort_order, status, description, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (resolved_id, name, color, int(is_favorite), next_order, status, description, now),
                )
            except sqlite3.IntegrityError as exc:
                raise ConflictError(f"Project '{name}' already exists.") from exc
        project = self.get_project(resolved_id)
        assert project is not None
        return project

    def update_project(
        self,
        project_id: str,
        *,
        name: str | None = None,
        color: str | None = None,
        is_favorite: bool | None = None,
        sort_order: int | None = None,
        status: str | None = None,
        description: str | None = None,
        next_action_task_id: str | None = None,
        clear_next_action: bool = False,
    ) -> TaskProject | None:
        updates: list[str] = []
        params: list[object] = []
        if name is not None:
            updates.append("name = ?")
            params.append(name)
        if color is not None:
            updates.append("color = ?")
            params.append(color)
        if is_favorite is not None:
            updates.append("is_favorite = ?")
            params.append(int(is_favorite))
        if sort_order is not None:
            updates.append("sort_order = ?")
            params.append(sort_order)
        if status is not None:
            updates.append("status = ?")
            params.append(status)
        if description is not None:
            updates.append("description = ?")
            params.append(description)
        if clear_next_action:
            updates.append("next_action_task_id = NULL")
        elif next_action_task_id is not None:
            updates.append("next_action_task_id = ?")
            params.append(next_action_task_id)

        with connect(self._path) as conn:
            exists = conn.execute(
                "SELECT 1 FROM task_projects WHERE id = ?", (project_id,)
            ).fetchone()
            if not exists:
                return None
            if updates:
                params.append(project_id)
                try:
                    conn.execute(
                        f"UPDATE task_projects SET {', '.join(updates)} WHERE id = ?",
                        params,
                    )
                except sqlite3.IntegrityError as exc:
                    raise ConflictError(f"Project '{name}' already exists.") from exc
        return self.get_project(project_id)

    def clear_next_action_for_task(self, task_id: str) -> None:
        with connect(self._path) as conn:
            conn.execute(
                "UPDATE task_projects SET next_action_task_id = NULL WHERE next_action_task_id = ?",
                (task_id,),
            )

    def delete_project(self, project_id: str) -> bool:
        with connect(self._path) as conn:
            cursor = conn.execute("DELETE FROM task_projects WHERE id = ?", (project_id,))
        return cursor.rowcount > 0

    # ---- Labels ----

    def list_labels(self) -> list[TaskLabel]:
        with connect(self._path) as conn:
            rows = conn.execute(
                """
                SELECT l.id, l.name, l.color, l.is_favorite, l.created_at,
                       COUNT(t.id) AS task_count
                FROM task_labels l
                LEFT JOIN task_label_links tl ON tl.label_id = l.id
                LEFT JOIN tasks t ON t.id = tl.task_id AND t.is_completed = 0
                GROUP BY l.id
                ORDER BY l.name COLLATE NOCASE ASC
                """
            ).fetchall()
        return [self._row_to_label(row) for row in rows]

    def get_label(self, label_id: str) -> TaskLabel | None:
        with connect(self._path) as conn:
            row = conn.execute(
                """
                SELECT l.id, l.name, l.color, l.is_favorite, l.created_at,
                       COUNT(t.id) AS task_count
                FROM task_labels l
                LEFT JOIN task_label_links tl ON tl.label_id = l.id
                LEFT JOIN tasks t ON t.id = tl.task_id AND t.is_completed = 0
                WHERE l.id = ?
                GROUP BY l.id
                """,
                (label_id,),
            ).fetchone()
        return self._row_to_label(row) if row else None

    def create_label(self, *, name: str, color: str, is_favorite: bool) -> TaskLabel:
        label_id = f"lbl-{uuid.uuid4().hex[:10]}"
        now = _utc_now_iso()
        with connect(self._path) as conn:
            try:
                conn.execute(
                    """
                    INSERT INTO task_labels (id, name, color, is_favorite, created_at)
                    VALUES (?, ?, ?, ?, ?)
                    """,
                    (label_id, name, color, int(is_favorite), now),
                )
            except sqlite3.IntegrityError as exc:
                raise ConflictError(f"Label '{name}' already exists.") from exc
        label = self.get_label(label_id)
        assert label is not None
        return label

    def update_label(
        self,
        label_id: str,
        *,
        name: str | None = None,
        color: str | None = None,
        is_favorite: bool | None = None,
    ) -> TaskLabel | None:
        updates: list[str] = []
        params: list[object] = []
        if name is not None:
            updates.append("name = ?")
            params.append(name)
        if color is not None:
            updates.append("color = ?")
            params.append(color)
        if is_favorite is not None:
            updates.append("is_favorite = ?")
            params.append(int(is_favorite))

        with connect(self._path) as conn:
            exists = conn.execute(
                "SELECT 1 FROM task_labels WHERE id = ?", (label_id,)
            ).fetchone()
            if not exists:
                return None
            if updates:
                params.append(label_id)
                try:
                    conn.execute(
                        f"UPDATE task_labels SET {', '.join(updates)} WHERE id = ?",
                        params,
                    )
                except sqlite3.IntegrityError as exc:
                    raise ConflictError(f"Label '{name}' already exists.") from exc
        return self.get_label(label_id)

    def delete_label(self, label_id: str) -> bool:
        with connect(self._path) as conn:
            cursor = conn.execute("DELETE FROM task_labels WHERE id = ?", (label_id,))
        return cursor.rowcount > 0

    # ---- Tasks ----

    def journal_entry_exists(self, entry_id: str) -> bool:
        with connect(self._path) as conn:
            row = conn.execute(
                "SELECT 1 FROM journal_entries WHERE id = ?", (entry_id,)
            ).fetchone()
        return row is not None

    def list_tasks(
        self,
        *,
        today_iso: str,
        view: str | None = None,
        project_id: str | None = None,
        label_id: str | None = None,
        source_entry_id: str | None = None,
        priority: int | None = None,
        query: str | None = None,
        include_completed: bool = False,
    ) -> list[Task]:
        clauses: list[str] = []
        params: list[object] = []

        if view == "completed":
            clauses.append("t.is_completed = 1")
        elif view == "inbox":
            clauses.append("t.is_completed = 0")
            clauses.append("t.project_id IS NULL")
        elif view == "today":
            clauses.append("t.is_completed = 0")
            clauses.append("t.due_date IS NOT NULL AND t.due_date <= ?")
            params.append(today_iso)
        elif view == "upcoming":
            clauses.append("t.is_completed = 0")
            clauses.append("t.due_date IS NOT NULL AND t.due_date > ?")
            params.append(today_iso)
        elif view == "someday":
            clauses.append("t.is_completed = 0")
            clauses.append("t.due_date IS NULL")
        elif view == "overdue":
            clauses.append("t.is_completed = 0")
            clauses.append("t.due_date IS NOT NULL AND t.due_date < ?")
            params.append(today_iso)
        elif not include_completed:
            clauses.append("t.is_completed = 0")

        if project_id:
            clauses.append("t.project_id = ?")
            params.append(project_id)

        if label_id:
            clauses.append(
                "EXISTS (SELECT 1 FROM task_label_links tl WHERE tl.task_id = t.id AND tl.label_id = ?)"
            )
            params.append(label_id)

        if source_entry_id:
            clauses.append("t.source_entry_id = ?")
            params.append(source_entry_id)

        if priority is not None:
            clauses.append("t.priority = ?")
            params.append(priority)

        if query and query.strip():
            like = f"%{query.strip().lower()}%"
            clauses.append("(LOWER(t.title) LIKE ? OR LOWER(t.description) LIKE ?)")
            params.extend([like, like])

        where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
        order_sql = (
            "ORDER BY t.completed_at DESC, t.updated_at DESC"
            if view == "completed"
            else "ORDER BY t.is_completed ASC, CASE WHEN t.due_date IS NULL THEN 1 ELSE 0 END ASC, t.due_date ASC, t.priority ASC, t.position ASC, t.created_at ASC"
        )

        with connect(self._path) as conn:
            rows = conn.execute(f"SELECT t.* FROM tasks t {where_sql} {order_sql}", params).fetchall()
            return self._hydrate_tasks(conn, rows)

    def get_task(self, task_id: str) -> Task | None:
        with connect(self._path) as conn:
            row = conn.execute("SELECT * FROM tasks WHERE id = ?", (task_id,)).fetchone()
            if not row:
                return None
            return self._hydrate_tasks(conn, [row])[0]

    def get_summary(self, *, today_iso: str) -> TaskSummary:
        with connect(self._path) as conn:
            row = conn.execute(
                """
                SELECT
                    SUM(CASE WHEN is_completed = 0 AND project_id IS NULL THEN 1 ELSE 0 END) AS inbox,
                    SUM(CASE WHEN is_completed = 0 AND due_date IS NOT NULL AND due_date <= ? THEN 1 ELSE 0 END) AS today,
                    SUM(CASE WHEN is_completed = 0 AND due_date IS NOT NULL AND due_date > ? THEN 1 ELSE 0 END) AS upcoming,
                    SUM(CASE WHEN is_completed = 0 AND due_date IS NULL THEN 1 ELSE 0 END) AS someday,
                    SUM(CASE WHEN is_completed = 0 AND due_date IS NOT NULL AND due_date < ? THEN 1 ELSE 0 END) AS overdue,
                    SUM(CASE WHEN is_completed = 1 THEN 1 ELSE 0 END) AS completed
                FROM tasks
                """,
                (today_iso, today_iso, today_iso),
            ).fetchone()
        return TaskSummary(
            inbox=int(row["inbox"] or 0),
            today=int(row["today"] or 0),
            upcoming=int(row["upcoming"] or 0),
            someday=int(row["someday"] or 0),
            overdue=int(row["overdue"] or 0),
            completed=int(row["completed"] or 0),
        )

    def create_task(
        self,
        *,
        title: str,
        description: str,
        due_date: str | None,
        reminder_time: str | None,
        priority: int,
        project_id: str | None,
        source_entry_id: str | None,
        label_ids: list[str],
        recurrence: str,
        subtasks: list[str],
        task_id: str | None = None,
    ) -> Task:
        resolved_id = task_id or f"task-{uuid.uuid4().hex[:10]}"
        now = _utc_now_iso()
        with connect(self._path) as conn:
            next_pos = conn.execute(
                "SELECT COALESCE(MAX(position), -1) + 1 FROM tasks"
            ).fetchone()[0]
            conn.execute(
                """
                INSERT INTO tasks (
                    id, title, description, due_date, reminder_time, priority, project_id, source_entry_id,
                    is_completed, completed_at, recurrence, position, created_at, updated_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?, ?, ?)
                """,
                (
                    resolved_id,
                    title,
                    description,
                    due_date,
                    reminder_time,
                    priority,
                    project_id,
                    source_entry_id,
                    recurrence,
                    next_pos,
                    now,
                    now,
                ),
            )
            for label_id in dict.fromkeys(label_ids):
                conn.execute(
                    "INSERT INTO task_label_links (task_id, label_id) VALUES (?, ?)",
                    (resolved_id, label_id),
                )
            for idx, sub_title in enumerate(subtasks):
                cleaned = sub_title.strip()
                if cleaned:
                    conn.execute(
                        """
                        INSERT INTO task_subtasks (id, task_id, title, is_completed, position)
                        VALUES (?, ?, ?, 0, ?)
                        """,
                        (f"sub-{uuid.uuid4().hex[:10]}", resolved_id, cleaned, idx),
                    )
        task = self.get_task(resolved_id)
        assert task is not None
        return task

    def update_task(
        self,
        task_id: str,
        *,
        fields: dict[str, object],
        label_ids: list[str] | None = None,
        reset_subtasks: bool = False,
    ) -> Task | None:
        with connect(self._path) as conn:
            exists = conn.execute("SELECT 1 FROM tasks WHERE id = ?", (task_id,)).fetchone()
            if not exists:
                return None

            fields_with_ts = dict(fields)
            fields_with_ts["updated_at"] = _utc_now_iso()
            assignments = ", ".join(f"{col} = ?" for col in fields_with_ts)
            values = list(fields_with_ts.values()) + [task_id]
            conn.execute(f"UPDATE tasks SET {assignments} WHERE id = ?", values)

            if label_ids is not None:
                conn.execute("DELETE FROM task_label_links WHERE task_id = ?", (task_id,))
                for label_id in dict.fromkeys(label_ids):
                    conn.execute(
                        "INSERT INTO task_label_links (task_id, label_id) VALUES (?, ?)",
                        (task_id, label_id),
                    )

            if reset_subtasks:
                conn.execute(
                    "UPDATE task_subtasks SET is_completed = 0 WHERE task_id = ?",
                    (task_id,),
                )
        return self.get_task(task_id)

    def delete_task(self, task_id: str) -> bool:
        with connect(self._path) as conn:
            cursor = conn.execute("DELETE FROM tasks WHERE id = ?", (task_id,))
        return cursor.rowcount > 0

    # ---- Subtasks ----

    def create_subtask(
        self, task_id: str, *, title: str, subtask_id: str | None = None
    ) -> Subtask:
        resolved_id = subtask_id or f"sub-{uuid.uuid4().hex[:10]}"
        with connect(self._path) as conn:
            exists = conn.execute("SELECT 1 FROM tasks WHERE id = ?", (task_id,)).fetchone()
            if not exists:
                raise NotFoundError(f"Task '{task_id}' not found.")
            next_pos = conn.execute(
                "SELECT COALESCE(MAX(position), -1) + 1 FROM task_subtasks WHERE task_id = ?",
                (task_id,),
            ).fetchone()[0]
            conn.execute(
                """
                INSERT INTO task_subtasks (id, task_id, title, is_completed, position)
                VALUES (?, ?, ?, 0, ?)
                """,
                (resolved_id, task_id, title, next_pos),
            )
            conn.execute(
                "UPDATE tasks SET updated_at = ? WHERE id = ?",
                (_utc_now_iso(), task_id),
            )
        return Subtask(
            id=resolved_id,
            task_id=task_id,
            title=title,
            is_completed=False,
            position=next_pos,
        )

    def update_subtask(
        self,
        task_id: str,
        subtask_id: str,
        *,
        title: str | None = None,
        is_completed: bool | None = None,
        position: int | None = None,
    ) -> Subtask | None:
        updates: list[str] = []
        params: list[object] = []
        if title is not None:
            updates.append("title = ?")
            params.append(title)
        if is_completed is not None:
            updates.append("is_completed = ?")
            params.append(int(is_completed))
        if position is not None:
            updates.append("position = ?")
            params.append(position)

        with connect(self._path) as conn:
            row = conn.execute(
                "SELECT * FROM task_subtasks WHERE id = ? AND task_id = ?",
                (subtask_id, task_id),
            ).fetchone()
            if not row:
                return None
            if updates:
                params.extend([subtask_id, task_id])
                conn.execute(
                    f"UPDATE task_subtasks SET {', '.join(updates)} WHERE id = ? AND task_id = ?",
                    params,
                )
                conn.execute(
                    "UPDATE tasks SET updated_at = ? WHERE id = ?",
                    (_utc_now_iso(), task_id),
                )
            updated = conn.execute(
                "SELECT * FROM task_subtasks WHERE id = ? AND task_id = ?",
                (subtask_id, task_id),
            ).fetchone()
        return self._row_to_subtask(updated) if updated else None

    def delete_subtask(self, task_id: str, subtask_id: str) -> bool:
        with connect(self._path) as conn:
            cursor = conn.execute(
                "DELETE FROM task_subtasks WHERE id = ? AND task_id = ?",
                (subtask_id, task_id),
            )
            if cursor.rowcount > 0:
                conn.execute(
                    "UPDATE tasks SET updated_at = ? WHERE id = ?",
                    (_utc_now_iso(), task_id),
                )
        return cursor.rowcount > 0

    def reorder_subtasks(self, task_id: str, subtask_ids: list[str]) -> list[Subtask]:
        with connect(self._path) as conn:
            exists = conn.execute("SELECT 1 FROM tasks WHERE id = ?", (task_id,)).fetchone()
            if not exists:
                raise NotFoundError(f"Task '{task_id}' not found.")
            existing_rows = conn.execute(
                "SELECT id FROM task_subtasks WHERE task_id = ? ORDER BY position ASC, id ASC",
                (task_id,),
            ).fetchall()
            existing_ids = [row["id"] for row in existing_rows]
            ordered = [sid for sid in subtask_ids if sid in existing_ids]
            for sid in existing_ids:
                if sid not in ordered:
                    ordered.append(sid)
            for idx, sid in enumerate(ordered):
                conn.execute(
                    "UPDATE task_subtasks SET position = ? WHERE id = ? AND task_id = ?",
                    (idx, sid, task_id),
                )
            conn.execute("UPDATE tasks SET updated_at = ? WHERE id = ?", (_utc_now_iso(), task_id))
            refreshed = conn.execute(
                "SELECT id, task_id, title, is_completed, position FROM task_subtasks WHERE task_id = ? ORDER BY position ASC, id ASC",
                (task_id,),
            ).fetchall()
        return [self._row_to_subtask(row) for row in refreshed]

    # ---- Checklist Templates ----

    def list_templates(self) -> list[TaskTemplate]:
        with connect(self._path) as conn:
            rows = conn.execute(
                "SELECT id, name, category, default_priority, created_at FROM task_templates ORDER BY name COLLATE NOCASE ASC"
            ).fetchall()
            if not rows:
                return []
            item_rows = conn.execute(
                "SELECT id, template_id, title, sort_order FROM task_template_items ORDER BY sort_order ASC, id ASC"
            ).fetchall()
        items_by_tpl: dict[str, list[TaskTemplateItem]] = {}
        for ir in item_rows:
            items_by_tpl.setdefault(ir["template_id"], []).append(
                TaskTemplateItem(
                    id=ir["id"],
                    template_id=ir["template_id"],
                    title=ir["title"],
                    sort_order=int(ir["sort_order"]),
                )
            )
        return [
            TaskTemplate(
                id=row["id"],
                name=row["name"],
                category=row["category"],
                default_priority=int(row["default_priority"]),
                created_at=row["created_at"],
                items=items_by_tpl.get(row["id"], []),
            )
            for row in rows
        ]

    def get_template(self, template_id: str) -> TaskTemplate | None:
        with connect(self._path) as conn:
            row = conn.execute(
                "SELECT id, name, category, default_priority, created_at FROM task_templates WHERE id = ?",
                (template_id,),
            ).fetchone()
            if not row:
                return None
            item_rows = conn.execute(
                "SELECT id, template_id, title, sort_order FROM task_template_items WHERE template_id = ? ORDER BY sort_order ASC, id ASC",
                (template_id,),
            ).fetchall()
        return TaskTemplate(
            id=row["id"],
            name=row["name"],
            category=row["category"],
            default_priority=int(row["default_priority"]),
            created_at=row["created_at"],
            items=[
                TaskTemplateItem(
                    id=ir["id"],
                    template_id=ir["template_id"],
                    title=ir["title"],
                    sort_order=int(ir["sort_order"]),
                )
                for ir in item_rows
            ],
        )

    def create_template(
        self,
        *,
        name: str,
        category: str,
        default_priority: int,
        items: list[str],
        template_id: str | None = None,
    ) -> TaskTemplate:
        resolved_id = template_id or f"tpl-{uuid.uuid4().hex[:10]}"
        now = _utc_now_iso()
        with connect(self._path) as conn:
            try:
                conn.execute(
                    "INSERT INTO task_templates (id, name, category, default_priority, created_at) VALUES (?, ?, ?, ?, ?)",
                    (resolved_id, name, category, default_priority, now),
                )
            except sqlite3.IntegrityError as exc:
                raise ConflictError(f"Template '{name}' already exists.") from exc
            for idx, title in enumerate(items):
                cleaned = title.strip()
                if not cleaned:
                    continue
                conn.execute(
                    "INSERT INTO task_template_items (id, template_id, title, sort_order) VALUES (?, ?, ?, ?)",
                    (f"tpli-{uuid.uuid4().hex[:10]}", resolved_id, cleaned, idx),
                )
        tpl = self.get_template(resolved_id)
        assert tpl is not None
        return tpl

    def delete_template(self, template_id: str) -> bool:
        with connect(self._path) as conn:
            cursor = conn.execute("DELETE FROM task_templates WHERE id = ?", (template_id,))
        return cursor.rowcount > 0

    # ---- Hydration helpers ----

    def _hydrate_tasks(
        self, conn: sqlite3.Connection, rows: list[sqlite3.Row]
    ) -> list[Task]:
        if not rows:
            return []
        task_ids = [row["id"] for row in rows]
        placeholders = ",".join("?" for _ in task_ids)

        label_rows = conn.execute(
            f"SELECT task_id, label_id FROM task_label_links WHERE task_id IN ({placeholders})",
            task_ids,
        ).fetchall()
        labels_by_task: dict[str, list[str]] = {}
        for lr in label_rows:
            labels_by_task.setdefault(lr["task_id"], []).append(lr["label_id"])

        sub_rows = conn.execute(
            f"""
            SELECT id, task_id, title, is_completed, position
            FROM task_subtasks
            WHERE task_id IN ({placeholders})
            ORDER BY position ASC, id ASC
            """,
            task_ids,
        ).fetchall()
        subs_by_task: dict[str, list[Subtask]] = {}
        for sr in sub_rows:
            subs_by_task.setdefault(sr["task_id"], []).append(self._row_to_subtask(sr))

        return [
            Task(
                id=row["id"],
                title=row["title"],
                description=row["description"],
                due_date=row["due_date"],
                reminder_time=row["reminder_time"],
                priority=int(row["priority"]),
                project_id=row["project_id"],
                source_entry_id=row["source_entry_id"],
                is_completed=bool(row["is_completed"]),
                completed_at=row["completed_at"],
                recurrence=row["recurrence"],
                position=int(row["position"]),
                created_at=row["created_at"],
                updated_at=row["updated_at"],
                label_ids=labels_by_task.get(row["id"], []),
                subtasks=subs_by_task.get(row["id"], []),
            )
            for row in rows
        ]

    @staticmethod
    def _row_to_project(row: sqlite3.Row) -> TaskProject:
        return TaskProject(
            id=row["id"],
            name=row["name"],
            color=row["color"],
            is_favorite=bool(row["is_favorite"]),
            sort_order=int(row["sort_order"]),
            created_at=row["created_at"],
            task_count=int(row["task_count"]),
            status=row["status"] if "status" in row.keys() and row["status"] else "active",
            description=row["description"] if "description" in row.keys() and row["description"] else "",
            next_action_task_id=row["next_action_task_id"] if "next_action_task_id" in row.keys() else None,
        )

    @staticmethod
    def _row_to_label(row: sqlite3.Row) -> TaskLabel:
        return TaskLabel(
            id=row["id"],
            name=row["name"],
            color=row["color"],
            is_favorite=bool(row["is_favorite"]),
            created_at=row["created_at"],
            task_count=int(row["task_count"]),
        )

    @staticmethod
    def _row_to_subtask(row: sqlite3.Row) -> Subtask:
        return Subtask(
            id=row["id"],
            task_id=row["task_id"],
            title=row["title"],
            is_completed=bool(row["is_completed"]),
            position=int(row["position"]),
        )
