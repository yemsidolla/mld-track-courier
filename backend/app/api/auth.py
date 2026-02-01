"""Auth: login, me."""
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload

from app.database import get_db
from app.models.user import User
from app.models.role import Role, RolePermission
from app.schemas.auth import LoginRequest, TokenResponse, UserResponse
from app.services.auth import create_access_token, verify_password
from app.dependencies import get_current_user

router = APIRouter(prefix="/auth", tags=["auth"])


def user_to_response(user: User) -> UserResponse:
    """Build UserResponse from User (must have role and role.permissions loaded)."""
    role_name = user.role.name if user.role else "—"
    role_id = str(user.role_id) if user.role_id else ""
    permissions = []
    if user.role and user.role.permissions:
        permissions = [rp.permission.code for rp in user.role.permissions]
    return UserResponse(
        id=str(user.id),
        username=user.username,
        role=role_name,
        roleId=role_id,
        permissions=permissions,
    )


@router.post("/login", response_model=TokenResponse)
async def login(
    body: LoginRequest,
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(User)
        .where(User.username == body.username)
        .options(
            joinedload(User.role).joinedload(Role.permissions).joinedload(RolePermission.permission)
        )
    )
    user = result.unique().scalar_one_or_none()
    if not user or not verify_password(body.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid username or password",
        )
    token = create_access_token(user.id)
    return TokenResponse(
        access_token=token,
        token_type="bearer",
        user=user_to_response(user),
    )


@router.get("/me", response_model=UserResponse)
async def me(
    current_user: User | None = Depends(get_current_user),
):
    if not current_user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Not authenticated",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return user_to_response(current_user)
