"""Pydantic schemas for Web Push subscriptions and reminder snooze actions."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field


class PushKeysIn(BaseModel):
    p256dh: str = Field(..., min_length=1, max_length=512)
    auth: str = Field(..., min_length=1, max_length=512)


class PushSubscribeIn(BaseModel):
    endpoint: str = Field(..., min_length=8, max_length=2048)
    keys: PushKeysIn
    user_agent: str = Field(default="", max_length=512)


class PushUnsubscribeIn(BaseModel):
    endpoint: str = Field(..., min_length=8, max_length=2048)


class PushConfigOut(BaseModel):
    enabled: bool
    vapid_public_key: str | None = None
    subscription_count: int


class PushActionOut(BaseModel):
    status: str
    sent: int = 0
    detail: str = ""


class PushSnoozeIn(BaseModel):
    task_id: str = Field(..., min_length=1, max_length=64)
    mode: Literal["1h", "tomorrow"] = "1h"
