from __future__ import annotations

import math
import statistics
from typing import Any

from ..persian import (
    format_metric_value,
    format_percent_signed,
    format_toman,
    is_iran_weekend,
    iso_to_jalali_str,
    to_persian_digits,
)

PRIORITY_LABELS_FA = {
    "URGENT": "فوری",
    "HIGH": "بالا",
    "MEDIUM": "متوسط",
    "LOW": "کم",
}

HEALTH_STATUS_FA = {
    "EXCELLENT": "عالی",
    "STABLE": "پایدار",
    "ATTENTION": "نیازمند توجه",
    "CRITICAL": "بحرانی",
}


def compute_priority(impact_score: int, urgency_score: int) -> tuple[int, str, str]:
    imp = max(1, min(10, int(impact_score)))
    urg = max(1, min(10, int(urgency_score)))
    score = int(round((0.55 * imp + 0.45 * urg) * 10))
    if score >= 80:
        label = "URGENT"
    elif score >= 65:
        label = "HIGH"
    elif score >= 45:
        label = "MEDIUM"
    else:
        label = "LOW"
    return score, label, PRIORITY_LABELS_FA[label]


def _extract_root_cause_driver(
    metric: dict[str, Any],
    points: list[dict[str, Any]],
    change_percent: float,
    status: str,
) -> tuple[str, list[dict[str, Any]]]:
    """Deterministically compare latest breakdown vs baseline breakdowns to spot the real driver."""
    if not points:
        return "داده کافی برای علت‌یابی موجود نیست.", []

    latest_bd = points[-1].get("breakdown") or {}
    if not isinstance(latest_bd, dict) or not latest_bd:
        direction_word = "رشد" if change_percent >= 0 else "افت"
        return (
            f"{direction_word} {to_persian_digits(f'{abs(change_percent):.1f}٪')} نسبت به میانگین بازه پایه ثبت شده است.",
            [],
        )

    prior_sums: dict[str, list[float]] = {}
    for pt in points[:-1][-14:]:
        bd = pt.get("breakdown") or {}
        if isinstance(bd, dict):
            for k, v in bd.items():
                if isinstance(v, (int, float)):
                    prior_sums.setdefault(str(k), []).append(float(v))

    drivers: list[dict[str, Any]] = []
    for k, v in latest_bd.items():
        if not isinstance(v, (int, float)):
            continue
        fv = float(v)
        prev_vals = prior_sums.get(str(k), [])
        prev_avg = statistics.mean(prev_vals) if prev_vals else fv
        delta = fv - prev_avg
        delta_pct = ((delta / prev_avg) * 100.0) if abs(prev_avg) > 1e-9 else (100.0 if abs(delta) > 1e-9 else 0.0)
        drivers.append(
            {
                "segment": str(k),
                "current": round(fv, 2),
                "baseline": round(prev_avg, 2),
                "delta": round(delta, 2),
                "delta_percent": round(delta_pct, 1),
            }
        )

    # Sort cleanly by (has_movement, |delta_percent|, |delta|, |current|) — NEVER mixing percentage & Toman!
    total_abs = sum(abs(d["current"]) for d in drivers) or 1.0
    drivers.sort(
        key=lambda d: (
            1 if abs(d["delta_percent"]) > 0.05 else 0,
            abs(d["delta_percent"]),
            abs(d["delta"]) / total_abs,
            abs(d["current"]) / total_abs,
        ),
        reverse=True,
    )

    if not drivers:
        return "تغییر در کل بخش‌ها توزیع شده است.", []

    top = drivers[0]
    unit = metric.get("unit", "")
    if abs(top["delta_percent"]) >= 12:
        dir_fa = "افزایش" if top["delta"] > 0 else "افت"
        pct_txt = to_persian_digits(f"{abs(top['delta_percent']):.0f}٪")
        why = (
            f"عامل اصلی تغییر در «{top['segment']}» دیده می‌شود "
            f"({dir_fa} {pct_txt} نسبت به میانگین عادی)."
        )
    else:
        top_names = "، ".join(d["segment"] for d in drivers[:2])
        if status in {"CRITICAL", "WARNING"}:
            why = f"بیشترین تمرکز ریسک روی «{top_names}» است (مقدار فعلی: {format_metric_value(points[-1]['value'], unit)})."
        else:
            why = f"عملکرد متعادل است؛ بیشترین سهم مربوط به «{top['segment']}» می‌باشد."

    return why, drivers[:5]


