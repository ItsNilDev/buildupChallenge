from __future__ import annotations

import uuid
from contextlib import asynccontextmanager
from typing import Any, Literal

from fastapi import Depends, FastAPI, File, Form, HTTPException, Query, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from . import ai_client, db, ops_routes, seed_loader
from .ai import orchestrator
from .ai.privacy_shield import build_privacy_preview
from .analytics.data_hygiene import (
    correlate_messages_with_metrics,
    process_uploaded_business_file,
    split_raw_team_messages,
)
from .analytics.engine import (
    compute_priority,
    evaluate_workspace,
    run_what_if_simulation,
)
from .config import (
    BASE_DIR,
    get_allowed_cors_origins,
    persist_ai_config,
    sanitize_env_value,
    settings,
)
from .persian import format_metric_value, format_percent_signed, today_jalali_str
from .security import (
    MAX_IMPORT_BYTES,
    ai_rate_limiter,
    read_upload_limited,
    require_admin_if_configured,
)


def _ensure_seeded() -> None:
    scenarios = seed_loader.load_all_scenarios()
    first_ws_id: str | None = None
    for sc in scenarios:
        ws_id = db.seed_workspace_from_dict(
            sc,
            draft_builder=orchestrator.build_three_tone_drafts,
            priority_builder=compute_priority,
            overwrite=False,
        )
        if first_ws_id is None:
            first_ws_id = ws_id
    if first_ws_id and not db.get_state("active_workspace_id"):
        db.set_state("active_workspace_id", first_ws_id)


@asynccontextmanager
async def lifespan(_: FastAPI):
    db.init_db()
    _ensure_seeded()
    ops_routes.ops_engine.try_restore_state()
    yield
    await ai_client.close_all_ai_clients()
    db.checkpoint_wal()


app = FastAPI(
    title="ModirYar AI (مدیریار) — Executive Command Center API",
    version="2.2.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=get_allowed_cors_origins(),
    allow_credentials=False,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization", "X-Admin-Token"],
)

app.include_router(ops_routes.router)


# ---------- Helper ----------

def _resolve_workspace(workspace_id: str | None = None) -> dict[str, Any]:
    """
    Resolve a workspace cleanly:
    - If `workspace_id` is explicitly provided and NOT found -> raise 404 (NEVER fall back to kalamarket!).
    - If `workspace_id` is None -> seed if DB is empty and return active/default workspace.
    """
    ws = db.get_workspace(workspace_id)
    if not ws and workspace_id is None:
        _ensure_seeded()
        ws = db.get_workspace(None)
    if not ws:
        raise HTTPException(status_code=404, detail="فضای کاری مورد نظر یافت نشد.")
    return ws


def _eval_current(ws: dict[str, Any]) -> tuple[dict[str, Any], list[dict[str, Any]], list[dict[str, Any]]]:
    raw_metrics = db.get_workspace_metrics(ws["id"])
    actions = db.list_actions(ws["id"])
    notes = db.list_team_notes(ws["id"])
    evaluation = evaluate_workspace(ws, raw_metrics, actions)
    return evaluation, actions, notes


# ---------- Request Models ----------

class SwitchWorkspaceRequest(BaseModel):
    workspace_id: str = Field(..., min_length=1, max_length=100)


class WorkspaceOnlyRequest(BaseModel):
    workspace_id: str | None = Field(default=None, max_length=100)


class SimulateAnomalyRequest(BaseModel):
    workspace_id: str | None = Field(default=None, max_length=100)
    metric_key: str = Field(default="revenue", min_length=1, max_length=80)
    drop_percent: float = Field(default=30.0, ge=5.0, le=85.0)


class CreateActionRequest(BaseModel):
    workspace_id: str | None = Field(default=None, max_length=100)
    title: str = Field(..., min_length=2, max_length=240)
    description: str = Field(default="", max_length=2000)
    rationale: str = Field(default="", max_length=1000)
    category: str = Field(default="عملیات", max_length=60)
    metric_key: str = Field(default="", max_length=80)
    evidence_badge: str = Field(default="", max_length=240)
    financial_impact_toman: float = Field(default=0.0, ge=0.0, le=1e15)
    impact_score: float = Field(default=7.0, ge=1.0, le=10.0)
    urgency_score: float = Field(default=7.0, ge=1.0, le=10.0)
    estimated_minutes: int = Field(default=20, ge=5, le=480)
    assignee_name: str = Field(default="مسئول پیگیری", max_length=100)
    assignee_role: str = Field(default="عملیات", max_length=100)
    draft_message: str | None = Field(default=None, max_length=2000)
    status: Literal["SUGGESTED", "APPROVED", "IN_PROGRESS", "DONE", "DISMISSED"] = "SUGGESTED"


