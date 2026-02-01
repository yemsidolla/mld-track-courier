"""Role schemas: list, get, create, update."""
from typing import List
from uuid import UUID

from pydantic import BaseModel


class RolePermissionRef(BaseModel):
    id: str
    code: str


class RoleListResponse(BaseModel):
    id: str
    name: str
    description: str | None
    permission_count: int
    user_count: int

    class Config:
        from_attributes = True


class RoleDetailResponse(BaseModel):
    id: str
    name: str
    description: str | None
    permissions: List[RolePermissionRef]

    class Config:
        from_attributes = True


class RoleCreate(BaseModel):
    name: str
    description: str | None = None
    permission_ids: List[UUID]


class RoleUpdate(BaseModel):
    name: str | None = None
    description: str | None = None
    permission_ids: List[UUID] | None = None
