"""Serve processed images by path (batch_id/filename)."""
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse

from app.config import get_settings
from app.dependencies import require_permission
from app.models.user import User

router = APIRouter(prefix="/files", tags=["files"])


@router.get("/processed/{path:path}")
async def get_processed_file(
    path: str,
    current_user: User = Depends(require_permission("files:read")),
):
    """Serve processed image; path is relative e.g. batch_id/filename."""
    if ".." in path or path.startswith("/"):
        raise HTTPException(status_code=400, detail="Invalid path")
    settings = get_settings()
    full = settings.processed_path() / path
    if not full.is_file():
        raise HTTPException(status_code=404, detail="File not found")
    return FileResponse(full, media_type="image/jpeg")
