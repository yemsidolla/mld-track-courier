from typing import Optional

from pydantic import BaseModel


class RecordResponse(BaseModel):
    id: str
    batchNumber: int
    createdAt: str
    lastModifiedAt: str
    source: Optional[str] = None
    file: str
    courier: str
    tracking: str
    arrived: str
    arrivalDate: str
    receiver: str
    notes: str

    class Config:
        from_attributes = True


class RecordUpdate(BaseModel):
    source: Optional[str] = None
    file: Optional[str] = None
    courier: Optional[str] = None
    tracking: Optional[str] = None
    arrived: Optional[str] = None
    arrivalDate: Optional[str] = None
    receiver: Optional[str] = None
    notes: Optional[str] = None


class RecordListResponse(BaseModel):
    records: list[RecordResponse]
