"""Compose the Smruthi Journal FastAPI application."""

from __future__ import annotations

import asyncio
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager, suppress
from pathlib import Path
import re
from typing import Literal

from fastapi import Depends, FastAPI, HTTPException, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from app.core.config import load_config
from app.core.exceptions import (
    AuthenticationError,
    ConflictError,
    ExternalServiceError,
    NotFoundError,
    SignInThrottledError,
)
from app.modules import auth, backups, books, habits, journal, media, overview, push, records, search, settings, system, tasks
from app.modules.push.service import dispatch_due_reminders


async def _push_reminder_loop(db_path: Path, user_settings_path: Path, config) -> None:
    while True:
        try:
            dispatch_due_reminders(db_path, user_settings_path, config.push)
        except Exception:
            pass
        await asyncio.sleep(60)


@asynccontextmanager
async def lifespan(application: FastAPI) -> AsyncIterator[None]:
    """Initialize feature storage and owner auth before accepting requests."""
    config = load_config()
    path = config.storage.db_path
    path.parent.mkdir(parents=True, exist_ok=True)
    config.storage.media_dir.mkdir(parents=True, exist_ok=True)
    journal.initialize_schema(path, seed_if_empty=config.dev.seed_starter_data)
    tasks.initialize_schema(path)
    habits.initialize_schema(path)
    records.initialize_schema(path)
    books.initialize_schema(path)
    media.initialize_schema(path)
    push.initialize_schema(path)
    application.state.config = config
    application.state.database_path = path
    application.state.user_settings_path = path.parent / "user-settings.yaml"
    application.state.backend_lifecycle = system.BackendLifecycleService(ROOT_DIR)
    application.state.auth = auth.configure_auth(
        path,
        enabled=config.auth.enabled,
        session_seconds=config.auth.session_hours * 3600,
    )
    reminder_task = None
    if config.push.vapid_public_key and config.push.vapid_private_key:
        reminder_task = asyncio.create_task(
            _push_reminder_loop(path, application.state.user_settings_path, config)
        )
    try:
        yield
    finally:
        if reminder_task is not None:
            reminder_task.cancel()
            with suppress(asyncio.CancelledError):
                await reminder_task


_startup_config = load_config()

app = FastAPI(
    title="Smruthi Journal API",
    version="0.1.0",
    lifespan=lifespan,
)


@app.exception_handler(ExternalServiceError)
async def handle_external_service_error(_request: Request, error: ExternalServiceError) -> JSONResponse:
    """Report a retryable external dependency failure."""
    return JSONResponse(status_code=503, content={"detail": str(error)})

app.add_middleware(
    CORSMiddleware,
    allow_origins=list(_startup_config.server.cors_origins),
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "DELETE"],
    allow_headers=["Content-Type", "Authorization"],
)

owner_guard = [Depends(auth.require_owner)]

app.include_router(auth.router)
app.include_router(overview.router, dependencies=owner_guard)
app.include_router(journal.router, dependencies=owner_guard)
app.include_router(tasks.router, dependencies=owner_guard)
app.include_router(habits.router, dependencies=owner_guard)
app.include_router(records.router, dependencies=owner_guard)
app.include_router(books.router, dependencies=owner_guard)
app.include_router(search.router, dependencies=owner_guard)
app.include_router(settings.router, dependencies=owner_guard)
app.include_router(media.router, dependencies=owner_guard)
app.include_router(push.router, dependencies=owner_guard)
app.include_router(backups.router, dependencies=owner_guard)
app.include_router(system.router)

ROOT_DIR = Path(__file__).resolve().parents[1]
FRONTEND_DIST_DIR = ROOT_DIR / "frontend" / "dist"
_WORKBOX_FILENAME_RE = re.compile(r"^workbox-[A-Za-z0-9._-]+\.js$")

if (FRONTEND_DIST_DIR / "assets").exists():
    app.mount("/assets", StaticFiles(directory=str(FRONTEND_DIST_DIR / "assets")), name="pwa-assets")
