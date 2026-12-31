from __future__ import annotations

import json
from typing import Any

from openai import AsyncOpenAI
from pydantic import BaseModel, Field

from ..analytics.engine import run_what_if_simulation
from ..config import settings
from ..persian import (
    format_metric_value,
    format_percent_signed,
    format_toman,
    to_persian_digits,
    today_jalali_str,
)
from .privacy_shield import mask_text, unmask_obj

SYSTEM_CHIEF_OF_STAFF = (
    "شما «تحلیلگر هوشمند و دستیار اجرایی ارشد» مدیران کسب‌وکارهای ایرانی در سامانه «مدیریار» هستید.\n"
    "قوانین اکید و غیرقابل نقض:\n"
    "1. فقط و فقط به زبان فارسی روان، دقیق، ساختارمند و مدیریتی پاسخ دهید.\n"
    "2. هرگز هیچ عددی از خودتان نسازید! تمام ارقام، درصدها و مبالغ تومان باید دقیقاً مطابق JSON تاییدشده در ورودی باشند.\n"
    "3. از کلی‌گویی پرهیز کنید؛ پاسخ باید شامل «تشخیص دقیق»، «علت ریشه‌ای بر اساس داده/پیام تیم» و «اقدام قابل اجرا» باشد.\n"
    "4. هرگز از عبارت‌های فنی و آماری مثل Z-Score یا سیگما یا امتیاز سلامت استفاده نکنید؛ وضعیت را با زبان ساده مدیریتی (تعداد ریسک‌ها، درصد تغییر و اثر مالی به تومان) توضیح دهید.\n"
    "5. اگر توکن‌های ناشناس‌سازی مانند [ORG_1] یا [MEMBER_1] دیدید، آن‌ها را عیناً در خروجی حفظ کنید.\n"
    "6. خروجی باید دقیقاً یک JSON معتبر مطابق اسکیمای خواسته‌شده باشد."
)


# ---------- Strict Pydantic Schemas for LLM Outputs ----------

class SuggestedActionLLM(BaseModel):
    title: str
    description: str
    rationale: str
    category: str = "عملیات"
    metric_key: str = ""
    impact_score: int = Field(default=8, ge=1, le=10)
    urgency_score: int = Field(default=8, ge=1, le=10)
    estimated_minutes: int = Field(default=20, ge=5, le=240)
    assignee_name: str = "مسئول پیگیری"
    assignee_role: str = "عملیات"
    draft_formal: str = ""
    draft_friendly: str = ""
    draft_firm: str = ""


class MorningBriefLLM(BaseModel):
    headline: str
    highlights: list[str] = Field(min_length=1, max_length=3)
    risks: list[str] = Field(min_length=1, max_length=3)
    focus_of_day: str
    suggested_actions: list[SuggestedActionLLM] = Field(default_factory=list)


class KeyNumberLLM(BaseModel):
    label: str
    value: str


class ProposedActionSimpleLLM(BaseModel):
    title: str
    description: str
    category: str = "عملیات"
    impact_score: int = Field(default=8, ge=1, le=10)
    urgency_score: int = Field(default=8, ge=1, le=10)
    assignee_name: str = "مسئول پیگیری"
    draft_message: str = ""


class AnalystReplyLLM(BaseModel):
    answer: str
    key_numbers: list[KeyNumberLLM] = Field(default_factory=list)
    evidence_badges: list[str] = Field(default_factory=list)
    follow_up_questions: list[str] = Field(default_factory=list)
    proposed_action: ProposedActionSimpleLLM | None = None
    action_title: str | None = None
    action_assignee: str | None = None


class RescueStepLLM(BaseModel):
    step: int
    title: str
    expected_impact: str
    urgency: str = "فوری"


class SimulatorAdviceLLM(BaseModel):
    ai_summary: str
    rescue_plan: list[RescueStepLLM] = Field(min_length=2, max_length=3)


# ---------- 3-Tone Follow-up Drafts ----------

def build_three_tone_drafts(
    title: str,
    assignee_name: str = "همکار گرامی",
    rationale: str = "",
) -> dict[str, str]:
    clean_name = assignee_name.strip() or "همکار گرامی"
    reason_clause = f" ({rationale[:110]})" if rationale else ""
    return {
        "formal": (
            f"با سلام و احترام، {clean_name} عزیز.\n"
            f"با توجه به پایش شاخص‌های امروز{reason_clause}، خواهشمند است موضوع «{title}» را در اولویت بررسی قرار داده و نتیجه را تا پایان امروز گزارش فرمایید. با تشکر."
        ),
        "friendly": (
            f"سلام {clean_name} جان، خسته نباشی 🌿\n"
            f"توی گزارش امروز یه نکته مهم دیدیم{reason_clause}. لطف می‌کنی «{title}» رو پیگیری کنی و یه خبر کوتاه بهم بدی؟ ممنونم!"
        ),
        "firm": (
            f"سلام {clean_name} — فوری 🔴\n"
            f"موضوع «{title}» مستقیماً روی درآمد و عملکرد امروز اثر گذاشته{reason_clause}. لطفاً همین الان در اولویت اول قرار گیرد و ظرف ۳۰ دقیقه گزارش وضعیت ارسال شود."
        ),
    }


def _build_copy_brief(
    workspace_name: str,
    critical_count: int,
    headline: str,
    highlights: list[str],
    risks: list[str],
    focus_of_day: str,
) -> str:
    h_lines = "\n".join(f"✅ {x}" for x in highlights)
    r_lines = "\n".join(f"⚠️ {x}" for x in risks)
    return (
        f"📊 خلاصه وضعیت مدیریار — {workspace_name} ({today_jalali_str()})\n"
        f"هشدارهای بحرانی فعال: {to_persian_digits(critical_count)} مورد\n\n"
        f"📌 {headline}\n\n"
        f"نکات مثبت:\n{h_lines}\n\n"
        f"ریسک‌های فوری:\n{r_lines}\n\n"
        f"🎯 تمرکز شماره ۱ امروز:\n{focus_of_day}"
    )


def _get_client() -> AsyncOpenAI:
    return AsyncOpenAI(
        api_key=settings.AI_API_KEY,
        base_url=settings.AI_BASE_URL,
        timeout=25.0,
        max_retries=0,
    )


