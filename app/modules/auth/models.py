"""Domain models for single-owner authentication."""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class Owner:
    salt: bytes
    verifier: bytes
