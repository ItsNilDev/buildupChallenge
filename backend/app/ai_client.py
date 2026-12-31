from __future__ import annotations

import json
import time
from typing import Any

from openai import AsyncOpenAI

from .config import settings

DEFAULT_SYSTEM_PROMPT = (
    "تو یک دستیار هوشمند فارسی‌زبان، دقیق و کاربردی برای محصول مسابقه‌ای BuildUp Challenge هستی. "
    "پاسخ‌ها را شفاف، ساختارمند (با بولت و تیتر کوتاه) و به فارسی روان بنویس."
)


def _get_client(api_key: str | None = None, base_url: str | None = None) -> AsyncOpenAI:
    return AsyncOpenAI(
        api_key=api_key or settings.AI_API_KEY,
        base_url=base_url or settings.AI_BASE_URL,
        timeout=35.0,
    )


def _mock_chat_reply(user_message: str) -> str:
    return (
        f"### پاسخ حالت آفلاین (Mock Mode)\n\n"
        f"پیام شما دریافت شد:\n> {user_message}\n\n"
        f"**تحلیل سریع پیشنهادی:**\n"
        f"- سیستم با موفقیت درخواست را پردازش کرد و در دیتابیس `SQLite` ذخیره شد.\n"
        f"- برای اتصال به هوش مصنوعی زنده (**AvalAI** یا هر API سازگار با OpenAI)، کلید خود را در فایل `backend/.env` وارد کرده و `MOCK_MODE=false` بگذارید.\n"
        f"- مزیت این حالت: حتی اگر وسط دمو اینترنت سالن قطع شود، برنامه بدون خطا کار می‌کند."
    )


def _mock_file_analysis(filename: str, parsed: dict[str, Any]) -> dict[str, Any]:
    file_type = parsed.get("file_type", "text")
    highlights = [
        f"فایل «{filename}» از نوع `{file_type}` با موفقیت خوانده و پردازش شد.",
    ]
    if file_type == "table":
        highlights.append(
            f"شامل {parsed.get('rows', 0)} ردیف و {len(parsed.get('columns', []))} ستون است."
        )
    elif file_type == "pdf":
        highlights.append(
            f"شامل {parsed.get('pages', 0)} صفحه و {parsed.get('char_count', 0)} کاراکتر متن استخراج‌شده است."
        )
    elif file_type == "image":
        highlights.append(
            f"ابعاد تصویر {parsed.get('width')}×{parsed.get('height')} پیکسل است (آماده ارسال به مدل Vision)."
        )

    return {
        "summary": f"تحلیل اولیه فایل «{filename}» در حالت آفلاین انجام شد. ساختار داده سالم است و آماده پردازش با مدل زنده می‌باشد.",
        "score": 87,
        "highlights": highlights,
        "risks": [
            "اتصال زنده به API هنوز فعال نشده است (MOCK_MODE=true).",
            "برای تحلیل دقیق محتوایی، کلید AvalAI را در تنظیمات قرار دهید.",
        ],
        "recommendations": [
            "متن یا جدول استخراج‌شده را با پرامپت اختصاصی چالش فردا به مدل بدهید.",
            "شاخص‌های عددی استخراج‌شده را مستقیم روی نمودار داشبورد نمایش دهید.",
        ],
    }


async def chat_completion(
    messages: list[dict[str, str]],
    system_prompt: str = DEFAULT_SYSTEM_PROMPT,
    model: str | None = None,
) -> dict[str, Any]:
    started = time.perf_counter()
    target_model = model or settings.AI_MODEL
    last_user = next(
        (m["content"] for m in reversed(messages) if m.get("role") == "user"), ""
    )

    if not settings.is_live_ai:
        return {
            "reply": _mock_chat_reply(last_user),
            "mode": "mock",
            "model": "offline-mock",
            "latency_ms": round((time.perf_counter() - started) * 1000),
            "fallback_reason": None,
        }

    try:
        client = _get_client()
        full_messages = [{"role": "system", "content": system_prompt}, *messages]
        resp = await client.chat.completions.create(
            model=target_model,
            messages=full_messages,
            temperature=0.4,
        )
        reply = resp.choices[0].message.content or ""
        return {
            "reply": reply,
            "mode": "live",
            "model": target_model,
            "latency_ms": round((time.perf_counter() - started) * 1000),
            "fallback_reason": None,
        }
    except Exception as exc:
        if not settings.AUTO_FALLBACK_ON_ERROR:
            raise
        return {
            "reply": _mock_chat_reply(last_user),
            "mode": "mock-fallback",
            "model": "offline-mock",
            "latency_ms": round((time.perf_counter() - started) * 1000),
            "fallback_reason": str(exc),
        }


