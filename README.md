# Package Tracking Extractor

Extract tracking numbers and last-arrived dates from Taobao/Cainiao logistics screenshots using the **Vision AI platform** for OCR. The **backend API** receives uploads, runs OCR via Vision AI, parses tracking data, and stores records in PostgreSQL. Use the **frontend** (login, upload, process, records) or the API directly. See [docs/vision_ai_integration/README.md](docs/vision_ai_integration/README.md) for Vision AI configuration.

**Full project documentation:** [docs/PROJECT.md](docs/PROJECT.md) (architecture, setup, usage, configuration, troubleshooting).

## Quick start

1. **Vision AI:** Start the Vision AI platform (e.g. `vision-ai-platform`: `docker compose up`). Gateway is typically `http://localhost:8000`.
2. **This app:** `docker compose up -d` → http://localhost:8001 (login: admin / admin). Set `VISION_AI_OCR_URL` in project root `.env` so the **backend** container can reach Vision AI. **When using Docker**, use `http://host.docker.internal:8000` (from inside the container, `localhost` is the container, not your host).

## Folder layout

| Path | Purpose |
|------|---------|
| **backend/** | FastAPI app: auth, users, records, batches (upload → Vision AI OCR → parse → store), files. |
| **frontend/** | Web UI: login, upload, process, records table, preview, edit, export, users (admin). |
| **processed/** | Backend stores processed images here (per batch). |
| **uploads/** | Backend upload staging (created at runtime). |

## Setup

### 1. Vision AI platform

OCR (and optionally Document AI) is provided by the Vision AI platform. Start it (e.g. from the `vision-ai-platform` repo: `docker compose up`). The gateway is typically at `http://localhost:8000`. Set `VISION_AI_OCR_URL` in `backend/.env` (or Docker env). For **structured extraction** (courier, tracking, arrived, receiver, notes) without regex parsing, set `VISION_AI_USE_DOCUMENT_AI=true`; the app will call POST `/document/extract` with `document_type=delivery` first and fall back to OCR if Document AI is unavailable or returns no fields. To test Document AI directly: put a delivery screenshot in `test/` and run `python scripts/test_document_extract.py [path/to/image.jpeg]` (uses `VISION_API_URL`/`VISION_AI_OCR_URL` and `API_KEY`/`VISION_AI_API_KEY` from `.env`).

### 2. Backend (local)

See [backend/README.md](backend/README.md): PostgreSQL, `backend/.env` (DATABASE_URL, JWT_SECRET, VISION_AI_OCR_URL), run from project root:

```bash
uvicorn app.main:app --reload --app-dir backend --host 0.0.0.0 --port 8000
```

## Deploy with Docker

```bash
docker compose up -d
```

If you see **"column records.arrival_date does not exist"** (or tables were created by the app before Alembic), run migrations once: `docker compose run backend alembic stamp 001` then `docker compose run backend alembic upgrade head`. See [backend/README.md](backend/README.md#migrations-optional).

- **Backend (API + frontend):** http://localhost:8001 — redirects to http://localhost:8001/frontend/
- **Health:** http://localhost:8001/health
- **Default login:** username `admin`, password `admin`

**Vision AI from Docker:** Set `VISION_AI_OCR_URL` in project root `.env`. When the backend runs **inside Docker** and Vision AI runs on your **host**, use `VISION_AI_OCR_URL=http://host.docker.internal:8000` — from inside the container, `localhost` points to the container, not your machine, so OCR would not reach the Vision AI platform. Optionally set `VISION_AI_API_KEY`. To use Document AI (structured extraction) first with OCR fallback, set `VISION_AI_USE_DOCUMENT_AI=true`. Override `JWT_SECRET` and `POSTGRES_PASSWORD` via `.env`. Data is in Docker volumes (`postgres_data`, `processed_data`, `upload_data`).

## Running the frontend

The **frontend/** is served by the backend at `/frontend/` when you run the app (Docker or uvicorn). To run the frontend standalone (e.g. for UI dev), start a simple HTTP server from project root and open **http://localhost:8000/frontend/**; use mock (localStorage) or set the backend URL. When using the backend, upload images via the UI, click **Process now**; the backend calls Vision AI OCR and stores records. Processed images are stored under **processed/** (per batch).

## Troubleshooting

- **Vision AI OCR failed / not calling Vision AI** – If using Docker: set `VISION_AI_OCR_URL=http://host.docker.internal:8000` in project root `.env` (not `localhost`). Check `docker compose logs backend` for "Vision AI OCR: configured" or the localhost warning. See [docs/vision_ai_integration/INTEGRATION.md](docs/vision_ai_integration/INTEGRATION.md).
- **Wrong or missing tracking number/date** – Improve image quality; backend uses `VISION_AI_OCR_LANG=ch` for Taobao screenshots.
# mld-track-courier
