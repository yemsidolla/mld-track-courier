"""Vision AI platform Document AI client: POST /document/extract."""
from __future__ import annotations

import json
import uuid
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen


# Default schema for tracking/parcel fields when response_schema is not set.
# Vision AI custom type may expect a list of field names or a schema object;
# adjust to match platform OpenAPI if available.
DEFAULT_TRACKING_RESPONSE_SCHEMA = json.dumps({
    "fields": ["courier", "tracking_number", "arrived", "receiver", "notes"],
})


class VisionAIDocumentError(Exception):
    """Vision AI Document AI request failed (network, timeout, or non-200)."""


def document_extract(
    path: Path,
    base_url: str,
    document_type: str = "custom",
    response_schema: str | None = None,
    api_key: str | None = None,
    timeout: float = 60.0,
) -> dict:
    """
    POST image to Vision AI gateway POST /document/extract; return response dict.

    Returns dict with keys: document_type, fields (dict), confidence.
    On non-200, timeout, or network error raises VisionAIDocumentError.
    """
    url = base_url.rstrip("/") + "/document/extract"
    body_bytes = path.read_bytes()
    boundary = uuid.uuid4().hex.encode("ascii")
    content_type = (
        "image/jpeg" if path.suffix.lower() in (".jpg", ".jpeg") else "application/octet-stream"
    )

    # For "delivery" type, do not send response_schema so the platform returns its native
    # delivery fields (order_number, tracking_number, address, phone, status, arrival_date, raw_text).
    # Our extraction._record_from_document_fields maps those to the record shape.
    use_response_schema = (response_schema or "").strip()
    if not use_response_schema and document_type != "delivery":
        use_response_schema = DEFAULT_TRACKING_RESPONSE_SCHEMA

    lines = [
        b"--" + boundary,
        b'Content-Disposition: form-data; name="document_type"',
        b"",
        document_type.encode("utf-8"),
        b"--" + boundary,
        b'Content-Disposition: form-data; name="file"; filename="' + path.name.encode("utf-8") + b'"',
        b"Content-Type: " + content_type.encode("ascii"),
        b"",
        body_bytes,
    ]
    if use_response_schema:
        lines.extend([
            b"--" + boundary,
            b'Content-Disposition: form-data; name="response_schema"',
            b"",
            use_response_schema.encode("utf-8"),
        ])
    lines.extend([b"--" + boundary + b"--", b""])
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
            return result
    except (HTTPError, URLError, TimeoutError, json.JSONDecodeError, OSError) as e:
        raise VisionAIDocumentError(f"Vision AI Document AI failed: {e}") from e
