"""Web Push (VAPID) sending, reminder dispatch, and snooze service."""

from __future__ import annotations

import json
import logging
from collections.abc import Callable
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Any

from app.core.config import PushSettings
from app.core.database import connect
from app.modules.push.repository import (
    PushSubscriptionRow,
    delete_subscription,
    list_subscriptions,
    mark_delivered_if_new,
)
from app.modules.settings import load_settings

logger = logging.getLogger(__name__)

SenderFn = Callable[[PushSubscriptionRow, dict[str, Any], PushSettings], None]


def _default_webpush_sender(
    sub: PushSubscriptionRow,
    payload: dict[str, Any],
    push_cfg: PushSettings,
) -> None:
    from pywebpush import webpush

    webpush(
        subscription_info={
            "endpoint": sub.endpoint,
            "keys": {"p256dh": sub.p256dh, "auth": sub.auth},
        },
        data=json.dumps(payload),
        vapid_private_key=push_cfg.vapid_private_key,
        vapid_claims={"sub": push_cfg.vapid_subject},
        ttl=3600,
    )


def send_push_to_all(
    db_path: Path,
    push_cfg: PushSettings,
    payload: dict[str, Any],
    sender: SenderFn | None = None,
) -> int:
    if not (push_cfg.vapid_public_key and push_cfg.vapid_private_key):
        return 0
    subs = list_subscriptions(db_path)
    if not subs:
        return 0

    send_fn = sender or _default_webpush_sender
    sent = 0
    for sub in subs:
        try:
            send_fn(sub, payload, push_cfg)
            sent += 1
        except Exception as exc:
            status_code = getattr(getattr(exc, "response", None), "status_code", None)
            if status_code in (404, 410):
                delete_subscription(db_path, sub.endpoint)
                logger.info("Removed expired push subscription endpoint=%s", sub.endpoint)
            else:
                logger.warning("Push delivery failed endpoint=%s: %s", sub.endpoint, exc)
    return sent


def snooze_task_reminder(db_path: Path, task_id: str, mode: str) -> tuple[str | None, str | None]:
    """Shift a task's due_date / reminder_time by 1 hour or to tomorrow."""
    now = datetime.now()
    if mode == "tomorrow":
        next_date = (date.today() + timedelta(days=1)).isoformat()
        with connect(db_path) as conn:
            row = conn.execute("SELECT reminder_time FROM tasks WHERE id = ?", (task_id,)).fetchone()
            if not row:
                return None, None
            rem_time = row[0] or "09:00"
            conn.execute(
                "UPDATE tasks SET due_date = ?, reminder_time = ?, updated_at = ? WHERE id = ?",
                (next_date, rem_time, now.isoformat(), task_id),
            )
            return next_date, rem_time

    # 1h snooze
    target_dt = now + timedelta(hours=1)
    next_date = target_dt.date().isoformat()
    next_time = target_dt.strftime("%H:%M")
    with connect(db_path) as conn:
        cur = conn.execute(
            "UPDATE tasks SET due_date = ?, reminder_time = ?, updated_at = ? WHERE id = ?",
            (next_date, next_time, now.isoformat(), task_id),
        )
        if cur.rowcount == 0:
            return None, None
    return next_date, next_time


def dispatch_due_reminders(
    db_path: Path,
    user_settings_path: Path,
    push_cfg: PushSettings,
    now: datetime | None = None,
    sender: SenderFn | None = None,
) -> int:
    """Check tasks and habit reminders matching current local date & HH:MM and send Web Push."""
    if not (push_cfg.vapid_public_key and push_cfg.vapid_private_key):
        return 0
    current = now or datetime.now()
    today_str = current.date().isoformat()
    hhmm = current.strftime("%H:%M")
    total_sent = 0

    app_settings = load_settings(user_settings_path)
    task_rem_enabled = app_settings.task_reminders_enabled
    habit_rem_enabled = app_settings.habit_reminder_enabled
    habit_rem_time = app_settings.habit_reminder_time

    with connect(db_path) as conn:
        if task_rem_enabled:
            due_tasks = conn.execute(
                """
                SELECT id, title, due_date, reminder_time
                FROM tasks
                WHERE is_completed = 0
                  AND reminder_time = ?
                  AND (due_date = ? OR due_date IS NULL)
                """,
                (hhmm, today_str),
            ).fetchall()
        else:
            due_tasks = []

    for task_id, title, _due_date, rem_time in due_tasks:
        dedupe_key = f"task:{task_id}:{today_str}:{rem_time}"
        if mark_delivered_if_new(db_path, dedupe_key):
            total_sent += send_push_to_all(
                db_path,
                push_cfg,
                {
                    "title": f"Task Reminder: {title}",
                    "body": f"Scheduled for {rem_time}",
                    "url": "/?tab=tasks",
                    "task_id": task_id,
                    "actions": [
                        {"action": "snooze_1h", "title": "Snooze 1h"},
                        {"action": "snooze_tomorrow", "title": "Tomorrow"},
                    ],
                },
                sender=sender,
            )

    if habit_rem_enabled and habit_rem_time == hhmm:
        dedupe_key = f"habit_nudge:{today_str}:{hhmm}"
        if mark_delivered_if_new(db_path, dedupe_key):
            total_sent += send_push_to_all(
                db_path,
                push_cfg,
                {
                    "title": "Smruthi Daily Habits",
                    "body": "Take a moment to check in on today's habits.",
                    "url": "/?tab=habits",
                },
                sender=sender,
            )

    if app_settings.journal_reminder_enabled and app_settings.journal_reminder_time == hhmm:
        dedupe_key = f"journal_nudge:{today_str}:{hhmm}"
        if mark_delivered_if_new(db_path, dedupe_key):
            total_sent += send_push_to_all(
                db_path,
                push_cfg,
                {
                    "title": "Smruthi Daily Journal",
                    "body": "Capture a quick reflection from today before winding down.",
                    "url": "/?tab=journal&action=new",
                },
                sender=sender,
            )

    return total_sent
