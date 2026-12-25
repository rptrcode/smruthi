"""Authentication dependencies and sibling `.auth.db` configuration."""

from __future__ import annotations

from pathlib import Path
from typing import Annotated

from fastapi import Depends, Request

from app.core.exceptions import AuthenticationError
from app.modules.auth.repository import SQLiteAuthRepository
from app.modules.auth.service import DEFAULT_SESSION_SECONDS, AuthService


def configure_auth(
    core_db_path: Path,
    *,
    enabled: bool = False,
    session_seconds: int = DEFAULT_SESSION_SECONDS,
) -> AuthService:
    """Open the sibling authentication database for this instance."""
    auth_db = core_db_path.with_suffix(core_db_path.suffix + ".auth.db")
    repository = SQLiteAuthRepository(auth_db)
    repository.initialize()
    return AuthService(repository, enabled=enabled, session_seconds=session_seconds)


def get_auth(request: Request) -> AuthService:
    """Return the app's configured auth service."""
    return request.app.state.auth


def optional_bearer_token(request: Request) -> str | None:
    """Read a bearer token from the Authorization header if present."""
    scheme, _, token = request.headers.get("authorization", "").partition(" ")
    if scheme.lower() != "bearer" or not token:
        return None
    return token


def bearer_token(request: Request) -> str:
    """Read a required bearer token exclusively from the Authorization header."""
    token = optional_bearer_token(request)
    if not token:
        raise AuthenticationError("Valid owner session required")
    return token


AuthDep = Annotated[AuthService, Depends(get_auth)]
BearerDep = Annotated[str, Depends(bearer_token)]
OptionalBearerDep = Annotated[str | None, Depends(optional_bearer_token)]


def require_owner(auth: AuthDep, token: OptionalBearerDep) -> None:
    """Protect routes when owner auth is enabled or an owner has been provisioned."""
    if not auth.is_enforced():
        return
    if not token:
        raise AuthenticationError("Valid owner session required")
    auth.authorize(token)
