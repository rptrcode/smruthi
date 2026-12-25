"""Owner session HTTP endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Response

from app.modules.auth.dependencies import AuthDep, BearerDep, OptionalBearerDep, require_owner
from app.modules.auth.schemas import AuthStatusResponse, SessionResponse, SignIn

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.get("/status", response_model=AuthStatusResponse)
def auth_status(auth: AuthDep, token: OptionalBearerDep) -> AuthStatusResponse:
    """Report whether owner auth is active and whether the current token is valid."""
    enforced = auth.is_enforced()
    return AuthStatusResponse(
        auth_enforced=enforced,
        owner_provisioned=auth.is_provisioned(),
        authenticated=(not enforced) or auth.is_token_valid(token),
    )


@router.post("/sign-in", response_model=SessionResponse)
def sign_in(payload: SignIn, auth: AuthDep, response: Response) -> SessionResponse:
    """Start an owner session."""
    response.headers["Cache-Control"] = "no-store"
    return SessionResponse(
        access_token=auth.sign_in(payload.password.get_secret_value()),
        expires_in=auth.session_seconds,
    )


@router.post("/sign-out", status_code=204, dependencies=[Depends(require_owner)])
def sign_out(auth: AuthDep, token: BearerDep) -> None:
    """End the current owner session."""
    auth.sign_out(token)
