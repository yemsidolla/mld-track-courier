"""Batches: POST /process (upload images, run extraction, create records)."""
import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, UploadFile, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models.batch import Batch
from app.models.record import Record
from app.models.user import User
from app.schemas.record import RecordResponse
from app.dependencies import require_permission
from app.services.extraction import extract_from_bytes
from app.services.storage import save_processed_file, ensure_upload_dir
from app.api.records import record_to_response

router = APIRouter(prefix="/batches", tags=["batches"])


@router.post("/process", response_model=dict)
async def process_batch(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_permission("batches:process")),
    files: list[UploadFile] = File(...),
    source: str | None = Form(None),
):
    """Upload images, run OCR + extraction, create batch and records; return { batch_id, records }."""
    if not files:
        return {"batch_id": None, "records": []}
    work_dir = ensure_upload_dir() / f"tmp_{uuid.uuid4().hex}"
    work_dir.mkdir(parents=True, exist_ok=True)
    try:
        # Get next batch number
        from sqlalchemy import func
        result = await db.execute(select(func.max(Batch.batch_number)))
        max_bn = result.scalar() or 0
        batch_number = max_bn + 1
        batch_id = uuid.uuid4()
        batch = Batch(
            id=batch_id,
            created_by_user_id=current_user.id,
            source=source if source in ("1688", "Taobao") else None,
            batch_number=batch_number,
        )
        db.add(batch)
        await db.flush()
        batch_id_str = str(batch_id)
        processed_dir = Path(work_dir) / "processed"
        processed_dir.mkdir(parents=True, exist_ok=True)
        # List of (record, action, extraction_method) for response
        records_with_meta: list[tuple[Record, str, str]] = []
        from app.config import get_settings
        settings = get_settings()
        for f in files:
            if not f.filename or not (f.filename.lower().endswith((".jpg", ".jpeg", ".png"))):
                continue
            data = await f.read()
            try:
                parsed = extract_from_bytes(data, f.filename, work_dir)
            except ValueError as e:
                if "VISION_AI_OCR_URL" in str(e):
                    raise HTTPException(
                        status_code=503,
                        detail="OCR is not configured. Set VISION_AI_OCR_URL in .env and restart the app. From Docker use http://host.docker.internal:8000 if Vision AI runs on the host.",
                    ) from e
                raise
            extraction_method = parsed.get("extraction_method") or "ocr"
            # Save file to processed (current batch folder)
            proc_dir = settings.processed_path() / batch_id_str
            proc_dir.mkdir(parents=True, exist_ok=True)
            out_path = proc_dir / f.filename
            out_path.write_bytes(data)
            file_path_for_db = f"{batch_id_str}/{f.filename}"
            # Normalize tracking for dedupe: strip; empty or "—" => always create new
            tracking_raw = parsed.get("tracking") or "—"
            normalized_tracking = (tracking_raw.strip() if tracking_raw else "") or "—"
            if normalized_tracking in ("", "—"):
                # No real tracking: always create new record
                rec = Record(
                    batch_id=batch_id,
                    batch_number=batch_number,
                    source=source if source in ("1688", "Taobao") else None,
                    file=file_path_for_db,
                    courier=parsed["courier"],
                    tracking=parsed["tracking"],
                    arrived=parsed["arrived"],
                    arrival_date=parsed.get("arrival_date", "—"),
                    receiver=parsed["receiver"],
                    notes=parsed["notes"],
                )
                db.add(rec)
                await db.flush()
                records_with_meta.append((rec, "created", extraction_method))
            else:
                # Look up existing record by tracking (latest by last_modified_at)
                existing_result = await db.execute(
                    select(Record)
                    .where(Record.tracking == normalized_tracking)
                    .order_by(Record.last_modified_at.desc(), Record.created_at.desc())
                    .limit(1)
                )
                existing = existing_result.scalar_one_or_none()
                if existing:
                    # Update existing record with new extraction and new file (Option A)
                    existing.courier = parsed["courier"]
                    existing.arrived = parsed["arrived"]
                    existing.arrival_date = parsed.get("arrival_date", "—")
                    existing.receiver = parsed["receiver"]
                    existing.notes = parsed["notes"]
                    existing.file = file_path_for_db
                    await db.flush()
                    await db.refresh(existing)
                    records_with_meta.append((existing, "updated", extraction_method))
                else:
                    # Create new record (store normalized tracking for future lookups)
                    rec = Record(
                        batch_id=batch_id,
                        batch_number=batch_number,
                        source=source if source in ("1688", "Taobao") else None,
                        file=file_path_for_db,
                        courier=parsed["courier"],
                        tracking=normalized_tracking,
                        arrived=parsed["arrived"],
                        arrival_date=parsed.get("arrival_date", "—"),
                        receiver=parsed["receiver"],
                        notes=parsed["notes"],
                    )
                    db.add(rec)
                    await db.flush()
                    records_with_meta.append((rec, "created", extraction_method))
        for r, _, _ in records_with_meta:
            await db.refresh(r)
        # Build response with record, extractionMethod, and action (created/updated)
        records_payload = []
        for r, action, method in records_with_meta:
            rec_dict = record_to_response(r).model_dump()
            rec_dict["extractionMethod"] = method
            rec_dict["action"] = action
            records_payload.append(rec_dict)
        return {
            "batch_id": batch_id_str,
            "records": records_payload,
        }
    finally:
        try:
            import shutil
            shutil.rmtree(work_dir, ignore_errors=True)
        except OSError:
            pass
