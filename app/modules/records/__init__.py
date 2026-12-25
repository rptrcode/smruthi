"""Unified Records (Personal Memory Vault) feature module."""

from app.modules.records.repository import initialize_schema
from app.modules.records.router import router

__all__ = ["initialize_schema", "router"]