def _extract_json_block(raw: str) -> str:
    txt = (raw or "").strip()
    if txt.startswith("```"):
        txt = txt.strip("`")
        if txt.lower().startswith("json"):
            txt = txt[4:].strip()
    start = txt.find("{")
    end = txt.rfind("}")
    if start != -1 and end != -1 and end > start:
        return txt[start : end + 1]
    return txt


async def _call_structured_llm(
    schema_cls: type[BaseModel],
    user_payload: str,
    workspace: dict[str, Any],
    *,
    model_override: str | None = None,
    history_messages: list[dict[str, str]] | None = None,
) -> tuple[BaseModel | None, str, str | None, bool, str]:
    """
    Execute a live OpenAI-compatible JSON call (default: gpt-6.1-terra) wrapped in
    Privacy Shield + Pydantic validation + automatic zero-crash fallback.
    """
    privacy_on = bool(workspace.get("privacy_masking", True))
    target_model = (model_override or settings.AI_MODEL or "gpt-6.1-terra").strip()
    if not settings.is_live_ai:
        return None, "mock", None, privacy_on, target_model

    reverse_map: dict[str, str] = {}
    prompt_text = user_payload
    if privacy_on:
        prompt_text, reverse_map, _ = mask_text(
            user_payload,
            workspace=workspace,
            team_members=workspace.get("team_members", []),
        )

    messages: list[dict[str, str]] = [{"role": "system", "content": SYSTEM_CHIEF_OF_STAFF}]
    if history_messages:
        for h in history_messages[-6:]:
            content = h.get("content", "")
            if privacy_on:
                content, sub_map, _ = mask_text(
                    content, workspace=workspace, team_members=workspace.get("team_members", [])
                )
                reverse_map.update(sub_map)
            messages.append({"role": h.get("role", "user"), "content": content[:1200]})
    messages.append({"role": "user", "content": prompt_text})

    try:
        client = _get_client()
        try:
            resp = await client.chat.completions.create(
                model=target_model,
                messages=messages,
                response_format={"type": "json_object"},
                max_tokens=1100,
                temperature=0.25,
            )
        except Exception:
            resp = await client.chat.completions.create(
                model=target_model,
                messages=messages,
                max_tokens=1100,
                temperature=0.25,
            )
        raw = (resp.choices[0].message.content or "").strip()
        try:
            parsed_dict = json.loads(_extract_json_block(raw))
            if privacy_on and reverse_map:
                parsed_dict = unmask_obj(parsed_dict, reverse_map)
            validated = schema_cls.model_validate(parsed_dict)
            return validated, "live", None, privacy_on, target_model
        except Exception:
            if schema_cls is AnalystReplyLLM and raw:
                plain = unmask_obj(raw, reverse_map) if (privacy_on and reverse_map) else raw
                return AnalystReplyLLM(answer=str(plain)), "live", None, privacy_on, target_model
            raise
    except Exception as exc:
        if not settings.AUTO_FALLBACK_ON_ERROR:
            raise
        return None, "mock-fallback", str(exc), privacy_on, target_model


# ---------- 1. Executive Morning Brief Generation ----------

async def generate_morning_brief(
    workspace: dict[str, Any],
    evaluation: dict[str, Any],
    notes: list[dict[str, Any]],
    correlations: list[dict[str, Any]],
) -> dict[str, Any]:
    health = evaluation["health"]
    metrics = evaluation["metrics"]
    anomalies = evaluation["top_anomalies"]

    compact_context = {
        "workspace_name": workspace["name"],
        "industry": workspace.get("industry_fa", workspace["industry"]),
        "today_jalali": today_jalali_str(),
        "critical_count": health["critical_count"],
        "warning_count": health["warning_count"],
        "kpis": [
            {
                "key": m["key"],
                "title": m["title"],
                "value": m["formatted_value"],
                "baseline": m["formatted_baseline"],
                "change_percent": m["change_percent"],
                "z_score": m["z_score"],
                "status": m["status"],
                "why_short": m["why_short"],
            }
            for m in metrics
        ],
        "team_notes": [{"sender": n["sender"], "content": n["content"]} for n in notes[:4]],
        "correlations": [
            {"kpi": c["kpi_title"], "insight": c["root_cause_insight"]}
            for c in correlations[:3]
        ],
    }

    prompt = (
        "بر اساس داده‌های تاییدشده زیر، خلاصه صبحگاهی مدیرعامل را در قالب JSON با این فیلدها تولید کن:\n"
        '{"headline": "...", "highlights": ["..."], "risks": ["..."], "focus_of_day": "...", '
        '"suggested_actions": [{"title": "...", "description": "...", "rationale": "...", "category": "فروش|عملیات|انبار|پشتیبانی|مالی", '
        '"metric_key": "...", "impact_score": 1-10, "urgency_score": 1-10, "estimated_minutes": 15, '
        '"assignee_name": "...", "assignee_role": "...", "draft_formal": "...", "draft_friendly": "...", "draft_firm": "..."}]}\n\n'
        f"داده‌های تاییدشده:\n{json.dumps(compact_context, ensure_ascii=False)}"
    )

    llm_res, mode, fallback_reason, privacy_masked, used_model = await _call_structured_llm(
        MorningBriefLLM, prompt, workspace
    )

    if isinstance(llm_res, MorningBriefLLM):
        copy_text = _build_copy_brief(
            workspace["name"],
            health["critical_count"],
            llm_res.headline,
            llm_res.highlights,
            llm_res.risks,
            llm_res.focus_of_day,
        )
        return {
            "brief": {
                "health_score": health["score"],
                "health_status": health["status"],
                "headline": llm_res.headline,
                "highlights": llm_res.highlights,
                "risks": llm_res.risks,
                "focus_of_day": llm_res.focus_of_day,
                "whatsapp_text": copy_text,
                "generated_by": "AI",
            },
            "suggested_actions": [a.model_dump() for a in llm_res.suggested_actions],
            "mode": mode,
            "model": used_model,
            "fallback_reason": fallback_reason,
            "privacy_masked": privacy_masked,
        }

    # Smart Deterministic Persian Fallback (100% grounded in real numbers, zero "امتیاز سلامت"!)
    positives = [m for m in metrics if m["status"] in {"POSITIVE", "NORMAL"}]
    highlights: list[str] = []
    for pm in positives[:2]:
        highlights.append(
            f"{pm['title']} در وضعیت پایدار است ({pm['formatted_value']}؛ تغییر {format_percent_signed(pm['change_percent'])} نسبت به بازه عادی)."
        )
    if not highlights:
        highlights.append(
            f"کیفیت داده‌های پایش‌شده برابر با {to_persian_digits(workspace['data_quality_score'])} از ۱۰۰ و تقویم پایان هفته ایرانی فعال است."
        )
    if health["completed_urgent_today"] > 0:
        highlights.append(
            f"{to_persian_digits(health['completed_urgent_today'])} اقدام فوری امروز تکمیل شده است."
        )

    risks: list[str] = []
    for an in anomalies[:3]:
        risks.append(
            f"{an['metric_title']} به {an['formatted_actual']} رسید ({format_percent_signed(an['change_percent'])}) — {an['root_cause_summary']}"
        )
    if not risks:
        risks.append("در ۲۴ ساعت گذشته هیچ ناهنجاری بحرانی خارج از باند نرمال ثبت نشده است.")

    if anomalies:
        top = anomalies[0]
        headline = (
            f"در «{workspace['name']}» امروز {to_persian_digits(health['critical_count'])} بحران فوری و "
            f"{to_persian_digits(health['warning_count'])} هشدار فعال ثبت شده؛ ناهنجاری «{top['metric_title']}» در اولویت اول است."
        )
        if correlations:
            focus_of_day = (
                f"اولویت شماره ۱ امروز: {correlations[0]['suggested_action']['title']} — "
                f"{correlations[0]['root_cause_insight']}"
            )
        else:
            focus_of_day = (
                f"اولویت شماره ۱ امروز: بررسی ریشه انحراف {format_percent_signed(top['change_percent'])} "
                f"در «{top['metric_title']}» ({top['root_cause_summary']})"
            )
    else:
        headline = f"شاخص‌های کلیدی «{workspace['name']}» در محدوده نرمال آماری قرار دارند."
        focus_of_day = "حفظ روند پایدار فعلی و بررسی سناریوهای رشد در شبیه‌ساز تصمیم (What-If)."

    copy_text = _build_copy_brief(
        workspace["name"], health["critical_count"], headline, highlights, risks, focus_of_day
    )
    return {
        "brief": {
            "health_score": health["score"],
            "health_status": health["status"],
            "headline": headline,
            "highlights": highlights[:3],
            "risks": risks[:3],
            "focus_of_day": focus_of_day,
            "whatsapp_text": copy_text,
            "generated_by": "FALLBACK",
        },
        "suggested_actions": [],
        "mode": mode,
        "model": used_model,
        "fallback_reason": fallback_reason,
        "privacy_masked": privacy_masked,
    }