def _classify_point(
    z_score: float,
    change_percent: float,
    direction: str,
    sensitivity: float,
) -> str:
    """
    Classify KPI point respecting the user's `anomaly_sensitivity` cleanly:
    - Higher sensitivity threshold (e.g. 2.5–3.5) makes detection stricter (fewer alerts).
    - Lower sensitivity threshold (e.g. 1.2–1.5) makes detection more responsive.
    """
    is_bad = (z_score < 0) if direction == "UP_IS_GOOD" else (z_score > 0)
    abs_z = abs(z_score)
    crit_z = max(2.2, sensitivity + 0.5)
    # Scale percentage fallback floor proportionally to sensitivity so user slider always matters
    pct_warn_floor = 18.0 * (sensitivity / 1.8)
    pct_crit_floor = 32.0 * (sensitivity / 1.8)

    if is_bad and (abs_z >= crit_z or (abs_z >= sensitivity and abs(change_percent) >= pct_crit_floor)):
        return "CRITICAL"
    if is_bad and (abs_z >= sensitivity or (abs_z >= sensitivity * 0.85 and abs(change_percent) >= pct_warn_floor)):
        return "WARNING"
    if (not is_bad) and abs_z >= max(2.0, sensitivity + 0.2):
        return "POSITIVE"
    return "NORMAL"