class UpdateActionRequest(BaseModel):
    workspace_id: str | None = Field(default=None, max_length=100)
    status: Literal["SUGGESTED", "APPROVED", "IN_PROGRESS", "DONE", "DISMISSED"] | None = None
    title: str | None = Field(default=None, min_length=2, max_length=240)
    description: str | None = Field(default=None, max_length=2000)
    assignee_name: str | None = Field(default=None, max_length=100)
    assignee_role: str | None = Field(default=None, max_length=100)
    impact_score: float | None = Field(default=None, ge=1.0, le=10.0)
    urgency_score: float | None = Field(default=None, ge=1.0, le=10.0)


class CorrelateRequest(BaseModel):
    workspace_id: str | None = Field(default=None, max_length=100)
    sender: str = Field(default="گزارش تیم", max_length=100)
    channel: str = Field(default="تلگرام", max_length=40)
    raw_messages: str = Field(..., min_length=3, max_length=6000)


class SimulatorRequest(BaseModel):
    workspace_id: str | None = Field(default=None, max_length=100)
    use_ops_baseline: bool = False
    cost_shock_pct: float = Field(default=0.0, ge=-20.0, le=50.0)
    discount_pct: float = Field(default=0.0, ge=0.0, le=35.0)
    ad_budget_change_pct: float = Field(default=0.0, ge=-50.0, le=100.0)
    conversion_boost_pct: float = Field(default=0.0, ge=-30.0, le=50.0)
    receivables_recovery_pct: float = Field(default=0.0, ge=0.0, le=100.0)


class AnalystChatRequest(BaseModel):
    workspace_id: str | None = Field(default=None, max_length=100)
    message: str = Field(..., min_length=1, max_length=4000)
    kpi_key: str | None = Field(default=None, max_length=80)
    model: str | None = Field(default=None, max_length=120)
    context_scope: Literal["auto", "ops", "workspace"] = "auto"


class CreateReportRequest(BaseModel):
    workspace_id: str | None = Field(default=None, max_length=100)
    period_type: Literal["DAILY", "WEEKLY", "BOARD"] = "DAILY"


class UpdateSettingsRequest(BaseModel):
    workspace_id: str | None = Field(default=None, max_length=100)
    anomaly_sensitivity: float | None = Field(default=None, ge=1.0, le=3.5)
    iran_weekend_aware: bool | None = None
    privacy_masking: bool | None = None
    ai_model: str | None = Field(default=None, max_length=120)


class TestAIRequest(BaseModel):
    api_key: str | None = Field(default=None, max_length=512)
    base_url: str | None = Field(default=None, max_length=256)
    model: str | None = Field(default=None, max_length=120)
    # Safe default: testing connection does NOT overwrite server .env unless explicitly requested!
    activate: bool = False


# ---------- 0. Health (Zero filesystem leakage) ----------

@app.get("/api/health")
async def health() -> dict[str, Any]:
    ws = db.get_workspace()
    return {
        "status": "ok",
        "app": "ModirYar AI",
        "mode": "live" if settings.is_live_ai else "mock",
        "ai_base_url": settings.AI_BASE_URL,
        "ai_model": settings.AI_MODEL,
        "has_api_key": bool(settings.AI_API_KEY),
        "auto_fallback": settings.AUTO_FALLBACK_ON_ERROR,
        "active_workspace_id": ws["id"] if ws else None,
        "today_jalali": today_jalali_str(),
    }


# ---------- 1. Workspaces ----------

@app.get("/api/workspaces")
async def list_workspaces() -> dict[str, Any]:
    ws_list = db.list_workspaces()
    active = db.get_workspace()
    return {
        "active_workspace_id": active["id"] if active else None,
        "workspaces": ws_list,
    }


@app.post("/api/workspaces/switch")
async def switch_workspace(req: SwitchWorkspaceRequest) -> dict[str, Any]:
    ws = db.get_workspace(req.workspace_id)
    if not ws:
        raise HTTPException(status_code=404, detail="سناریوی انتخاب‌شده یافت نشد.")
    db.set_state("active_workspace_id", ws["id"])
    return {"ok": True, "workspace": ws}


# ---------- 2. Executive Command Center Overview & Briefing ----------

@app.get("/api/overview")
async def get_overview(workspace_id: str | None = Query(default=None)) -> dict[str, Any]:
    ws = _resolve_workspace(workspace_id)
    evaluation, actions, notes = _eval_current(ws)
    correlations = correlate_messages_with_metrics(
        notes, evaluation["metrics"], ws.get("team_members", [])
    )

    # Idempotent GET: never trigger a live paid LLM call on GET; compute deterministic brief lazily if absent
    brief = db.get_latest_briefing(ws["id"])
    if not brief:
        det_brief = orchestrator.build_deterministic_morning_brief(ws, evaluation, correlations)
        brief = db.save_briefing(ws["id"], det_brief)

    kpis_compact = [
        {k: v for k, v in m.items() if k not in {"points", "anomalies"}}
        for m in evaluation["metrics"]
    ]
    open_actions = [a for a in actions if a["status"] not in {"DONE", "DISMISSED"}]

    return {
        "workspace": ws,
        "today_jalali": today_jalali_str(),
        "ai_status": {
            "mode": "live" if settings.is_live_ai else "mock",
            "model": settings.AI_MODEL,
            "has_api_key": bool(settings.AI_API_KEY),
            "privacy_masking": ws["privacy_masking"],
        },
        "health": evaluation["health"],
        "brief": brief,
        "kpis": kpis_compact,
        "top_anomalies": evaluation["top_anomalies"][:5],
        "top_actions": open_actions[:3] if open_actions else actions[:3],
        "team_notes": notes[:6],
        "correlations": correlations[:4],
    }


