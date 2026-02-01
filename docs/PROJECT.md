# 13-Image-Extract — Project Documentation

Comprehensive reference for the package tracking extractor: backend API, frontend, and Docker deployment.

---

## 1. Overview

**Purpose:** Extract tracking numbers and last-arrived (or latest status) dates from Taobao/Cainiao logistics screenshots. The project is **backend-driven**:

- **Backend:** FastAPI app with PostgreSQL, JWT auth, users, records, and batch processing (upload images → Vision AI OCR → parse → create or update records). Records are deduplicated by tracking number: if an existing record has the same tracking, the latest such record is updated instead of creating a duplicate; otherwise a new record is created. Extraction logic lives in `backend/app/services/` (vision_ai_ocr, tracking_parser, extraction).
- **Frontend:** Web UI for login, upload, records table, preview, edit, export, and user management (admin); works with API or mock (localStorage).
- **Docker:** Single-command run of app + PostgreSQL.

---

## 2. Architecture

```mermaid
flowchart LR
  subgraph stack [App]
    Frontend[Frontend static]
    API[FastAPI backend]
    DB[(PostgreSQL)]
    Upload[uploads/]
    Proc[processed/]
    VisionAI[Vision AI OCR]
    Frontend --> API
    API --> DB
    API --> Upload
    API --> Proc
    API --> VisionAI
  end

  subgraph docker [Docker]
    Backend[backend service]
    Postgres[postgres service]
    Backend --> Postgres
  end
```

- **Backend:** Receives uploads, calls Vision AI OCR (POST /ocr), parses text via tracking_parser, and creates or updates records in PostgreSQL (deduplicated by tracking number: update latest existing record or create new) and saves files in `processed/` and `uploads/`.
- **Frontend:** When `API_BASE_URL` is set (or same-origin), uses API; otherwise mock with localStorage.
- **Docker:** Compose runs postgres + backend; backend serves frontend and API; host port 8001 → container 8000. From Docker, set `VISION_AI_OCR_URL=http://host.docker.internal:8000` so the backend container can reach Vision AI on the host.

---

## 3. Directory layout

