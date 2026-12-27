"""Shared domain exceptions that services raise independently of HTTP."""


class NotFoundError(Exception):
    """A requested record does not exist."""


class ExternalServiceError(Exception):
    """An external service is temporarily unavailable."""


class ConflictError(Exception):
    """The operation conflicts with existing record state."""


class AuthenticationError(Exception):
    """The request lacks valid owner credentials or an active session."""


class SignInThrottledError(Exception):
    """Too many failed or recent sign-in attempts."""
