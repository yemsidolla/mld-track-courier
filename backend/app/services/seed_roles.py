"""Seed roles and permissions if empty (for app startup when migrations not run)."""
from __future__ import annotations

import uuid

from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.permission import Permission
from app.models.role import Role, RolePermission
from app.permissions import PERMISSION_CODES, ADMIN_ROLE_ID, USER_ROLE_ID


async def seed_roles_and_permissions_if_empty(db: AsyncSession) -> bool:
    """If no roles exist, seed permissions and default roles. Returns True if seeding was done."""
    result = await db.execute(select(func.count()).select_from(Role))
    count = result.scalar() or 0
    if count > 0:
        return False

    permission_ids = []
    for code, description in PERMISSION_CODES:
        perm = Permission(id=uuid.uuid4(), code=code, description=description)
        db.add(perm)
        permission_ids.append((perm.id, code))

    await db.flush()

    admin = Role(id=uuid.UUID(ADMIN_ROLE_ID), name="Admin", description="Full access")
    user_role = Role(id=uuid.UUID(USER_ROLE_ID), name="User", description="Records, batches, files")
    db.add(admin)
    db.add(user_role)
    await db.flush()

    for pid, code in permission_ids:
        db.add(RolePermission(role_id=admin.id, permission_id=pid))
    for pid, code in permission_ids:
        if code.startswith("records:") or code == "batches:process" or code == "files:read":
            db.add(RolePermission(role_id=user_role.id, permission_id=pid))

    await db.commit()
    return True
