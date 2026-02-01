"""FastAPI dependencies: get_current_user, require_user, require_admin, require_permission."""
from uuid import UUID

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload

from app.database import get_db
from app.models.user import User
from app.models.role import Role, RolePermission
from app.services.auth import decode_access_token

security = HTTPBearer(auto_error=False)


async def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
    db: AsyncSession = Depends(get_db),
) -> User | None:
    if not credentials or not credentials.credentials:
        return None
    user_id = decode_access_token(credentials.credentials)
    if not user_id:
        return None
    try:
        uid = UUID(user_id)
    except ValueError:
        return None
    result = await db.execute(
        select(User)
        .where(User.id == uid)
        .options(
            joinedload(User.role).joinedload(Role.permissions).joinedload(RolePermission.permission)
        )
    )
    user = result.unique().scalar_one_or_none()
    return user


async def require_user(
    current_user: User | None = Depends(get_current_user),
) -> User:
    if current_user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Not authenticated",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return current_user


def _user_permission_codes(user: User) -> set[str]:
    """Return set of permission codes for the user's role."""
    if not user.role or not user.role.permissions:
        return set()
    return {rp.permission.code for rp in user.role.permissions}


class RequirePermission:
    """Dependency class: require authenticated user with the given permission."""

    def __init__(self, permission_code: str) -> None:
        self.permission_code = permission_code

    async def __call__(self, current_user: User = Depends(require_user)) -> User:
        codes = _user_permission_codes(current_user)
        if self.permission_code not in codes:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Permission required: {self.permission_code}",
            )
        return current_user


def require_permission(permission_code: str) -> RequirePermission:
    """Return a dependency that requires the given permission."""
    return RequirePermission(permission_code)


async def require_admin(
    current_user: User = Depends(require_user),
) -> User:
    """Require users:write (or legacy admin check). Kept for compatibility during transition."""
    codes = _user_permission_codes(current_user)
    if "users:write" not in codes and "users:read" not in codes:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin required",
        )
    return current_user