def analyze_metric(
    metric: dict[str, Any],
    sensitivity: float = 1.8,
    iran_weekend_aware: bool = True,
) -> dict[str, Any]:
    """
    Deterministic Weekend-Aware Rolling Z-Score & Anomaly Detection Engine.
    - Compares Iran weekdays (Sat-Wed) against prior weekdays, and Thu/Fri against prior weekends.
    - Uses leave-one-out statistics for historical points to eliminate Z-score data leakage.
    - Guards mean == 0 safely to avoid Z explosion.
    """
    points = metric.get("points", [])
    if not points:
        return {
            **metric,
            "latest_value": 0.0,
            "formatted_value": format_metric_value(0.0, metric["unit"]),
            "baseline_mean": 0.0,
            "weekday_mean": 0.0,
            "weekend_mean": 0.0,
            "std_dev": 0.0,
            "lower_bound": 0.0,
            "upper_bound": 0.0,
            "change_percent": 0.0,
            "z_score": 0.0,
            "status": "NORMAL",
            "why_short": "داده‌ای ثبت نشده است.",
            "root_cause_drivers": [],
            "evidence_badge": f"منبع: {metric['title']} • بدون داده",
            "sparkline": [],
            "points": [],
            "anomalies": [],
        }

    latest = points[-1]
    latest_val = float(latest["value"])
    latest_is_wknd = is_iran_weekend(latest["date"])
    unit = metric.get("unit", "")
    direction = metric.get("direction", "UP_IS_GOOD")

    def _stats_for(vals: list[float], fallback_vals: list[float]) -> tuple[float, float]:
        source = vals if len(vals) >= 3 else (fallback_vals if fallback_vals else [latest_val])
        mu = statistics.mean(source)
        if len(source) >= 2:
            sd = statistics.stdev(source)
        else:
            sd = abs(mu) * 0.1
        # Safe minimum std floor even when mu == 0 so Z-score never explodes
        base_floor = 0.5 if unit in {"کالا", "معامله", "سرنخ", "عدد", "سفارش"} else (
            1.0 if unit in {"دقیقه", "روز", "درصد"} else 100_000.0 if unit == "تومان" else 0.1
        )
        min_sd = max(abs(mu) * 0.05, base_floor)
        return mu, max(sd, min_sd)

    prior_points = points[:-1]
    wkday_vals = [float(p["value"]) for p in prior_points if not is_iran_weekend(p["date"])]
    wknd_vals = [float(p["value"]) for p in prior_points if is_iran_weekend(p["date"])]
    all_prior_vals = [float(p["value"]) for p in prior_points]

    if iran_weekend_aware:
        base_pool = wknd_vals if latest_is_wknd else wkday_vals
        mean, std_dev = _stats_for(base_pool, all_prior_vals)
        wkday_mean, wkday_sd = _stats_for(wkday_vals, all_prior_vals)
        wknd_mean, wknd_sd = _stats_for(wknd_vals, all_prior_vals)
    else:
        mean, std_dev = _stats_for(all_prior_vals, [latest_val])
        wkday_mean, wkday_sd = mean, std_dev
        wknd_mean, wknd_sd = mean, std_dev

    z_score = round((latest_val - mean) / std_dev, 2) if std_dev > 0 else 0.0
    z_score = max(-25.0, min(25.0, z_score))
    change_percent = round(((latest_val - mean) / abs(mean)) * 100.0, 1) if abs(mean) > 1e-6 else 0.0

    status = _classify_point(z_score, change_percent, direction, sensitivity)
    lower_bound = round(max(0.0, mean - sensitivity * std_dev), 2)
    upper_bound = round(mean + sensitivity * std_dev, 2)

    why_short, drivers = _extract_root_cause_driver(metric, points, change_percent, status)
    calendar_tag = " • الگو: آخرهفته ایران" if (iran_weekend_aware and latest_is_wknd) else (
        " • الگو: روز کاری ایران" if iran_weekend_aware else ""
    )
    evidence_badge = (
        f"منبع: {metric['title']} • انحراف: {format_percent_signed(change_percent)} • "
        f"Z-Score: {to_persian_digits(f'{z_score:+.2f}')}{calendar_tag}"
    )

    # Historical annotation using leave-one-out baseline (excludes point idx itself from its own baseline!)
    annotated_points: list[dict[str, Any]] = []
    anomalies: list[dict[str, Any]] = []
    all_vals_with_wknd = [(float(p["value"]), is_iran_weekend(p["date"])) for p in points]

    for idx, p in enumerate(points):
        p_val, p_wknd = all_vals_with_wknd[idx]
        if idx == len(points) - 1:
            p_mu, p_sd = mean, std_dev
        else:
            others_all = [v for i, (v, _) in enumerate(all_vals_with_wknd) if i != idx]
            if iran_weekend_aware:
                others_same = [v for i, (v, w) in enumerate(all_vals_with_wknd) if i != idx and w == p_wknd]
                p_mu, p_sd = _stats_for(others_same, others_all)
            else:
                p_mu, p_sd = _stats_for(others_all, [p_val])

        p_lb = round(max(0.0, p_mu - sensitivity * p_sd), 2)
        p_ub = round(p_mu + sensitivity * p_sd, 2)
        p_z = max(-25.0, min(25.0, round((p_val - p_mu) / p_sd, 2) if p_sd > 0 else 0.0))
        p_chg = round(((p_val - p_mu) / abs(p_mu)) * 100.0, 1) if abs(p_mu) > 1e-6 else 0.0
        p_sev = _classify_point(p_z, p_chg, direction, sensitivity)

        is_anom = p_sev in {"CRITICAL", "WARNING"}
        jalali_short = iso_to_jalali_str(p["date"], with_year=False)

        annotated_points.append(
            {
                "date": p["date"],
                "jalali": jalali_short,
                "value": p_val,
                "baseline": round(p_mu, 2),
                "change_percent": p_chg,
                "lower_bound": p_lb,
                "upper_bound": p_ub,
                "is_weekend": p_wknd,
                "is_anomaly": is_anom,
                "severity": p_sev,
                "z_score": p_z,
                "breakdown": p.get("breakdown", {}),
            }
        )

        if is_anom and idx >= max(0, len(points) - 5):
            pt_why, pt_drivers = _extract_root_cause_driver(metric, points[: idx + 1], p_chg, p_sev)
            anomalies.append(
                {
                    "id": f"anom_{metric['key']}_{p['date']}",
                    "metric_key": metric["key"],
                    "metric_title": metric["title"],
                    "unit": unit,
                    "date": p["date"],
                    "jalali": jalali_short,
                    "severity": p_sev,
                    "actual_value": p_val,
                    "formatted_actual": format_metric_value(p_val, unit),
                    "formatted_value": format_metric_value(p_val, unit),
                    "expected_value": round(p_mu, 2),
                    "formatted_expected": format_metric_value(p_mu, unit),
                    "change_percent": p_chg,
                    "z_score": p_z,
                    "root_cause_summary": pt_why,
                    "drivers": pt_drivers,
                    "evidence_badge": (
                        f"منبع: {metric['title']} ({jalali_short}) • انحراف: {format_percent_signed(p_chg)} • "
                        f"Z-Score: {to_persian_digits(f'{p_z:+.2f}')}"
                    ),
                }
            )

    sparkline = [
        {
            "date": ap["date"],
            "jalali": ap["jalali"],
            "value": ap["value"],
            "is_weekend": ap["is_weekend"],
            "is_anomaly": ap["is_anomaly"],
        }
        for ap in annotated_points[-10:]
    ]

    return {
        "key": metric["key"],
        "title": metric["title"],
        "unit": unit,
        "direction": direction,
        "target_value": metric.get("target_value"),
        "weight": metric.get("weight", 1.0),
        "latest_value": latest_val,
        "formatted_value": format_metric_value(latest_val, unit),
        "mean": round(mean, 2),
        "baseline_mean": round(mean, 2),
        "weekday_mean": round(wkday_mean, 2),
        "weekend_mean": round(wknd_mean, 2),
        "formatted_baseline": format_metric_value(mean, unit),
        "std_dev": round(std_dev, 2),
        "lower_bound": lower_bound,
        "upper_bound": upper_bound,
        "change_percent": change_percent,
        "z_score": z_score,
        "status": status,
        "why_short": why_short,
        "root_cause_drivers": drivers,
        "evidence_badge": evidence_badge,
        "sparkline": sparkline,
        "points": annotated_points,
        "anomalies": anomalies,
    }


