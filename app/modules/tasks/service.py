"""Business rules for projects, labels, tasks, and subtasks."""

from __future__ import annotations

import calendar
from datetime import date, datetime, timedelta, timezone

from app.core.exceptions import NotFoundError
from app.modules.tasks.models import (
    Subtask,
    Task,
    TaskLabel,
    TaskProject,
    TaskSummary,
    TaskTemplate,
    TaskToggleResult,
)
from app.modules.tasks.repository import TasksRepository
from app.modules.tasks.schemas import (
    ProjectOutlineCreate,
    SubtaskCreate,
    SubtaskUpdate,
    TaskCreate,
    TaskLabelCreate,
    TaskLabelUpdate,
    TaskMove,
    TaskProjectCreate,
    TaskProjectUpdate,
    TaskTemplateCreate,
    TaskTemplateSpawnRequest,
    TaskUpdate,
)


def _advance_due_date(current_iso: str | None, recurrence: str, today: date) -> str:
    base = date.fromisoformat(current_iso) if current_iso else today
    if recurrence == "daily":
        return (base + timedelta(days=1)).isoformat()
    if recurrence == "weekly":
        return (base + timedelta(days=7)).isoformat()
    if recurrence == "monthly":
        year = base.year + (1 if base.month == 12 else 0)
        month = 1 if base.month == 12 else base.month + 1
        last_day = calendar.monthrange(year, month)[1]
        return date(year, month, min(base.day, last_day)).isoformat()
    return base.isoformat()


