from __future__ import annotations

import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")


def _to_bool(val: str | None, default: bool = False) -> bool:
    if val is None:
        return default
    return val.strip().lower() in {"1", "true", "yes", "on"}


class Settings:
    AI_BASE_URL: str = os.getenv("AI_BASE_URL", "https://api.avalai.ir/v1").strip()
    AI_API_KEY: str = os.getenv("AI_API_KEY", "").strip()
    AI_MODEL: str = os.getenv("AI_MODEL", "gpt-6.1-terra").strip()
    MOCK_MODE: bool = _to_bool(os.getenv("MOCK_MODE"), default=True)
    AUTO_FALLBACK_ON_ERROR: bool = _to_bool(
        os.getenv("AUTO_FALLBACK_ON_ERROR"), default=True
    )
    BACKEND_HOST: str = os.getenv("BACKEND_HOST", "0.0.0.0")
    BACKEND_PORT: int = int(os.getenv("BACKEND_PORT", "8000"))
    DB_PATH: Path = (BASE_DIR / os.getenv("DB_PATH", "data/app.db")).resolve()

    @property
    def is_live_ai(self) -> bool:
        return bool(self.AI_API_KEY) and not self.MOCK_MODE


settings = Settings()