# ---------- 2. Upgraded Contextual Smart Analyst (gpt-6.1-terra + 6-Intent Deep Engine) ----------

async def answer_analyst_question(
    workspace: dict[str, Any],
    evaluation: dict[str, Any],
    notes: list[dict[str, Any]],
    correlations: list[dict[str, Any]],
    message: str,
    kpi_key: str | None = None,
    actions: list[dict[str, Any]] | None = None,
    history: list[dict[str, Any]] | None = None,
    model_override: str | None = None,
    ops_snapshot: dict[str, Any] | None = None,
) -> dict[str, Any]:
    metrics = evaluation["metrics"]
    open_actions = [a for a in (actions or []) if a.get("status") not in {"DONE", "DISMISSED"}]
    target_metric = next((m for m in metrics if m["key"] == kpi_key), None) if kpi_key else None

    # Auto-detect metric mentioned in Persian question if kpi_key wasn't passed
    q = message.lower()
    if target_metric is None:
        keyword_map = [
            ("revenue", ["فروش", "درآمد"]),
            ("monthly_bookings", ["قرارداد", "فروش", "درآمد"]),
            ("branch_revenue", ["شعبه", "فروش"]),
            ("conversion_rate", ["تبدیل", "درگاه", "پرداخت", "وبسایت", "وب‌سایت"]),
            ("support_response_min", ["پشتیبانی", "تیکت", "پاسخ"]),
            ("stockout_risk_count", ["موجودی", "انبار", "کالا", "اتمام"]),
            ("low_stock_skus", ["موجودی", "انبار", "کالا", "اتمام"]),
            ("orders_count", ["سفارش"]),
            ("repeat_customer_rate", ["خرید مجدد", "وفادار", "تکرار"]),
            ("roas", ["تبلیغات", "کمپین", "roas"]),
            ("overdue_invoices", ["معوق", "فاکتور", "مطالبات", "نقدینگی"]),
            ("overdue_invoices_m", ["معوق", "فاکتور", "مطالبات", "نقدینگی"]),
            ("stalled_deals", ["معامله", "پروپوزال", "راکد", "قیف"]),
            ("ingredient_waste_pct", ["ضایعات", "کیک", "مواد"]),
            ("raw_material_waste_pct", ["ضایعات", "کیک", "مواد", "شیر"]),
            ("peak_wait_min", ["انتظار", "صف", "اسپرسو"]),
            ("customer_csat", ["رضایت", "csat", "مشتری"]),
        ]
        for key, words in keyword_map:
            if any(w in q for w in words):
                found = next((m for m in metrics if m["key"] == key), None)
                if found:
                    target_metric = found
                    break

    total_financial_risk = sum(float(a.get("financial_impact_toman", 0)) for a in open_actions)

    # Keep prompt ultra-tight (~1.2k chars) so small/fast models (gpt-6.1-terra / gpt-5.4-mini) respond in 2-5s!
    kpi_lines = [
        f"- {m['title']}: {m['formatted_value']} (معمول: {m['formatted_baseline']}، تغییر: {format_percent_signed(m['change_percent'])}، Z={m['z_score']}، وضعیت: {m['status']})"
        for m in metrics
    ]
    note_lines = [f"- {n['sender']}: {n['content'][:140]}" for n in notes[:3]]
    act_lines = [
        f"- {a['title']} (مسئول: {a['assignee_name']}، اثر: {format_toman(a['financial_impact_toman'])})"
        for a in open_actions[:3]
    ]
    focus_line = (
        f"شاخص هدف: {target_metric['title']} = {target_metric['formatted_value']} | علت: {target_metric['why_short']}"
        if target_metric
        else ""
    )

    ops_block = ""
    if ops_snapshot:
        okpis = ops_snapshot.get("kpis") or {}
        ssum = ops_snapshot.get("shipments_summary") or {}
        bns = ops_snapshot.get("bottlenecks") or []
        lstock = ops_snapshot.get("low_stock") or []
        ops_block = (
            f"داده عملیاتی زنده ({ops_snapshot.get('business_name', 'آوا')}): "
            f"بانک={format_toman(okpis.get('bank_balance', 0))}، چک۷روزه={format_toman(okpis.get('upcoming_checks_7d', 0))}، "
            f"مطالبات معوق={format_toman(okpis.get('overdue_receivables', 0))}، نرخ مرجوعی={okpis.get('return_rate_pct', 0)}٪، "
            f"مرسولات={ssum.get('total', 0)} (تأخیر/مشکل={ssum.get('delayed', 0) + ssum.get('issue', 0)}، به‌موقع={ssum.get('on_time_rate_pct', 0)}٪)\n"
            + ("گلوگاه ارسال: " + " | ".join(f"{b['province']}: {b['cause']}" for b in bns[:2]) + "\n" if bns else "")
            + ("کالاهای کم‌موجود: " + "، ".join(f"{i['name']}({i['stock']})" for i in lstock[:3]) + "\n" if lstock else "")
        )

    prompt = (
        f"کسب‌وکار: {workspace['name']} | تاریخ: {today_jalali_str()} | جمع اثر مالی اقدامات باز: {format_toman(total_financial_risk)}\n"
        f"{focus_line}\n"
        f"{ops_block}"
        f"شاخص‌ها:\n" + "\n".join(kpi_lines) + "\n"
        f"پیام‌های تیم:\n" + ("\n".join(note_lines) or "ندارد") + "\n"
        f"اقدامات باز:\n" + ("\n".join(act_lines) or "ندارد") + "\n\n"
        f"سؤال مدیر: «{message}»\n"
        "فقط JSON معتبر فارسی و مختصر با این کلیدها برگردان:\n"
        '{"answer": "تحلیل دقیق در ۳ تا ۵ بولت کوتاه فارسی", '
        '"key_numbers": [{"label": "عنوان", "value": "عدد"}], '
        '"follow_up_questions": ["سوال ۱", "سوال ۲", "سوال ۳"], '
        '"action_title": "عنوان یک اقدام فوری پیشنهادی", "action_assignee": "نام مسئول"}'
    )

    chat_hist = [
        {"role": h["role"], "content": h["content"][:350]}
        for h in (history or [])[-4:]
        if h.get("content")
    ]

    llm_res, mode, fallback_reason, privacy_masked, used_model = await _call_structured_llm(
        AnalystReplyLLM,
        prompt,
        workspace,
        model_override=model_override,
        history_messages=chat_hist,
    )

    if isinstance(llm_res, AnalystReplyLLM):
        team = workspace.get("team_members", [])
        default_assignee = team[0]["name"] if team else "مدیر عملیات"
        focus_badge = [target_metric["evidence_badge"]] if target_metric else (
            [evaluation["top_anomalies"][0]["evidence_badge"]] if evaluation["top_anomalies"] else []
        )
        linked_corr = next(
            (c for c in correlations if target_metric and c["kpi_key"] == target_metric["key"]),
            correlations[0] if correlations else None,
        )
        if linked_corr and linked_corr["evidence_badge"] not in focus_badge:
            focus_badge.append(linked_corr["evidence_badge"])

        proposed_out = llm_res.proposed_action.model_dump() if llm_res.proposed_action else None
        if not proposed_out and llm_res.action_title:
            assg = llm_res.action_assignee or default_assignee
            proposed_out = {
                "title": llm_res.action_title,
                "description": f"پیشنهاد تحلیلگر هوشمند مدیریار ({used_model})",
                "category": "عملیات",
                "impact_score": 9,
                "urgency_score": 9,
                "assignee_name": assg,
                "draft_message": build_three_tone_drafts(llm_res.action_title, assg, focus_badge[0] if focus_badge else "")["firm"],
            }

        return {
            "answer": llm_res.answer,
            "key_numbers": [k.model_dump() for k in llm_res.key_numbers][:4],
            "evidence_badges": llm_res.evidence_badges or focus_badge,
            "follow_up_questions": llm_res.follow_up_questions[:3],
            "proposed_action": proposed_out,
            "mode": mode,
            "model": used_model,
            "fallback_reason": fallback_reason,
            "privacy_masked": privacy_masked,
        }

    # ---------- Deep Operational + 6-Intent Deterministic Analytical Engine ----------
    is_ops_q = any(
        w in q
        for w in [
            "چک", "بانک", "مرسوله", "ارسال", "لجستیک", "اهواز", "تبریز", "خوزستان",
            "بندرعباس", "تیپاکس", "پست", "چاپار", "باربری", "مرجوعی", "کابل", "هدفون", "پاوربانک", "بدهکار",
        ]
    )
    if ops_snapshot and is_ops_q and not kpi_key and callable(ops_snapshot.get("ask_fallback")):
        ops_ans = ops_snapshot["ask_fallback"](message)
        sup = ops_ans.get("supporting_metrics") or []
        return {
            "answer": ops_ans.get("answer", ""),
            "key_numbers": [{"label": m["label"], "value": m["value"]} for m in sup[:4]],
            "evidence_badges": ["منبع: داده‌های عملیاتی زنده مدیریار (فروش، چک‌ها، انبار و مرسولات ۳۱ استان)"],
            "follow_up_questions": [
                "وضعیت چک‌های ۷ روز آینده و تراز بانک چطور است؟",
                "گلوگاه ارسال استان‌های خوزستان و آذربایجان شرقی چیست؟",
                "کدام کالاهای انبار در خطر اتمام موجودی هستند؟",
            ],
            "proposed_action": None,
            "mode": mode,
            "model": used_model,
            "fallback_reason": fallback_reason,
            "privacy_masked": privacy_masked,
        }

    anomalies = evaluation["top_anomalies"]
    team = workspace.get("team_members", [])
    default_assignee = team[0]["name"] if team else "مدیر عملیات"

    is_financial_q = any(w in q for w in ["مالی", "ضرر", "زیان", "ریسک مالی", "تومان", "پول", "هزینه", "درآمد کل"])
    is_plan_q = any(w in q for w in ["۴۸ ساعت", "48 ساعت", "برنامه", "ضربتی", "۱ ساعت", "1 ساعت", "اولویت", "چه کار", "چیکار", "قدم"])
    is_sim_q = any(w in q for w in ["تخفیف", "نرخ ارز", "دلار", "تورم", "اگر", "شبیه", "سودآوری"])
    is_team_q = any(w in q for w in ["پیام", "تلگرام", "تیم", "گزارش تیم", "همکار", "واتساپ", "بله"])

    focus = target_metric or (
        next((m for m in metrics if m["key"] == anomalies[0]["metric_key"]), metrics[0])
        if anomalies
        else (metrics[0] if metrics else None)
    )
    if not focus:
        return {
            "answer": "هنوز داده‌ای در این فضای کاری ثبت نشده است. یک فایل CSV آپلود کنید یا سناریوی آماده را انتخاب کنید.",
            "key_numbers": [],
            "evidence_badges": [],
            "follow_up_questions": [],
            "proposed_action": None,
            "mode": mode,
            "model": used_model,
            "fallback_reason": fallback_reason,
            "privacy_masked": privacy_masked,
        }

    linked_corr = next((c for c in correlations if c["kpi_key"] == focus["key"]), None)
    badges = [focus["evidence_badge"]]
    if linked_corr:
        badges.append(linked_corr["evidence_badge"])

    # Intent 1: Financial Risk & Cost Ranking
    if is_financial_q and not kpi_key:
        ranked = sorted(open_actions, key=lambda a: float(a.get("financial_impact_toman", 0)), reverse=True)
        lines = [
            f"### برآورد ریسک مالی فعال در «{workspace['name']}»",
            f"مجموع اثر مالی اقدامات بازِ اولویت‌دار برابر **{format_toman(total_financial_risk)}** است. بزرگ‌ترین گلوگاه‌ها به ترتیب اثر ریالی:",
        ]
        for idx, act in enumerate(ranked[:3], start=1):
            lines.append(
                f"{to_persian_digits(idx)}. **{act['title']}** — اثر مالی: **{format_toman(act['financial_impact_toman'])}** (مسئول: {act['assignee_name']} · زمان اجرا: {to_persian_digits(act['estimated_minutes'])} دقیقه)"
            )
        if correlations:
            lines.append(f"\n🔗 **همبستگی تاییدشده با پیام تیم:** {correlations[0]['root_cause_insight']}")
        answer_text = "\n".join(lines)
        key_numbers = [
            {"label": "جمع اثر مالی ریسک‌های باز", "value": format_toman(total_financial_risk)},
            {"label": "بیشترین ریسک منفرد", "value": format_toman(ranked[0]["financial_impact_toman"]) if ranked else "—"},
            {"label": "تعداد بحران‌های فوری", "value": f"{to_persian_digits(evaluation['health']['critical_count'])} مورد"},
            {"label": "شاخص کلیدی در خطر", "value": focus["formatted_value"]},
        ]
        follow_ups = [
            "برنامه ضربتی ۴۸ ساعته برای کنترل این ریسک‌ها بده",
            f"چرا شاخص «{focus['title']}» افت کرده است؟",
            "اگر ۱۵٪ تخفیف بدیم روی سودآوری چه اثری می‌ذاره؟",
        ]
        top_act = ranked[0] if ranked else None
        proposed = (
            {
                "title": top_act["title"],
                "description": top_act["description"],
                "category": top_act["category"],
                "impact_score": top_act["impact_score"],
                "urgency_score": top_act["urgency_score"],
                "assignee_name": top_act["assignee_name"],
                "draft_message": (top_act.get("draft_messages") or {}).get("firm")
                or build_three_tone_drafts(top_act["title"], top_act["assignee_name"], top_act["rationale"])["firm"],
            }
            if top_act
            else None
        )

    # Intent 2: 48-Hour / 1-Hour Time-Boxed Action Plan
    elif is_plan_q and not kpi_key:
        ranked = open_actions[:3]
        total_mins = sum(int(a.get("estimated_minutes", 20)) for a in ranked)
        slots = ["گام ۱ (همین الان — فوری)", "گام ۲ (تا ۲ ساعت آینده)", "گام ۳ (تا پایان امروز)"]
        lines = [
            f"### برنامه اجرایی ضربتی برای «{workspace['name']}»",
            f"با صرف فقط **{to_persian_digits(total_mins)} دقیقه** هماهنگی، می‌توانید جلوی **{format_toman(sum(a.get('financial_impact_toman', 0) for a in ranked))}** زیان بالقوه را بگیرید:",
        ]
        for idx, act in enumerate(ranked):
            lines.append(
                f"- **{slots[idx]}:** {act['title']} ← مسئول: **{act['assignee_name']}** ({act['assignee_role']}) · اثر: {format_toman(act['financial_impact_toman'])}"
            )
        if not ranked and anomalies:
            for idx, an in enumerate(anomalies[:2], start=1):
                lines.append(f"{to_persian_digits(idx)}. رفع ناهنجاری **{an['metric_title']}** ({format_percent_signed(an['change_percent'])}): {an['root_cause_summary']}")
        answer_text = "\n".join(lines)
        key_numbers = [
            {"label": "زمان کل هماهنگی", "value": f"{to_persian_digits(total_mins)} دقیقه"},
            {"label": "ارزش مالی قابل نجات", "value": format_toman(sum(a.get("financial_impact_toman", 0) for a in ranked))},
            {"label": "اقدامات فوری باز", "value": f"{to_persian_digits(len(ranked))} اقدام"},
            {"label": "بحران‌های فعال", "value": f"{to_persian_digits(evaluation['health']['critical_count'])} مورد"},
        ]
        follow_ups = [
            "بیشترین ریسک مالی کجاست؟",
            "پیام‌های تیم چه ارتباطی با افت شاخص‌ها دارند؟",
            f"جزئیات تفکیک کانال «{focus['title']}» چطور است؟",
        ]
        top_act = ranked[0] if ranked else None
        proposed = (
            {
                "title": top_act["title"],
                "description": top_act["description"],
                "category": top_act["category"],
                "impact_score": 10,
                "urgency_score": 10,
                "assignee_name": top_act["assignee_name"],
                "draft_message": (top_act.get("draft_messages") or {}).get("firm")
                or build_three_tone_drafts(top_act["title"], top_act["assignee_name"])["firm"],
            }
            if top_act
            else None
        )

    # Intent 3: Inline What-If / Discount / FX Shock Question
    elif is_sim_q and not kpi_key:
        disc = 15.0 if "تخفیف" in q else 0.0
        shock = 20.0 if ("ارز" in q or "دلار" in q or "تورم" in q) else 0.0
        sim = run_what_if_simulation(metrics, cost_shock_pct=shock, discount_pct=disc, conversion_boost_pct=15.0)
        scenario_desc = (
            f"اعمال {to_persian_digits(int(disc))}٪ تخفیف"
            if disc
            else (f"شوک {to_persian_digits(int(shock))}٪ هزینه/ارز" if shock else "بهبود ۱۵٪ نرخ تبدیل")
        )
        answer_text = (
            f"### شبیه‌سازی سریع سناریوی «{scenario_desc}»\n"
            f"- **درآمد ۳۰ روزه پیش‌بینی‌شده:** {sim['projected']['formatted_revenue']} (تغییر: {sim['deltas']['formatted_revenue_diff']})\n"
            f"- **سود خالص پیش‌بینی‌شده:** {sim['projected']['formatted_profit']} (حاشیه سود: **{to_persian_digits(sim['projected']['profit_margin_pct'])}٪**)\n"
            f"- **نقدینگی آزاد ۳۰ روزه:** {sim['projected']['formatted_cashflow']}\n"
            f"- **توصیه مدیریار:** به‌جای تخفیف سراسری، اول خطای قیف فروش/درگاه را برطرف کنید تا بدون فرسایش حاشیه سود، درآمد بازیابی شود."
        )
        key_numbers = [
            {"label": "سود پیش‌بینی ۳۰ روزه", "value": sim["projected"]["formatted_profit"]},
            {"label": "حاشیه سود جدید", "value": f"{to_persian_digits(sim['projected']['profit_margin_pct'])}٪"},
            {"label": "تغییر سود", "value": sim["deltas"]["formatted_profit_diff"]},
            {"label": "نقدینگی ۳۰ روزه", "value": sim["projected"]["formatted_cashflow"]},
        ]
        follow_ups = [
            "برنامه ضربتی ۴۸ ساعته بده",
            "بیشترین ریسک مالی امروز چقدر است؟",
            f"چرا شاخص «{focus['title']}» تغییر کرده است؟",
        ]
        proposed = {
            "title": "اجرای تخفیف هدفمند صرفاً برای سبدهای پرحاشیه + رفع گلوگاه تبدیل",
            "description": f"بر اساس شبیه‌سازی ({scenario_desc})، حفظ حاشیه سود {to_persian_digits(sim['projected']['profit_margin_pct'])}٪ اولویت دارد.",
            "category": "فروش",
            "impact_score": 8,
            "urgency_score": 8,
            "assignee_name": default_assignee,
            "draft_message": build_three_tone_drafts("بازنگری سیاست تخفیف و قیمت‌گذاری این هفته", default_assignee)["formal"],
        }

    # Intent 4: Team Messages & Cross-Source Correlation
    elif is_team_q and not kpi_key and correlations:
        lines = [
            f"### تطبیق پیام‌های پراکنده تیم با اعداد «{workspace['name']}»",
            f"**{to_persian_digits(len(correlations))} پیوند علّی مستقیم** بین گزارش‌های تیم و ناهنجاری‌های عددی شناسایی شد:",
        ]
        for idx, c in enumerate(correlations[:3], start=1):
            lines.append(
                f"{to_persian_digits(idx)}. **{c['kpi_title']} ({format_percent_signed(c['metric_change_percent'])}) ← پیام {c['linked_sender']}:**\n   {c['root_cause_insight']}"
            )
        answer_text = "\n".join(lines)
        key_numbers = [
            {"label": "پیوندهای کشف‌شده", "value": f"{to_persian_digits(len(correlations))} مورد"},
            {"label": "بالاترین اطمینان تطبیق", "value": f"{to_persian_digits(correlations[0]['confidence'])}٪"},
            {"label": "شاخص متأثر اصلی", "value": correlations[0]["kpi_title"]},
            {"label": "انحراف ثبت‌شده", "value": format_percent_signed(correlations[0]["metric_change_percent"])},
        ]
        badges = [c["evidence_badge"] for c in correlations[:2]]
        follow_ups = [
            "برنامه ضربتی ۴۸ ساعته بده",
            "بیشترین ریسک مالی کجاست؟",
            f"جزئیات شاخص «{correlations[0]['kpi_title']}» چیست؟",
        ]
        sa = correlations[0]["suggested_action"]
        proposed = {
            "title": sa["title"],
            "description": correlations[0]["root_cause_insight"],
            "category": sa["category"],
            "impact_score": sa["impact_score"],
            "urgency_score": sa["urgency_score"],
            "assignee_name": sa["assignee_name"],
            "draft_message": build_three_tone_drafts(sa["title"], sa["assignee_name"], correlations[0]["evidence_badge"])["firm"],
        }

    # Intent 5 & 6: Deep KPI Root-Cause Breakdown (Click-to-Ask "چرا؟" or KPI question)
    else:
        drivers_lines = []
        for d in focus["root_cause_drivers"][:3]:
            drivers_lines.append(
                f"  - **{d['segment']}:** تغییر {format_percent_signed(d['delta_percent'])} نسبت به میانگین عادی"
            )
        drivers_block = ("\n- **تفکیک عوامل مؤثر (Drivers):**\n" + "\n".join(drivers_lines)) if drivers_lines else ""
        corr_txt = f"\n- **تایید از پیام تیم ({linked_corr['linked_sender']}):** {linked_corr['root_cause_insight']}" if linked_corr else ""
        status_fa = {
            "CRITICAL": "بحرانی",
            "WARNING": "نیازمند توجه",
            "POSITIVE": "رشد مثبت",
            "NORMAL": "عادی",
        }.get(focus["status"], "عادی")
        answer_text = (
            f"### تحلیل ریشه‌ای شاخص «{focus['title']}»\n"
            f"- **وضعیت عددی:** مقدار فعلی **{focus['formatted_value']}** در برابر میانگین نرمال **{focus['formatted_baseline']}** "
            f"(انحراف **{format_percent_signed(focus['change_percent'])}** نسبت به روند عادی).\n"
            f"- **علت اصلی:** {focus['why_short']}"
            f"{drivers_block}{corr_txt}"
        )
        key_numbers = [
            {"label": focus["title"], "value": focus["formatted_value"]},
            {"label": "میانگین بازه نرمال", "value": focus["formatted_baseline"]},
            {"label": "درصد انحراف", "value": format_percent_signed(focus["change_percent"])},
            {"label": "وضعیت شاخص", "value": status_fa},
        ]
        follow_ups = [
            "برنامه ضربتی ۴۸ ساعته برای رفع این بحران بده",
            "بیشترین ریسک مالی امروز چقدر است؟",
            "پیام‌های تیم چه ارتباطی با این افت دارند؟",
        ]
        act_title = (
            linked_corr["suggested_action"]["title"]
            if linked_corr
            else f"بررسی و اصلاح فوری ناهنجاری «{focus['title']}»"
        )
        assignee = linked_corr["suggested_action"]["assignee_name"] if linked_corr else default_assignee
        proposed = {
            "title": act_title,
            "description": focus["why_short"],
            "category": linked_corr["suggested_action"]["category"] if linked_corr else "عملیات",
            "impact_score": 9 if focus["status"] == "CRITICAL" else 7,
            "urgency_score": 9 if focus["status"] == "CRITICAL" else 7,
            "assignee_name": assignee,
            "draft_message": build_three_tone_drafts(act_title, assignee, focus["evidence_badge"])["firm"],
        }

    return {
        "answer": answer_text,
        "key_numbers": key_numbers,
        "evidence_badges": badges,
        "follow_up_questions": follow_ups[:3],
        "proposed_action": proposed,
        "mode": mode,
        "model": used_model,
        "fallback_reason": fallback_reason,
        "privacy_masked": privacy_masked,
    }


