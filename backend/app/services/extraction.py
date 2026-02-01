"""Run extraction via Vision AI (Document AI or OCR) and return tracking record."""
import logging
import re
from pathlib import Path

from app.config import get_settings
from app.services.tracking_parser import parse_text
from app.services.vision_ai_document import VisionAIDocumentError, document_extract
from app.services.vision_ai_ocr import VisionAIOCRError, ocr_image

logger = logging.getLogger(__name__)


def _courier_from_raw_text(raw: str) -> str:
    """Derive courier name from raw_text (e.g. 申通快递 -> 申通)."""
    if not raw or not isinstance(raw, str):
        return "—"
    raw = raw.strip()
    for name in ("申通", "中通", "圆通", "韵达", "顺丰", "极兔", "邮政", "EMS", "德邦", "京东"):
        if name in raw:
            return name
    return "—"


# Match MM-DD HH:MM or 已签收12-2417:02 style in raw_text
_ARRIVAL_DATE_PATTERN = re.compile(r"(?:已签收|派送中|运输中)?\s*(\d{1,2})-(\d{1,2})\s*(\d{1,2})\s*:\s*(\d{2})")


def _arrival_date_from_raw_text(raw: str) -> str:
    """Extract arrival date/time from raw_text (e.g. 已签收12-2417:02 -> 12-24 17:02)."""
    if not raw or not isinstance(raw, str):
        return "—"
    m = _ARRIVAL_DATE_PATTERN.search(raw.strip())
    if m:
        mo, d, h, mi = int(m.group(1)), int(m.group(2)), int(m.group(3)), m.group(4)
        return f"{mo:02d}-{d:02d} {h:02d}:{mi}"
    return "—"


def _record_from_document_fields(fields: dict, filename: str) -> dict:
    """Map Document AI response fields to our record shape.

    Supports both generic fields (courier, tracking_number, arrived, receiver, notes)
    and delivery-type fields (order_number, tracking_number, address, phone, status, raw_text).
    """
    def _str(v) -> str:
        if v is None:
            return "—"
        s = str(v).strip()
        return s if s else "—"

    tracking = _str(fields.get("tracking_number") or fields.get("tracking"))
    arrived = _str(fields.get("arrived") or fields.get("status"))
    receiver = _str(fields.get("receiver") or fields.get("address"))
    courier = _str(fields.get("courier"))
    if courier == "—":
        courier = _courier_from_raw_text(fields.get("raw_text") or "")

    notes_parts = []
    if fields.get("notes") and _str(fields.get("notes")) != "—":
        notes_parts.append(_str(fields.get("notes")))
    if fields.get("order_number"):
        notes_parts.append(f"订单: {_str(fields.get('order_number'))}")
    if fields.get("phone"):
        notes_parts.append(f"电话: {_str(fields.get('phone'))}")
    notes = " ".join(notes_parts) if notes_parts else "—"

    arrival_date = _str(fields.get("arrival_date") or fields.get("arrived_at"))
    if arrival_date == "—":
        arrival_date = _arrival_date_from_raw_text(fields.get("raw_text") or "")

    return {
        "file": _str(fields.get("file")) if fields.get("file") else filename,
        "courier": courier,
        "tracking": tracking,
        "arrived": arrived,
        "arrival_date": arrival_date,
        "receiver": receiver,
        "notes": notes,
        "extraction_method": "document_ai",
    }


def _extract_via_ocr(image_path: Path, filename: str) -> dict:
    """Extract using OCR + tracking_parser (fallback path)."""
    settings = get_settings()
    try:
        text = ocr_image(
            image_path,
            settings.VISION_AI_OCR_URL.strip(),
            api_key=(settings.VISION_AI_API_KEY or "").strip() or None,
            timeout=settings.VISION_AI_OCR_TIMEOUT,
            lang=settings.VISION_AI_OCR_LANG or None,
        )
    except VisionAIOCRError:
        return {
            "file": filename,
            "courier": "—",
            "tracking": "—",
            "arrived": "—",
            "arrival_date": "—",
            "receiver": "—",
            "notes": "(Vision AI OCR failed)",
            "extraction_method": "ocr",
        }
    if not (text and text.strip()):
        return {
            "file": filename,
            "courier": "—",
            "tracking": "—",
            "arrived": "—",
            "arrival_date": "—",
            "receiver": "—",
            "notes": "(empty OCR result)",
            "extraction_method": "ocr",
        }
    parsed = parse_text(text, filename)
    last_arrived = parsed.get("last_arrived") or "—"
    arrived = last_arrived if last_arrived != "—" else (parsed.get("status") or "—")
    # Use last_arrived as arrival_date when it looks like MM-DD HH:MM
    arrival_date = "—"
    if last_arrived and last_arrived != "—" and re.match(r"\d{1,2}-\d{1,2}\s+\d{1,2}:\d{2}", last_arrived):
        arrival_date = last_arrived
    return {
        "file": parsed.get("file") or filename,
        "courier": parsed.get("courier") or "—",
        "tracking": parsed.get("tracking_number") or "—",
        "arrived": arrived,
        "arrival_date": arrival_date,
        "receiver": parsed.get("receiver") or "—",
        "notes": parsed.get("notes") or "—",
        "extraction_method": "ocr",
    }


def extract_from_image_path(image_path: Path, filename: str) -> dict:
    """Run Vision AI (Document AI when enabled, else OCR) on image; return record dict."""
    settings = get_settings()
    if not settings.VISION_AI_OCR_URL or not settings.VISION_AI_OCR_URL.strip():
        raise ValueError("VISION_AI_OCR_URL is required. Set it in backend .env.")

    if settings.VISION_AI_USE_DOCUMENT_AI:
        try:
            result = document_extract(
                image_path,
                settings.VISION_AI_OCR_URL.strip(),
                document_type=settings.VISION_AI_DOCUMENT_TYPE or "custom",
                response_schema=(settings.VISION_AI_RESPONSE_SCHEMA or "").strip() or None,
                api_key=(settings.VISION_AI_API_KEY or "").strip() or None,
                timeout=settings.VISION_AI_OCR_TIMEOUT,
            )
            fields = result.get("fields") if isinstance(result.get("fields"), dict) else None
            if fields:
                logger.info("Extraction method: document_ai (file=%s)", filename)
                return _record_from_document_fields(fields, filename)
            logger.info("Extraction method: document_ai (no fields for file=%s)", filename)
            return {
                "file": filename,
                "courier": "—",
                "tracking": "—",
                "arrived": "—",
                "arrival_date": "—",
                "receiver": "—",
                "notes": "(Document AI returned no fields)",
                "extraction_method": "document_ai",
            }
        except VisionAIDocumentError as e:
            logger.info("Extraction method: document_ai (failed for file=%s: %s)", filename, e)
            return {
                "file": filename,
                "courier": "—",
                "tracking": "—",
                "arrived": "—",
                "arrival_date": "—",
                "receiver": "—",
                "notes": "(Document AI failed)",
                "extraction_method": "document_ai",
            }

    logger.info("Extraction method: ocr (file=%s)", filename)
    return _extract_via_ocr(image_path, filename)


def extract_from_bytes(data: bytes, filename: str, work_dir: Path) -> dict:
    """Save bytes to work_dir/filename, run extraction, return record dict."""
    work_dir.mkdir(parents=True, exist_ok=True)
    path = work_dir / filename
    path.write_bytes(data)
    try:
        return extract_from_image_path(path, filename)
    finally:
        try:
            path.unlink(missing_ok=True)
        except OSError:
            pass
