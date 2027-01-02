"""Thin FastAPI router for projects, labels, tasks, and subtasks."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query, Response, status

from app.modules.tasks.dependencies import get_tasks_service
from app.modules.tasks.models import Subtask, Task, TaskLabel, TaskProject, TaskTemplate
from app.modules.tasks.schemas import (
    ProjectOutlineCreate,
    ProjectOutlineOut,
    SubtaskCreate,
    SubtaskOut,
    SubtaskReorderRequest,
    SubtaskUpdate,
    TaskCreate,
    TaskLabelCreate,
    TaskLabelOut,
    TaskLabelUpdate,
    TaskMove,
    TaskOut,
    TaskProjectCreate,
    TaskProjectOut,
    TaskProjectUpdate,
    TaskSummaryOut,
    TaskTemplateCreate,
    TaskTemplateItemOut,
    TaskTemplateOut,
    TaskTemplateSpawnRequest,
    TaskToggleOut,
    TaskToggleRequest,
    TaskUpdate,
    TaskViewType,
)
from app.modules.tasks.service import TasksService

router = APIRouter(prefix="/api", tags=["tasks"])


def _serialize_project(project: TaskProject) -> TaskProjectOut:
    return TaskProjectOut(
        id=project.id,
        name=project.name,
        color=project.color,
        is_favorite=project.is_favorite,
        sort_order=project.sort_order,
        status=project.status,  # type: ignore[arg-type]
        description=project.description,
        next_action_task_id=project.next_action_task_id,
        task_count=project.task_count,
        created_at=project.created_at,
    )


def _serialize_template(template: TaskTemplate) -> TaskTemplateOut:
    return TaskTemplateOut(
        id=template.id,
        name=template.name,
        category=template.category,
        default_priority=template.default_priority,
        created_at=template.created_at,
        items=[
            TaskTemplateItemOut(
                id=item.id,
                template_id=item.template_id,
                title=item.title,
                sort_order=item.sort_order,
            )
            for item in template.items
        ],
    )


def _serialize_label(label: TaskLabel) -> TaskLabelOut:
    return TaskLabelOut(
        id=label.id,
        name=label.name,
        color=label.color,
        is_favorite=label.is_favorite,
        task_count=label.task_count,
        created_at=label.created_at,
    )


def _serialize_subtask(subtask: Subtask) -> SubtaskOut:
    return SubtaskOut(
        id=subtask.id,
        task_id=subtask.task_id,
        title=subtask.title,
        is_completed=subtask.is_completed,
        position=subtask.position,
    )


def _serialize_task(task: Task) -> TaskOut:
    return TaskOut(
        id=task.id,
        title=task.title,
        description=task.description,
        due_date=task.due_date,
        reminder_time=task.reminder_time,
        priority=task.priority,
        project_id=task.project_id,
        source_entry_id=task.source_entry_id,
        is_completed=task.is_completed,
        completed_at=task.completed_at,
        recurrence=task.recurrence,  # type: ignore[arg-type]
        position=task.position,
        created_at=task.created_at,
        updated_at=task.updated_at,
        label_ids=task.label_ids,
        subtasks=[_serialize_subtask(s) for s in task.subtasks],
    )


# ---- Projects ----


@router.get("/task-projects", response_model=list[TaskProjectOut])
def list_projects(service: TasksService = Depends(get_tasks_service)) -> list[TaskProjectOut]:
    return [_serialize_project(p) for p in service.list_projects()]


@router.post(
    "/task-projects",
    response_model=TaskProjectOut,
    status_code=status.HTTP_201_CREATED,
)
def create_project(
    payload: TaskProjectCreate,
    service: TasksService = Depends(get_tasks_service),
) -> TaskProjectOut:
    return _serialize_project(service.create_project(payload))


@router.post(
    "/task-projects/outline",
    response_model=ProjectOutlineOut,
    status_code=status.HTTP_201_CREATED,
)
def create_project_outline(
    payload: ProjectOutlineCreate,
    service: TasksService = Depends(get_tasks_service),
) -> ProjectOutlineOut:
    project, tasks = service.create_project_outline(payload)
    return ProjectOutlineOut(
        project=_serialize_project(project),
        tasks=[_serialize_task(t) for t in tasks],
    )


@router.put("/task-projects/{project_id}", response_model=TaskProjectOut)
def update_project(
    project_id: str,
    payload: TaskProjectUpdate,
    service: TasksService = Depends(get_tasks_service),
) -> TaskProjectOut:
    return _serialize_project(service.update_project(project_id, payload))


@router.delete("/task-projects/{project_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_project(
    project_id: str,
    service: TasksService = Depends(get_tasks_service),
) -> Response:
    service.delete_project(project_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ---- Labels ----


@router.get("/task-labels", response_model=list[TaskLabelOut])
def list_labels(service: TasksService = Depends(get_tasks_service)) -> list[TaskLabelOut]:
    return [_serialize_label(l) for l in service.list_labels()]


@router.post(
    "/task-labels",
    response_model=TaskLabelOut,
    status_code=status.HTTP_201_CREATED,
)
def create_label(
    payload: TaskLabelCreate,
    service: TasksService = Depends(get_tasks_service),
) -> TaskLabelOut:
    return _serialize_label(service.create_label(payload))


@router.put("/task-labels/{label_id}", response_model=TaskLabelOut)
def update_label(
    label_id: str,
    payload: TaskLabelUpdate,
    service: TasksService = Depends(get_tasks_service),
) -> TaskLabelOut:
    return _serialize_label(service.update_label(label_id, payload))


@router.delete("/task-labels/{label_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_label(
    label_id: str,
    service: TasksService = Depends(get_tasks_service),
) -> Response:
    service.delete_label(label_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ---- Tasks ----


@router.get("/tasks/summary", response_model=TaskSummaryOut)
def get_tasks_summary(service: TasksService = Depends(get_tasks_service)) -> TaskSummaryOut:
    summary = service.get_summary()
    return TaskSummaryOut(
        inbox=summary.inbox,
        today=summary.today,
        upcoming=summary.upcoming,
        someday=summary.someday,
        overdue=summary.overdue,
        completed=summary.completed,
    )


@router.get("/tasks", response_model=list[TaskOut])
def list_tasks(
    view: TaskViewType | None = Query(default=None),
    project_id: str | None = Query(default=None),
    label_id: str | None = Query(default=None),
    source_entry_id: str | None = Query(default=None),
    priority: int | None = Query(default=None, ge=1, le=4),
    q: str | None = Query(default=None),
    include_completed: bool = Query(default=False),
    service: TasksService = Depends(get_tasks_service),
) -> list[TaskOut]:
    tasks = service.list_tasks(
        view=None if view == "all" else view,
        project_id=project_id,
        label_id=label_id,
        source_entry_id=source_entry_id,
        priority=priority,
        query=q,
        include_completed=include_completed,
    )
    return [_serialize_task(t) for t in tasks]


@router.post("/tasks", response_model=TaskOut, status_code=status.HTTP_201_CREATED)
def create_task(
    payload: TaskCreate,
    service: TasksService = Depends(get_tasks_service),
) -> TaskOut:
    return _serialize_task(service.create_task(payload))


@router.get("/tasks/{task_id}", response_model=TaskOut)
def get_task(
    task_id: str,
    service: TasksService = Depends(get_tasks_service),
) -> TaskOut:
    return _serialize_task(service.get_task(task_id))


@router.put("/tasks/{task_id}", response_model=TaskOut)
def update_task(
    task_id: str,
    payload: TaskUpdate,
    service: TasksService = Depends(get_tasks_service),
) -> TaskOut:
    return _serialize_task(service.update_task(task_id, payload))


@router.post("/tasks/{task_id}/move", response_model=TaskOut)
def move_task(
    task_id: str,
    payload: TaskMove,
    service: TasksService = Depends(get_tasks_service),
) -> TaskOut:
    return _serialize_task(service.move_task(task_id, payload))


@router.post("/tasks/{task_id}/toggle", response_model=TaskToggleOut)
def toggle_task(
    task_id: str,
    payload: TaskToggleRequest | None = None,
    service: TasksService = Depends(get_tasks_service),
) -> TaskToggleOut:
    force = payload.force_complete if payload else False
    result = service.toggle_task(task_id, force_complete=force)
    return TaskToggleOut(
        task=_serialize_task(result.task),
        recurring_advanced=result.recurring_advanced,
        previous_due_date=result.previous_due_date,
    )


@router.delete("/tasks/{task_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_task(
    task_id: str,
    service: TasksService = Depends(get_tasks_service),
) -> Response:
    service.delete_task(task_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ---- Subtasks ----


@router.post(
    "/tasks/{task_id}/subtasks",
    response_model=SubtaskOut,
    status_code=status.HTTP_201_CREATED,
)
def create_subtask(
    task_id: str,
    payload: SubtaskCreate,
    service: TasksService = Depends(get_tasks_service),
) -> SubtaskOut:
    return _serialize_subtask(service.create_subtask(task_id, payload))


@router.put("/tasks/{task_id}/subtasks/reorder", response_model=list[SubtaskOut])
def reorder_subtasks(
    task_id: str,
    payload: SubtaskReorderRequest,
    service: TasksService = Depends(get_tasks_service),
) -> list[SubtaskOut]:
    return [_serialize_subtask(s) for s in service.reorder_subtasks(task_id, payload.subtask_ids)]


@router.put("/tasks/{task_id}/subtasks/{subtask_id}", response_model=SubtaskOut)
def update_subtask(
    task_id: str,
    subtask_id: str,
    payload: SubtaskUpdate,
    service: TasksService = Depends(get_tasks_service),
) -> SubtaskOut:
    return _serialize_subtask(service.update_subtask(task_id, subtask_id, payload))


@router.delete(
    "/tasks/{task_id}/subtasks/{subtask_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def delete_subtask(
    task_id: str,
    subtask_id: str,
    service: TasksService = Depends(get_tasks_service),
) -> Response:
    service.delete_subtask(task_id, subtask_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ---- Checklist Templates ----


@router.get("/task-templates", response_model=list[TaskTemplateOut])
def list_templates(service: TasksService = Depends(get_tasks_service)) -> list[TaskTemplateOut]:
    return [_serialize_template(t) for t in service.list_templates()]


@router.post(
    "/task-templates",
    response_model=TaskTemplateOut,
    status_code=status.HTTP_201_CREATED,
)
def create_template(
    payload: TaskTemplateCreate,
    service: TasksService = Depends(get_tasks_service),
) -> TaskTemplateOut:
    return _serialize_template(service.create_template(payload))


@router.delete(
    "/task-templates/{template_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def delete_template(
    template_id: str,
    service: TasksService = Depends(get_tasks_service),
) -> Response:
    service.delete_template(template_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post(
    "/task-templates/{template_id}/spawn",
    response_model=TaskOut,
    status_code=status.HTTP_201_CREATED,
)
def spawn_template(
    template_id: str,
    payload: TaskTemplateSpawnRequest | None = None,
    service: TasksService = Depends(get_tasks_service),
) -> TaskOut:
    return _serialize_task(service.spawn_template(template_id, payload))
