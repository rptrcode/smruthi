"""CLI for provisioning the Smruthi single-owner password."""

from __future__ import annotations

import getpass
import sys

from app.core.config import load_config
from app.core.exceptions import AuthenticationError
from app.modules.auth.dependencies import configure_auth


def main() -> int:
    if len(sys.argv) < 2 or sys.argv[1] != "provision":
        print("Usage: python -m app.modules.auth provision", file=sys.stderr)
        return 2

    config = load_config()
    auth = configure_auth(
        config.storage.db_path,
        enabled=config.auth.enabled,
        session_seconds=config.auth.session_hours * 3600,
    )
    password = getpass.getpass("New Smruthi owner password (15–128 chars): ")
    confirm = getpass.getpass("Confirm password: ")
    if password != confirm:
        print("Passwords do not match.", file=sys.stderr)
        return 1
    try:
        auth.provision(password)
    except AuthenticationError as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 1
    print(f"Owner provisioned for {config.storage.db_path} (.auth.db updated).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