@app.post("/api/briefing/generate", dependencies=[Depends(require_admin_if_configured)])
async def generate_briefing(
    request: Request,
    req: WorkspaceOnlyRequest | None = None,
) -> dict[str, Any]:
    ai_rate_limiter.check(request, bucket="briefing")
    ws = _resolve_workspace(req.workspace_id if req else None)
    evaluation, _, notes = _eval_current(ws)
    correlations = correlate_messages_with_metrics(
        notes, evaluation["metrics"], ws.get("team_members", [])
    )
    gen = await orchestrator.generate_morning_brief(ws, evaluation, notes, correlations)
    saved_brief = db.save_briefing(ws["id"], gen["brief"])

    # Review-First security: return LLM suggested_actions for explicit manager review
    # instead of silently auto-inserting unverified prompt-injected actions into SQLite!
    return {
        "brief": saved_brief,
        "suggested_actions": gen.get("suggested_actions", [])[:3],
        "new_actions_count": 0,
        "mode": gen["mode"],
        "privacy_masked": gen["privacy_masked"],
        "fallback_reason": gen["fallback_reason"],
    }


# ---------- 3. Metrics, Anomalies & Live Demo Crisis Injection ----------

@app.get("/api/metrics")
async def get_metrics(workspace_id: str | None = Query(default=None)) -> dict[str, Any]:
    ws = _resolve_workspace(workspace_id)
    evaluation, _, _ = _eval_current(ws)
    return {
        "workspace_id": ws["id"],
        "workspace_name": ws["name"],
        "iran_weekend_aware": ws["iran_weekend_aware"],
        "anomaly_sensitivity": ws["anomaly_sensitivity"],
        "health": evaluation["health"],
        "metrics": evaluation["metrics"],
        "top_anomalies": evaluation["top_anomalies"],
    }


@app.post("/api/metrics/simulate-anomaly", dependencies=[Depends(require_admin_if_configured)])
async def simulate_anomaly(req: SimulateAnomalyRequest) -> dict[str, Any]:
    ws = _resolve_workspace(req.workspace_id)
    raw_metrics = db.get_workspace_metrics(ws["id"])
    # Strict lookup: raise 404 if metric_key does not exist instead of silently mutating `revenue`!
    target = next((m for m in raw_metrics if m["key"] == req.metric_key), None)
    if not target or not target["points"]:
        raise HTTPException(
            status_code=404,
            detail=f"شاخص «{req.metric_key}» در این فضای کاری یافت نشد.",
        )

    prior = [p["value"] for p in target["points"][:-1][-10:]] or [target["points"][-1]["value"]]
    base_avg = sum(prior) / len(prior)
    if target["direction"] == "UP_IS_GOOD":
        new_val = round(max(0.1, base_avg * (1.0 - req.drop_percent / 100.0)), 2)
    else:
        new_val = round(base_avg * (1.0 + req.drop_percent / 100.0), 2)

    latest_bd = dict(target["points"][-1].get("breakdown") or {})
    latest_bd["بحران شبیه‌سازی‌شده (تست زنده)"] = new_val
    db.update_latest_metric_point(ws["id"], target["key"], new_val, breakdown=latest_bd)

    evaluation, _, notes = _eval_current(ws)
    em = next((m for m in evaluation["metrics"] if m["key"] == target["key"]), None)
    p_score, p_label, _ = compute_priority(10, 10)
    team = ws.get("team_members", [])
    assignee = team[0] if team else {"name": "مدیر عملیات", "role": "عملیات"}
    act_title = f"واکنش اضطراری به ناهنجاری ناگهانی «{target['title']}» ({format_percent_signed(em['change_percent'] if em else -req.drop_percent)})"
    rationale = em["evidence_badge"] if em else f"افت {req.drop_percent}٪ در {target['title']}"
    created_action = db.create_action(
        ws["id"],
        {
            "title": act_title,
            "description": f"مقدار «{target['title']}» به‌طور ناگهانی به {format_metric_value(new_val, target['unit'])} تغییر کرد و خارج از باند نرمال آماری است.",
            "rationale": rationale,
            "category": "عملیات",
            "metric_key": target["key"],
            "evidence_badge": rationale,
            "financial_impact_toman": round(abs(base_avg - new_val)) if target["unit"] == "تومان" else 15_000_000,
            "impact_score": 10,
            "urgency_score": 10,
            "priority_score": p_score,
            "priority_label": p_label,
            "estimated_minutes": 15,
            "assignee_name": assignee["name"],
            "assignee_role": assignee["role"],
            "draft_messages": orchestrator.build_three_tone_drafts(act_title, assignee["name"], rationale),
            "status": "SUGGESTED",
            "source": "AI",
        },
    )

    correlations = correlate_messages_with_metrics(notes, evaluation["metrics"], team)
    det_brief = orchestrator.build_deterministic_morning_brief(ws, evaluation, correlations)
    db.save_briefing(ws["id"], det_brief)

    evaluation2, _, _ = _eval_current(ws)
    anomaly_out = em["anomalies"][-1] if (em and em["anomalies"]) else (evaluation2["top_anomalies"][0] if evaluation2["top_anomalies"] else {})

    return {
        "ok": True,
        "metric_key": target["key"],
        "new_value": new_val,
        "formatted_value": format_metric_value(new_val, target["unit"]),
        "anomaly": anomaly_out,
        "created_action": created_action,
        "health": evaluation2["health"],
    }


