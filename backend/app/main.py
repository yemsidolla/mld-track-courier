"""FastAPI app: CORS, routers, health, seed admin, static frontend."""
import logging
import time
import uuid
from pathlib import Path

from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import RedirectResponse
from fastapi.staticfiles import StaticFiles
from starlette.middleware.base import BaseHTTPMiddleware
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.auth import router as auth_router
from app.config import get_settings
from app.api.users import router as users_router
from app.api.records import router as records_router
from app.api.batches import router as batches_router
from app.api.files import router as files_router
from app.api.permissions import router as permissions_router
from app.api.roles import router as roles_router
from app.api.ocr_proxy import router as ocr_proxy_router
from app.database import AsyncSessionLocal, Base, engine
from app.models.user import User
from app.permissions import ADMIN_ROLE_ID
from app.services.auth import hash_password
from app.services.seed_roles import seed_roles_and_permissions_if_empty


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: ensure tables exist, seed roles/permissions if empty, seed admin if no users
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    async with AsyncSessionLocal() as db:
        await seed_roles_and_permissions_if_empty(db)
    async with AsyncSessionLocal() as db:
        result = await db.execute(select(func.count()).select_from(User))
        if result.scalar() == 0:
            admin_user = User(
                username="admin",
                password_hash=hash_password("admin"),
                role_id=uuid.UUID(ADMIN_ROLE_ID),
            )
            db.add(admin_user)
            await db.commit()
    # Log Vision AI OCR config so Docker users can verify
    settings = get_settings()
    ocr_url = (settings.VISION_AI_OCR_URL or "").strip()
    if ocr_url:
        logging.getLogger("uvicorn.error").info(
            "Vision AI OCR: configured (base URL set). Batch process and POST /ocr will call the gateway."
        )
        if "localhost" in ocr_url or "127.0.0.1" in ocr_url:
            logging.getLogger("uvicorn.error").warning(
                "VISION_AI_OCR_URL uses localhost. From inside Docker, use http://host.docker.internal:8000 to reach Vision AI on the host."
            )
    else:
        logging.getLogger("uvicorn.error").warning(
            "Vision AI OCR: not configured (VISION_AI_OCR_URL empty). Set it in .env; from Docker use http://host.docker.internal:8000"
        )
    yield
    # Shutdown
    await engine.dispose()


app = FastAPI(
    title="Package Tracking API",
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class RequestResponseLoggingMiddleware(BaseHTTPMiddleware):
    """Log each API request and response (method, path, status, duration)."""

    async def dispatch(self, request: Request, call_next):
        start = time.perf_counter()
        method = request.method
        path = request.url.path
        query = str(request.url.query) or ""
        client = request.client.host if request.client else "unknown"
        logger = logging.getLogger("uvicorn.error")
        logger.info("Request: %s %s%s [client=%s]", method, path, ("?" + query) if query else "", client)
        response = await call_next(request)
        duration_ms = (time.perf_counter() - start) * 1000
        logger.info("Response: %s %s -> %s (%.1f ms)", method, path, response.status_code, duration_ms)
        return response


app.add_middleware(RequestResponseLoggingMiddleware)

app.include_router(auth_router, prefix="/api")
app.include_router(users_router, prefix="/api")
app.include_router(records_router, prefix="/api")
app.include_router(batches_router, prefix="/api")
app.include_router(files_router, prefix="/api")
app.include_router(permissions_router, prefix="/api")
app.include_router(roles_router, prefix="/api")
app.include_router(ocr_proxy_router)  # POST /ocr → Vision AI gateway

# Serve frontend (when running in Docker or with frontend next to backend)
_frontend_dir = get_settings().BASE_DIR / "frontend"
if _frontend_dir.is_dir():
    app.mount("/frontend", StaticFiles(directory=str(_frontend_dir), html=True), name="frontend")

    @app.get("/")
    async def root():
        return RedirectResponse(url="/frontend/", status_code=302)


@app.get("/health")
async def health():
    return {"status": "ok", "service": "package-tracking-api", "version": "0.1.0"}
