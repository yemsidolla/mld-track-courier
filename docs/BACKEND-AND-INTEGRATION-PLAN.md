# Backend Implementation & Frontend Integration Plan

This document outlines how to implement a backend for the Package Tracking mockup and integrate it with the existing frontend. The frontend currently uses `localStorage` for auth, users, records, and schedule; the goal is to replace that with a real API while keeping the UI and behavior aligned.

---

## 1. Current State Summary

### Frontend (mockup)

| Area | Storage key | Data shape |
|------|-------------|------------|
| **Auth** | `tracking_token` | `{ userId, username, role }` (JSON) |
| **Users** | `tracking_users` | Array of `{ id, username, password, role, createdAt }` |
| **Records** | `tracking_records` | Array of tracking records (see below) |
| **Schedule** | `tracking_schedule` | Array of `{ id, files: [{ name, source }], created_at, scheduledFor }` |
| **UI** | `tracking_visible_columns` | Column visibility (can stay client-only) |

**Record shape (frontend):**

- `batchNumber`, `createdAt`, `lastModifiedAt`, `source` (1688/Taobao), `file`, `courier`, `tracking`, `arrived`, `receiver`, `notes`  
- Optional: `bold` (for display), `imageData` (data URL when from upload)

### Existing Python

- **`extract_tracking.py`**: Reads images from `input/`, runs Tesseract (or Vision AI OCR), parses tracking/courier/receiver/date/notes, writes summary and moves images to `processed/`.  
- **Output per image**: `parse_text()` returns `{ file, courier, tracking_number, last_arrived, status, receiver, notes }` — easily mappable to frontend record fields.  
- **INTEGRATION.md**: Documents external Vision AI API (OCR). Backend can call it optionally instead of/in addition to local Tesseract.

---

## 2. Backend Stack & Structure

### Recommended stack

- **Runtime**: Python 3.10+  
- **Framework**: FastAPI (async, OpenAPI, good fit with existing Python code)  
- **Database**: **PostgreSQL** as the primary database (local or hosted). Connection via **asyncpg** (async) or **psycopg2** (sync); SQLAlchemy supports both with the appropriate driver/dialect.  
- **Auth**: JWT (access token in `Authorization: Bearer <token>`). Passwords hashed with bcrypt or passlib.  
- **File storage**: Local directory (e.g. `uploads/`, `processed/`) or object storage (S3-compatible) later; plan API so path/URL is abstract.

### Suggested repo layout

```
13-Image-Extract/
├── backend/
│   ├── app/
│   │   ├── __init__.py
│   │   ├── main.py           # FastAPI app, CORS, router includes
│   │   ├── config.py         # Settings (DATABASE_URL, JWT secret, paths)
│   │   ├── database.py       # Session, engine, Base
│   │   ├── models/          # SQLAlchemy (User, Record, Batch, ScheduledBatch, etc.)
│   │   ├── schemas/          # Pydantic request/response
│   │   ├── api/
│   │   │   ├── auth.py       # login, refresh, me
│   │   │   ├── users.py     # CRUD (admin only)
│   │   │   ├── records.py   # list, get, create, update, delete
│   │   │   ├── batches.py   # process images → records (upload + run extractor)
│   │   │   └── schedule.py   # list, create, delete, run scheduled batch
│   │   ├── services/
│   │   │   ├── auth.py       # verify password, issue JWT
│   │   │   ├── extraction.py # call extract_tracking or Vision AI, map to record
│   │   │   └── storage.py    # save uploads, serve processed images
│   │   └── dependencies.py   # get_current_user, require_admin
│   ├── tests/
│   └── requirements.txt
├── extract_tracking.py       # Existing; called by backend or refactored as library
├── frontend/                 # Existing; add API layer
└── ...
```

### Configuration

- **`DATABASE_URL`**: PostgreSQL connection URL. For async (recommended with FastAPI): `postgresql+asyncpg://user:pass@localhost:5432/tracking`. For sync: `postgresql://user:pass@localhost:5432/tracking` (driver psycopg2).
- **Example `.env`** (in backend root or project root):  
  `DATABASE_URL=postgresql+asyncpg://user:password@localhost:5432/package_tracking`

### Implementation notes

- Use **SQLAlchemy 2.x** with `create_async_engine` / `AsyncSession` if using FastAPI async endpoints and **asyncpg**. Alternatively use a sync engine with **psycopg2** and run blocking DB calls in a thread pool (e.g. `run_in_executor`); both are valid.
- **Migrations**: use **Alembic** for schema migrations (recommended with PostgreSQL for versioned DDL).
- **Local dev**: run PostgreSQL via Docker (e.g. `docker run -p 5432:5432 -e POSTGRES_PASSWORD=... postgres:16`) or a local install; document in backend README.

---

