# Package Tracking API (Backend)

FastAPI backend with PostgreSQL, JWT auth, users, records, and batch processing (OCR + extraction).

## Requirements

- Python 3.10+
- PostgreSQL (local or Docker)

## Local PostgreSQL

**Docker:**

```bash
docker run -d -p 5432:5432 -e POSTGRES_USER=postgres -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=package_tracking postgres:16
```

**Or** install PostgreSQL and create a database named `package_tracking`.

## Setup

```bash
cd backend
python -m venv .venv
source .venv/bin/activate   # or .venv\Scripts\activate on Windows
pip install -r requirements.txt
cp .env.example .env
# Edit .env: set DATABASE_URL, JWT_SECRET, and VISION_AI_OCR_URL (Vision AI gateway URL)
```

## Migrations (optional)

The app creates tables on startup via `Base.metadata.create_all`. To use Alembic:

```bash
alembic upgrade head
```

**If you use Docker for Postgres** (e.g. `docker compose up postgres`), run migrations from the backend container so the same `DATABASE_URL`/password is used:

```bash
docker compose run backend alembic upgrade head
```

**If you get "relation … already exists"**: the app created tables on startup (`Base.metadata.create_all`) but Alembic has no revision recorded. Stamp the DB at the initial revision, then run the rest:

```bash
docker compose run backend alembic stamp 001
docker compose run backend alembic upgrade head
```

If you run `alembic upgrade head` from the host and get "password authentication failed for user postgres", either set `DATABASE_URL` in project root `.env` or `backend/.env` to match your local Postgres user/password, or run migrations via Docker as above.

## Run

From project root (so `processed/` and `extract_tracking.py` resolve correctly):

```bash
uvicorn app.main:app --reload --app-dir backend --host 0.0.0.0 --port 8000
```

Or from `backend/`:

```bash
cd backend
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

- API: http://localhost:8000
- Docs: http://localhost:8000/docs
- Health: http://localhost:8000/health

## Default user

On first run, an **admin** user is created: username `admin`, password `admin`. Change the password in production.

## Environment

| Variable             | Description                          |
|----------------------|--------------------------------------|
| `DATABASE_URL`       | PostgreSQL URL (async: `postgresql+asyncpg://...`) |
| `JWT_SECRET`         | Secret for JWT signing               |
| `VISION_AI_OCR_URL`  | Vision AI gateway base URL (required for OCR) |
| `VISION_AI_API_KEY`  | Optional; set if gateway requires X-API-Key |
