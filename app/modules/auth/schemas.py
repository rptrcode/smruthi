"""Pydantic HTTP request and response schemas for owner auth."""

from __future__ import annotations

from pydantic import BaseModel, Field, SecretStr


class SignIn(BaseModel):
    password: SecretStr = Field(..., min_length=1, max_length=128)


class SessionResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int


class AuthStatusResponse(BaseModel):
    auth_enforced: bool
    owner_provisioned: bool
    authenticated: bool
