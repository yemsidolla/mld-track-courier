"""Save uploads and serve processed images."""
import shutil
import uuid
from pathlib import Path

from app.config import get_settings


def save_processed_file(source_path: Path, batch_id: str, filename: str) -> Path:
    """Copy file from source_path to processed/{batch_id}/filename; return relative path for DB."""
    settings = get_settings()
    dest_dir = settings.processed_path() / batch_id
    dest_dir.mkdir(parents=True, exist_ok=True)
    dest = dest_dir / filename
    shutil.copy2(source_path, dest)
    return Path(batch_id) / filename


def get_processed_file_path(relative_path: str) -> Path | None:
    """Return full path for processed file by relative path (batch_id/filename)."""
    settings = get_settings()
    full = settings.processed_path() / relative_path
    if not full.is_file():
        return None
    return full


def ensure_upload_dir() -> Path:
    """Ensure uploads dir exists; return path for temp batch dir."""
    settings = get_settings()
    uploads = settings.BASE_DIR / settings.UPLOADS_DIR
    uploads.mkdir(parents=True, exist_ok=True)
    return uploads
