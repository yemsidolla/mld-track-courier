"""Record model: tracking record per image, aligned with frontend shape."""
import uuid
from datetime import datetime

from sqlalchemy import String, DateTime, ForeignKey, Text
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column
from sqlalchemy.sql import func

from app.database import Base


class Record(Base):
    __tablename__ = "records"

    id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    batch_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), ForeignKey("batches.id"), nullable=False
    )
    batch_number: Mapped[int] = mapped_column(nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    last_modified_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )
    source: Mapped[str | None] = mapped_column(String(64), nullable=True)
    file: Mapped[str] = mapped_column(String(512), nullable=False)
    courier: Mapped[str] = mapped_column(String(255), nullable=False, default="—")
    tracking: Mapped[str] = mapped_column(String(128), nullable=False, default="—")
    arrived: Mapped[str] = mapped_column(String(128), nullable=False, default="—")
    arrival_date: Mapped[str] = mapped_column(String(64), nullable=False, default="—")
    receiver: Mapped[str] = mapped_column(Text, nullable=False, default="—")
    notes: Mapped[str] = mapped_column(Text, nullable=False, default="—")
