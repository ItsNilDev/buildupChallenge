from __future__ import annotations

import ipaddress
import os
import re
import tempfile
from pathlib import Path
from urllib.parse import urlparse

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")

DEFAULT_ALLOWED_AI_HOSTS: frozenset[str] = frozenset(
    {
        "api.avalai.ir",
        "api.openai.com",
        "openrouter.ai",
        "api.liara.ir",
        "api.deepseek.com",
        "api.groq.com",
        "api.together.xyz",
        "generativelanguage.googleapis.com",
    }
)

_ENV_CONTROL_RE = re.compile(r"[\r\n\x00]")


def _to_bool(val: str | None, default: bool = False) -> bool:
    if val is None:
        return default
    return val.strip().lower() in {"1", "true", "yes", "on"}


def _parse_csv_set(val: str | None) -> set[str]:
    if not val:
        return set()
    return {item.strip().lower() for item in val.split(",") if item.strip()}


def sanitize_env_value(val: str) -> str:
    """Strip CR/LF/NUL characters to prevent .env injection."""
    return _ENV_CONTROL_RE.sub("", val).strip()


def get_allowed_ai_hosts() -> set[str]:
    hosts = set(DEFAULT_ALLOWED_AI_HOSTS)
    extra = _parse_csv_set(os.getenv("ALLOWED_AI_HOSTS"))
    hosts.update(extra)
    # Include the configured startup AI_BASE_URL host if it uses HTTPS and isn't an IP literal
    try:
        parsed = urlparse(settings.AI_BASE_URL)
        if parsed.scheme == "https" and parsed.hostname:
            try:
                ipaddress.ip_address(parsed.hostname)
            except ValueError:
                hosts.add(parsed.hostname.lower())
    except Exception:
        pass
    return hosts


def validate_ai_base_url(raw_url: str) -> str:
    """
    Strictly validate an AI provider base URL against SSRF:
    - HTTPS only
    - No embedded credentials
    - No IP addresses (blocks localhost/loopback/link-local/metadata IPs)
    - Hostname must be in the explicit allowlist
    """
    cleaned = sanitize_env_value(raw_url)
    if not cleaned:
        raise ValueError("آدرس سرویس هوش مصنوعی خالی است.")
    parsed = urlparse(cleaned)
    if parsed.scheme != "https":
        raise ValueError("آدرس سرویس هوش مصنوعی باید با HTTPS شروع شود.")
    if parsed.username or parsed.password:
        raise ValueError("آدرس سرویس هوش مصنوعی نمی‌تواند شامل نام کاربری یا رمز عبور باشد.")
    host = (parsed.hostname or "").lower().rstrip(".")
    if not host:
        raise ValueError("دامنه سرویس هوش مصنوعی نامعتبر است.")
    try:
        ipaddress.ip_address(host)
        raise ValueError("استفاده از آدرس IP مستقیم برای سرویس هوش مصنوعی مجاز نیست.")
    except ValueError as exc:
        if "مجاز نیست" in str(exc):
            raise
    if host not in get_allowed_ai_hosts():
        raise ValueError(
            f"دامنه «{host}» در فهرست سرویس‌دهندگان مجاز هوش مصنوعی نیست."
        )
    if parsed.port is not None and parsed.port != 443:
        raise ValueError("فقط پورت استاندارد HTTPS (۴۴۳) مجاز است.")
    return cleaned.rstrip("/")


def get_allowed_cors_origins() -> list[str]:
    raw = os.getenv("CORS_ALLOW_ORIGINS", "").strip()
    if raw:
        return [o.strip().rstrip("/") for o in raw.split(",") if o.strip()]
    return [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:8000",
        "http://127.0.0.1:8000",
    ]


class Settings:
    AI_BASE_URL: str = sanitize_env_value(
        os.getenv("AI_BASE_URL", "https://api.avalai.ir/v1")
    )
    AI_API_KEY: str = sanitize_env_value(os.getenv("AI_API_KEY", ""))
    AI_MODEL: str = sanitize_env_value(os.getenv("AI_MODEL", "gpt-6.1-terra"))
    MOCK_MODE: bool = _to_bool(os.getenv("MOCK_MODE"), default=True)
    AUTO_FALLBACK_ON_ERROR: bool = _to_bool(
        os.getenv("AUTO_FALLBACK_ON_ERROR"), default=True
    )
    # Default bind to loopback; Cloudflare Tunnel (cloudflared) forwards to localhost:8000 safely.
    BACKEND_HOST: str = sanitize_env_value(os.getenv("BACKEND_HOST", "127.0.0.1"))
    BACKEND_PORT: int = int(os.getenv("BACKEND_PORT", "8000"))
    DB_PATH: Path = (BASE_DIR / os.getenv("DB_PATH", "data/app.db")).resolve()
    ADMIN_TOKEN: str = sanitize_env_value(os.getenv("ADMIN_TOKEN", ""))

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
    if base_url is not None and base_url.strip():
        validated_url = validate_ai_base_url(base_url)
        settings.AI_BASE_URL = validated_url
    if api_key is not None and api_key.strip():
        clean_key = sanitize_env_value(api_key)
        if not clean_key or len(clean_key) > 512:
            raise ValueError("فرمت کلید API نامعتبر است.")
        settings.AI_API_KEY = clean_key
    if model is not None and model.strip():
        clean_model = sanitize_env_value(model)
        if not re.fullmatch(r"[A-Za-z0-9._:/-]{2,120}", clean_model):
            raise ValueError("نام مدل هوش مصنوعی نامعتبر است.")
        settings.AI_MODEL = clean_model
    if mock_mode is not None:
        settings.MOCK_MODE = bool(mock_mode)

    env_path = BASE_DIR / ".env"
    existing_lines: list[str] = []
    if env_path.exists():
        existing_lines = env_path.read_text(encoding="utf-8").splitlines()

    updates = {
        "AI_BASE_URL": sanitize_env_value(settings.AI_BASE_URL),
        "AI_API_KEY": sanitize_env_value(settings.AI_API_KEY),
        "AI_MODEL": sanitize_env_value(settings.AI_MODEL),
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

    payload = "\n".join(new_lines).rstrip() + "\n"
    fd, tmp_name = tempfile.mkstemp(dir=str(BASE_DIR), prefix=".env.tmp.")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as fh:
            fh.write(payload)
        os.replace(tmp_name, env_path)
    except Exception:
        try:
            os.unlink(tmp_name)
        except OSError:
            pass
        raise

    return {
        "mode": "live" if settings.is_live_ai else "mock",
        "base_url": settings.AI_BASE_URL,
        "model": settings.AI_MODEL,
        "has_api_key": bool(settings.AI_API_KEY),
        "auto_fallback": settings.AUTO_FALLBACK_ON_ERROR,
    }
