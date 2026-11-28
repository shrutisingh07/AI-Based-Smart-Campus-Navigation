import os
import secrets
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent  # backend/
PROJECT_ROOT = BASE_DIR.parent  # gcu-navigate/
DATASET_DIR = PROJECT_ROOT / "dataset"

load_dotenv(PROJECT_ROOT / ".env")
load_dotenv(BASE_DIR / ".env")

DEFAULT_SQLITE_PATH = BASE_DIR / "gcu_navigate.db"
DATABASE_URL: str = os.getenv("DATABASE_URL", f"sqlite:///{DEFAULT_SQLITE_PATH.as_posix()}")

_env_secret = os.getenv("JWT_SECRET_KEY", "").strip()
if not _env_secret:
    # Ephemeral secret for local dev if .env is not configured; never hardcode a static secret
    _env_secret = secrets.token_urlsafe(32)
JWT_SECRET_KEY: str = _env_secret
JWT_ALGORITHM: str = os.getenv("JWT_ALGORITHM", "HS256")
ACCESS_TOKEN_EXPIRE_MINUTES: int = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "1440"))

ADMIN_BOOTSTRAP_SECRET: str = os.getenv("ADMIN_BOOTSTRAP_SECRET", "").strip()
GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "").strip()

CORS_ORIGINS: list[str] = [
    origin.strip()
    for origin in os.getenv(
        "CORS_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173",
    ).split(",")
    if origin.strip()
]