def evaluate_workspace(
    workspace: dict[str, Any],
    raw_metrics: list[dict[str, Any]],
    actions: list[dict[str, Any]],
) -> dict[str, Any]:
    sensitivity = float(workspace.get("anomaly_sensitivity", 1.8))
    wknd_aware = bool(workspace.get("iran_weekend_aware", True))

    evaluated_metrics = [
        analyze_metric(m, sensitivity=sensitivity, iran_weekend_aware=wknd_aware)
        for m in raw_metrics
    ]

    latest_anomalies: list[dict[str, Any]] = []
    for em in evaluated_metrics:
        if em["status"] in {"CRITICAL", "WARNING"}:
            if em["anomalies"]:
                latest_anomalies.append(em["anomalies"][-1])
            else:
                latest_anomalies.append(
                    {
                        "id": f"anom_{em['key']}_latest",
                        "metric_key": em["key"],
                        "metric_title": em["title"],
                        "unit": em["unit"],
                        "date": em["points"][-1]["date"] if em["points"] else "",
                        "jalali": em["points"][-1]["jalali"] if em["points"] else "",
                        "severity": em["status"],
                        "actual_value": em["latest_value"],
                        "formatted_actual": em["formatted_value"],
                        "formatted_value": em["formatted_value"],
                        "expected_value": em["baseline_mean"],
                        "formatted_expected": em["formatted_baseline"],
                        "change_percent": em["change_percent"],
                        "z_score": em["z_score"],
                        "root_cause_summary": em["why_short"],
                        "drivers": em["root_cause_drivers"],
                        "evidence_badge": em["evidence_badge"],
                    }
                )

    sev_rank = {"CRITICAL": 0, "WARNING": 1, "POSITIVE": 2, "NORMAL": 3}
    latest_anomalies.sort(key=lambda a: (sev_rank.get(a["severity"], 9), -abs(a["z_score"])))

    critical_count = sum(1 for em in evaluated_metrics if em["status"] == "CRITICAL")
    warning_count = sum(1 for em in evaluated_metrics if em["status"] == "WARNING")

    target_penalty = 0.0
    for em in evaluated_metrics:
        t = em.get("target_value")
        if t is None or t == 0:
            continue
        if em["direction"] == "UP_IS_GOOD" and em["latest_value"] < t:
            gap = (t - em["latest_value"]) / abs(t)
            target_penalty += min(3.0, gap * 8.0)
        elif em["direction"] == "DOWN_IS_GOOD" and em["latest_value"] > t:
            gap = (em["latest_value"] - t) / abs(t)
            target_penalty += min(3.0, gap * 5.0)
    target_penalty = min(10.0, target_penalty)

    completed_urgent = sum(
        1
        for a in actions
        if a.get("status") == "DONE" and a.get("priority_label") in {"URGENT", "HIGH"}
    )
    approved_boost = sum(
        1
        for a in actions
        if a.get("status") in {"APPROVED", "IN_PROGRESS"} and a.get("priority_label") == "URGENT"
    )

    # Cap positive action boost at +18 so unresolved critical crises cannot be masked to 100/100!
    action_recovery_boost = min(18.0, (completed_urgent * 6.0) + (approved_boost * 2.0))
    penalty_total = (critical_count * 10.0) + (warning_count * 5.0) + min(10.0, target_penalty)
    # Recovery cannot exceed 70% of current active crisis penalty
    capped_boost = min(action_recovery_boost, penalty_total * 0.7) if penalty_total > 0 else 0.0

    raw_score = 100.0 - penalty_total + capped_boost
    score = int(max(15, min(100, round(raw_score))))
    if score >= 85:
        h_status = "EXCELLENT"
    elif score >= 70:
        h_status = "STABLE"
    elif score >= 50:
        h_status = "ATTENTION"
    else:
        h_status = "CRITICAL"

    return {
        "metrics": evaluated_metrics,
        "top_anomalies": latest_anomalies,
        "health": {
            "score": score,
            "status": h_status,
            "status_fa": HEALTH_STATUS_FA[h_status],
            "critical_count": critical_count,
            "warning_count": warning_count,
            "completed_urgent_today": completed_urgent,
        },
    }