@app.post("/api/metrics/reset-scenario", dependencies=[Depends(require_admin_if_configured)])
async def reset_scenario(req: WorkspaceOnlyRequest | None = None) -> dict[str, Any]:
    ws = _resolve_workspace(req.workspace_id if req else None)
    sc = seed_loader.get_scenario_by_slug(ws["slug"])
    if not sc:
        raise HTTPException(status_code=400, detail="این فضای کاری سفارشی است و سناریوی پایه ندارد.")
    ws_id = db.seed_workspace_from_dict(
        sc,
        draft_builder=orchestrator.build_three_tone_drafts,
        priority_builder=compute_priority,
        overwrite=True,
    )
    db.set_state("active_workspace_id", ws_id)
    new_ws = _resolve_workspace(ws_id)
    evaluation, _, _ = _eval_current(new_ws)
    return {"ok": True, "workspace": new_ws, "health": evaluation["health"]}


# ---------- 4. Review-First Action Queue ----------

@app.get("/api/actions")
async def get_actions(
    workspace_id: str | None = Query(default=None),
    status: str | None = Query(default=None),
    priority: str | None = Query(default=None),
    limit: int = Query(default=100, ge=1, le=500),
) -> dict[str, Any]:
    ws = _resolve_workspace(workspace_id)
    actions = db.list_actions(ws["id"], status=status, priority=priority, limit=limit)
    evaluation, _, _ = _eval_current(ws)
    return {"actions": actions, "health": evaluation["health"]}


@app.post("/api/actions", dependencies=[Depends(require_admin_if_configured)])
async def post_action(req: CreateActionRequest) -> dict[str, Any]:
    ws = _resolve_workspace(req.workspace_id)
    imp_int = int(round(req.impact_score))
    urg_int = int(round(req.urgency_score))
    p_score, p_label, _ = compute_priority(imp_int, urg_int)
    drafts = orchestrator.build_three_tone_drafts(
        req.title, req.assignee_name, req.rationale or req.evidence_badge
    )
    if req.draft_message:
        drafts["formal"] = req.draft_message
    created = db.create_action(
        ws["id"],
        {
            "title": req.title,
            "description": req.description,
            "rationale": req.rationale or "ثبت‌شده توسط مدیر",
            "category": req.category,
            "metric_key": req.metric_key,
            "evidence_badge": req.evidence_badge or "منبع: ثبت دستی مدیر",
            "financial_impact_toman": req.financial_impact_toman,
            "impact_score": imp_int,
            "urgency_score": urg_int,
            "priority_score": p_score,
            "priority_label": p_label,
            "estimated_minutes": req.estimated_minutes,
            "assignee_name": req.assignee_name,
            "assignee_role": req.assignee_role,
            "draft_messages": drafts,
            "status": req.status,
            "source": "MANUAL",
        },
    )
    evaluation, _, _ = _eval_current(ws)
    return {"action": created, "health": evaluation["health"]}


@app.patch("/api/actions/{action_id}", dependencies=[Depends(require_admin_if_configured)])
async def patch_action(
    action_id: int,
    req: UpdateActionRequest,
    workspace_id: str | None = Query(default=None),
) -> dict[str, Any]:
    existing = db.get_action(action_id)
    if not existing:
        raise HTTPException(status_code=404, detail="کارت اقدام یافت نشد.")

    # IDOR guard: if caller specifies workspace_id (query or body), enforce ownership!
    requested_ws = workspace_id or req.workspace_id
    if requested_ws:
        resolved_req_ws = db.get_workspace(requested_ws)
        if not resolved_req_ws or resolved_req_ws["id"] != existing["workspace_id"]:
            raise HTTPException(status_code=404, detail="کارت اقدام در فضای کاری انتخاب‌شده یافت نشد.")

    fields: dict[str, Any] = {}
    if req.status is not None:
        fields["status"] = req.status
    if req.title is not None:
        fields["title"] = req.title
    if req.description is not None:
        fields["description"] = req.description
    if req.assignee_name is not None:
        fields["assignee_name"] = req.assignee_name
    if req.assignee_role is not None:
        fields["assignee_role"] = req.assignee_role

    imp = int(round(req.impact_score)) if req.impact_score is not None else existing["impact_score"]
    urg = int(round(req.urgency_score)) if req.urgency_score is not None else existing["urgency_score"]
    if req.impact_score is not None or req.urgency_score is not None:
        p_score, p_label, _ = compute_priority(imp, urg)
        fields["impact_score"] = imp
        fields["urgency_score"] = urg
        fields["priority_score"] = p_score
        fields["priority_label"] = p_label

    updated = db.update_action(action_id, fields)
    ws = _resolve_workspace(existing["workspace_id"])
    evaluation, _, _ = _eval_current(ws)
    return {"action": updated, "health": evaluation["health"]}


