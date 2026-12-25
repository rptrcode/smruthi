"""SQLite configuration and connection lifecycle for Smruthi."""

from __future__ import annotations

import sqlite3
from collections.abc import Iterator
from contextlib import closing, contextmanager
from pathlib import Path

from app.core.config import load_config

DEFAULT_DB_PATH = Path(__file__).resolve().parents[2] / "data" / "smruthi_core.db"


def database_path() -> Path:
    """Resolve the database file for this application instance."""
    return load_config().storage.db_path


@contextmanager
def connect(path: Path) -> Iterator[sqlite3.Connection]:
    """Open a connection and commit or roll back the operation before closing."""
    with closing(sqlite3.connect(path)) as connection:
        connection.row_factory = sqlite3.Row
        connection.execute("PRAGMA foreign_keys = ON")
        with connection:
            yield connection
