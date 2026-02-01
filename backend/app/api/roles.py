"""Roles CRUD (users:write for create/update/delete; users:read for list/get)."""
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select, func, delete
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload

from app.database import get_db
from app.models.role import Role, RolePermission
from app.models.permission import Permission
from app.models.user import User
from app.schemas.role import (
    RoleListResponse,
    RoleDetailResponse,
    RoleCreate,
    RoleUpdate,
    RolePermissionRef,
)
from app.dependencies import require_permission

router = APIRouter(prefix="/roles", tags=["roles"])


@router.get("", response_model=list[RoleListResponse])
async def list_roles(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_permission("users:read")),
):
    """List roles with permission count and user count."""
    result = await db.execute(
        select(Role).order_by(Role.name).options(joinedload(Role.permissions).joinedload(RolePermission.permission))
    )
    roles = result.scalars().unique().all()
    out = []
    for r in roles:
        perm_count = len(r.permissions) if r.permissions else 0
        user_count_result = await db.execute(select(func.count()).select_from(User).where(User.role_id == r.id))
        user_count = user_count_result.scalar() or 0
        out.append(
            RoleListResponse(
                id=str(r.id),
                name=r.name,
                description=r.description,
                permission_count=perm_count,
                user_count=user_count,
            )
        )
    return out


@router.get("/{role_id}", response_model=RoleDetailResponse)
async def get_role(
    role_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_permission("users:read")),
):
    result = await db.execute(
        select(Role)
        .where(Role.id == role_id)
        .options(joinedload(Role.permissions).joinedload(RolePermission.permission))
    )
    role = result.unique().scalar_one_or_none()
    if not role:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Role not found")
    permissions = [
        RolePermissionRef(id=str(rp.permission.id), code=rp.permission.code)
        for rp in (role.permissions or [])
    ]
    return RoleDetailResponse(
        id=str(role.id),
        name=role.name,
        description=role.description,
        permissions=permissions,
    )


@router.post("", response_model=RoleDetailResponse, status_code=status.HTTP_201_CREATED)
async def create_role(
    body: RoleCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_permission("users:write")),
):
    # Check name unique
    existing = await db.execute(select(Role).where(Role.name == body.name))
    if existing.scalar_one_or_none():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Role name already exists",
        )
    # Validate all permission ids exist
    perm_result = await db.execute(select(Permission).where(Permission.id.in_(body.permission_ids)))
    perms = {p.id: p for p in perm_result.scalars().all()}
    if len(perms) != len(body.permission_ids):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="One or more permission ids are invalid",
        )
    role = Role(name=body.name, description=body.description)
    db.add(role)
    await db.flush()
    for pid in body.permission_ids:
        rp = RolePermission(role_id=role.id, permission_id=pid)
        db.add(rp)
    await db.flush()
    await db.refresh(role)
    result = await db.execute(
        select(Role)
        .where(Role.id == role.id)
        .options(joinedload(Role.permissions).joinedload(RolePermission.permission))
    )
    role = result.unique().scalar_one()
    permissions = [
        RolePermissionRef(id=str(rp.permission.id), code=rp.permission.code)
        for rp in role.permissions
    ]
    return RoleDetailResponse(
        id=str(role.id),
        name=role.name,
        description=role.description,
        permissions=permissions,
    )


@router.patch("/{role_id}", response_model=RoleDetailResponse)
async def update_role(
    role_id: UUID,
    body: RoleUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_permission("users:write")),
):
    result = await db.execute(
        select(Role)
        .where(Role.id == role_id)
        .options(joinedload(Role.permissions).joinedload(RolePermission.permission))
    )
    role = result.unique().scalar_one_or_none()
    if not role:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Role not found")
    if body.name is not None:
        existing = await db.execute(select(Role).where(Role.name == body.name, Role.id != role_id))
        if existing.scalar_one_or_none():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Role name already exists",
            )
        role.name = body.name
    if body.description is not None:
        role.description = body.description
    if body.permission_ids is not None:
        perm_result = await db.execute(select(Permission).where(Permission.id.in_(body.permission_ids)))
        perms = {p.id for p in perm_result.scalars().all()}
        if len(perms) != len(body.permission_ids):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="One or more permission ids are invalid",
            )
        await db.execute(delete(RolePermission).where(RolePermission.role_id == role_id))
        for pid in body.permission_ids:
            rp = RolePermission(role_id=role.id, permission_id=pid)
            db.add(rp)
    await db.flush()
    await db.refresh(role)
    result = await db.execute(
        select(Role)
        .where(Role.id == role.id)
        .options(joinedload(Role.permissions).joinedload(RolePermission.permission))
    )
    role = result.unique().scalar_one()
    permissions = [
        RolePermissionRef(id=str(rp.permission.id), code=rp.permission.code)
        for rp in role.permissions
    ]
    return RoleDetailResponse(
        id=str(role.id),
        name=role.name,
        description=role.description,
        permissions=permissions,
    )


@router.delete("/{role_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_role(
    role_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_permission("users:write")),
):
    result = await db.execute(select(Role).where(Role.id == role_id))
    role = result.scalar_one_or_none()
    if not role:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Role not found")
    user_count_result = await db.execute(select(func.count()).select_from(User).where(User.role_id == role_id))
    if (user_count_result.scalar() or 0) > 0:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cannot delete role: it is assigned to one or more users",
        )
    await db.delete(role)
    await db.flush()