@app.post("/api/actions/reprioritize", dependencies=[Depends(require_admin_if_configured)])
async def reprioritize_actions(req: WorkspaceOnlyRequest | None = None) -> dict[str, Any]:
    ws = _resolve_workspace(req.workspace_id if req else None)
    evaluation, actions, _ = _eval_current(ws)
    status_by_metric = {m["key"]: m["status"] for m in evaluation["metrics"]}

    batch: list[tuple[int, int, int, int, str]] = []
    for act in actions:
        if act["status"] in {"DONE", "DISMISSED"}:
            continue
        m_status = status_by_metric.get(act.get("metric_key", ""), "NORMAL")
        new_urg = act["urgency_score"]
        new_imp = act["impact_score"]
        if m_status == "CRITICAL":
            new_urg = max(new_urg, 9)
            new_imp = max(new_imp, 9)
        elif m_status == "WARNING":
            new_urg = max(new_urg, 8)
        elif act["financial_impact_toman"] >= 20_000_000:
            new_imp = max(new_imp, 9)

        p_score, p_label, _ = compute_priority(new_imp, new_urg)
        if p_score != act["priority_score"] or p_label != act["priority_label"]:
            batch.append((act["id"], new_imp, new_urg, p_score, p_label))

    updated_count = db.batch_update_action_priorities(batch)
    refreshed = db.list_actions(ws["id"])
    return {"actions": refreshed, "updated_count": updated_count}


# ---------- 5. Cross-Source Context Correlator (Excel + Team Messages) ----------

@app.get("/api/context/notes")
async def get_team_notes(workspace_id: str | None = Query(default=None)) -> dict[str, Any]:
    ws = _resolve_workspace(workspace_id)
    notes = db.list_team_notes(ws["id"])
    evaluation, _, _ = _eval_current(ws)
    correlations = correlate_messages_with_metrics(
        notes, evaluation["metrics"], ws.get("team_members", [])
    )
    return {"notes": notes, "correlations": correlations}


@app.post("/api/context/correlate")
async def correlate_context(req: CorrelateRequest) -> dict[str, Any]:
    ws = _resolve_workspace(req.workspace_id)
    parsed_msgs = split_raw_team_messages(
        req.raw_messages, default_sender=req.sender, default_channel=req.channel
    )
    saved_notes = db.add_team_notes_batch(ws["id"], parsed_msgs)

    all_notes = db.list_team_notes(ws["id"])
    evaluation, _, _ = _eval_current(ws)
    correlations = correlate_messages_with_metrics(
        saved_notes, evaluation["metrics"], ws.get("team_members", [])
    )
    if not correlations:
        correlations = correlate_messages_with_metrics(
            all_notes, evaluation["metrics"], ws.get("team_members", [])
        )

    if correlations:
        summary = (
            f"موتور تطبیق چندمنبعی، {len(correlations)} ارتباط مستقیم بین پیام‌های تیم و ناهنجاری‌های عددی شناسایی کرد: "
            + correlations[0]["root_cause_insight"]
        )
    else:
        summary = "پیام‌های تیم ثبت شدند؛ در حال حاضر تضاد یا ناهنجاری مستقیمی با شاخص‌های عددی مشاهده نشد."

    return {
        "saved_notes": saved_notes,
        "correlations": correlations,
        "summary": summary,
        "mode": "deterministic",
    }


# ---------- 6. What-If Decision Simulator ----------

@app.post("/api/simulator/run")
async def run_simulator(request: Request, req: SimulatorRequest) -> dict[str, Any]:
    ai_rate_limiter.check(request, bucket="simulator")
    ws = _resolve_workspace(req.workspace_id)
    evaluation, _, _ = _eval_current(ws)

    financial_baseline: dict[str, Any] | None = None
    if req.use_ops_baseline:
        ops_dash = ops_routes.ops_engine.get_dashboard(role="ceo")
        okpis = ops_dash.get("kpis", {})
        week_sales = float(okpis.get("week_sales") or 0)
        if week_sales > 0:
            financial_baseline = {
                "monthly_revenue": (week_sales / 7.0) * 30.0,
                "overdue_receivables": float(okpis.get("overdue_receivables") or 0),
                "cogs_ratio": 0.72,
                "ad_ratio": 0.05,
                "fixed_ratio": 0.08,
            }
    else:
        sc = seed_loader.get_scenario_by_slug(ws["slug"])
        if sc and isinstance(sc.get("financial_baseline"), dict):
            fb = sc["financial_baseline"]
            if fb.get("monthly_revenue") or fb.get("cogs_ratio"):
                financial_baseline = fb

    sim = run_what_if_simulation(
        evaluation["metrics"],
        cost_shock_pct=req.cost_shock_pct,
        discount_pct=req.discount_pct,
        ad_budget_change_pct=req.ad_budget_change_pct,
        conversion_boost_pct=req.conversion_boost_pct,
        receivables_recovery_pct=req.receivables_recovery_pct,
        financial_baseline=financial_baseline,
    )
    advice = await orchestrator.generate_simulator_advice(ws, sim)
    return {
        **sim,
        "baseline_source": "ops_ava" if req.use_ops_baseline else ws["slug"],
        "ai_summary": advice["ai_summary"],
        "rescue_plan": advice["rescue_plan"],
        "mode": advice["mode"],
        "privacy_masked": advice["privacy_masked"],
    }


