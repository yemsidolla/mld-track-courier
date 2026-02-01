#!/usr/bin/env python3
"""Test document extract with document_type=delivery using the Taobao screenshot."""
from __future__ import annotations

import json
import os
import sys
from pathlib import Path

# Load .env from project root if present
ROOT = Path(__file__).resolve().parent.parent
_env = ROOT / ".env"
if _env.exists():
    for line in _env.read_text().splitlines():
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            k, _, v = line.partition("=")
            v = v.strip().strip('"').strip("'")
            if " #" in v:
                v = v.split(" #", 1)[0].strip()
            k, v = k.strip(), v
            if k and k not in os.environ:
                os.environ[k] = v

_base = os.environ.get("VISION_API_URL", os.environ.get("VISION_AI_OCR_URL", "http://localhost:8000"))
# host.docker.internal only resolves inside Docker; when running this script on the host, use localhost
if "host.docker.internal" in _base:
    _base = _base.replace("host.docker.internal", "127.0.0.1")
BASE_URL = _base
API_KEY = os.environ.get("API_KEY", os.environ.get("VISION_AI_API_KEY", ""))
# Document extract can take 2–5 min on first run (PaddleOCR model load). Override with VISION_API_TIMEOUT.
TIMEOUT_SECONDS = int(os.environ.get("VISION_API_TIMEOUT", "300"))
DEFAULT_IMAGE = ROOT / "test" / "photo_2026-01-31 09.55.33.jpeg"


def main() -> None:
    image_path = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_IMAGE
    if not image_path.exists():
        print(f"Image not found: {image_path}", file=sys.stderr)
        print("Usage: python scripts/test_document_extract.py [path/to/image.jpeg]", file=sys.stderr)
        print("  Or put a test image at test/photo_2026-01-31 09.55.33.jpeg", file=sys.stderr)
        sys.exit(1)

    try:
        import requests
    except ImportError:
        # Fallback to urllib
        import urllib.request

        url = f"{BASE_URL.rstrip('/')}/document/extract"
        with open(image_path, "rb") as f:
            data = f.read()
        boundary = "----FormBoundary"
        body = (
            f"--{boundary}\r\n"
            'Content-Disposition: form-data; name="document_type"\r\n\r\n'
            "delivery\r\n"
            f"--{boundary}\r\n"
            f'Content-Disposition: form-data; name="file"; filename="{image_path.name}"\r\n'
            "Content-Type: image/jpeg\r\n\r\n"
        ).encode() + data + f"\r\n--{boundary}--\r\n".encode()
        req = urllib.request.Request(
            url,
            data=body,
            method="POST",
            headers={
                "Content-Type": f"multipart/form-data; boundary={boundary}",
                "Content-Length": str(len(body)),
                **({"X-API-Key": API_KEY} if API_KEY else {}),
            },
        )
        with urllib.request.urlopen(req, timeout=TIMEOUT_SECONDS) as resp:
            out = json.load(resp)
    else:
        headers = {}
        if API_KEY:
            headers["X-API-Key"] = API_KEY
        with open(image_path, "rb") as f:
            r = requests.post(
                f"{BASE_URL.rstrip('/')}/document/extract",
                files={"file": (image_path.name, f, "image/jpeg")},
                data={"document_type": "delivery"},
                headers=headers,
                timeout=TIMEOUT_SECONDS,
            )
        r.raise_for_status()
        out = r.json()

    print(json.dumps(out, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
