"""Permission schemas (read-only list for UI)."""
from pydantic import BaseModel


class PermissionResponse(BaseModel):
    id: str
    code: str
    description: str | None

    class Config:
        from_attributes = True