# ---------- 7. Contextual AI Analyst & Click-to-Ask ("چرا؟") ----------

@app.get("/api/analyst/history")
async def get_analyst_history(workspace_id: str | None = Query(default=None)) -> dict[str, Any]:
    ws = _resolve_workspace(workspace_id)
    return {"messages": db.list_analyst_messages(ws["id"])}


@app.delete("/api/analyst/history", dependencies=[Depends(require_admin_if_configured)])
async def delete_analyst_history(workspace_id: str | None = Query(default=None)) -> dict[str, Any]:
    ws = _resolve_workspace(workspace_id)
    db.clear_analyst_messages(ws["id"])
    return {"ok": True}


@app.post("/api/analyst/chat")
async def analyst_chat(request: Request, req: AnalystChatRequest) -> dict[str, Any]:
    ai_rate_limiter.check(request, bucket="analyst")
    ws = _resolve_workspace(req.workspace_id)
    evaluation, actions, notes = _eval_current(ws)
    correlations = correlate_messages_with_metrics(
        notes, evaluation["metrics"], ws.get("team_members", [])
    )
    prior_history = db.list_analyst_messages(ws["id"], limit=12)

    db.save_analyst_message(ws["id"], "user", req.message, {"kpi_key": req.kpi_key})

    # Eliminate Cross-Tenant Split-Brain leak:
    # Only attach ModirYar Ops ("آوا") snapshot when scope is "ops" OR ("auto" without kpi_key on default workspace)
    include_ops = (
        req.context_scope == "ops"
        or (req.context_scope == "auto" and not req.kpi_key and ws["slug"] == "kalamarket")
    )
    ops_snapshot = ops_routes.build_ops_context_snapshot() if include_ops else None

    result = await orchestrator.answer_analyst_question(
        workspace=ws,
        evaluation=evaluation,
        notes=notes,
        correlations=correlations,
        message=req.message,
        kpi_key=req.kpi_key,
        actions=actions,
        history=prior_history,
        model_override=req.model,
        ops_snapshot=ops_snapshot,
        context_scope=req.context_scope,
    )
    db.save_analyst_message(
        ws["id"],
        "assistant",
        result["answer"],
        {
            "key_numbers": result["key_numbers"],
            "evidence_badges": result["evidence_badges"],
            "follow_up_questions": result.get("follow_up_questions", []),
            "proposed_action": result["proposed_action"],
            "mode": result["mode"],
            "model": result.get("model"),
            "privacy_masked": result.get("privacy_masked", True),
        },
    )
    return result


# ---------- 8. Data Hygiene Gate & File Import ----------

