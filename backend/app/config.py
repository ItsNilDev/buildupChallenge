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


def persist_ai_config(
    *,
    api_key: str | None = None,
    base_url: str | None = None,
    model: str | None = None,
    mock_mode: bool | None = None,
) -> dict[str, object]:
    """Update live AI settings in memory and persist them safely to backend/.env."""
    if api_key is not None and api_key.strip():
        settings.AI_API_KEY = api_key.strip()
    if base_url is not None and base_url.strip():
        settings.AI_BASE_URL = base_url.strip()
    if model is not None and model.strip():
        settings.AI_MODEL = model.strip()
    if mock_mode is not None:
        settings.MOCK_MODE = bool(mock_mode)

    env_path = BASE_DIR / ".env"
    existing_lines: list[str] = []
    if env_path.exists():
        existing_lines = env_path.read_text(encoding="utf-8").splitlines()

    updates = {
        "AI_BASE_URL": settings.AI_BASE_URL,
        "AI_API_KEY": settings.AI_API_KEY,
        "AI_MODEL": settings.AI_MODEL,
        "MOCK_MODE": "true" if settings.MOCK_MODE else "false",
        "AUTO_FALLBACK_ON_ERROR": "true" if settings.AUTO_FALLBACK_ON_ERROR else "false",
    }
    seen: set[str] = set()
    new_lines: list[str] = []
    for line in existing_lines:
        stripped = line.strip()
        if stripped and not stripped.startswith("#") and "=" in stripped:
            k = stripped.split("=", 1)[0].strip()
            if k in updates:
                new_lines.append(f"{k}={updates[k]}")
                seen.add(k)
                continue
        new_lines.append(line)

    for k, v in updates.items():
        if k not in seen:
            new_lines.append(f"{k}={v}")

    env_path.write_text("\n".join(new_lines).rstrip() + "\n", encoding="utf-8")
    return {
        "mode": "live" if settings.is_live_ai else "mock",
        "base_url": settings.AI_BASE_URL,
        "model": settings.AI_MODEL,
        "has_api_key": bool(settings.AI_API_KEY),
        "auto_fallback": settings.AUTO_FALLBACK_ON_ERROR,
    }
