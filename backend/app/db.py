from __future__ import annotations

import json
import sqlite3
import uuid
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterator

from .config import settings

SCHEMA_VERSION = 2


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _new_id(prefix: str = "") -> str:
    raw = uuid.uuid4().hex[:12]
    return f"{prefix}_{raw}" if prefix else raw


def _safe_json_loads(raw: str | None, default: Any) -> Any:
    if not raw:
        return default
    try:
        parsed = json.loads(raw)
        return parsed if isinstance(parsed, type(default)) else default
    except Exception:
        return default


@contextmanager
def get_conn() -> Iterator[sqlite3.Connection]:
    settings.DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(settings.DB_PATH), timeout=15.0, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    conn.execute("PRAGMA busy_timeout = 5000;")
    conn.execute("PRAGMA synchronous = NORMAL;")
    try:
        yield conn
    except Exception:
        try:
            conn.rollback()
        except Exception:
            pass
        raise
    finally:
        conn.close()


def checkpoint_wal() -> None:
    """Flush WAL cleanly on shutdown so the database file is self-contained."""
    try:
        if settings.DB_PATH.exists():
            with get_conn() as conn:
                conn.execute("PRAGMA wal_checkpoint(TRUNCATE);")
    except Exception:
        pass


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

        # ModirYar AI core tables
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS app_state (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS ops_snapshots (
                key TEXT PRIMARY KEY,
                payload_json TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS workspaces (
                id TEXT PRIMARY KEY,
                slug TEXT UNIQUE NOT NULL,
                name TEXT NOT NULL,
                industry TEXT NOT NULL DEFAULT 'ecommerce',
                industry_fa TEXT NOT NULL DEFAULT 'کسب‌وکار',
                currency TEXT NOT NULL DEFAULT 'تومان',
                anomaly_sensitivity REAL NOT NULL DEFAULT 1.8,
                iran_weekend_aware INTEGER NOT NULL DEFAULT 1,
                privacy_masking INTEGER NOT NULL DEFAULT 1,
                data_quality_score INTEGER NOT NULL DEFAULT 96,
                created_at TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS team_members (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                workspace_id TEXT NOT NULL,
                name TEXT NOT NULL,
                role TEXT NOT NULL,
                contact_hint TEXT DEFAULT '',
                FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS kpi_metrics (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                workspace_id TEXT NOT NULL,
                key TEXT NOT NULL,
                title TEXT NOT NULL,
                unit TEXT NOT NULL,
                direction TEXT NOT NULL DEFAULT 'UP_IS_GOOD',
                target_value REAL,
                weight REAL NOT NULL DEFAULT 1.0,
                UNIQUE(workspace_id, key),
                FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS metric_points (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                metric_id INTEGER NOT NULL,
                date TEXT NOT NULL,
                value REAL NOT NULL,
                breakdown_json TEXT DEFAULT '{}',
                UNIQUE(metric_id, date),
                FOREIGN KEY (metric_id) REFERENCES kpi_metrics(id) ON DELETE CASCADE
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS action_items (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                workspace_id TEXT NOT NULL,
                title TEXT NOT NULL,
                description TEXT NOT NULL DEFAULT '',
                rationale TEXT NOT NULL DEFAULT '',
                category TEXT NOT NULL DEFAULT 'عملیات',
                metric_key TEXT DEFAULT '',
                evidence_badge TEXT DEFAULT '',
                financial_impact_toman REAL NOT NULL DEFAULT 0,
                impact_score INTEGER NOT NULL DEFAULT 7,
                urgency_score INTEGER NOT NULL DEFAULT 7,
                priority_score INTEGER NOT NULL DEFAULT 70,
                priority_label TEXT NOT NULL DEFAULT 'HIGH',
                estimated_minutes INTEGER NOT NULL DEFAULT 20,
                assignee_name TEXT NOT NULL DEFAULT 'مدیر عملیات',
                assignee_role TEXT NOT NULL DEFAULT 'مسئول پیگیری',
                draft_messages_json TEXT NOT NULL DEFAULT '{}',
                status TEXT NOT NULL DEFAULT 'SUGGESTED',
                source TEXT NOT NULL DEFAULT 'AI',
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS briefings (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                workspace_id TEXT NOT NULL,
                health_score INTEGER NOT NULL,
                health_status TEXT NOT NULL,
                headline TEXT NOT NULL,
                highlights_json TEXT NOT NULL,
                risks_json TEXT NOT NULL,
                focus_of_day TEXT NOT NULL,
                whatsapp_text TEXT NOT NULL DEFAULT '',
                generated_by TEXT NOT NULL DEFAULT 'FALLBACK',
                created_at TEXT NOT NULL,
                FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS team_notes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                workspace_id TEXT NOT NULL,
                sender TEXT NOT NULL DEFAULT 'عضو تیم',
                channel TEXT NOT NULL DEFAULT 'تلگرام',
                content TEXT NOT NULL,
                created_at TEXT NOT NULL,
                FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS reports (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                workspace_id TEXT NOT NULL,
                title TEXT NOT NULL,
                period_type TEXT NOT NULL,
                content_json TEXT NOT NULL,
                created_at TEXT NOT NULL,
                FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS analyst_messages (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                workspace_id TEXT NOT NULL,
                role TEXT NOT NULL,
                content TEXT NOT NULL,
                metadata_json TEXT NOT NULL DEFAULT '{}',
                created_at TEXT NOT NULL,
                FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
            )
            """
        )

        # Deduplicate existing metric_points (if upgraded from v1 DB) before creating unique index
        conn.execute(
            """
            DELETE FROM metric_points
            WHERE id NOT IN (
                SELECT MAX(id) FROM metric_points GROUP BY metric_id, date
            )
            """
        )
        # Upgrade legacy non-unique index cleanly to a true UNIQUE index on (metric_id, date)
        conn.execute("DROP INDEX IF EXISTS idx_metric_points_metric_date")
        conn.execute(
            "CREATE UNIQUE INDEX IF NOT EXISTS idx_metric_points_metric_date_uniq ON metric_points(metric_id, date)"
        )
        conn.execute("CREATE INDEX IF NOT EXISTS idx_team_members_ws ON team_members(workspace_id)")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_kpi_metrics_ws ON kpi_metrics(workspace_id)")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_action_items_ws ON action_items(workspace_id)")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_briefings_ws ON briefings(workspace_id)")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_team_notes_ws ON team_notes(workspace_id)")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_reports_ws ON reports(workspace_id)")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_analyst_messages_ws ON analyst_messages(workspace_id)")
        conn.execute(f"PRAGMA user_version = {SCHEMA_VERSION};")
        conn.commit()


# ---------- Operational Snapshot Persistence (ModirYar Ops) ----------

def save_ops_snapshot(key: str, payload: dict[str, Any]) -> None:
    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO ops_snapshots (key, payload_json, updated_at)
            VALUES (?, ?, ?)
            ON CONFLICT(key) DO UPDATE SET payload_json = excluded.payload_json, updated_at = excluded.updated_at
            """,
            (key, json.dumps(payload, ensure_ascii=False), _now_iso()),
        )
        conn.commit()


def load_ops_snapshot(key: str) -> dict[str, Any] | None:
    try:
        with get_conn() as conn:
            row = conn.execute(
                "SELECT payload_json FROM ops_snapshots WHERE key = ?",
                (key,),
            ).fetchone()
        if not row:
            return None
        parsed = _safe_json_loads(row["payload_json"], {})
        return parsed if parsed else None
    except Exception:
        return None


def delete_ops_snapshot(key: str) -> None:
    try:
        with get_conn() as conn:
            conn.execute("DELETE FROM ops_snapshots WHERE key = ?", (key,))
            conn.commit()
    except Exception:
        pass


# ---------- App State & Workspaces ----------

def get_state(key: str, default: str | None = None) -> str | None:
    with get_conn() as conn:
        row = conn.execute("SELECT value FROM app_state WHERE key = ?", (key,)).fetchone()
    return row["value"] if row else default


def set_state(key: str, value: str) -> None:
    with get_conn() as conn:
        conn.execute(
            "INSERT INTO app_state (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
            (key, value),
        )
        conn.commit()


def _row_to_workspace(row: sqlite3.Row, team: list[dict[str, Any]] | None = None) -> dict[str, Any]:
    return {
        "id": row["id"],
        "slug": row["slug"],
        "name": row["name"],
        "industry": row["industry"],
        "industry_fa": row["industry_fa"],
        "currency": row["currency"],
        "anomaly_sensitivity": float(row["anomaly_sensitivity"]),
        "iran_weekend_aware": bool(row["iran_weekend_aware"]),
        "privacy_masking": bool(row["privacy_masking"]),
        "data_quality_score": int(row["data_quality_score"]),
        "created_at": row["created_at"],
        "team_members": team if team is not None else [],
    }


def list_workspaces() -> list[dict[str, Any]]:
    """Batch-fetch all workspaces and their team_members in 2 queries (zero N+1)."""
    with get_conn() as conn:
        rows = conn.execute("SELECT * FROM workspaces ORDER BY created_at ASC").fetchall()
        tm_rows = conn.execute(
            "SELECT id, workspace_id, name, role, contact_hint FROM team_members ORDER BY id ASC"
        ).fetchall()
    team_by_ws: dict[str, list[dict[str, Any]]] = {}
    for m in tm_rows:
        team_by_ws.setdefault(m["workspace_id"], []).append(
            {"id": m["id"], "name": m["name"], "role": m["role"], "contact_hint": m["contact_hint"]}
        )
    return [_row_to_workspace(r, team_by_ws.get(r["id"], [])) for r in rows]


def get_workspace(identifier: str | None = None) -> dict[str, Any] | None:
    """
    Resolve a workspace by explicit `id` or `slug`.
    CRITICAL FIX: If an explicit `identifier` is supplied and does NOT exist, return `None`
    instead of silently falling back to `kalamarket` (prevents accidental overwrite/corruption).
    Only falls back to active/kalamarket when `identifier` is None/empty.
    """
    explicit = (identifier or "").strip() if identifier is not None else ""
    with get_conn() as conn:
        row = None
        if explicit:
            row = conn.execute(
                "SELECT * FROM workspaces WHERE id = ? OR slug = ? LIMIT 1",
                (explicit, explicit),
            ).fetchone()
            if not row:
                return None
        else:
            active_id = get_state("active_workspace_id")
            if active_id:
                row = conn.execute(
                    "SELECT * FROM workspaces WHERE id = ? OR slug = ? LIMIT 1",
                    (active_id, active_id),
                ).fetchone()
            if not row:
                row = conn.execute(
                    "SELECT * FROM workspaces WHERE slug = 'kalamarket' LIMIT 1"
                ).fetchone()
            if not row:
                row = conn.execute("SELECT * FROM workspaces ORDER BY created_at ASC LIMIT 1").fetchone()
            if not row:
                return None

        members = [
            dict(m)
            for m in conn.execute(
                "SELECT id, name, role, contact_hint FROM team_members WHERE workspace_id = ? ORDER BY id ASC",
                (row["id"],),
            ).fetchall()
        ]
    return _row_to_workspace(row, members)


def update_workspace_settings(
    workspace_id: str,
    anomaly_sensitivity: float | None = None,
    iran_weekend_aware: bool | None = None,
    privacy_masking: bool | None = None,
    data_quality_score: int | None = None,
) -> dict[str, Any] | None:
    updates: list[str] = []
    params: list[Any] = []
    if anomaly_sensitivity is not None:
        updates.append("anomaly_sensitivity = ?")
        params.append(max(1.0, min(3.5, float(anomaly_sensitivity))))
    if iran_weekend_aware is not None:
        updates.append("iran_weekend_aware = ?")
        params.append(1 if iran_weekend_aware else 0)
    if privacy_masking is not None:
        updates.append("privacy_masking = ?")
        params.append(1 if privacy_masking else 0)
    if data_quality_score is not None:
        updates.append("data_quality_score = ?")
        params.append(max(0, min(100, int(data_quality_score))))
    if updates:
        params.append(workspace_id)
        with get_conn() as conn:
            conn.execute(
                f"UPDATE workspaces SET {', '.join(updates)} WHERE id = ?",
                params,
            )
            conn.commit()
    return get_workspace(workspace_id)


def replace_workspace_metrics(
    workspace_id: str,
    metrics: list[dict[str, Any]],
    *,
    data_quality_score: int | None = None,
    new_name: str | None = None,
) -> None:
    """
    Safely replace ONLY the KPIs & points of an existing workspace without deleting
    its team_members, team_notes, action_items, reports, or analyst chat history!
    """
    with get_conn() as conn:
        conn.execute("BEGIN IMMEDIATE;")
        if new_name and new_name.strip():
            conn.execute("UPDATE workspaces SET name = ? WHERE id = ?", (new_name.strip(), workspace_id))
        if data_quality_score is not None:
            conn.execute(
                "UPDATE workspaces SET data_quality_score = ? WHERE id = ?",
                (max(0, min(100, int(data_quality_score))), workspace_id),
            )
        conn.execute("DELETE FROM kpi_metrics WHERE workspace_id = ?", (workspace_id,))
        for m in metrics:
            cur = conn.execute(
                """
                INSERT INTO kpi_metrics (workspace_id, key, title, unit, direction, target_value, weight)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    workspace_id,
                    m["key"],
                    m["title"],
                    m["unit"],
                    m.get("direction", "UP_IS_GOOD"),
                    m.get("target_value"),
                    float(m.get("weight", 1.0)),
                ),
            )
            metric_id = int(cur.lastrowid)
            for pt in m.get("points", []):
                conn.execute(
                    """
                    INSERT INTO metric_points (metric_id, date, value, breakdown_json)
                    VALUES (?, ?, ?, ?)
                    ON CONFLICT(metric_id, date) DO UPDATE SET value = excluded.value, breakdown_json = excluded.breakdown_json
                    """,
                    (
                        metric_id,
                        pt["date"],
                        float(pt["value"]),
                        json.dumps(pt.get("breakdown", {}), ensure_ascii=False),
                    ),
                )
        conn.commit()


def seed_workspace_from_dict(
    sc: dict[str, Any],
    *,
    draft_builder: Any,
    priority_builder: Any,
    overwrite: bool = False,
) -> str:
    """Insert a complete scenario dict into SQLite atomically using BEGIN IMMEDIATE."""
    slug = sc["slug"]
    now = _now_iso()
    with get_conn() as conn:
        conn.execute("BEGIN IMMEDIATE;")
        existing = conn.execute("SELECT id FROM workspaces WHERE slug = ?", (slug,)).fetchone()
        if existing and not overwrite:
            conn.commit()
            return existing["id"]
        if existing and overwrite:
            ws_id = existing["id"]
            conn.execute("DELETE FROM workspaces WHERE id = ?", (ws_id,))
        else:
            ws_id = f"ws_{slug}"

        conn.execute(
            """
            INSERT INTO workspaces (
                id, slug, name, industry, industry_fa, currency,
                anomaly_sensitivity, iran_weekend_aware, privacy_masking,
                data_quality_score, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                ws_id,
                slug,
                sc["name"],
                sc.get("industry", "ecommerce"),
                sc.get("industry_fa", "کسب‌وکار"),
                sc.get("currency", "تومان"),
                float(sc.get("anomaly_sensitivity", 1.8)),
                1 if sc.get("iran_weekend_aware", True) else 0,
                1 if sc.get("privacy_masking", True) else 0,
                int(sc.get("data_quality_score", 95)),
                now,
            ),
        )

        for tm in sc.get("team_members", []):
            conn.execute(
                "INSERT INTO team_members (workspace_id, name, role, contact_hint) VALUES (?, ?, ?, ?)",
                (ws_id, tm["name"], tm["role"], tm.get("contact_hint", "")),
            )

        for m in sc.get("metrics", []):
            cur = conn.execute(
                """
                INSERT INTO kpi_metrics (workspace_id, key, title, unit, direction, target_value, weight)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    ws_id,
                    m["key"],
                    m["title"],
                    m["unit"],
                    m.get("direction", "UP_IS_GOOD"),
                    m.get("target_value"),
                    float(m.get("weight", 1.0)),
                ),
            )
            metric_id = int(cur.lastrowid)
            for pt in m.get("points", []):
                conn.execute(
                    """
                    INSERT INTO metric_points (metric_id, date, value, breakdown_json)
                    VALUES (?, ?, ?, ?)
                    ON CONFLICT(metric_id, date) DO UPDATE SET value = excluded.value, breakdown_json = excluded.breakdown_json
                    """,
                    (
                        metric_id,
                        pt["date"],
                        float(pt["value"]),
                        json.dumps(pt.get("breakdown", {}), ensure_ascii=False),
                    ),
                )

        for note in sc.get("team_notes", []):
            conn.execute(
                "INSERT INTO team_notes (workspace_id, sender, channel, content, created_at) VALUES (?, ?, ?, ?, ?)",
                (
                    ws_id,
                    note.get("sender", "عضو تیم"),
                    note.get("channel", "تلگرام"),
                    note["content"],
                    now,
                ),
            )

        for act in sc.get("initial_actions", []):
            p_score, p_label, _ = priority_builder(
                int(act.get("impact_score", 8)), int(act.get("urgency_score", 8))
            )
            drafts = act.get("draft_messages") or draft_builder(
                title=act["title"],
                assignee_name=act.get("assignee_name", "مسئول مربوطه"),
                rationale=act.get("rationale", ""),
            )
            conn.execute(
                """
                INSERT INTO action_items (
                    workspace_id, title, description, rationale, category,
                    metric_key, evidence_badge, financial_impact_toman,
                    impact_score, urgency_score, priority_score, priority_label,
                    estimated_minutes, assignee_name, assignee_role,
                    draft_messages_json, status, source, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    ws_id,
                    act["title"],
                    act.get("description", ""),
                    act.get("rationale", ""),
                    act.get("category", "عملیات"),
                    act.get("metric_key", ""),
                    act.get("evidence_badge", act.get("rationale", "")[:90]),
                    float(act.get("financial_impact_toman", 0)),
                    int(act.get("impact_score", 8)),
                    int(act.get("urgency_score", 8)),
                    p_score,
                    p_label,
                    int(act.get("estimated_minutes", 20)),
                    act.get("assignee_name", "مدیر عملیات"),
                    act.get("assignee_role", "مسئول پیگیری"),
                    json.dumps(drafts, ensure_ascii=False),
                    act.get("status", "SUGGESTED"),
                    act.get("source", "AI"),
                    now,
                    now,
                ),
            )

        conn.commit()
    return ws_id


# ---------- Metrics & Points ----------

def get_workspace_metrics(workspace_id: str) -> list[dict[str, Any]]:
    """Batch-fetch all metrics and metric_points for a workspace in 2 queries (zero N+1)."""
    with get_conn() as conn:
        m_rows = conn.execute(
            "SELECT * FROM kpi_metrics WHERE workspace_id = ? ORDER BY id ASC",
            (workspace_id,),
        ).fetchall()
        if not m_rows:
            return []
        metric_ids = [int(m["id"]) for m in m_rows]
        placeholders = ",".join("?" for _ in metric_ids)
        p_rows = conn.execute(
            f"""
            SELECT id, metric_id, date, value, breakdown_json
            FROM metric_points
            WHERE metric_id IN ({placeholders})
            ORDER BY metric_id ASC, date ASC, id ASC
            """,
            metric_ids,
        ).fetchall()

    pts_by_metric: dict[int, list[dict[str, Any]]] = {}
    for p in p_rows:
        pts_by_metric.setdefault(int(p["metric_id"]), []).append(
            {
                "id": p["id"],
                "date": p["date"],
                "value": float(p["value"]),
                "breakdown": _safe_json_loads(p["breakdown_json"], {}),
            }
        )

    return [
        {
            "id": m["id"],
            "workspace_id": m["workspace_id"],
            "key": m["key"],
            "title": m["title"],
            "unit": m["unit"],
            "direction": m["direction"],
            "target_value": float(m["target_value"]) if m["target_value"] is not None else None,
            "weight": float(m["weight"]),
            "points": pts_by_metric.get(int(m["id"]), []),
        }
        for m in m_rows
    ]


def update_latest_metric_point(
    workspace_id: str,
    metric_key: str,
    new_value: float,
    breakdown: dict[str, Any] | None = None,
) -> dict[str, Any] | None:
    with get_conn() as conn:
        m = conn.execute(
            "SELECT id, title, unit, direction FROM kpi_metrics WHERE workspace_id = ? AND key = ?",
            (workspace_id, metric_key),
        ).fetchone()
        if not m:
            return None
        latest = conn.execute(
            "SELECT id, date, value, breakdown_json FROM metric_points WHERE metric_id = ? ORDER BY date DESC, id DESC LIMIT 1",
            (m["id"],),
        ).fetchone()
        if not latest:
            return None
        bd_str = (
            json.dumps(breakdown, ensure_ascii=False)
            if breakdown is not None
            else latest["breakdown_json"]
        )
        conn.execute(
            "UPDATE metric_points SET value = ?, breakdown_json = ? WHERE id = ?",
            (float(new_value), bd_str, latest["id"]),
        )
        conn.commit()
        return {
            "metric_id": m["id"],
            "metric_key": metric_key,
            "title": m["title"],
            "unit": m["unit"],
            "date": latest["date"],
            "old_value": float(latest["value"]),
            "new_value": float(new_value),
        }


# ---------- Actions ----------

_PRIORITY_FA = {
    "URGENT": "فوری",
    "HIGH": "بالا",
    "MEDIUM": "متوسط",
    "LOW": "کم",
}


def _row_to_action(row: sqlite3.Row) -> dict[str, Any]:
    drafts = _safe_json_loads(row["draft_messages_json"], {})
    label = row["priority_label"]
    return {
        "id": row["id"],
        "workspace_id": row["workspace_id"],
        "title": row["title"],
        "description": row["description"],
        "rationale": row["rationale"],
        "category": row["category"],
        "metric_key": row["metric_key"],
        "evidence_badge": row["evidence_badge"],
        "financial_impact_toman": float(row["financial_impact_toman"]),
        "impact_score": int(row["impact_score"]),
        "urgency_score": int(row["urgency_score"]),
        "priority_score": int(row["priority_score"]),
        "priority_label": label,
        "priority_label_fa": _PRIORITY_FA.get(label, "متوسط"),
        "estimated_minutes": int(row["estimated_minutes"]),
        "assignee_name": row["assignee_name"],
        "assignee_role": row["assignee_role"],
        "draft_messages": drafts,
        "status": row["status"],
        "source": row["source"],
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
    }


def list_actions(
    workspace_id: str,
    status: str | None = None,
    priority: str | None = None,
    limit: int = 100,
) -> list[dict[str, Any]]:
    query = "SELECT * FROM action_items WHERE workspace_id = ?"
    params: list[Any] = [workspace_id]
    if status:
        query += " AND status = ?"
        params.append(status.upper())
    if priority:
        query += " AND priority_label = ?"
        params.append(priority.upper())
    query += " ORDER BY CASE status WHEN 'DONE' THEN 2 WHEN 'DISMISSED' THEN 3 ELSE 1 END, priority_score DESC, id DESC LIMIT ?"
    params.append(max(1, min(500, int(limit))))
    with get_conn() as conn:
        rows = conn.execute(query, params).fetchall()
    return [_row_to_action(r) for r in rows]


def create_action(workspace_id: str, data: dict[str, Any]) -> dict[str, Any]:
    now = _now_iso()
    with get_conn() as conn:
        cur = conn.execute(
            """
            INSERT INTO action_items (
                workspace_id, title, description, rationale, category,
                metric_key, evidence_badge, financial_impact_toman,
                impact_score, urgency_score, priority_score, priority_label,
                estimated_minutes, assignee_name, assignee_role,
                draft_messages_json, status, source, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                workspace_id,
                data["title"],
                data.get("description", ""),
                data.get("rationale", ""),
                data.get("category", "عملیات"),
                data.get("metric_key", ""),
                data.get("evidence_badge", ""),
                float(data.get("financial_impact_toman", 0)),
                int(data.get("impact_score", 7)),
                int(data.get("urgency_score", 7)),
                int(data.get("priority_score", 70)),
                data.get("priority_label", "HIGH"),
                int(data.get("estimated_minutes", 20)),
                data.get("assignee_name", "مسئول پیگیری"),
                data.get("assignee_role", "عملیات"),
                json.dumps(data.get("draft_messages", {}), ensure_ascii=False),
                data.get("status", "SUGGESTED"),
                data.get("source", "AI"),
                now,
                now,
            ),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM action_items WHERE id = ?", (cur.lastrowid,)).fetchone()
    return _row_to_action(row)


def update_action(action_id: int, fields: dict[str, Any]) -> dict[str, Any] | None:
    allowed = {
        "title",
        "description",
        "status",
        "assignee_name",
        "assignee_role",
        "impact_score",
        "urgency_score",
        "priority_score",
        "priority_label",
        "draft_messages_json",
    }
    sets: list[str] = []
    params: list[Any] = []
    for k, v in fields.items():
        if k in allowed and v is not None:
            sets.append(f"{k} = ?")
            params.append(v)
    if not sets:
        with get_conn() as conn:
            row = conn.execute("SELECT * FROM action_items WHERE id = ?", (action_id,)).fetchone()
        return _row_to_action(row) if row else None

    sets.append("updated_at = ?")
    params.append(_now_iso())
    params.append(action_id)
    with get_conn() as conn:
        conn.execute(f"UPDATE action_items SET {', '.join(sets)} WHERE id = ?", params)
        conn.commit()
        row = conn.execute("SELECT * FROM action_items WHERE id = ?", (action_id,)).fetchone()
    return _row_to_action(row) if row else None


def batch_update_action_priorities(updates: list[tuple[int, int, int, int, str]]) -> int:
    """Update multiple action priority fields in a single SQLite transaction."""
    if not updates:
        return 0
    now = _now_iso()
    with get_conn() as conn:
        for action_id, imp, urg, p_score, p_label in updates:
            conn.execute(
                """
                UPDATE action_items
                SET impact_score = ?, urgency_score = ?, priority_score = ?, priority_label = ?, updated_at = ?
                WHERE id = ?
                """,
                (imp, urg, p_score, p_label, now, action_id),
            )
        conn.commit()
    return len(updates)


def get_action(action_id: int) -> dict[str, Any] | None:
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM action_items WHERE id = ?", (action_id,)).fetchone()
    return _row_to_action(row) if row else None


# ---------- Briefings ----------

def save_briefing(workspace_id: str, brief: dict[str, Any]) -> dict[str, Any]:
    now = _now_iso()
    with get_conn() as conn:
        cur = conn.execute(
            """
            INSERT INTO briefings (
                workspace_id, health_score, health_status, headline,
                highlights_json, risks_json, focus_of_day, whatsapp_text,
                generated_by, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                workspace_id,
                int(brief["health_score"]),
                brief["health_status"],
                brief["headline"],
                json.dumps(brief["highlights"], ensure_ascii=False),
                json.dumps(brief["risks"], ensure_ascii=False),
                brief["focus_of_day"],
                brief.get("whatsapp_text", ""),
                brief.get("generated_by", "FALLBACK"),
                now,
            ),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM briefings WHERE id = ?", (cur.lastrowid,)).fetchone()
    return _row_to_briefing(row)


def _row_to_briefing(row: sqlite3.Row) -> dict[str, Any]:
    return {
        "id": row["id"],
        "workspace_id": row["workspace_id"],
        "health_score": int(row["health_score"]),
        "health_status": row["health_status"],
        "headline": row["headline"],
        "highlights": _safe_json_loads(row["highlights_json"], []),
        "risks": _safe_json_loads(row["risks_json"], []),
        "focus_of_day": row["focus_of_day"],
        "whatsapp_text": row["whatsapp_text"],
        "generated_by": row["generated_by"],
        "created_at": row["created_at"],
    }


def get_latest_briefing(workspace_id: str) -> dict[str, Any] | None:
    with get_conn() as conn:
        row = conn.execute(
            "SELECT * FROM briefings WHERE workspace_id = ? ORDER BY id DESC LIMIT 1",
            (workspace_id,),
        ).fetchone()
    return _row_to_briefing(row) if row else None


# ---------- Team Notes ----------

def list_team_notes(workspace_id: str, limit: int = 20) -> list[dict[str, Any]]:
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT id, workspace_id, sender, channel, content, created_at FROM team_notes WHERE workspace_id = ? ORDER BY id DESC LIMIT ?",
            (workspace_id, max(1, min(200, int(limit)))),
        ).fetchall()
    return [dict(r) for r in rows]


def add_team_notes_batch(workspace_id: str, notes: list[dict[str, str]]) -> list[dict[str, Any]]:
    """Insert multiple team notes in a single transaction."""
    if not notes:
        return []
    now = _now_iso()
    saved: list[dict[str, Any]] = []
    with get_conn() as conn:
        for m in notes:
            cur = conn.execute(
                "INSERT INTO team_notes (workspace_id, sender, channel, content, created_at) VALUES (?, ?, ?, ?, ?)",
                (workspace_id, m["sender"], m["channel"], m["content"], now),
            )
            row = conn.execute("SELECT * FROM team_notes WHERE id = ?", (cur.lastrowid,)).fetchone()
            saved.append(dict(row))
        conn.commit()
    return saved


def add_team_note(workspace_id: str, sender: str, channel: str, content: str) -> dict[str, Any]:
    return add_team_notes_batch(
        workspace_id, [{"sender": sender, "channel": channel, "content": content}]
    )[0]


# ---------- Reports ----------

def save_report(workspace_id: str, title: str, period_type: str, content: dict[str, Any]) -> dict[str, Any]:
    now = _now_iso()
    with get_conn() as conn:
        cur = conn.execute(
            "INSERT INTO reports (workspace_id, title, period_type, content_json, created_at) VALUES (?, ?, ?, ?, ?)",
            (workspace_id, title, period_type, json.dumps(content, ensure_ascii=False), now),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM reports WHERE id = ?", (cur.lastrowid,)).fetchone()
    return _row_to_report(row)


def _row_to_report(row: sqlite3.Row) -> dict[str, Any]:
    data = _safe_json_loads(row["content_json"], {})
    data["id"] = row["id"]
    data["workspace_id"] = row["workspace_id"]
    data["title"] = row["title"]
    data["period_type"] = row["period_type"]
    data["created_at"] = row["created_at"]
    return data


def list_reports(workspace_id: str, limit: int = 20) -> list[dict[str, Any]]:
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM reports WHERE workspace_id = ? ORDER BY id DESC LIMIT ?",
            (workspace_id, max(1, min(100, int(limit)))),
        ).fetchall()
    return [_row_to_report(r) for r in rows]


def get_report(report_id: int) -> dict[str, Any] | None:
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM reports WHERE id = ?", (report_id,)).fetchone()
    return _row_to_report(row) if row else None


# ---------- Analyst Chat History ----------

def save_analyst_message(
    workspace_id: str,
    role: str,
    content: str,
    metadata: dict[str, Any] | None = None,
) -> dict[str, Any]:
    now = _now_iso()
    with get_conn() as conn:
        cur = conn.execute(
            "INSERT INTO analyst_messages (workspace_id, role, content, metadata_json, created_at) VALUES (?, ?, ?, ?, ?)",
            (workspace_id, role, content, json.dumps(metadata or {}, ensure_ascii=False), now),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM analyst_messages WHERE id = ?", (cur.lastrowid,)).fetchone()
    return _row_to_analyst_msg(row)


def _row_to_analyst_msg(row: sqlite3.Row) -> dict[str, Any]:
    return {
        "id": row["id"],
        "workspace_id": row["workspace_id"],
        "role": row["role"],
        "content": row["content"],
        "metadata": _safe_json_loads(row["metadata_json"], {}),
        "created_at": row["created_at"],
    }


def list_analyst_messages(workspace_id: str, limit: int = 40) -> list[dict[str, Any]]:
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM analyst_messages WHERE workspace_id = ? ORDER BY id DESC LIMIT ?",
            (workspace_id, max(1, min(200, int(limit)))),
        ).fetchall()
    return [_row_to_analyst_msg(r) for r in reversed(rows)]


def clear_analyst_messages(workspace_id: str) -> None:
    with get_conn() as conn:
        conn.execute("DELETE FROM analyst_messages WHERE workspace_id = ?", (workspace_id,))
        conn.commit()


# ---------- Safe WAL Backup ----------

def backup_db(destination: Path) -> Path:
    destination.parent.mkdir(parents=True, exist_ok=True)
    with get_conn() as src:
        dst = sqlite3.connect(str(destination))
        try:
            src.backup(dst)
        finally:
            dst.close()
    return destination
