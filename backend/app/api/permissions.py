"""Permissions API: read-only list for admin UI."""
from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models.permission import Permission
from app.models.user import User
from app.schemas.permission import PermissionResponse
from app.dependencies import require_permission

router = APIRouter(prefix="/permissions", tags=["permissions"])


def permission_to_response(p: Permission) -> PermissionResponse:
    return PermissionResponse(
        id=str(p.id),
        code=p.code,
        description=p.description,
    )


@router.get("", response_model=list[PermissionResponse])
async def list_permissions(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_permission("users:read")),
):
    """List all permissions (for role edit UI). Read-only; permissions are seeded."""
    result = await db.execute(select(Permission).order_by(Permission.code))
    permissions = result.scalars().all()
    return [permission_to_response(p) for p in permissions]