# ---------- 3. What-If Simulator Rescue Plan ----------

async def generate_simulator_advice(
    workspace: dict[str, Any],
    sim_result: dict[str, Any],
) -> dict[str, Any]:
    prompt = (
        "نتیجه محاسبات قطعی شبیه‌ساز What-If برای ۳۰ روز آینده:\n"
        f"{json.dumps(sim_result, ensure_ascii=False)}\n\n"
        "بر اساس این ارقام دقیق، یک جمع‌بندی کوتاه مدیریتی و برنامه نجات/بهینه‌سازی ۳ مرحله‌ای در JSON برگردان:\n"
        '{"ai_summary": "...", "rescue_plan": [{"step": 1, "title": "...", "expected_impact": "...", "urgency": "فوری|بالا"}]}'
    )
    llm_res, mode, fallback_reason, privacy_masked, used_model = await _call_structured_llm(
        SimulatorAdviceLLM, prompt, workspace
    )

    if isinstance(llm_res, SimulatorAdviceLLM):
        return {
            "ai_summary": llm_res.ai_summary,
            "rescue_plan": [s.model_dump() for s in llm_res.rescue_plan],
            "mode": mode,
            "model": used_model,
            "fallback_reason": fallback_reason,
            "privacy_masked": privacy_masked,
        }

    inp = sim_result["inputs"]
    proj = sim_result["projected"]
    deltas = sim_result["deltas"]
    risk = sim_result["risk_level"]

    if risk in {"CRITICAL", "HIGH"}:
        summary = (
            f"هشدار ریسک {('بحرانی' if risk == 'CRITICAL' else 'بالا')}: در این سناریو سود ماهانه به "
            f"{proj['formatted_profit']} (حاشیه سود {to_persian_digits(proj['profit_margin_pct'])}٪) کاهش می‌یابد "
            f"و تفاوت سود برابر {deltas['formatted_profit_diff']} خواهد بود. اجرای اقدامات حفاظتی زیر ضروری است."
        )
    else:
        summary = (
            f"سناریوی قابل کنترل/سودآور: سود پیش‌بینی‌شده ۳۰ روزه به {proj['formatted_profit']} "
            f"(حاشیه سود {to_persian_digits(proj['profit_margin_pct'])}٪) و جریان نقدی به {proj['formatted_cashflow']} می‌رسد."
        )

    plan: list[dict[str, Any]] = []
    if inp["cost_shock_pct"] > 5:
        plan.append(
            {
                "step": len(plan) + 1,
                "title": f"بازنگری پلکانی قیمت کالاهای پرفروش متناسب با شوک هزینه {to_persian_digits(int(inp['cost_shock_pct']))}٪",
                "expected_impact": "جلوگیری از فرسایش حاشیه سود خالص تا ۶۰٪ اثر تورمی",
                "urgency": "فوری",
            }
        )
    if inp["discount_pct"] > 10:
        plan.append(
            {
                "step": len(plan) + 1,
                "title": "محدود کردن تخفیف به سبدهای بالای ۱.۵ میلیون تومان به‌جای تخفیف سراسری",
                "expected_impact": "حفظ رشد حجم فروش بدون تخریب میانگین حاشیه سود",
                "urgency": "فوری",
            }
        )
    if inp["conversion_boost_pct"] <= 0:
        plan.append(
            {
                "step": len(plan) + 1,
                "title": "رفع خطای درگاه پرداخت و بهینه‌سازی قیف تسویه برای افزایش ۱۵٪ نرخ تبدیل",
                "expected_impact": "جبران مستقیم افت سود بدون افزایش هزینه تبلیغات",
                "urgency": "فوری",
            }
        )
    if len(plan) < 3:
        plan.append(
            {
                "step": len(plan) + 1,
                "title": "فعال‌سازی طرح وصول سریع مطالبات معوقه و پیش‌فروش مشتریان وفادار",
                "expected_impact": f"تقویت فوری جریان نقدی ماهانه به بالای {proj['formatted_cashflow']}",
                "urgency": "بالا",
            }
        )
    if len(plan) < 3:
        plan.append(
            {
                "step": len(plan) + 1,
                "title": "تخصیص مجدد بودجه تبلیغات به کانال‌های با بازگشت سرمایه بالاتر",
                "expected_impact": "بهبود ۱۰ تا ۱۸ درصدی بازگشت سرمایه بازاریابی",
                "urgency": "متوسط",
            }
        )

    return {
        "ai_summary": summary,
        "rescue_plan": plan[:3],
        "mode": mode,
        "model": used_model,
        "fallback_reason": fallback_reason,
        "privacy_masked": privacy_masked,
    }


