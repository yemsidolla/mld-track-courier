"""Users CRUD (users:read / users:write)."""
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload

from app.database import get_db
from app.models.user import User
from app.models.role import Role
from app.schemas.user import UserCreate, UserUpdate, UserListResponse
from app.services.auth import hash_password
from app.dependencies import require_permission, require_user
from app.permissions import USER_ROLE_ID

router = APIRouter(prefix="/users", tags=["users"])


def user_to_list_response(u: User) -> UserListResponse:
    role_name = u.role.name if u.role else "—"
    return UserListResponse(
        id=str(u.id),
        username=u.username,
        role_id=str(u.role_id),
        role=role_name,
        created_at=u.created_at.isoformat() if u.created_at else "",
    )


@router.get("", response_model=list[UserListResponse])
async def list_users(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_permission("users:read")),
):
    result = await db.execute(
        select(User).order_by(User.created_at).options(joinedload(User.role))
    )
    users = result.scalars().unique().all()
    return [user_to_list_response(u) for u in users]


@router.post("", response_model=UserListResponse, status_code=status.HTTP_201_CREATED)
async def create_user(
    body: UserCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_permission("users:write")),
):
    result = await db.execute(select(User).where(User.username == body.username))
    if result.scalar_one_or_none():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Username already exists",
        )
    role_id = body.role_id if body.role_id is not None else UUID(USER_ROLE_ID)
    # Validate role exists
    role_result = await db.execute(select(Role).where(Role.id == role_id))
    if not role_result.scalar_one_or_none():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Role not found",
        )
    user = User(
        username=body.username,
        password_hash=hash_password(body.password),
        role_id=role_id,
    )
    db.add(user)
    await db.flush()
    await db.refresh(user)
    return user_to_list_response(user)


@router.get("/{user_id}", response_model=UserListResponse)
async def get_user(
    user_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_permission("users:read")),
):
    result = await db.execute(
        select(User).where(User.id == user_id).options(joinedload(User.role))
    )
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    return user_to_list_response(user)


@router.patch("/{user_id}", response_model=UserListResponse)
async def update_user(
    user_id: UUID,
    body: UserUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_permission("users:write")),
):
    if str(user_id) == str(current_user.id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot update your own user this way",
        )
    result = await db.execute(
        select(User).where(User.id == user_id).options(joinedload(User.role))
    )
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    if body.password is not None and body.password != "":
        user.password_hash = hash_password(body.password)
    if body.role_id is not None:
        role_result = await db.execute(select(Role).where(Role.id == body.role_id))
        if not role_result.scalar_one_or_none():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Role not found",
            )
        user.role_id = body.role_id
    await db.flush()
    await db.refresh(user)
    return user_to_list_response(user)


@router.delete("/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_user(
    user_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_permission("users:write")),
):
    if str(user_id) == str(current_user.id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete yourself",
        )
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    await db.delete(user)
    await db.flush()
