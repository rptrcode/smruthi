"""Unified Records (Personal Memory Vault) feature module."""

from app.modules.records.dependencies import get_records_service
from app.modules.records.repository import initialize_schema
from app.modules.records.router import router
from app.modules.records.service import RecordsService

__all__ = ["initialize_schema", "router", "RecordsService", "get_records_service"]
