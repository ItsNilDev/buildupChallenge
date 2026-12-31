"""Seed dataset loader for NabzModir AI (3 Iranian business scenarios)."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

SEED_DIR = Path(__file__).resolve().parent
SAMPLE_FILES_DIR = SEED_DIR.parent.parent / "sample_files"

SCENARIO_SLUGS: tuple[str, ...] = ("kalamarket", "rayapars", "cafedidar")


def load_scenario(slug: str) -> dict[str, Any]:
    """Load a single scenario JSON by slug (e.g. 'kalamarket')."""
    path = SEED_DIR / f"{slug}.json"
    if not path.is_file():
        raise FileNotFoundError(f"Seed scenario not found: {slug}")
    return json.loads(path.read_text(encoding="utf-8"))


def load_all_scenarios() -> list[dict[str, Any]]:
    """Load all 3 seeded Iranian business scenarios in default order."""
    return [load_scenario(slug) for slug in SCENARIO_SLUGS]


def list_sample_files() -> list[dict[str, Any]]:
    """Return metadata for downloadable demo sample files."""
    catalog = [
        {
            "filename": "sample-sales-dirty-iran.csv",
            "title": "فایل فروش کثیف ایرانی (CSV)",
            "description": "شامل ارقام فارسی، حروف عربی ي/ك، واحدهای ترکیبی ریال/تومان، ردیف تکراری، سلول خالی و بحران افت فروش ۲۸٪ برای تست دروازه سلامت داده.",
            "content_type": "text/csv; charset=utf-8",
        },
        {
            "filename": "sample-team-messages.txt",
            "title": "پیام‌های روزانه تیم در تلگرام و بله (TXT)",
            "description": "۳ پیام واقعی از مدیر فنی، مسئول انبار و سرپرست پشتیبانی همبسته با بحران‌های فایل فروش برای تست ماژول ادغام اکسل + پیام تیم.",
            "content_type": "text/plain; charset=utf-8",
        },
    ]
    out = []
    for item in catalog:
        fpath = SAMPLE_FILES_DIR / item["filename"]
        if fpath.is_file():
            out.append({**item, "size_bytes": fpath.stat().st_size})
    return out