| Path | Purpose |
|------|---------|
| **processed/** | Backend stores processed images here (per batch). |
| **uploads/** | Backend upload staging (created at runtime). |
| **backend/** | FastAPI app: config, database, models, schemas, api routes, services. |
| **backend/requirements.txt** | Backend deps: FastAPI, SQLAlchemy, asyncpg, JWT, etc. |
| **backend/app/main.py** | FastAPI app, CORS, routers, static frontend, health. |
| **backend/app/config.py** | Settings: DATABASE_URL, JWT_SECRET, BASE_DIR, UPLOADS_DIR, PROCESSED_DIR, VISION_AI_OCR_URL, VISION_AI_API_KEY, etc. |
| **backend/app/services/vision_ai_ocr.py** | Vision AI platform client: POST /ocr. |
| **backend/app/services/tracking_parser.py** | Parse OCR text into courier, tracking number, date, receiver, notes. |
| **backend/app/services/extraction.py** | Orchestrates Vision AI OCR + tracking_parser; returns record dict. |
| **frontend/** | Static web app: index.html, app.js, styles.css. |
| **docker-compose.yml** | Postgres + backend services, volumes (postgres_data, processed_data, upload_data). |
| **Dockerfile** | Python 3.12-slim, backend deps; runs uvicorn from backend. |
| **.env** | Local env (not committed): POSTGRES_PASSWORD, JWT_SECRET, etc. |
| **.env.docker.example** | Example env for Docker. |
| **docs/** | Project docs: PROJECT.md, vision_ai_integration/, BACKEND-AND-INTEGRATION-PLAN.md. |
| **docs/vision_ai_integration/** | Vision AI docs: README (config), INTEGRATION.md, PROJECT.md, USE_CASES.md. |

---

## 4. Components

### 4.1 Backend — FastAPI

- **Entry:** `backend/app/main.py`. Run from project root: `uvicorn app.main:app --reload --app-dir backend --host 0.0.0.0 --port 8000`.
- **Routes (prefix `/api`):** Auth (login, me), Users (admin CRUD), Records (list, get, patch, delete), Batches (process uploads), Files (serve processed images). **POST /ocr** (no prefix) proxies to the Vision AI gateway when `VISION_AI_OCR_URL` is set; use it if clients call this app instead of the gateway.
- **Config:** [backend/app/config.py](../backend/app/config.py) — BASE_DIR, UPLOADS_DIR, PROCESSED_DIR, DATABASE_URL, JWT_SECRET, VISION_AI_OCR_URL (required), VISION_AI_API_KEY, VISION_AI_OCR_TIMEOUT, VISION_AI_OCR_LANG. Loaded from `backend/.env`.
- **Extraction:** [backend/app/services/extraction.py](../backend/app/services/extraction.py) uses [vision_ai_ocr.py](../backend/app/services/vision_ai_ocr.py) (POST /ocr) and [tracking_parser.py](../backend/app/services/tracking_parser.py); maps result to record (tracking_number → tracking, last_arrived/status → arrived).
- **Docs:** [backend/README.md](backend/README.md) for local PostgreSQL, .env, and run.

### 4.2 Frontend

- **Files:** `frontend/index.html`, `frontend/app.js`, `frontend/styles.css`.
- **Features:** Login, upload (drag/select), set source (1688/Taobao) per row, process now or schedule; records table with filter, sort, column visibility; preview (image + data); edit, delete, export CSV/JSON; Users tab (admin only when using API).
- **API vs mock:** `API_BASE_URL` in [frontend/app.js](frontend/app.js). If set (or when served from a server and left empty, same-origin is used), frontend uses the backend API; otherwise mock with localStorage.
- **Serving:** Same host as API (e.g. Docker serves `/frontend/`) or e.g. `python -m http.server 8000` and open `http://localhost:8000/frontend/`.

### 4.3 Docker

- **Compose:** [docker-compose.yml](../docker-compose.yml) — `postgres` (PostgreSQL 16), `backend` (build from Dockerfile). Port 8001 → 8000. Env: DATABASE_URL, JWT_SECRET, VISION_AI_OCR_URL (use `http://host.docker.internal:8000` when Vision AI runs on host), VISION_AI_API_KEY; volumes: postgres_data, processed_data, upload_data.
- **Dockerfile:** Python 3.12-slim, backend requirements; copies backend and frontend; WORKDIR backend; CMD uvicorn.
- **Run:** `docker compose up -d`. Backend: http://localhost:8001 (redirects to /frontend/). Health: http://localhost:8001/health. Default login: admin / admin.

---

## 5. Setup

### 5.1 Backend (local)

1. PostgreSQL running (e.g. `docker run -d -p 5432:5432 -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=package_tracking postgres:16`).
2. Vision AI platform running (e.g. from `vision-ai-platform`: `docker compose up`). Set `VISION_AI_OCR_URL` in backend `.env`.
3. `cd backend`, `pip install -r requirements.txt`, `cp .env.example .env`; set `DATABASE_URL`, `JWT_SECRET`, and `VISION_AI_OCR_URL` in `.env`.
4. From project root: `uvicorn app.main:app --reload --app-dir backend --host 0.0.0.0 --port 8000`. API: http://localhost:8000, docs: http://localhost:8000/docs.

### 5.2 Full stack (Docker)

1. Set `VISION_AI_OCR_URL` (e.g. `http://host.docker.internal:8000` if Vision AI runs on host) in `.env`.
2. In project root: `docker compose up -d`.
3. Open http://localhost:8001 (or http://localhost:8001/frontend/). Login: admin / admin.

---

## 6. Usage

- **Frontend:** Log in, go to Upload, add files and source, click Process now (or Schedule). Records tab shows all records; use Preview, edit, delete, export. With API, data is stored in PostgreSQL; without API, data is in localStorage.
- **API:** Open http://localhost:8000/docs (or 8001 when using Docker) for OpenAPI. Auth: POST `/api/auth/login` with username/password; use `Authorization: Bearer <token>` for other routes. Records: GET/PATCH/DELETE `/api/records`, GET `/api/records/{id}`. Batches: POST `/api/batches/process` (multipart files); response includes `batch_id` and `records` (each record has `action`: `"created"` or `"updated"`, and `extractionMethod`). Files: GET `/api/files/processed/{path}` for processed images.

---

## 7. Configuration

- **Root / Docker:** `.env` or env vars: `POSTGRES_PASSWORD`, `JWT_SECRET`, `VISION_AI_OCR_URL`, `VISION_AI_API_KEY`. Example: `.env.docker.example`.
- **Backend:** `backend/.env`: `DATABASE_URL`, `JWT_SECRET`, `VISION_AI_OCR_URL` (required), `VISION_AI_API_KEY`, `VISION_AI_OCR_TIMEOUT`, `VISION_AI_OCR_LANG`.
- **Frontend:** `API_BASE_URL` in [frontend/app.js](../frontend/app.js). Empty = mock; when served from a host, empty uses same-origin so Docker/same-host deploy works without change.

---

## 8. Data model

- **Record (API and frontend):** id, batchNumber, createdAt, lastModifiedAt, source (1688/Taobao), file, courier, tracking, arrived, receiver, notes. Aligns with CLI parse output (tracking_number → tracking, last_arrived/status → arrived).
- **User:** id, username, role (admin | user). Backend stores password_hash; API returns id, username, role, createdAt.
- **Batch:** id, created_at, created_by_user_id, source. One batch has many records. See [backend/app/models/](backend/app/models/).

---

## 9. Vision AI platform (required)

OCR is provided by the Vision AI platform only. The CLI and backend both call the Vision AI gateway `POST /ocr` and parse the returned text. There is no local OCR (e.g. Tesseract). See [docs/vision_ai_integration/README.md](vision_ai_integration/README.md) for configuration and links to the Vision AI platform docs (INTEGRATION.md, PROJECT.md, USE_CASES.md).

---

## 10. Troubleshooting

- **Vision AI gateway URL required:** Set `VISION_AI_OCR_URL` in backend `.env`. Ensure the Vision AI platform is running and reachable. See [docs/vision_ai_integration/README.md](vision_ai_integration/README.md).
- **Vision AI OCR failed:** Check gateway URL, network, API key (if required). See the Vision AI platform docs (e.g. `docs/vision_ai_integration/INTEGRATION.md`).
- **Parse failed / wrong tracking or date:** Improve image quality or resolution; backend uses `VISION_AI_OCR_LANG=ch` for Taobao screenshots.
- **401 Unauthorized:** Log in again; token may be expired or invalid. Frontend clears token on 401 and shows login.
- **CORS:** Backend allows all origins (`allow_origins=["*"]`). For production, restrict in backend config.
- **DB connection:** Check DATABASE_URL and that PostgreSQL is running. With Docker Compose, backend waits for postgres health.
- **Vision AI not called from Docker:** Set `VISION_AI_OCR_URL=http://host.docker.internal:8000` in project root `.env`. Check `docker compose logs backend` for "Vision AI OCR: configured" or the localhost warning.
- **Docker volumes:** processed_data and upload_data persist under Docker volumes; postgres_data for DB. To reset, `docker compose down -v` (removes volumes).

---

## Related docs

- [README.md](../README.md) — Quick start and folder layout.
- [backend/README.md](../backend/README.md) — Backend setup and run.
- [docs/vision_ai_integration/README.md](vision_ai_integration/README.md) — Vision AI dependency and platform docs.
- [docs/BACKEND-AND-INTEGRATION-PLAN.md](BACKEND-AND-INTEGRATION-PLAN.md) — Historical backend and frontend integration plan.
