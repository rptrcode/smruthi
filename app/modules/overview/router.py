"""Thin HTTP router for the Today Command Center overview."""

from __future__ import annotations

from datetime import date
from typing import Annotated

from fastapi import APIRouter, Depends, Query

from app.modules.overview.dependencies import get_overview_service
from app.modules.overview.schemas import TodayOverviewOut
from app.modules.overview.service import OverviewService

router = APIRouter(prefix="/api/overview", tags=["overview"])


@router.get("/today", response_model=TodayOverviewOut)
def get_today_overview(
    service: Annotated[OverviewService, Depends(get_overview_service)],
    anchor_date: Annotated[date | None, Query(alias="date")] = None,
) -> TodayOverviewOut:
    """Return the aggregated Today dashboard summary for the requested local date."""
    return service.get_today_overview(anchor_date=anchor_date)
