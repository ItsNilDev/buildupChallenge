from __future__ import annotations

import json
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterator

from .config import settings


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def init_db() -> None:
    settings.DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    with get_conn() as conn:
        conn.execute("PRAGMA journal_mode=WAL;")
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS chat_messages (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                role TEXT NOT NULL,
                content TEXT NOT NULL,
                mode TEXT NOT NULL DEFAULT 'mock',
                created_at TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS analysis_records (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                filename TEXT NOT NULL,
                file_type TEXT NOT NULL,
                summary TEXT NOT NULL,
                payload_json TEXT NOT NULL,
                mode TEXT NOT NULL DEFAULT 'mock',
                created_at TEXT NOT NULL
            )
            """
        )
        conn.commit()


@contextmanager
def get_conn() -> Iterator[sqlite3.Connection]:
    conn = sqlite3.connect(str(settings.DB_PATH), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    try:
        yield conn
    finally:
        conn.close()


def save_message(role: str, content: str, mode: str = "mock") -> int:
    with get_conn() as conn:
        cur = conn.execute(
            "INSERT INTO chat_messages (role, content, mode, created_at) VALUES (?, ?, ?, ?)",
            (role, content, mode, _now_iso()),
        )
        conn.commit()
        return int(cur.lastrowid)


def get_messages(limit: int = 50) -> list[dict[str, Any]]:
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT id, role, content, mode, created_at FROM chat_messages ORDER BY id DESC LIMIT ?",
            (limit,),
        ).fetchall()
    return [dict(r) for r in reversed(rows)]


def clear_messages() -> None:
    with get_conn() as conn:
        conn.execute("DELETE FROM chat_messages")
        conn.commit()


def save_record(
    filename: str,
    file_type: str,
    summary: str,
    payload: dict[str, Any],
    mode: str = "mock",
) -> int:
    with get_conn() as conn:
        cur = conn.execute(
            """
            INSERT INTO analysis_records (filename, file_type, summary, payload_json, mode, created_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (
                filename,
                file_type,
                summary,
                json.dumps(payload, ensure_ascii=False),
                mode,
                _now_iso(),
            ),
        )
        conn.commit()
        return int(cur.lastrowid)


def get_records(limit: int = 20) -> list[dict[str, Any]]:
    with get_conn() as conn:
        rows = conn.execute(
            """
            SELECT id, filename, file_type, summary, payload_json, mode, created_at
            FROM analysis_records ORDER BY id DESC LIMIT ?
            """,
            (limit,),
        ).fetchall()
    result = []
    for r in rows:
        item = dict(r)
        try:
            item["payload"] = json.loads(item.pop("payload_json"))
        except Exception:
            item["payload"] = {}
        result.append(item)
    return result


def backup_db(destination: Path) -> Path:
    """Safe online SQLite backup using Python's sqlite3 Backup API (WAL-safe)."""
    destination.parent.mkdir(parents=True, exist_ok=True)
    with get_conn() as src:
        dst = sqlite3.connect(str(destination))
        try:
            src.backup(dst)
        finally:
            dst.close()
    return destination
