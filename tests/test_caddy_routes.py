"""Verify deploy/oci/Smruthi.Caddyfile covers every registered FastAPI route."""

from __future__ import annotations

import re
from fnmatch import fnmatchcase
from pathlib import Path

import pytest

from app.main import app

CADDYFILE_PATH = Path(__file__).resolve().parents[1] / "deploy" / "oci" / "Smruthi.Caddyfile"
PATH_PARAM_PATTERN = re.compile(r"\{[^/]+\}")


def _extract_caddy_allowlist(caddyfile: Path) -> list[str]:
    text = caddyfile.read_text(encoding="utf-8")
    match = re.search(r"@smruthi\s*\{[^}]*?\bpath\s+([^\n}]+)", text, re.DOTALL)
    assert match is not None, "Could not find @smruthi path matcher in Smruthi.Caddyfile"
    return match.group(1).split()


def _iter_registered_paths(routes) -> set[str]:
    collected: set[str] = set()
    for route in routes:
        path = getattr(route, "path", None)
        methods = getattr(route, "methods", None)
        if path and methods and path.startswith("/api/"):
            collected.add(path)
    return collected


def _matches_allowlist(request_path: str, patterns: list[str]) -> bool:
    return any(fnmatchcase(request_path, pattern) for pattern in patterns)


def test_caddy_allowlist_covers_every_registered_api_route() -> None:
    patterns = _extract_caddy_allowlist(CADDYFILE_PATH)
    registered_paths = _iter_registered_paths(app.routes)
    assert registered_paths, "Expected registered FastAPI /api/* routes"

    missing = []
    for route_path in sorted(registered_paths):
        concrete = PATH_PARAM_PATTERN.sub("sample-id", route_path)
        if not _matches_allowlist(concrete, patterns):
            missing.append(route_path)

    assert not missing, f"Routes missing from deploy/oci/Smruthi.Caddyfile: {missing}"


@pytest.mark.parametrize(
    "allowed_web_path",
    [
        "/",
        "/manifest.webmanifest",
        "/sw.js",
        "/workbox-1234abcd.js",
        "/assets/index-abc123.js",
        "/assets/index-abc123.css",
        "/icons/icon-192.png",
    ],
)
def test_caddy_allowlist_permits_web_shell_and_static_assets(allowed_web_path: str) -> None:
    patterns = _extract_caddy_allowlist(CADDYFILE_PATH)
    assert _matches_allowlist(allowed_web_path, patterns)


@pytest.mark.parametrize(
    "blocked_path",
    [
        "/docs",
        "/redoc",
        "/openapi.json",
        "/admin",
        "/api/unknown",
        "/api/backups/restore",
    ],
)
def test_caddy_allowlist_blocks_docs_and_unexpected_paths(blocked_path: str) -> None:
    patterns = _extract_caddy_allowlist(CADDYFILE_PATH)
    assert not _matches_allowlist(blocked_path, patterns)