@app.post("/api/data/import", dependencies=[Depends(require_admin_if_configured)])
async def import_business_data(
    file: UploadFile = File(...),
    workspace_name: str | None = Form(default=None),
    apply_to_workspace_id: str | None = Form(default=None),
) -> dict[str, Any]:
    raw = await read_upload_limited(file, max_bytes=MAX_IMPORT_BYTES)
    if not raw:
        raise HTTPException(status_code=400, detail="فایل ارسالی خالی است.")

    filename = file.filename or "uploaded_data.csv"
    try:
        processed = process_uploaded_business_file(
            filename=filename, raw_bytes=raw, workspace_name=workspace_name
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=f"خطا در پالایش فایل: {exc}") from exc
    except Exception:
        raise HTTPException(status_code=400, detail="خطا در خواندن یا پالایش فایل ورودی.")

    if apply_to_workspace_id and apply_to_workspace_id.strip():
        existing_ws = db.get_workspace(apply_to_workspace_id.strip())
        if not existing_ws:
            raise HTTPException(
                status_code=404,
                detail="فضای کاری هدف برای جایگزینی داده یافت نشد.",
            )
        # Non-destructive update: keep team notes, actions, reports & analyst history intact!
        db.replace_workspace_metrics(
            existing_ws["id"],
            processed["metrics"],
            data_quality_score=processed["hygiene"]["data_quality_score"],
            new_name=workspace_name if (workspace_name and workspace_name.strip()) else None,
        )
        ws_id = existing_ws["id"]
    else:
        slug = f"custom-{uuid.uuid4().hex[:6]}"
        sc_dict = {
            "slug": slug,
            "name": processed["workspace_name"],
            "industry": "custom",
            "industry_fa": "داده آپلودی کاربر",
            "currency": "تومان",
            "anomaly_sensitivity": 1.8,
            "iran_weekend_aware": True,
            "privacy_masking": True,
            "data_quality_score": processed["hygiene"]["data_quality_score"],
            "team_members": [
                {"name": "مدیر فروش", "role": "فروش و درآمد", "contact_hint": ""},
                {"name": "مدیر عملیات", "role": "عملیات و پشتیبانی", "contact_hint": ""},
            ],
            "metrics": processed["metrics"],
            "team_notes": [],
            "initial_actions": [],
        }
        ws_id = db.seed_workspace_from_dict(
            sc_dict,
            draft_builder=orchestrator.build_three_tone_drafts,
            priority_builder=compute_priority,
            overwrite=True,
        )

    db.set_state("active_workspace_id", ws_id)

    ws = _resolve_workspace(ws_id)
    evaluation, _, notes = _eval_current(ws)
    for an in evaluation["top_anomalies"][:3]:
        p_score, p_label, _ = compute_priority(
            9 if an["severity"] == "CRITICAL" else 7,
            9 if an["severity"] == "CRITICAL" else 7,
        )
        act_title = f"بررسی ناهنجاری «{an['metric_title']}» در فایل {filename}"
        db.create_action(
            ws_id,
            {
                "title": act_title,
                "description": an["root_cause_summary"],
                "rationale": an["evidence_badge"],
                "category": "عملیات",
                "metric_key": an["metric_key"],
                "evidence_badge": an["evidence_badge"],
                "financial_impact_toman": round(abs(an["expected_value"] - an["actual_value"]))
                if an["unit"] == "تومان"
                else 0,
                "impact_score": 9 if an["severity"] == "CRITICAL" else 7,
                "urgency_score": 9 if an["severity"] == "CRITICAL" else 7,
                "priority_score": p_score,
                "priority_label": p_label,
                "estimated_minutes": 20,
                "assignee_name": "مدیر عملیات",
                "assignee_role": "عملیات",
                "draft_messages": orchestrator.build_three_tone_drafts(
                    act_title, "مدیر عملیات", an["evidence_badge"]
                ),
                "status": "SUGGESTED",
                "source": "AI",
            },
        )

    det_brief = orchestrator.build_deterministic_morning_brief(ws, evaluation, [])
    db.save_briefing(ws_id, det_brief)

    return {
        "workspace": ws,
        "hygiene": processed["hygiene"],
        "kpis_created": [m["title"] for m in processed["metrics"]],
        "anomalies_detected": len(evaluation["top_anomalies"]),
        "health": evaluation["health"],
    }


@app.get("/api/data/samples")
async def list_samples() -> dict[str, Any]:
    return {"samples": seed_loader.list_sample_files()}


@app.get("/api/data/samples/{filename}")
async def download_sample(filename: str) -> Response:
    found = seed_loader.get_sample_file_bytes(filename)
    if not found:
        raise HTTPException(status_code=404, detail="فایل نمونه یافت نشد.")
    raw, content_type = found
    safe_dl = filename.replace('"', "").replace("\r", "").replace("\n", "")
    return Response(
        content=raw,
        media_type=content_type,
        headers={"Content-Disposition": f'attachment; filename="{safe_dl}"'},
    )


# ---------- 9. 1-Click Executive Reports ----------

@app.get("/api/reports")
async def get_reports(workspace_id: str | None = Query(default=None)) -> dict[str, Any]:
    ws = _resolve_workspace(workspace_id)
    return {"reports": db.list_reports(ws["id"])}


@app.post("/api/reports")
async def create_report(req: CreateReportRequest) -> dict[str, Any]:
    ws = _resolve_workspace(req.workspace_id)
    evaluation, actions, _ = _eval_current(ws)
    brief = db.get_latest_briefing(ws["id"])
    report_data = orchestrator.build_executive_report(
        ws, evaluation, actions, brief, period_type=req.period_type
    )
    saved = db.save_report(
        ws["id"],
        title=report_data["title"],
        period_type=report_data["period_type"],
        content=report_data,
    )
    return saved


@app.get("/api/reports/{report_id}")
async def get_single_report(
    report_id: int,
    workspace_id: str | None = Query(default=None),
) -> dict[str, Any]:
    rep = db.get_report(report_id)
    if not rep:
        raise HTTPException(status_code=404, detail="گزارش یافت نشد.")
    if workspace_id:
        req_ws = db.get_workspace(workspace_id)
        if not req_ws or req_ws["id"] != rep["workspace_id"]:
            raise HTTPException(status_code=404, detail="گزارش در این فضای کاری یافت نشد.")
    return rep


# ---------- 10. Settings & Privacy Shield ----------

