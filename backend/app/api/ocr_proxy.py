"""OCR proxy: POST /ocr forwards to Vision AI gateway."""
import httpx
from fastapi import APIRouter, File, HTTPException, Query, UploadFile

from app.config import get_settings

router = APIRouter(tags=["ocr"])


@router.post("/ocr")
async def ocr_proxy(
    file: UploadFile = File(...),
    lang: str | None = Query(None, description="Language: en or ch"),
):
    """
    Proxy OCR to the Vision AI gateway. Accepts multipart file and optional ?lang= (en|ch).
    Requires VISION_AI_OCR_URL to be set.
    """
    settings = get_settings()
    base = (settings.VISION_AI_OCR_URL or "").strip()
    if not base:
        raise HTTPException(
            status_code=503,
            detail="OCR is not configured. Set VISION_AI_OCR_URL in .env and restart the app.",
        )
    url = base.rstrip("/") + "/ocr"
    if lang and lang.strip().lower() in ("en", "ch"):
        url += "?lang=" + lang.strip().lower()
    headers = {}
    api_key = (settings.VISION_AI_API_KEY or "").strip()
    if api_key:
        headers["X-API-Key"] = api_key
    content = await file.read()
    files = {"file": (file.filename or "image", content, file.content_type or "application/octet-stream")}
    timeout = httpx.Timeout(settings.VISION_AI_OCR_TIMEOUT)
    try:
        async with httpx.AsyncClient(timeout=timeout) as client:
            resp = await client.post(url, files=files, headers=headers)
    except (httpx.ConnectError, httpx.TimeoutException) as e:
        raise HTTPException(
            status_code=503,
            detail=f"Vision AI gateway unreachable: {e!s}",
        ) from e
    if resp.status_code != 200:
        raise HTTPException(
            status_code=resp.status_code,
            detail=resp.text or f"Vision AI gateway returned {resp.status_code}",
        )
    return resp.json()