# ---------- 4. Executive 1-Click Report Builder ----------

PERIOD_LABELS_FA = {
    "DAILY": "گزارش روزانه مدیرعامل",
    "WEEKLY": "گزارش هفتگی عملکرد",
    "BOARD": "گزارش خلاصه هیئت‌مدیره",
}


def build_executive_report(
    workspace: dict[str, Any],
    evaluation: dict[str, Any],
    actions: list[dict[str, Any]],
    brief: dict[str, Any] | None,
    period_type: str = "DAILY",
) -> dict[str, Any]:
    p_type = period_type.upper() if period_type.upper() in PERIOD_LABELS_FA else "DAILY"
    p_label = PERIOD_LABELS_FA[p_type]
    j_date = today_jalali_str()
    health = evaluation["health"]
    metrics = evaluation["metrics"]
    anomalies = evaluation["top_anomalies"]

    kpi_table = [
        {
            "key": m["key"],
            "title": m["title"],
            "actual": m["formatted_value"],
            "formatted_value": m["formatted_value"],
            "value": m["latest_value"],
            "baseline": m["formatted_baseline"],
            "change": format_percent_signed(m["change_percent"]),
            "change_percent": m["change_percent"],
            "z_score": to_persian_digits(f"{m['z_score']:+.2f}"),
            "status": m["status"],
        }
        for m in metrics
    ]

    key_events = [
        {
            "severity": an["severity"],
            "title": f"{an['metric_title']} ({format_percent_signed(an['change_percent'])})",
            "detail": an["root_cause_summary"],
            "description": an["root_cause_summary"],
            "evidence": an["evidence_badge"],
            "evidence_badge": an["evidence_badge"],
        }
        for an in anomalies[:4]
    ]
    if not key_events:
        key_events.append(
            {
                "severity": "POSITIVE",
                "title": "عملکرد پایدار شاخص‌ها",
                "detail": "تمام شاخص‌های کلیدی در محدوده نرمال آماری قرار دارند.",
                "description": "تمام شاخص‌های کلیدی در محدوده نرمال آماری قرار دارند.",
                "evidence": "پایش خودکار ۳۰ روزه",
                "evidence_badge": "پایش خودکار ۳۰ روزه",
            }
        )

    approved_actions = [
        {
            "title": a["title"],
            "assignee": f"{a['assignee_name']} ({a['assignee_role']})",
            "assignee_name": a["assignee_name"],
            "assignee_role": a["assignee_role"],
            "priority": a["priority_label_fa"],
            "status": a["status"],
            "financial_impact": format_toman(a["financial_impact_toman"]) if a["financial_impact_toman"] > 0 else "عملیاتی",
            "financial_impact_toman": a["financial_impact_toman"],
        }
        for a in actions
        if a["status"] != "DISMISSED"
    ][:6]

    exec_summary = (
        brief["headline"]
        if brief
        else f"گزارش وضعیت «{workspace['name']}» در تاریخ {j_date} شامل {to_persian_digits(health['critical_count'])} بحران فوری و {to_persian_digits(health['warning_count'])} هشدار فعال است."
    )
    outlook = (
        brief["focus_of_day"]
        if brief
        else "با اجرای اقدامات اولویت فوری در جدول فوق، بازگشت شاخص‌های بحرانی به محدوده نرمال طی ۷۲ ساعت پیش‌بینی می‌شود."
    )

    status_label_map = {
        "CRITICAL": "بحرانی",
        "WARNING": "هشدار",
        "POSITIVE": "رشد مثبت",
        "NORMAL": "عادی",
    }
    md_rows = "\n".join(
        f"| {r['title']} | {r['actual']} | {r['baseline']} | {r['change']} | {status_label_map.get(r['status'], 'عادی')} |"
        for r in kpi_table
    )
    md_events = "\n".join(f"- **{e['title']}**: {e['detail']} _({e['evidence']})_" for e in key_events)
    md_acts = "\n".join(
        f"- [{a['priority']}] **{a['title']}** — مسئول: {a['assignee']} (اثر مالی: {a['financial_impact']})"
        for a in approved_actions
    )
    markdown = (
        f"# {p_label} — {workspace['name']} (مدیریار)\n"
        f"**تاریخ:** {j_date} | **کیفیت داده:** {to_persian_digits(workspace['data_quality_score'])}/۱۰۰ | "
        f"**بحران‌های فعال:** {to_persian_digits(health['critical_count'])} مورد\n\n"
        f"## خلاصه اجرایی\n{exec_summary}\n\n"
        f"## جدول وضعیت شاخص‌های کلیدی (KPI)\n"
        f"| شاخص | مقدار فعلی | میانگین عادی | تغییر | وضعیت |\n"
        f"| :--- | :---: | :---: | :---: | :---: |\n"
        f"{md_rows}\n\n"
        f"## رویدادها و ناهنجاری‌های مهم\n{md_events}\n\n"
        f"## اقدامات اولویت‌دار\n{md_acts}\n\n"
        f"## چشم‌انداز و تمرکز بعدی\n{outlook}\n"
    )

    whatsapp_summary = (
        f"📑 {p_label} — {workspace['name']} ({j_date})\n"
        f"کیفیت داده: {to_persian_digits(workspace['data_quality_score'])}/۱۰۰ | بحران‌های فعال: {to_persian_digits(health['critical_count'])} مورد\n\n"
        f"{exec_summary}\n\n"
        f"مهم‌ترین اقدامات:\n"
        + "\n".join(f"• {a['title']} ({a['assignee']})" for a in approved_actions[:3])
        + f"\n\n🎯 {outlook}"
    )

    return {
        "title": f"{p_label} — {workspace['name']} ({j_date})",
        "period_type": p_type,
        "period_label_fa": p_label,
        "generated_jalali": j_date,
        "workspace_name": workspace["name"],
        "health_score": health["score"],
        "health_status_fa": health["status_fa"],
        "data_quality_score": workspace["data_quality_score"],
        "executive_summary": exec_summary,
        "kpi_table": kpi_table,
        "key_events": key_events,
        "approved_actions": approved_actions,
        "outlook": outlook,
        "markdown": markdown,
        "whatsapp_summary": whatsapp_summary,
    }