## 3. Data Model (backend)

### Core entities

- **User**  
  - `id` (UUID), `username` (unique), `password_hash`, `role` (admin | user), `created_at`.

- **Batch** (optional but useful for grouping)  
  - `id`, `created_at`, `created_by_user_id`, `source` (1688/Taobao or null).  
  - One batch has many records.

- **Record** (tracking record)  
  - `id`, `batch_id` (FK), `created_at`, `last_modified_at`, `source`, `file` (filename or path), `courier`, `tracking`, `arrived`, `receiver`, `notes`.  
  - Align names with frontend; e.g. `tracking` not `tracking_number`, `arrived` for last-arrived/status.

- **ScheduledBatch** (optional for v1)  
  - `id`, `created_at`, `scheduled_for` (datetime), `created_by_user_id`, `payload` (e.g. list of `{ name, source }`).  
  - Can be implemented later; frontend can keep "schedule" as client-only initially or backend stores and a worker runs them.

- **File storage**  
  - Store uploaded images under a known prefix (e.g. `uploads/<batch_id>/`, `processed/<batch_id>/`).  
  - Record only stores `file` (filename or relative path); backend serves files via a dedicated route (e.g. `GET /files/processed/<path>`).

---

## 4. API Design

Base path: `/api` (e.g. `http://localhost:8000/api`). All authenticated routes expect:

- **Header**: `Authorization: Bearer <access_token>`  
- **401**: Invalid/expired token → frontend shows login again.

### 4.1 Auth

| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/auth/login` | Body: `{ "username", "password" }` → `{ "access_token", "token_type", "user": { "id", "username", "role" } }` |
| GET  | `/api/auth/me`    | Current user from token → `{ "id", "username", "role" }` |
| POST | `/api/auth/refresh`| (Optional) Refresh token; can be Phase 2 |

- Frontend: on submit login form, POST to `/api/auth/login`; store `access_token` and `user` (e.g. in memory + optional `localStorage` for "remember me"). Use `user` for header display and "Users" tab visibility (admin only).

### 4.2 Users (admin only)

| Method | Path | Description |
|--------|------|-------------|
| GET    | `/api/users`       | List users → `[{ id, username, role, created_at }, ...]` |
| POST   | `/api/users`       | Create user: `{ username, password, role }` |
| PATCH  | `/api/users/{id}`   | Update (password optional): `{ password?, role }` |
| DELETE | `/api/users/{id}`  | Delete user (forbid if id == current user) |

- Frontend: replace `loadUsers()` / `saveUsers()` with fetch; Add/Edit/Delete user modals call these endpoints.

### 4.3 Records

| Method | Path | Description |
|--------|------|-------------|
| GET    | `/api/records`      | List records (query: `?search=&sort=createdAt&order=desc`). Return array aligned with frontend: `batchNumber`, `createdAt`, `lastModifiedAt`, `source`, `file`, `courier`, `tracking`, `arrived`, `receiver`, `notes`. |
| GET    | `/api/records/{id}` | Single record (e.g. for Preview modal). |
| PATCH  | `/api/records/{id}`  | Update record (same fields as frontend edit). |
| DELETE | `/api/records/{id}` | Delete record. |

- Frontend: replace `loadRecords()` with GET on mount/tab switch; replace `save()` / `deleteRecordAtIndex()` with PATCH/DELETE. Keep filtering/sorting in frontend or move to backend (query params); for first version, backend can return full list and frontend keeps current filter/sort UI.

### 4.4 Batches / processing (upload + run extraction)

| Method | Path | Description |
|--------|------|-------------|
| POST   | `/api/batches/process` | **Request**: `multipart/form-data`: multiple `file`, optional `source` (1688 | Taobao) per file or single for batch. **Response**: `{ batch_id, records: [ ... ] }` — run extraction (see below), create batch + records, return records in frontend shape. |
| GET    | `/api/files/processed/{path}` | Serve processed image by path (auth required). |

- Processing flow:  
  1. Save uploaded files to a temp or batch-specific directory.  
  2. Call existing `extract_tracking` logic (import and run per-image, or subprocess) or call Vision AI OCR then parse with same parsing functions.  
  3. Map each `parse_text` result to backend record (e.g. `tracking_number` → `tracking`, `last_arrived`/`status` → `arrived`).  
  4. Persist batch and records; move/copy images to `processed/` and store paths in records.  
  5. Return created records so frontend can append to the table and/or refetch list.

- Frontend: "Process now" uploads files to `POST /api/batches/process`, then either refetches records or merges returned `records` into the list. Image preview/lightbox: use `GET /api/files/processed/<file>` or a URL that includes the batch/path.

### 4.5 Schedule (optional for v1)

| Method | Path | Description |
|--------|------|-------------|
| GET    | `/api/schedule`     | List scheduled batches. |
| POST   | `/api/schedule`     | Create: `{ files: [{ name, source }], scheduled_for }`. |
| POST   | `/api/schedule/{id}/run` | Run one scheduled batch (creates records). |
| DELETE | `/api/schedule/{id}`   | Remove from schedule. |

- If deferred: keep schedule in frontend only (current mockup behavior) until backend and a simple worker (e.g. cron or in-process scheduler) are ready.

---

## 5. Processing Integration (extract_tracking)

- **Option A (recommended for first version):**  
  - Backend receives uploads, writes files to a batch directory under `input/` or a temp dir.  
  - Import and call existing functions from `extract_tracking.py` (e.g. `ocr_image` or `ocr_image_via_vision_ai`, then `parse_text`) per image; do **not** move files in the script — backend moves/copies to its own `processed/` and stores paths.  
  - Deduplication and "notes" logic can stay in `extract_tracking`; backend maps output to `Record` and sets `batch_number`, `source`, `created_at`, `last_modified_at`.

- **Option B:**  
  - Run `extract_tracking.py` as subprocess (e.g. with a "--json" output mode if added) and read stdout/JSON. Simpler integration but less flexible (e.g. harder to pass per-file source).

- **Option C:**  
  - Use Vision AI OCR (see INTEGRATION.md) from the backend and reuse only the parsing parts of `extract_tracking.py` (e.g. `parse_text`) on the returned text. Good for production if OCR is external.

- **Recommendation:** Start with Option A; add a thin `services/extraction.py` that (1) takes list of image paths + optional per-file source, (2) runs OCR + `parse_text` for each, (3) returns list of dicts that the API layer maps to Record schema and persists.

---

## 6. Frontend Integration

### 6.1 Configuration

- Add a single config (e.g. in `index.html` or a small `config.js`):  
  - `API_BASE_URL`: e.g. `http://localhost:8000/api` for local backend.  
  - If not set or empty, frontend keeps **mock mode**: current `localStorage` behavior.  
  - This allows developing backend and frontend in parallel and switching with one variable.

