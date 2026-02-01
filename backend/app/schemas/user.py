from typing import Optional
from uuid import UUID

from pydantic import BaseModel


class UserCreate(BaseModel):
    username: str
    password: str
    role_id: Optional[UUID] = None  # default to User role if not set; validate in API


class UserUpdate(BaseModel):
    password: Optional[str] = None
    role_id: Optional[UUID] = None


class UserListResponse(BaseModel):
    id: str
    username: str
    role_id: str
    role: str  # role name for display
    created_at: str

    class Config:
        from_attributes = True