class TasksService:
    """Coordinate validation, recurrence, and persistence for tasks."""

    def __init__(self, repository: TasksRepository) -> None:
        self._repository = repository

    # ---- Projects ----

    def list_projects(self) -> list[TaskProject]:
        return self._repository.list_projects()

    def create_project(self, payload: TaskProjectCreate) -> TaskProject:
        if payload.id:
            existing = self._repository.get_project(payload.id)
            if existing is not None:
                return existing
        return self._repository.create_project(
            name=payload.name,
            color=payload.color,
            is_favorite=payload.is_favorite,
            status=payload.status,
            description=payload.description.strip(),
            project_id=payload.id,
        )

    def create_project_outline(self, payload: ProjectOutlineCreate) -> tuple[TaskProject, list[Task]]:
        if payload.id:
            existing_proj = self._repository.get_project(payload.id)
            if existing_proj is not None:
                existing_tasks = self._repository.list_tasks(
                    today_iso=date.today().isoformat(),
                    project_id=existing_proj.id,
                    include_completed=True,
                )
                return existing_proj, existing_tasks
        project = self._repository.create_project(
            name=payload.name,
            color=payload.color,
            is_favorite=False,
            status=payload.status,
            description=payload.description.strip(),
            project_id=payload.id,
        )
        created_tasks: list[Task] = []
        for item in payload.tasks:
            cleaned_subs = [s.strip() for s in item.subtasks if s.strip()]
            task = self._repository.create_task(
                title=item.title,
                description=item.description.strip(),
                due_date=item.due_date,
                reminder_time=None,
                priority=item.priority,
                project_id=project.id,
                source_entry_id=None,
                label_ids=[],
                recurrence="none",
                subtasks=cleaned_subs,
                task_id=item.id,
            )
            created_tasks.append(task)
        refreshed = self._repository.get_project(project.id) or project
        return refreshed, created_tasks

    def update_project(self, project_id: str, payload: TaskProjectUpdate) -> TaskProject:
        if payload.next_action_task_id and not payload.clear_next_action:
            task = self._repository.get_task(payload.next_action_task_id)
            if task is None:
                raise NotFoundError(f"Task '{payload.next_action_task_id}' not found.")
        updated = self._repository.update_project(
            project_id,
            name=payload.name,
            color=payload.color,
            is_favorite=payload.is_favorite,
            sort_order=payload.sort_order,
            status=payload.status,
            description=payload.description.strip() if payload.description is not None else None,
            next_action_task_id=payload.next_action_task_id,
            clear_next_action=payload.clear_next_action,
        )
        if not updated:
            raise NotFoundError(f"Project '{project_id}' not found.")
        return updated

    def delete_project(self, project_id: str) -> None:
        if not self._repository.delete_project(project_id):
            raise NotFoundError(f"Project '{project_id}' not found.")

    # ---- Labels ----

    def list_labels(self) -> list[TaskLabel]:
        return self._repository.list_labels()

    def create_label(self, payload: TaskLabelCreate) -> TaskLabel:
        return self._repository.create_label(
            name=payload.name,
            color=payload.color,
            is_favorite=payload.is_favorite,
        )

    def update_label(self, label_id: str, payload: TaskLabelUpdate) -> TaskLabel:
        updated = self._repository.update_label(
            label_id,
            name=payload.name,
            color=payload.color,
            is_favorite=payload.is_favorite,
        )
        if not updated:
            raise NotFoundError(f"Label '{label_id}' not found.")
        return updated

    def delete_label(self, label_id: str) -> None:
        if not self._repository.delete_label(label_id):
            raise NotFoundError(f"Label '{label_id}' not found.")

    # ---- Tasks ----

    def list_tasks(
        self,
        *,
        today: date | None = None,
        view: str | None = None,
        project_id: str | None = None,
        label_id: str | None = None,
        source_entry_id: str | None = None,
        priority: int | None = None,
        query: str | None = None,
        include_completed: bool = False,
    ) -> list[Task]:
        today_iso = (today or date.today()).isoformat()
        return self._repository.list_tasks(
            today_iso=today_iso,
            view=view,
            project_id=project_id,
            label_id=label_id,
            source_entry_id=source_entry_id,
            priority=priority,
            query=query,
            include_completed=include_completed,
        )

    def get_summary(self, *, today: date | None = None) -> TaskSummary:
        return self._repository.get_summary(today_iso=(today or date.today()).isoformat())

    def get_task(self, task_id: str) -> Task:
        task = self._repository.get_task(task_id)
        if not task:
            raise NotFoundError(f"Task '{task_id}' not found.")
        return task

    def create_task(self, payload: TaskCreate) -> Task:
        if payload.id:
            existing = self._repository.get_task(payload.id)
            if existing is not None:
                return existing
        self._validate_references(
            project_id=payload.project_id,
            source_entry_id=payload.source_entry_id,
            label_ids=payload.label_ids,
        )
        return self._repository.create_task(
            title=payload.title,
            description=payload.description.strip(),
            due_date=payload.due_date,
            reminder_time=payload.reminder_time,
            priority=payload.priority,
            project_id=payload.project_id,
            source_entry_id=payload.source_entry_id,
            label_ids=payload.label_ids,
            recurrence=payload.recurrence,
            subtasks=payload.subtasks,
            task_id=payload.id,
        )

    def update_task(self, task_id: str, payload: TaskUpdate) -> Task:
        existing = self.get_task(task_id)
        project_id = None if payload.clear_project else payload.project_id
        source_entry_id = None if payload.clear_source_entry else payload.source_entry_id
        self._validate_references(
            project_id=project_id,
            source_entry_id=source_entry_id,
            label_ids=payload.label_ids,
        )

        fields: dict[str, object] = {}
        if payload.title is not None:
            fields["title"] = payload.title
        if payload.description is not None:
            fields["description"] = payload.description.strip()
        if payload.clear_due_date:
            fields["due_date"] = None
        elif payload.due_date is not None:
            fields["due_date"] = payload.due_date
        if payload.clear_reminder_time:
            fields["reminder_time"] = None
        elif payload.reminder_time is not None:
            fields["reminder_time"] = payload.reminder_time
        if payload.priority is not None:
            fields["priority"] = payload.priority
        if payload.clear_project:
            fields["project_id"] = None
        elif payload.project_id is not None:
            fields["project_id"] = payload.project_id
        if payload.clear_source_entry:
            fields["source_entry_id"] = None
        elif payload.source_entry_id is not None:
            fields["source_entry_id"] = payload.source_entry_id
        if payload.recurrence is not None:
            fields["recurrence"] = payload.recurrence
        if payload.position is not None:
            fields["position"] = payload.position
        if payload.is_completed is not None and payload.is_completed != existing.is_completed:
            fields["is_completed"] = int(payload.is_completed)
            fields["completed_at"] = (
                datetime.now(timezone.utc).replace(microsecond=0).isoformat()
                if payload.is_completed
                else None
            )

        updated = self._repository.update_task(
            task_id,
            fields=fields,
            label_ids=payload.label_ids,
        )
        assert updated is not None
        return updated

    def move_task(self, task_id: str, payload: TaskMove) -> Task:
        self.get_task(task_id)
        if not payload.clear_project and payload.project_id is not None:
            self._validate_references(project_id=payload.project_id)

        fields: dict[str, object] = {}
        if payload.clear_due_date:
            fields["due_date"] = None
        elif payload.due_date is not None:
            fields["due_date"] = payload.due_date
        if payload.clear_project:
            fields["project_id"] = None
        elif payload.project_id is not None:
            fields["project_id"] = payload.project_id
        if payload.position is not None:
            fields["position"] = payload.position

        updated = self._repository.update_task(task_id, fields=fields)
        assert updated is not None
        return updated

    def toggle_task(
        self, task_id: str, *, force_complete: bool = False, today: date | None = None
    ) -> TaskToggleResult:
        existing = self.get_task(task_id)
        if not existing.is_completed and existing.recurrence != "none" and not force_complete:
            next_due = _advance_due_date(existing.due_date, existing.recurrence, today or date.today())
            updated = self._repository.update_task(
                task_id,
                fields={"due_date": next_due, "is_completed": 0, "completed_at": None},
                reset_subtasks=True,
            )
            assert updated is not None
            return TaskToggleResult(
                task=updated,
                recurring_advanced=True,
                previous_due_date=existing.due_date,
            )

        new_completed = not existing.is_completed
        completed_at = (
            datetime.now(timezone.utc).replace(microsecond=0).isoformat()
            if new_completed
            else None
        )
        updated = self._repository.update_task(
            task_id,
            fields={"is_completed": int(new_completed), "completed_at": completed_at},
        )
        assert updated is not None
        if new_completed:
            self._repository.clear_next_action_for_task(task_id)
        return TaskToggleResult(task=updated, recurring_advanced=False)

    def delete_task(self, task_id: str) -> None:
        self._repository.clear_next_action_for_task(task_id)
        if not self._repository.delete_task(task_id):
            raise NotFoundError(f"Task '{task_id}' not found.")

    # ---- Subtasks ----

    def create_subtask(self, task_id: str, payload: SubtaskCreate) -> Subtask:
        if payload.id:
            task = self._repository.get_task(task_id)
            if task is not None:
                for sub in task.subtasks:
                    if sub.id == payload.id:
                        return sub
        return self._repository.create_subtask(task_id, title=payload.title, subtask_id=payload.id)

    def update_subtask(
        self, task_id: str, subtask_id: str, payload: SubtaskUpdate
    ) -> Subtask:
        updated = self._repository.update_subtask(
            task_id,
            subtask_id,
            title=payload.title,
            is_completed=payload.is_completed,
            position=payload.position,
        )
        if not updated:
            raise NotFoundError(f"Subtask '{subtask_id}' not found on task '{task_id}'.")
        return updated

    def delete_subtask(self, task_id: str, subtask_id: str) -> None:
        if not self._repository.delete_subtask(task_id, subtask_id):
            raise NotFoundError(f"Subtask '{subtask_id}' not found on task '{task_id}'.")

    def reorder_subtasks(self, task_id: str, subtask_ids: list[str]) -> list[Subtask]:
        return self._repository.reorder_subtasks(task_id, subtask_ids)

    # ---- Checklist Templates ----

    def list_templates(self) -> list[TaskTemplate]:
        return self._repository.list_templates()

    def create_template(self, payload: TaskTemplateCreate) -> TaskTemplate:
        if payload.id:
            existing = self._repository.get_template(payload.id)
            if existing is not None:
                return existing
        return self._repository.create_template(
            name=payload.name,
            category=payload.category,
            default_priority=payload.default_priority,
            items=payload.items,
            template_id=payload.id,
        )

    def delete_template(self, template_id: str) -> None:
        if not self._repository.delete_template(template_id):
            raise NotFoundError(f"Template '{template_id}' not found.")

    def spawn_template(self, template_id: str, payload: TaskTemplateSpawnRequest | None = None) -> Task:
        template = self._repository.get_template(template_id)
        if template is None:
            raise NotFoundError(f"Template '{template_id}' not found.")
        req = payload or TaskTemplateSpawnRequest()
        if req.project_id is not None:
            self._validate_references(project_id=req.project_id)
        title = (req.title or "").strip() or template.name
        return self._repository.create_task(
            title=title,
            description="",
            due_date=req.due_date,
            reminder_time=None,
            priority=req.priority if req.priority is not None else template.default_priority,
            project_id=req.project_id,
            source_entry_id=None,
            label_ids=[],
            recurrence="none",
            subtasks=[item.title for item in template.items],
        )

    # ---- Reference validation ----

    def _validate_references(
        self,
        *,
        project_id: str | None = None,
        source_entry_id: str | None = None,
        label_ids: list[str] | None = None,
    ) -> None:
        if project_id is not None and self._repository.get_project(project_id) is None:
            raise NotFoundError(f"Project '{project_id}' not found.")
        if source_entry_id is not None and not self._repository.journal_entry_exists(source_entry_id):
            raise NotFoundError(f"Journal entry '{source_entry_id}' not found.")
        if label_ids:
            for label_id in label_ids:
                if self._repository.get_label(label_id) is None:
                    raise NotFoundError(f"Label '{label_id}' not found.")