### 6.2 API layer (app.js or separate api.js)

- **Auth**  
  - `login(username, password)` → POST `/api/auth/login`, store token and user; return user.  
  - `logout()` → clear token (and optionally call backend logout if added).  
  - `getMe()` → GET `/api/auth/me` (e.g. on app load to restore session).  
  - Store token in memory or `localStorage`; send `Authorization: Bearer <token>` on every request.

- **Users**  
  - `listUsers()`, `createUser(body)`, `updateUser(id, body)`, `deleteUser(id)` → GET/POST/PATCH/DELETE `/api/users`.

- **Records**  
  - `listRecords()` → GET `/api/records`; return array.  
  - `getRecord(id)`, `updateRecord(id, body)`, `deleteRecord(id)` → GET/PATCH/DELETE `/api/records/{id}`.

- **Batches**  
  - `processBatch(files, sourcePerFile?)` → POST `/api/batches/process` with `FormData`, return `{ records }`.

- **Files**  
  - `getProcessedImageUrl(path)` → return `API_BASE_URL.replace(/\/api$/, '') + '/api/files/processed/' + encodeURIComponent(path)` (or equivalent). Use in preview/lightbox `<img src="...">`.

- **Schedule** (when backend supports it)  
  - `listSchedule()`, `createSchedule(body)`, `runSchedule(id)`, `deleteSchedule(id)`.

- **Error handling**  
  - 401: clear token, show login panel.  
  - 4xx/5xx: show a small message or toast; do not clear token unless 401.

### 6.3 Replace localStorage usage

- **Auth:**  
  - If `API_BASE_URL` is set: no `tracking_token` in localStorage for token; use API layer. Optionally keep a copy of `user` in localStorage for "remember me" and validate with `getMe()` on load.  
  - If no API: keep current token-in-localStorage and mock login.

- **Users:**  
  - If API: `loadUsers()` → `listUsers()`; create/update/delete → API calls; after success, refresh list.  
  - If no API: keep current `tracking_users` in localStorage.

- **Records:**  
  - If API: `loadRecords()` → `listRecords()`; on create (from process), append or refetch; update/delete → PATCH/DELETE.  
  - If no API: keep `tracking_records` in localStorage.

- **Schedule:**  
  - If API and schedule is implemented: same pattern.  
  - If no API or schedule not in backend: keep `tracking_schedule` in localStorage.

- **Column visibility:**  
  - Keep `tracking_visible_columns` in localStorage (client-only preference).

### 6.4 Upload and "Process now"

- When user clicks "Process now":  
  - If API: build `FormData` from `pendingFiles`, add `source` per file if needed; call `processBatch(files)`. On success, merge returned records into the table and clear pending files.  
  - If no API: keep current behavior (mock records from file names, store in localStorage).

