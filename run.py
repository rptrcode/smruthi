#!/usr/bin/env python3
"""Local launcher for ಸ್ಮೃತಿ (Smruthi) FastAPI + SQLite backend."""

from __future__ import annotations

import argparse

import uvicorn

from app.core.config import load_config


def main() -> None:
    config = load_config()
    parser = argparse.ArgumentParser(description="Run ಸ್ಮೃತಿ (Smruthi) local server.")
    parser.add_argument(
        "--host",
        default=config.server.host,
        help="Host interface to bind (defaults to config.yaml / SMRUTHI_HOST / 127.0.0.1).",
    )
    parser.add_argument(
        "--port",
        type=int,
        default=config.server.port,
        help="Port to serve on (defaults to config.yaml / SMRUTHI_PORT / 9170).",
    )
    parser.add_argument(
        "--reload",
        action="store_true",
        help="Enable auto-reload for development.",
    )
    args = parser.parse_args()

    print(f"Starting ಸ್ಮೃತಿ (Smruthi) API at http://{args.host}:{args.port}")
    uvicorn.run(
        "app.main:app",
        host=args.host,
        port=args.port,
        reload=args.reload,
    )


if __name__ == "__main__":
    main()
