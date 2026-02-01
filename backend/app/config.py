"""Settings: DATABASE_URL, JWT secret, file paths."""
from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


# Project root (parent of backend/) so we load root .env when running from backend/
_ROOT_DIR = Path(__file__).resolve().parent.parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=[str(_ROOT_DIR / ".env"), ".env"],
        env_file_encoding="utf-8",
        extra="ignore",
    )

    DATABASE_URL: str = "postgresql+asyncpg://postgres:postgres@localhost:5432/package_tracking"
    JWT_SECRET: str = "change-me-in-production"
    JWT_ALGORITHM: str = "HS256"
    JWT_EXPIRE_MINUTES: int = 60 * 24 * 7  # 7 days

    # Base dir for file storage (project root when running from backend/)
    BASE_DIR: Path = Path(__file__).resolve().parent.parent.parent
    UPLOADS_DIR: Path = Path("uploads")
    PROCESSED_DIR: Path = Path("processed")

    # Vision AI platform (gateway serves /ocr and /document/extract)
    VISION_AI_OCR_URL: str = ""  # e.g. http://localhost:8000 or http://vision-gateway:8000
    VISION_AI_API_KEY: str | None = None
    VISION_AI_OCR_TIMEOUT: float = 60.0
    VISION_AI_OCR_LANG: str = "ch"  # ch for Taobao screenshots
    # Document AI: when True, try POST /document/extract first; fall back to OCR on failure
    VISION_AI_USE_DOCUMENT_AI: bool = False
    VISION_AI_DOCUMENT_TYPE: str = "delivery"
    VISION_AI_RESPONSE_SCHEMA: str = ""  # JSON string for custom type; if empty, client uses default

    def processed_path(self) -> Path:
        return self.BASE_DIR / self.PROCESSED_DIR

    def uploads_path(self) -> Path:
        return self.BASE_DIR / self.UPLOADS_DIR


@lru_cache
def get_settings() -> Settings:
    return Settings()
