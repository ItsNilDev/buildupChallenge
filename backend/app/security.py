from __future__ import annotations

import hmac
import threading
import time
from collections import defaultdict, deque
from typing import Deque

from fastapi import HTTPException, Request, UploadFile

from .config import settings

MAX_IMPORT_BYTES = 15 * 1024 * 1024  # 15 MB
MAX_OPS_CSV_BYTES = 5 * 1024 * 1024  # 5 MB
_CHUNK_SIZE = 64 * 1024


def require_admin_if_configured(request: Request) -> None:
    """
    Protect sensitive/mutating endpoints when ADMIN_TOKEN is configured in backend/.env.
    When ADMIN_TOKEN is empty (default local hackathon demo), allows seamless access.
    """
    expected = settings.ADMIN_TOKEN
    if not expected:
        return
    token = (request.headers.get("x-admin-token") or "").strip()
    if not token:
        auth = (request.headers.get("authorization") or "").strip()
        if auth.lower().startswith("bearer "):
            token = auth[7:].strip()
    if not token or not hmac.compare_digest(token, expected):
        raise HTTPException(
            status_code=401,
            detail="دسترسی غیرمجاز؛ توکن مدیریت (X-Admin-Token) معتبر نیست.",
        )


class SlidingWindowRateLimiter:
    """Lightweight thread-safe in-memory rate limiter for expensive AI/LLM endpoints."""

    def __init__(self, max_requests: int = 35, window_seconds: int = 60) -> None:
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._hits: dict[str, Deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def check(self, request: Request, bucket: str = "ai") -> None:
        if not settings.is_live_ai:
            return
        client_ip = (
            request.headers.get("cf-connecting-ip")
            or (request.client.host if request.client else "local")
        )
        key = f"{bucket}:{client_ip}"
        now = time.monotonic()
        cutoff = now - self.window_seconds
        with self._lock:
            q = self._hits[key]
            while q and q[0] < cutoff:
                q.popleft()
            if len(q) >= self.max_requests:
                raise HTTPException(
                    status_code=429,
                    detail="تعداد درخواست‌های هوش مصنوعی بیش از حد مجاز است؛ لطفاً چند ثانیه بعد دوباره تلاش کنید.",
                )
            q.append(now)


ai_rate_limiter = SlidingWindowRateLimiter(max_requests=35, window_seconds=60)


async def read_upload_limited(upload: UploadFile, max_bytes: int = MAX_IMPORT_BYTES) -> bytes:
    """Stream an uploaded file in 64KB chunks and reject immediately if it exceeds max_bytes."""
    buf = bytearray()
    while True:
        chunk = await upload.read(_CHUNK_SIZE)
        if not chunk:
            break
        buf.extend(chunk)
        if len(buf) > max_bytes:
            mb = max(1, max_bytes // (1024 * 1024))
            raise HTTPException(
                status_code=413,
                detail=f"حجم فایل بیش از سقف مجاز ({mb} مگابایت) است.",
            )
    return bytes(buf)


def decode_csv_bytes(raw_bytes: bytes) -> str:
    """Decode Persian/English CSV bytes safely across UTF-8-SIG, UTF-8, and Windows-1256."""
    for enc in ("utf-8-sig", "utf-8", "cp1256"):
        try:
            return raw_bytes.decode(enc)
        except UnicodeDecodeError:
            continue
    raise ValueError("کدگذاری فایل CSV معتبر نیست؛ لطفاً فایل را با فرمت UTF-8 ذخیره کنید.")