@app.get("/api/settings")
async def get_settings_endpoint(workspace_id: str | None = Query(default=None)) -> dict[str, Any]:
    ws = _resolve_workspace(workspace_id)
    notes = db.list_team_notes(ws["id"])
    return {
        "workspace": ws,
        "anomaly_sensitivity": ws["anomaly_sensitivity"],
        "iran_weekend_aware": ws["iran_weekend_aware"],
        "privacy_masking": ws["privacy_masking"],
        "ai_model": settings.AI_MODEL,
        "ai": {
            "mode": "live" if settings.is_live_ai else "mock",
            "base_url": settings.AI_BASE_URL,
            "model": settings.AI_MODEL,
            "has_api_key": bool(settings.AI_API_KEY),
            "auto_fallback": settings.AUTO_FALLBACK_ON_ERROR,
        },
        "privacy_preview": build_privacy_preview(ws, notes),
    }


@app.patch("/api/settings", dependencies=[Depends(require_admin_if_configured)])
async def patch_settings_endpoint(req: UpdateSettingsRequest) -> dict[str, Any]:
    ws = _resolve_workspace(req.workspace_id)
    if req.ai_model and req.ai_model.strip():
        clean_mdl = sanitize_env_value(req.ai_model)
        if clean_mdl:
            settings.AI_MODEL = clean_mdl
    updated = db.update_workspace_settings(
        ws["id"],
        anomaly_sensitivity=req.anomaly_sensitivity,
        iran_weekend_aware=req.iran_weekend_aware,
        privacy_masking=req.privacy_masking,
    )
    notes = db.list_team_notes(ws["id"])
    evaluation, _, _ = _eval_current(updated)
    return {
        "workspace": updated,
        "anomaly_sensitivity": updated["anomaly_sensitivity"],
        "iran_weekend_aware": updated["iran_weekend_aware"],
        "privacy_masking": updated["privacy_masking"],
        "ai_model": settings.AI_MODEL,
        "health": evaluation["health"],
        "privacy_preview": build_privacy_preview(updated, notes),
    }


@app.get("/api/settings/privacy-preview")
async def privacy_preview(workspace_id: str | None = Query(default=None)) -> dict[str, Any]:
    ws = _resolve_workspace(workspace_id)
    notes = db.list_team_notes(ws["id"])
    return build_privacy_preview(ws, notes)


@app.post("/api/settings/test-ai", dependencies=[Depends(require_admin_if_configured)])
async def test_ai(request: Request, req: TestAIRequest) -> dict[str, Any]:
    ai_rate_limiter.check(request, bucket="test_ai")
    res = await ai_client.test_connection(
        api_key=req.api_key,
        base_url=req.base_url,
        model=req.model,
    )
    if res.get("ok") and req.activate:
        try:
            ai_state = persist_ai_config(
                api_key=req.api_key if (req.api_key and req.api_key.strip()) else settings.AI_API_KEY,
                base_url=res.get("base_url") or req.base_url,
                model=res.get("model") or req.model,
                mock_mode=False,
            )
            res["activated"] = True
            res["ai"] = ai_state
        except ValueError as exc:
            res["ok"] = False
            res["activated"] = False
            res["detail"] = str(exc)
    else:
        res["activated"] = False
    return res


@app.post("/api/settings/activate-ai", dependencies=[Depends(require_admin_if_configured)])
async def activate_ai(request: Request, req: TestAIRequest) -> dict[str, Any]:
    return await test_ai(
        request,
        TestAIRequest(
            api_key=req.api_key,
            base_url=req.base_url,
            model=req.model,
            activate=True,
        ),
    )


# ---------- Secure SPA Static Hosting (Strict Path Traversal & /api/* 404 Protection) ----------

FRONTEND_DIST = (BASE_DIR.parent / "frontend" / "dist").resolve()
if FRONTEND_DIST.exists():
    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}")
    async def serve_spa(full_path: str):
        clean_path = (full_path or "").lstrip("/")
        # Never swallow API calls or missing static assets with index.html!
        if clean_path == "api" or clean_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="مسیر API یافت نشد.")
        if clean_path.startswith("assets/"):
            raise HTTPException(status_code=404, detail="فایل ایستا یافت نشد.")

        if clean_path:
            # Reject backslashes, drive prefixes, dotfiles (.env, .git), or traversal escaping FRONTEND_DIST
            parts = clean_path.split("/")
            if (
                "\\" in clean_path
                or ":" in clean_path
                or "\x00" in clean_path
                or any(p in {".", ".."} or p.startswith(".") for p in parts)
            ):
                raise HTTPException(status_code=404, detail="فایل یافت نشد.")
            try:
                candidate = (FRONTEND_DIST / clean_path).resolve()
            except Exception:
                raise HTTPException(status_code=404, detail="فایل یافت نشد.")
            if not candidate.is_relative_to(FRONTEND_DIST):
                raise HTTPException(status_code=404, detail="فایل یافت نشد.")
            if candidate.is_file():
                return FileResponse(str(candidate))

        return FileResponse(str(FRONTEND_DIST / "index.html"))