async def analyze_parsed_file(
    filename: str,
    parsed: dict[str, Any],
    instruction: str = "این سند را تحلیل کن و خلاصه، نکات کلیدی، ریسک‌ها و پیشنهادهای عملی را برگردان.",
) -> dict[str, Any]:
    started = time.perf_counter()

    if not settings.is_live_ai:
        return {
            "analysis": _mock_file_analysis(filename, parsed),
            "mode": "mock",
            "model": "offline-mock",
            "latency_ms": round((time.perf_counter() - started) * 1000),
            "fallback_reason": None,
        }

    system_prompt = (
        "تو یک تحلیل‌گر هوشمند داده و اسناد فارسی هستی. خروجی را فقط به صورت یک JSON معتبر با این کلیدها برگردان:\n"
        '{"summary": "خلاصه کوتاه فارسی", "score": 0-100, '
        '"highlights": ["نکته ۱", "نکته ۲"], '
        '"risks": ["ریسک ۱"], '
        '"recommendations": ["پیشنهاد ۱", "پیشنهاد ۲"]}'
    )

    try:
        client = _get_client()
        user_content: Any
        if parsed.get("file_type") == "image" and parsed.get("data_url"):
            user_content = [
                {"type": "text", "text": f"{instruction}\nنام فایل: {filename}"},
                {"type": "image_url", "image_url": {"url": parsed["data_url"]}},
            ]
        else:
            user_content = (
                f"{instruction}\n\n"
                f"نام فایل: {filename}\n"
                f"محتوای استخراج‌شده:\n{parsed.get('preview_text', '')}"
            )

        resp = await client.chat.completions.create(
            model=settings.AI_MODEL,
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_content},
            ],
            response_format={"type": "json_object"},
            temperature=0.2,
        )
        raw_text = resp.choices[0].message.content or "{}"
        parsed_json = json.loads(raw_text)
        return {
            "analysis": {
                "summary": parsed_json.get("summary", "تحلیل انجام شد."),
                "score": int(parsed_json.get("score", 80)),
                "highlights": parsed_json.get("highlights", []),
                "risks": parsed_json.get("risks", []),
                "recommendations": parsed_json.get("recommendations", []),
            },
            "mode": "live",
            "model": settings.AI_MODEL,
            "latency_ms": round((time.perf_counter() - started) * 1000),
            "fallback_reason": None,
        }
    except Exception as exc:
        if not settings.AUTO_FALLBACK_ON_ERROR:
            raise
        return {
            "analysis": _mock_file_analysis(filename, parsed),
            "mode": "mock-fallback",
            "model": "offline-mock",
            "latency_ms": round((time.perf_counter() - started) * 1000),
            "fallback_reason": str(exc),
        }


async def test_connection(
    api_key: str | None = None,
    base_url: str | None = None,
    model: str | None = None,
) -> dict[str, Any]:
    key = (api_key if api_key is not None else settings.AI_API_KEY).strip()
    url = (base_url if base_url is not None else settings.AI_BASE_URL).strip()
    mdl = (model if model is not None else settings.AI_MODEL).strip()
    if not key:
        return {"ok": False, "detail": "کلید API وارد نشده است."}
    started = time.perf_counter()
    try:
        client = _get_client(api_key=key, base_url=url)
        resp = await client.chat.completions.create(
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
        return {"ok": False, "detail": str(exc), "model": mdl, "base_url": url}
