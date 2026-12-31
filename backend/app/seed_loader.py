from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from .config import BASE_DIR
from .defaults import (
    SAMPLE_DIRTY_CSV,
    SAMPLE_TEAM_MESSAGES,
    get_default_scenarios,
)

SEED_DATA_DIR = BASE_DIR / "app" / "seed_data"
SAMPLE_FILES_DIR = BASE_DIR / "sample_files"


def _normalize_scenario(raw: dict[str, Any]) -> dict[str, Any]:
    """Normalize both Part 1 (`metrics`/`contact_hint`) and Part 3 (`kpis`/`phone`) seed JSON schemas."""
    sc = dict(raw)
    if "metrics" not in sc and "kpis" in sc:
        sc["metrics"] = sc["kpis"]
    norm_members = []
    for tm in sc.get("team_members", []):
        m = dict(tm)
        if not m.get("contact_hint") and m.get("phone"):
            m["contact_hint"] = m["phone"]
        norm_members.append(m)
    sc["team_members"] = norm_members
    return sc


def load_all_scenarios() -> list[dict[str, Any]]:
    """
    Load scenarios from backend/app/seed_data/*.json if Part 3 provides them,
    falling back seamlessly to built-in defaults in defaults.py so there are
    zero Git conflicts and 100% out-of-the-box reliability.
    """
    by_slug: dict[str, dict[str, Any]] = {
        sc["slug"]: sc for sc in get_default_scenarios()
    }
    if SEED_DATA_DIR.exists():
        for json_file in sorted(SEED_DATA_DIR.glob("*.json")):
            try:
                data = json.loads(json_file.read_text(encoding="utf-8"))
                if isinstance(data, dict) and data.get("slug") and (data.get("metrics") or data.get("kpis")):
                    by_slug[data["slug"]] = _normalize_scenario(data)
            except Exception:
                continue

    ordered_slugs = ["kalamarket", "rayapars", "cafedidar"]
    result: list[dict[str, Any]] = []
    for s in ordered_slugs:
        if s in by_slug:
            result.append(by_slug.pop(s))
    result.extend(by_slug.values())
    return result


def get_scenario_by_slug(slug: str) -> dict[str, Any] | None:
    for sc in load_all_scenarios():
        if sc["slug"] == slug:
            return sc
    return None


def list_sample_files() -> list[dict[str, str]]:
    samples = [
        {
            "filename": "sample-sales-dirty-iran.csv",
            "title": "فایل فروش کثیف ایرانی (ارقام فارسی + ریال + ردیف تکراری/ناقص)",
            "type": "csv",
        },
        {
            "filename": "sample-team-messages.txt",
            "title": "پیام‌های نمونه تلگرام و واتساپ تیم (برای تست ادغام با اکسل)",
            "type": "txt",
        },
    ]
    if SAMPLE_FILES_DIR.exists():
        known = {s["filename"] for s in samples}
        for p in sorted(SAMPLE_FILES_DIR.iterdir()):
            if p.is_file() and p.name not in known:
                samples.append(
                    {
                        "filename": p.name,
                        "title": p.stem,
                        "type": p.suffix.lstrip(".") or "file",
                    }
                )
    return samples


def get_sample_file_bytes(filename: str) -> tuple[bytes, str] | None:
    safe_name = Path(filename).name
    if SAMPLE_FILES_DIR.exists():
        disk_path = SAMPLE_FILES_DIR / safe_name
        if disk_path.is_file():
            ctype = (
                "text/csv; charset=utf-8"
                if safe_name.endswith(".csv")
                else "text/plain; charset=utf-8"
            )
            return disk_path.read_bytes(), ctype

    if safe_name == "sample-sales-dirty-iran.csv":
        # UTF-8 with BOM so Persian opens cleanly in Microsoft Excel on Windows!
        return ("\ufeff" + SAMPLE_DIRTY_CSV).encode("utf-8"), "text/csv; charset=utf-8"
    if safe_name == "sample-team-messages.txt":
        return SAMPLE_TEAM_MESSAGES.encode("utf-8"), "text/plain; charset=utf-8"
    return None
