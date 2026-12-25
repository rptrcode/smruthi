"""Single-owner sign-in and server-revocable sessions (mirroring nidhi-wealth)."""

from __future__ import annotations

import hashlib
import secrets
import time

from app.core.exceptions import AuthenticationError, SignInThrottledError
from app.modules.auth.models import Owner
from app.modules.auth.repository import AuthRepository

DEFAULT_SESSION_SECONDS = 8 * 60 * 60


def password_verifier(password: str, salt: bytes) -> bytes:
    """Derive a verifier using stdlib scrypt."""
    return hashlib.scrypt(
        password.encode(), salt=salt, n=2**17, r=8, p=1, maxmem=256 * 1024**2
    )


def token_digest(token: str) -> bytes:
    """Store only a SHA-256 digest of the random bearer token."""
    return hashlib.sha256(token.encode()).digest()


class AuthService:
    """Provision the owner and enforce login and session rules."""

    def __init__(
        self,
        repository: AuthRepository,
        *,
        enabled: bool = False,
        session_seconds: int = DEFAULT_SESSION_SECONDS,
    ) -> None:
        self.repository = repository
        self._enabled = enabled
        self.session_seconds = session_seconds

    def is_provisioned(self) -> bool:
        return self.repository.owner() is not None

    def is_enforced(self) -> bool:
        """Enforce auth whenever explicitly enabled OR once an owner has been provisioned."""
        return self._enabled or self.is_provisioned()

    def provision(self, password: str) -> None:
        """Set the owner's password and invalidate outstanding sessions."""
        if not 15 <= len(password) <= 128:
            raise AuthenticationError("Use a password of 15–128 characters")
        salt = secrets.token_bytes(16)
        self.repository.replace_owner(Owner(salt, password_verifier(password, salt)))

    def sign_in(self, password: str) -> str:
        """Verify the owner and return a new expiring bearer token."""
        now = int(time.time())
        if not self.repository.reserve_attempt(now):
            raise SignInThrottledError("Too many sign-in attempts. Try again in a minute.")
        owner = self.repository.owner()
        if owner is None or len(password) > 128 or not secrets.compare_digest(
            password_verifier(password, owner.salt), owner.verifier
        ):
            raise AuthenticationError("Invalid credentials")
        token = secrets.token_urlsafe(32)
        if not self.repository.issue(owner, token_digest(token), now + self.session_seconds, now):
            raise AuthenticationError("Invalid credentials")
        return token

    def authorize(self, token: str) -> None:
        """Require a current session."""
        if len(token) != 43 or not self.repository.active(token_digest(token), int(time.time())):
            raise AuthenticationError("Valid owner session required")

    def is_token_valid(self, token: str | None) -> bool:
        if not token or len(token) != 43:
            return False
        return self.repository.active(token_digest(token), int(time.time()))

    def sign_out(self, token: str) -> None:
        """Revoke the current bearer session."""
        self.repository.revoke(token_digest(token))
