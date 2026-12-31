from __future__ import annotations

import time
from typing import Any

from openai import APIConnectionError, APITimeoutError, AsyncOpenAI, AuthenticationError, BadRequestError, NotFoundError

from .config import sanitize_env_value, settings, validate_ai_base_url

_client_cache: dict[tuple[str, str], AsyncOpenAI] = {}


def get_shared_ai_client(
    api_key: str | None = None,
    base_url: str | None = None,
    *,
    timeout: float = 18.0,
) -> AsyncOpenAI:
    key = sanitize_env_value(api_key if api_key is not None else settings.AI_API_KEY)
    url = sanitize_env_value(base_url if base_url is not None else settings.AI_BASE_URL)
    cache_key = (url, key)
    client = _client_cache.get(cache_key)
    if client is None:
        client = AsyncOpenAI(
            api_key=key,
            base_url=url,
            timeout=timeout,
            max_retries=0,
        )
        _client_cache[cache_key] = client
    return client


async def close_all_ai_clients() -> None:
    clients = list(_client_cache.values())
    _client_cache.clear()
    for client in clients:
        try:
            await client.close()
        except Exception:
            pass


def _safe_error_message(exc: Exception) -> str:
    """Return a clean Persian user-facing error without leaking secrets, URLs, or trace internals."""
    if isinstance(exc, AuthenticationError):
        return "کلید API نامعتبر یا منقضی شده است (خطای احراز هویت ۴۰۱)."
    if isinstance(exc, NotFoundError):
        return "مدل یا مسیر انتخاب‌شده در سرویس هوش مصنوعی یافت نشد (۴۰۴)."
    if isinstance(exc, APITimeoutError):
        return "زمان انتظار پاسخ سرویس هوش مصنوعی به پایان رسید (Timeout)."
    if isinstance(exc, APIConnectionError):
        return "امکان برقراری ارتباط شبکه با سرویس هوش مصنوعی وجود ندارد."
    if isinstance(exc, BadRequestError):
        return "درخواست ارسالی به سرویس هوش مصنوعی نامعتبر بود (۴۰۰)."
    if isinstance(exc, ValueError):
        return str(exc)
    return "خطای موقت در برقراری ارتباط با سرویس هوش مصنوعی."


async def test_connection(
    api_key: str | None = None,
    base_url: str | None = None,
    model: str | None = None,
) -> dict[str, Any]:
    explicit_key = sanitize_env_value(api_key) if (api_key and api_key.strip()) else ""
    requested_url = sanitize_env_value(base_url) if (base_url and base_url.strip()) else ""
    mdl = sanitize_env_value(model if (model and model.strip()) else settings.AI_MODEL)

    # SSRF & API-Key exfiltration protection:
    # 1. If a custom base_url is supplied, validate it against the strict HTTPS allowlist.
    # 2. NEVER send the server's stored settings.AI_API_KEY to a user-supplied custom base_url!
    if requested_url:
        try:
            url = validate_ai_base_url(requested_url)
        except ValueError as exc:
            return {"ok": False, "detail": str(exc), "model": mdl}
        current_url = settings.AI_BASE_URL.rstrip("/")
        if url.rstrip("/") != current_url and not explicit_key:
            return {
                "ok": False,
                "detail": "برای تغییر آدرس سرویس هوش مصنوعی باید کلید API اختصاصی آن را هم وارد کنید.",
                "model": mdl,
            }
    else:
        url = settings.AI_BASE_URL

    key = explicit_key or settings.AI_API_KEY
    if not key:
        return {"ok": False, "detail": "کلید API وارد نشده است.", "model": mdl}

    started = time.perf_counter()
    # Use a short-lived client for custom credentials so we never leak sockets or pollute cache
    temp_client = AsyncOpenAI(api_key=key, base_url=url, timeout=15.0, max_retries=0)
    try:
        resp = await temp_client.chat.completions.create(
            model=mdl,
            messages=[{"role": "user", "content": "فقط بنویس: متصل شد"}],
            max_tokens=16,
        )
        return {
            "ok": True,
            "reply": (resp.choices[0].message.content or "").strip(),
            "model": mdl,
            "base_url": url,
            "latency_ms": round((time.perf_counter() - started) * 1000),
        }
    except Exception as exc:
        return {
            "ok": False,
            "detail": _safe_error_message(exc),
            "model": mdl,
            "base_url": url,
        }
    finally:
        try:
            await temp_client.close()
        except Exception:
            pass
