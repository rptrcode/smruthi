"""Owner-authenticated backend lifecycle endpoints."""

from fastapi import APIRouter, Depends, Response, status

from app.modules.auth.dependencies import AuthDep, BearerDep
from app.modules.system.dependencies import get_lifecycle_service
from app.modules.system.schemas import BackendStatusOut
from app.modules.system.service import BackendLifecycleService

router = APIRouter(prefix="/api/system", tags=["system"])


@router.get("/backend-status", response_model=BackendStatusOut)
def backend_status(
    response: Response,
    service: BackendLifecycleService = Depends(get_lifecycle_service),
) -> BackendStatusOut:
    """Report whether backend source changes need a service restart."""
    response.headers["Cache-Control"] = "no-store"
    return BackendStatusOut(**service.status().__dict__)


@router.post("/restart", status_code=status.HTTP_202_ACCEPTED)
def restart_backend(
    auth: AuthDep,
    token: BearerDep,
    response: Response,
    service: BackendLifecycleService = Depends(get_lifecycle_service),
) -> dict[str, str]:
    """Schedule the managed user service to restart after this response."""
    auth.authorize(token)
    service.schedule_restart()
    response.headers["Cache-Control"] = "no-store"
    return {"status": "restart_scheduled"}
