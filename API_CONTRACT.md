# قرارداد مشترک API سامانه «نَبضِ مدیر» (NabzModir AI)

> **Base URL (Dev):** Vite proxies `/api/*` directly to `http://127.0.0.1:8000` (so Frontend calls `/api/...`).  
> **تمام اعداد، Z-Score، امتیاز سلامت و اولویت ۱۰۰٪ توسط موتور ریاضی بک‌اند محاسبه می‌شوند.**

---

## ۱. فضاهای کاری و سناریوها (Workspaces)
- `GET /api/workspaces`
  - Response: `{ active_workspace_id: string, workspaces: [{ id, slug, name, industry, currency, data_quality_score, iran_weekend_aware, privacy_masking, anomaly_sensitivity, team_members: [...] }] }`
- `POST /api/workspaces/switch`
  - Body: `{ workspace_id: string }` (accepts `id` or `slug`, e.g. `"kalamarket"`, `"rayapars"`, `"cafedidar"`)
  - Response: `{ ok: true, workspace: {...} }`

## ۲. مرکز فرماندهی روزانه (Command Center — صفحه اول)
- `GET /api/overview?workspace_id=...`
  - Response:
    ```json
    {
      "workspace": { "id": "...", "slug": "kalamarket", "name": "فروشگاه آنلاین کالامارکت", "industry": "ecommerce", "currency": "تومان", "data_quality_score": 96, "iran_weekend_aware": true, "privacy_masking": true, "anomaly_sensitivity": 1.8 },
      "today_jalali": "۱۰ دی ۱۴۰۵",
      "ai_status": { "mode": "mock|live|mock-fallback", "model": "...", "has_api_key": false },
      "health": { "score": 68, "status": "ATTENTION", "status_fa": "نیازمند توجه", "critical_count": 2, "warning_count": 1, "completed_urgent_today": 0 },
      "brief": { "id": 1, "headline": "...", "highlights": ["..."], "risks": ["..."], "focus_of_day": "...", "generated_by": "AI|FALLBACK", "whatsapp_text": "...", "created_at": "..." },
      "kpis": [
        {
          "key": "revenue", "title": "فروش روزانه", "unit": "تومان", "direction": "UP_IS_GOOD",
          "latest_value": 61000000, "formatted_value": "۶۱ میلیون تومان",
          "baseline_mean": 84500000, "change_percent": -27.8, "z_score": -2.75,
          "status": "CRITICAL|WARNING|POSITIVE|NORMAL",
          "why_short": "افت عمدتاً از کانال وب‌سایت هم‌زمان با خطای درگاه پرداخت",
          "evidence_badge": "منبع: فروش روزانه • انحراف: ۲۷.۸٪- • Z-Score: -2.75",
          "sparkline": [{ "date": "2026-12-25", "jalali": "۴ دی", "value": 84000000, "is_weekend": false }]
        }
      ],
      "top_anomalies": [ ... ],
      "top_actions": [ ... ],
      "team_notes": [{ "id": 1, "sender": "امیر کریمی (مدیر فنی)", "channel": "تلگرام", "content": "...", "created_at": "..." }]
    }
    ```
- `POST /api/briefing/generate`
  - Body: `{ workspace_id?: string }`
  - Response: `{ brief: {...}, new_actions_count: number, mode: string, privacy_masked: boolean }`

## ۳. پایش شاخص‌ها و کشف ناهنجاری (Metrics & Anomalies)
- `GET /api/metrics?workspace_id=...`
  - Response: `{ workspace_id, iran_weekend_aware, anomaly_sensitivity, metrics: [{ key, title, unit, direction, target_value, latest_value, formatted_value, mean, std_dev, lower_bound, upper_bound, change_percent, z_score, status, evidence_badge, points: [{ date, jalali, value, lower_bound, upper_bound, is_weekend, is_anomaly, breakdown }], anomalies: [...] }] }`
- `POST /api/metrics/simulate-anomaly`
  - Body: `{ workspace_id?: string, metric_key?: string, drop_percent?: number }` (defaults: `revenue`, `30`)
  - Response: `{ ok: true, anomaly: {...}, created_action: {...}, health: {...} }`
- `POST /api/metrics/reset-scenario`
  - Body: `{ workspace_id?: string }` — resets demo anomalies/points back to clean seeded state!

## ۴. صف اولویت‌بندی و کارت‌های اقدام (Review-First Action Queue)
- `GET /api/actions?workspace_id=...&status=...&priority=...`
  - Response: `{ actions: [{ id, workspace_id, title, description, rationale, category, metric_key, evidence_badge, financial_impact_toman, impact_score, urgency_score, priority_score, priority_label, priority_label_fa, estimated_minutes, assignee_name, assignee_role, draft_messages: { formal, friendly, firm }, status, source, created_at }], health: {...} }`
- `POST /api/actions`
  - Body: `{ workspace_id?, title, description?, rationale?, category?, impact_score?, urgency_score?, financial_impact_toman?, assignee_name?, assignee_role?, estimated_minutes?, metric_key?, draft_message? }`
