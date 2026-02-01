"""Records: list, get, update, delete."""
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models.record import Record
from app.schemas.record import RecordResponse, RecordUpdate
from app.dependencies import require_permission
from app.models.user import User

router = APIRouter(prefix="/records", tags=["records"])


def record_to_response(r: Record) -> RecordResponse:
    return RecordResponse(
        id=str(r.id),
        batchNumber=r.batch_number,
        createdAt=r.created_at.isoformat() if r.created_at else "",
        lastModifiedAt=r.last_modified_at.isoformat() if r.last_modified_at else "",
        source=r.source,
        file=r.file,
        courier=r.courier,
        tracking=r.tracking,
        arrived=r.arrived,
        arrivalDate=r.arrival_date if r.arrival_date else "—",
        receiver=r.receiver,
        notes=r.notes,
    )


@router.get("", response_model=list[RecordResponse])
async def list_records(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_permission("records:read")),
):
    result = await db.execute(
        select(Record).order_by(Record.created_at.desc())
    )
    records = result.scalars().all()
    return [record_to_response(r) for r in records]


@router.get("/{record_id}", response_model=RecordResponse)
async def get_record(
    record_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_permission("records:read")),
):
    result = await db.execute(select(Record).where(Record.id == record_id))
    record = result.scalar_one_or_none()
    if not record:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Record not found")
    return record_to_response(record)


@router.patch("/{record_id}", response_model=RecordResponse)
async def update_record(
    record_id: UUID,
    body: RecordUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_permission("records:write")),
):
    result = await db.execute(select(Record).where(Record.id == record_id))
    record = result.scalar_one_or_none()
    if not record:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Record not found")
    if body.source is not None:
        record.source = body.source
    if body.file is not None:
        record.file = body.file
    if body.courier is not None:
        record.courier = body.courier
    if body.tracking is not None:
        record.tracking = body.tracking
    if body.arrived is not None:
        record.arrived = body.arrived
    if body.arrivalDate is not None:
        record.arrival_date = body.arrivalDate
    if body.receiver is not None:
        record.receiver = body.receiver
    if body.notes is not None:
        record.notes = body.notes
    from datetime import datetime, timezone
    record.last_modified_at = datetime.now(timezone.utc)
    await db.flush()
    await db.refresh(record)
    return record_to_response(record)


@router.delete("/{record_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_record(
    record_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_permission("records:delete")),
):
    result = await db.execute(select(Record).where(Record.id == record_id))
    record = result.scalar_one_or_none()
    if not record:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Record not found")
    await db.delete(record)
    await db.flush()