def run_what_if_simulation(
    evaluated_metrics: list[dict[str, Any]],
    *,
    cost_shock_pct: float = 0.0,
    discount_pct: float = 0.0,
    ad_budget_change_pct: float = 0.0,
    conversion_boost_pct: float = 0.0,
    receivables_recovery_pct: float = 0.0,
    financial_baseline: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """
    Deterministic 30-day What-If financial simulation tailored to Iran's volatile market.
    - Uses weighted Iran week (5/7 weekday mean + 2/7 weekend mean) * 30 or explicit financial_baseline
      so Thursday/Friday reference dates NEVER skew monthly revenue!
    - Ensures weekly chart sums reconcile accurately with monthly projected totals.
    """
    rev_metric = next(
        (m for m in evaluated_metrics if m["key"] in {"revenue", "monthly_bookings", "branch_revenue"}),
        next((m for m in evaluated_metrics if m["unit"] == "تومان"), None),
    )

    fb = financial_baseline or {}
    if fb.get("monthly_revenue") and float(fb["monthly_revenue"]) > 0:
        base_monthly_rev = float(fb["monthly_revenue"])
    elif rev_metric:
        wkday_m = float(rev_metric.get("weekday_mean") or rev_metric.get("baseline_mean") or 0)
        wknd_m = float(rev_metric.get("weekend_mean") or rev_metric.get("baseline_mean") or 0)
        if wkday_m > 0 and wknd_m > 0:
            weighted_daily = (5.0 / 7.0) * wkday_m + (2.0 / 7.0) * wknd_m
        else:
            weighted_daily = float(rev_metric.get("baseline_mean") or 80_000_000.0)
        base_monthly_rev = weighted_daily * 30.0
    else:
        base_monthly_rev = 2_400_000_000.0

    overdue_metric = next(
        (m for m in evaluated_metrics if m["key"] in {"overdue_invoices", "overdue_invoices_m"}),
        None,
    )
    if fb.get("overdue_receivables") is not None and float(fb["overdue_receivables"]) >= 0:
        overdue_pool = float(fb["overdue_receivables"])
    elif overdue_metric:
        overdue_pool = (
            overdue_metric["latest_value"] * 1_000_000.0
            if overdue_metric.get("unit") == "میلیون تومان"
            else overdue_metric["latest_value"]
        )
    else:
        overdue_pool = (base_monthly_rev / 30.0) * 3.5

    # Baseline 30-day P&L (use industry-specific ratios when provided in financial_baseline)
    base_cogs_ratio = float(fb.get("cogs_ratio", 0.58))
    base_ad_ratio = float(fb.get("ad_ratio", 0.09))
    base_fixed_ratio = float(fb.get("fixed_ratio", 0.13))
    base_cogs = base_monthly_rev * base_cogs_ratio
    base_ad = base_monthly_rev * base_ad_ratio
    base_fixed = base_monthly_rev * base_fixed_ratio
    base_cost = base_cogs + base_ad + base_fixed
    base_profit = base_monthly_rev - base_cost
    base_margin = (base_profit / base_monthly_rev) * 100.0 if base_monthly_rev > 0 else 0.0
    base_cashflow = base_profit - (overdue_pool * 0.25)

    # Clamp inputs safely
    c_shock = max(-20.0, min(50.0, float(cost_shock_pct)))
    disc = max(0.0, min(35.0, float(discount_pct)))
    ad_chg = max(-50.0, min(100.0, float(ad_budget_change_pct)))
    conv_chg = max(-30.0, min(50.0, float(conversion_boost_pct)))
    recov = max(0.0, min(100.0, float(receivables_recovery_pct)))

    disc_vol_lift = 1.0 + (disc / 100.0) * 1.25 * (1.0 - disc / 120.0)
    ad_factor = 1.0 + ad_chg / 100.0
    ad_vol_lift = 1.0 + 0.28 * (math.sqrt(max(0.25, ad_factor)) - 1.0)
    conv_vol_lift = 1.0 + (conv_chg / 100.0) * 0.65

    volume_multiplier = max(0.4, disc_vol_lift * ad_vol_lift * conv_vol_lift)
    price_multiplier = 1.0 - (disc / 100.0)

    proj_monthly_rev = base_monthly_rev * volume_multiplier * price_multiplier
    proj_cogs = base_cogs * volume_multiplier * (1.0 + c_shock / 100.0)
    proj_ad = base_ad * ad_factor
    proj_fixed = base_fixed * (1.0 + (c_shock / 100.0) * 0.25)
    proj_cost = proj_cogs + proj_ad + proj_fixed
    proj_profit = proj_monthly_rev - proj_cost
    proj_margin = (proj_profit / proj_monthly_rev) * 100.0 if proj_monthly_rev > 0 else 0.0
    recovered_cash = overdue_pool * (recov / 100.0)
    proj_cashflow = proj_profit - (overdue_pool * 0.25) + recovered_cash

    rev_diff = proj_monthly_rev - base_monthly_rev
    profit_diff = proj_profit - base_profit
    margin_diff = proj_margin - base_margin
    cashflow_diff = proj_cashflow - base_cashflow

    if proj_profit <= 0 or proj_margin < 5.0:
        risk_level = "CRITICAL"
    elif profit_diff < -base_profit * 0.20 or proj_margin < 12.0:
        risk_level = "HIGH"
    elif profit_diff < 0:
        risk_level = "MEDIUM"
    else:
        risk_level = "LOW"

    # Build 4-week comparison series where sum(weights) == 1.0 AND sum(delta_weights) == 1.0!
    week_weights = [0.23, 0.25, 0.26, 0.26]  # sums to 1.00
    delta_weights = [0.20, 0.24, 0.27, 0.29]  # sums to 1.00 (gradual ramp, exact reconciliation!)
    comparison_series = []
    for idx, (w, dw) in enumerate(zip(week_weights, delta_weights), start=1):
        comparison_series.append(
            {
                "week": to_persian_digits(f"هفته {idx}"),
                "baseline_revenue": round(base_monthly_rev * w),
                "projected_revenue": round(base_monthly_rev * w + rev_diff * dw),
                "baseline_profit": round(base_profit * w),
                "projected_profit": round(base_profit * w + profit_diff * dw),
            }
        )

    return {
        "inputs": {
            "cost_shock_pct": c_shock,
            "discount_pct": disc,
            "ad_budget_change_pct": ad_chg,
            "conversion_boost_pct": conv_chg,
            "receivables_recovery_pct": recov,
        },
        "baseline": {
            "monthly_revenue": round(base_monthly_rev),
            "formatted_revenue": format_toman(base_monthly_rev),
            "monthly_cost": round(base_cost),
            "formatted_cost": format_toman(base_cost),
            "monthly_profit": round(base_profit),
            "formatted_profit": format_toman(base_profit),
            "profit_margin_pct": round(base_margin, 1),
            "cashflow_30d": round(base_cashflow),
            "formatted_cashflow": format_toman(base_cashflow),
        },
        "projected": {
            "monthly_revenue": round(proj_monthly_rev),
            "formatted_revenue": format_toman(proj_monthly_rev),
            "monthly_cost": round(proj_cost),
            "formatted_cost": format_toman(proj_cost),
            "monthly_profit": round(proj_profit),
            "formatted_profit": format_toman(proj_profit),
            "profit_margin_pct": round(proj_margin, 1),
            "cashflow_30d": round(proj_cashflow),
            "formatted_cashflow": format_toman(proj_cashflow),
        },
        "deltas": {
            "revenue_diff": round(rev_diff),
            "formatted_revenue_diff": format_toman(rev_diff),
            "profit_diff": round(profit_diff),
            "formatted_profit_diff": format_toman(profit_diff),
            "margin_diff_pts": round(margin_diff, 1),
            "cashflow_diff": round(cashflow_diff),
            "formatted_cashflow_diff": format_toman(cashflow_diff),
        },
        "comparison_series": comparison_series,
        "risk_level": risk_level,
    }