- `PATCH /api/actions/{id}`
  - Body: `{ status?: "SUGGESTED"|"APPROVED"|"IN_PROGRESS"|"DONE"|"DISMISSED", assignee_name?, title?, impact_score?, urgency_score? }`
  - Response: `{ action: {...}, health: {...} }`
- `POST /api/actions/reprioritize`
  - Body: `{ workspace_id?: string }`
  - Response: `{ actions: [...], updated_count: number }`

## ۵. ادغام اکسل و پیام‌های پراکنده تیم (Cross-Source Context Correlator)
- `GET /api/context/notes?workspace_id=...`
- `POST /api/context/correlate`
  - Body: `{ workspace_id?: string, sender?: string, channel?: string, raw_messages: string }`
  - Response: `{ saved_notes: [...], correlations: [{ kpi_key, kpi_title, metric_change_percent, linked_message, root_cause_insight, confidence, evidence_badge, suggested_action: {...} }], summary: string, mode: string }`

## ۶. شبیه‌ساز بحران و تصمیم «چه می‌شود اگر؟» (What-If Simulator)
- `POST /api/simulator/run`
  - Body: `{ workspace_id?: string, cost_shock_pct: number (-20..50), discount_pct: number (0..35), ad_budget_change_pct: number (-50..100), conversion_boost_pct: number (-30..50), receivables_recovery_pct?: number (0..100) }`
  - Response:
    ```json
    {
      "baseline": { "monthly_revenue": 2550000000, "monthly_cost": 1785000000, "monthly_profit": 765000000, "profit_margin_pct": 30.0, "cashflow_30d": 620000000 },
      "projected": { "monthly_revenue": ..., "monthly_cost": ..., "monthly_profit": ..., "profit_margin_pct": ..., "cashflow_30d": ... },
      "deltas": { "revenue_diff": ..., "profit_diff": ..., "margin_diff_pts": ..., "cashflow_diff": ... },
      "comparison_series": [{ "week": "هفته ۱", "baseline_profit": ..., "projected_profit": ..., "baseline_revenue": ..., "projected_revenue": ... }],
      "risk_level": "LOW|MEDIUM|HIGH|CRITICAL",
      "ai_summary": "...",
      "rescue_plan": [{ "step": 1, "title": "...", "expected_impact": "...", "urgency": "فوری" }],
      "mode": "mock|live"
    }
    ```

## ۷. کشوی تحلیلگر هوشمند + دکمه «چرا؟» (Contextual Analyst)
- `POST /api/analyst/chat`
  - Body: `{ workspace_id?: string, message: string, kpi_key?: string }`
  - Response: `{ answer: string, key_numbers: [{ label, value }], evidence_badges: [string], proposed_action: {...}|null, mode: string, privacy_masked: boolean }`
- `GET /api/analyst/history?workspace_id=...` & `DELETE /api/analyst/history?workspace_id=...`

## ۸. دروازه سلامت داده و آپلود فایل (Data Hygiene Gate)
- `POST /api/data/import` (`multipart/form-data`: `file`, optional `workspace_name`, optional `apply_to_workspace_id`)
  - Response: `{ workspace: {...}, hygiene: { data_quality_score: 82, total_rows: 32, valid_rows: 29, duplicate_rows_removed: 2, missing_cells_fixed: 3, persian_digits_normalized: 18, rial_to_toman_converted: true, outliers_flagged: [...], column_mapping: {...}, issues: [{ severity, message }] }, kpis_created: [...], anomalies_detected: number }`
- `GET /api/data/samples` — lists downloadable sample files (`sample-sales-dirty-iran.csv`, `sample-team-messages.txt`)
- `GET /api/data/samples/{filename}` — downloads the sample file directly!

## ۹. گزارش‌ساز مدیریتی تک‌کلیک (Executive Reports)
- `GET /api/reports?workspace_id=...`
- `POST /api/reports`
  - Body: `{ workspace_id?: string, period_type: "DAILY"|"WEEKLY"|"BOARD" }`
  - Response: `{ id, title, period_type, period_label_fa, generated_jalali, health_score, data_quality_score, executive_summary, kpi_table: [...], key_events: [...], approved_actions: [...], outlook: string, markdown: string, whatsapp_summary: string, created_at }`
- `GET /api/reports/{id}`

## ۱۰. تنظیمات و سپر حریم خصوصی (Settings & Privacy Shield)
- `GET /api/settings?workspace_id=...`
- `PATCH /api/settings`
  - Body: `{ workspace_id?, anomaly_sensitivity?, iran_weekend_aware?, privacy_masking?, ai_model? }`
- `GET /api/settings/privacy-preview?workspace_id=...`
  - Response: `{ privacy_masking: true, original_sample: "...", masked_sample: "...", entities_masked: [{ type, original, token }] }`
- `POST /api/settings/test-ai` — tests AvalAI / OpenAI-compatible key live!
