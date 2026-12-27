"""FastAPI router for Web Push subscriptions, test push, and snooze callbacks."""

from __future__ import annotations

from fastapi import APIRouter, Request

from app.core.config import AppConfig
from app.core.exceptions import NotFoundError
from app.modules.push.repository import (
    delete_subscription,
    list_subscriptions,
    upsert_subscription,
)
from app.modules.push.schemas import (
    PushActionOut,
    PushConfigOut,
    PushSnoozeIn,
    PushSubscribeIn,
    PushUnsubscribeIn,
)
from app.modules.push.service import send_push_to_all, snooze_task_reminder

router = APIRouter(prefix="/api/push", tags=["push"])


@router.get("/config", response_model=PushConfigOut)
def get_push_config(request: Request) -> PushConfigOut:
    cfg: AppConfig = request.app.state.config
    subs = list_subscriptions(request.app.state.database_path)
    enabled = bool(cfg.push.vapid_public_key and cfg.push.vapid_private_key)
    return PushConfigOut(
        enabled=enabled,
        vapid_public_key=cfg.push.vapid_public_key if enabled else None,
        subscription_count=len(subs),
    )


@router.post("/subscribe", response_model=PushActionOut)
def subscribe_push(payload: PushSubscribeIn, request: Request) -> PushActionOut:
    upsert_subscription(
        request.app.state.database_path,
        endpoint=payload.endpoint,
        p256dh=payload.keys.p256dh,
        auth=payload.keys.auth,
        user_agent=payload.user_agent,
    )
    return PushActionOut(status="subscribed")


@router.post("/unsubscribe", response_model=PushActionOut)
def unsubscribe_push(payload: PushUnsubscribeIn, request: Request) -> PushActionOut:
    removed = delete_subscription(request.app.state.database_path, payload.endpoint)
    return PushActionOut(status="unsubscribed" if removed else "not_found")


@router.post("/test", response_model=PushActionOut)
def send_test_push(request: Request) -> PushActionOut:
    cfg: AppConfig = request.app.state.config
    if not (cfg.push.vapid_public_key and cfg.push.vapid_private_key):
        return PushActionOut(
            status="disabled",
            sent=0,
            detail="VAPID keys not configured in config.yaml (run `python -m app.modules.push --generate-vapid`).",
        )
    sent = send_push_to_all(
        request.app.state.database_path,
        cfg.push,
        {
            "title": "Smruthi PWA Push Ready",
            "body": "Notifications are working on this device.",
            "url": "/?tab=settings",
        },
    )
    return PushActionOut(status="ok", sent=sent)


@router.post("/snooze", response_model=PushActionOut)
def snooze_reminder(payload: PushSnoozeIn, request: Request) -> PushActionOut:
    next_date, next_time = snooze_task_reminder(
        request.app.state.database_path,
        task_id=payload.task_id,
        mode=payload.mode,
    )
    if next_date is None:
        raise NotFoundError(f"Task '{payload.task_id}' not found")
    return PushActionOut(status="snoozed", detail=f"Rescheduled to {next_date} {next_time}")
