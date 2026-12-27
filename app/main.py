"""Compose the Smruthi Journal FastAPI application."""

from __future__ import annotations

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Literal

from fastapi import Depends, FastAPI, Request, status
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
from app.modules import auth, backups, books, habits, journal, media, records, search, settings, tasks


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
    settings.initialize_schema(path)
    media.initialize_schema(path)
    application.state.config = config
    application.state.database_path = path
    application.state.auth = auth.configure_auth(
        path,
        enabled=config.auth.enabled,
        session_seconds=config.auth.session_hours * 3600,
    )
    yield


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
app.include_router(journal.router, dependencies=owner_guard)
app.include_router(tasks.router, dependencies=owner_guard)
app.include_router(habits.router, dependencies=owner_guard)
app.include_router(records.router, dependencies=owner_guard)
app.include_router(books.router, dependencies=owner_guard)
app.include_router(search.router, dependencies=owner_guard)
app.include_router(settings.router, dependencies=owner_guard)
app.include_router(media.router, dependencies=owner_guard)
app.include_router(backups.router, dependencies=owner_guard)

STATIC_DIR = Path(__file__).resolve().parents[1] / "static"
if STATIC_DIR.exists():
    app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")


@app.get("/", include_in_schema=False)
def serve_web_client() -> FileResponse:
    """Serve the desktop web client shell."""
    return FileResponse(STATIC_DIR / "index.html")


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