- Image URLs for records:  
  - If API: use `getProcessedImageUrl(record.file)` for preview/lightbox.  
  - If no API: keep current logic (e.g. `../processed/` or data URL).

---

## 7. Implementation Phases

### Phase 1: Backend foundation and auth

1. Set up PostgreSQL (local install or Docker, e.g. `docker run -p 5432:5432 -e POSTGRES_PASSWORD=... postgres:16`). Create `backend/` with FastAPI, config (including `DATABASE_URL`), and database layer: create engine and session with PostgreSQL dialect (asyncpg or psycopg2). Run **Alembic** migrations (or a create-tables script) to create User table (and later Batch, Record, etc.).  
2. Implement User model and auth: register (or seed admin), login (JWT), `GET /api/auth/me`.  
3. Protect routes with dependency that reads JWT and sets current user; add `require_admin` for user management.  
4. (Optional) Simple test: login with curl/Postman and call `/api/auth/me`.

### Phase 2: Users API and frontend auth

1. Implement `GET/POST/PATCH/DELETE /api/users` (admin only).  
2. Frontend: add `API_BASE_URL` and mock-mode check.  
3. Frontend: API layer for login and users; replace login form submit and Users tab CRUD with API calls.  
4. When API is used, stop using `tracking_token` and `tracking_users` from localStorage for auth and user list; keep column visibility and, if not yet implemented, schedule in localStorage.

### Phase 3: Records API and list/edit/delete

1. Implement Batch and Record models; `GET/POST/PATCH/DELETE` for records (and optional `GET /api/records/{id}`).  
2. Frontend: `loadRecords()` → API; create/update/delete record → API; keep filter/sort in frontend if desired.  
3. Preview modal: load record by id if needed; image URL from backend when available.

### Phase 4: Upload and processing

1. Add `POST /api/batches/process`: accept multipart files, optional source; call extraction service (Option A with `extract_tracking`); persist batch and records; return records.  
2. Add `GET /api/files/processed/<path>` (or similar) to serve stored images.  
3. Frontend: "Process now" → POST process endpoint; append or refetch records; use backend URL for record images.  
4. Optional: "Schedule" still client-only; or implement schedule API and worker in a later phase.

### Phase 5: Schedule (optional)

1. Backend: ScheduledBatch model and CRUD + "run" endpoint; simple worker or cron to run due jobs.  
2. Frontend: replace schedule localStorage with API calls.

### Phase 6: Polish and production readiness

- Environment-based config (e.g. `.env` for backend).  
- CORS restricted to frontend origin.  
- Password hashing (bcrypt/passlib).  
- Optional: rate limiting, request logging, health check.  
- Frontend: production build (if any) and base URL for production API.  
- **Production database**: use the same PostgreSQL everywhere (hosted managed DB or PostgreSQL in Docker Compose). There is no separate "SQLite dev vs PostgreSQL prod" path—one database type for all environments.

---

## 8. API Response Shapes (reference)

Align with frontend so the table and preview work without change.

**Record (list and single):**

```json
{
  "id": "uuid",
  "batchNumber": 1,
  "createdAt": "2026-01-31T09:55:00.000Z",
  "lastModifiedAt": "2026-01-31T09:55:00.000Z",
  "source": "1688",
  "file": "photo_2026-01-31 09.55.37.jpeg",
  "courier": "韵达快递 (Yunda)",
  "tracking": "965980280",
  "arrived": "已签收",
  "receiver": "广东省广州市白云区朝阳石门鸦岗中路85号",
  "notes": "已签收 (Signed for); No date extracted; 广州"
}
```

**User (for list and me):**

```json
{
  "id": "uuid",
  "username": "admin",
  "role": "admin",
  "createdAt": "2026-01-31T00:00:00.000Z"
}
```

**Login response:**

```json
{
  "access_token": "eyJ...",
  "token_type": "bearer",
  "user": { "id": "...", "username": "admin", "role": "admin" }
}
```

---

## 9. Summary

| Deliverable | Description |
|-------------|-------------|
| **Backend** | FastAPI + PostgreSQL, JWT auth, Users + Records + Batches (and optional Schedule) APIs, extraction using existing `extract_tracking.py`. |
| **Processing** | Service layer that runs OCR + parsing per image, maps to records, stores files and record rows. |
| **Frontend** | Configurable `API_BASE_URL`; API layer for auth, users, records, process, files; replace localStorage with API when URL is set; keep mock mode when not. |
| **Phases** | 1) Backend + auth → 2) Users API + frontend auth → 3) Records API + list/edit/delete → 4) Upload + process + file serving → 5) Schedule (optional) → 6) Polish. |

This plan keeps the current mockup behavior intact when no backend is configured and allows incremental integration so you can ship backend and frontend in stages.
