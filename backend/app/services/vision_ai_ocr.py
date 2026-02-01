"""Vision AI platform OCR client: POST /ocr."""
from __future__ import annotations

import json
import uuid
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen


class VisionAIOCRError(Exception):
    """Vision AI OCR request failed (network, timeout, or non-200)."""


def ocr_image(
    path: Path,
    base_url: str,
    api_key: str | None = None,
    timeout: float = 60.0,
    lang: str | None = None,
) -> str:
    """
    POST image to Vision AI platform gateway POST /ocr; return response["text"].
    base_url: Vision AI gateway base URL (e.g. http://localhost:8000).
    lang: optional 'en' or 'ch' (query param). Use 'ch' for Chinese-heavy screenshots (Taobao).
    Raises VisionAIOCRError on non-200, timeout, or network error.
    """
    url = base_url.rstrip("/") + "/ocr"
    if lang and lang.strip().lower() in ("en", "ch"):
        url += "?lang=" + lang.strip().lower()
    body_bytes = path.read_bytes()
    boundary = uuid.uuid4().hex.encode("ascii")
    content_type = (
        "image/jpeg" if path.suffix.lower() in (".jpg", ".jpeg") else "application/octet-stream"
    )
    lines = [
        b"--" + boundary,
        b'Content-Disposition: form-data; name="file"; filename="' + path.name.encode("utf-8") + b'"',
        b"Content-Type: " + content_type.encode("ascii"),
        b"",
        body_bytes,
        b"--" + boundary + b"--",
        b"",
    ]
    body = b"\r\n".join(lines)
    headers = {
        "Content-Type": "multipart/form-data; boundary=" + boundary.decode("ascii"),
        "Content-Length": str(len(body)),
    }
    if api_key:
        headers["X-API-Key"] = api_key
    req = Request(url, data=body, headers=headers, method="POST")
    try:
        with urlopen(req, timeout=timeout) as resp:
            raw = resp.read().decode("utf-8")
            result = json.loads(raw)
            return result.get("text", "")
    except (HTTPError, URLError, TimeoutError, json.JSONDecodeError, OSError) as e:
        raise VisionAIOCRError(f"Vision AI OCR failed: {e}") from e