if (FRONTEND_DIST_DIR / "icons").exists():
    app.mount("/icons", StaticFiles(directory=str(FRONTEND_DIST_DIR / "icons")), name="pwa-icons")


@app.get("/", include_in_schema=False)
def serve_web_client() -> FileResponse:
    """Serve the built React + Vite PWA shell."""
    pwa_index = FRONTEND_DIST_DIR / "index.html"
    if not pwa_index.exists():
        raise HTTPException(status_code=503, detail="PWA frontend not built; run `cd frontend && npm run build`")
    return FileResponse(pwa_index, headers={"Cache-Control": "no-cache"})


@app.get("/manifest.webmanifest", include_in_schema=False)
def serve_pwa_manifest() -> FileResponse:
    """Serve the generated PWA web app manifest."""
    manifest = FRONTEND_DIST_DIR / "manifest.webmanifest"
    if not manifest.exists():
        raise HTTPException(status_code=404, detail="PWA manifest not built")
    return FileResponse(
        manifest,
        media_type="application/manifest+json",
        headers={"Cache-Control": "no-cache"},
    )


@app.get("/sw.js", include_in_schema=False)
def serve_service_worker() -> FileResponse:
    """Serve the root-scoped Workbox service worker."""
    sw_file = FRONTEND_DIST_DIR / "sw.js"
    if not sw_file.exists():
        raise HTTPException(status_code=404, detail="Service worker not built")
    return FileResponse(
        sw_file,
        media_type="application/javascript",
        headers={"Cache-Control": "no-cache"},
    )


@app.get("/workbox-{workbox_hash}.js", include_in_schema=False)
def serve_workbox_runtime(workbox_hash: str) -> FileResponse:
    """Serve hashed Workbox runtime bundles generated alongside sw.js."""
    filename = f"workbox-{workbox_hash}.js"
    if not _WORKBOX_FILENAME_RE.match(filename):
        raise HTTPException(status_code=404, detail="Not found")
    target = FRONTEND_DIST_DIR / filename
    if not target.exists():
        raise HTTPException(status_code=404, detail="Not found")
    return FileResponse(target, media_type="application/javascript")


class HealthResponse(BaseModel):
    """Report whether the API process is responding."""

    status: Literal["ok"] = "ok"
    app: str = "smruthi-journal"


@app.get("/api/health", tags=["system"])
def health() -> HealthResponse:
    """Return the API's liveness status."""
    return HealthResponse()


@app.exception_handler(AuthenticationError)
async def handle_auth_error(_request: Request, error: AuthenticationError) -> JSONResponse:
    return JSONResponse(
        status_code=status.HTTP_401_UNAUTHORIZED,
        content={"detail": str(error)},
        headers={"WWW-Authenticate": "Bearer"},
    )


@app.exception_handler(SignInThrottledError)
async def handle_throttled(_request: Request, error: SignInThrottledError) -> JSONResponse:
    return JSONResponse(
        status_code=status.HTTP_429_TOO_MANY_REQUESTS,
        content={"detail": str(error)},
    )


@app.exception_handler(NotFoundError)
async def handle_not_found(_request: Request, error: NotFoundError) -> JSONResponse:
    return JSONResponse(
        status_code=status.HTTP_404_NOT_FOUND,
        content={"detail": str(error)},
    )


@app.exception_handler(ConflictError)
async def handle_conflict(_request: Request, error: ConflictError) -> JSONResponse:
    return JSONResponse(
        status_code=status.HTTP_409_CONFLICT,
        content={"detail": str(error)},
    )


@app.exception_handler(RequestValidationError)
async def handle_validation(_request: Request, error: RequestValidationError) -> JSONResponse:
    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        content={
            "detail": [
                {"loc": issue["loc"], "type": issue["type"], "msg": issue["msg"]}
                for issue in error.errors()
            ]
        },
    )
