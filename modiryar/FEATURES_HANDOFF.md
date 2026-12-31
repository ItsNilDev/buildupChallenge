# راهنمای فنی و انتقال قابلیت‌های مدیر‌یار (ModirYar Features Handoff — V1 تا V3)

این سند مرجع کامل معماری، قرارداد API، مدل‌های داده، الگوهای رابط کاربری و **راهنمای گام‌به‌گام انتقال (Porting Guide)** برای مهندس یا ایجنت بعدی است که می‌خواهد تمام قابلیت‌های پیاده‌سازی‌شده در شاخه `feat/modiryar-v3-features` (پوشه `modiryar/`) را به اپلیکیشن اصلی مخزن `buildupChallenge` منتقل کند.

> **قانون کلیدی فاز ۱:** اتصال تلگرام به صورت عمدی به **فاز ۲** موکول شده است (`telegram_enabled: false`). هیچ کتابخانه یا تماس شبکه خارجی برای ربات تلگرام وجود ندارد و کل برنامه (از جمله فونت فارسی، نمودارهای SVG و نقشه ۳۱ استان ایران) **۱۰۰٪ آفلاین و بدون CDN خارجی** کار می‌کند.

---

## ۱. فهرست جامع قابلیت‌های پیاده‌سازی‌شده (V1 → V2 → V2.5 → V3)

| نسخه | شناسه قابلیت | نام قابلیت | شرح کوتاه و ارزش کسب‌وکاری |
|---|---|---|---|
| V1 | Core Cockpit | داشبورد نقش‌محور + امتیاز سلامت + خلاصه صبحگاهی | دیدگاه تفکیکی `ceo` / `finance` / `inventory` / `logistics`، امتیاز سلامت ۰ تا ۱۰۰ در ۵ بخش، KPIهای کلیدی، هشدارهای پیشگیرانه و صف اقدامات با پیش‌نویس آماده اجرا |
| V1 | Live Demo & QA | شبیه‌ساز بحران، آپلود CSV و پرسش‌وپاسخ داده‌محور | تزریق رویداد (`returns_spike`, `stock_drain`, `new_payable_check`)، بارگذاری CSV (multipart و JSON)، دانلود قالب نمونه و دستیار پرسش‌وپاسخ فارسی روی داده‌های زنده |
| V2 | Offline Typography | فونت محلی `Vazirmatn-VF.woff2` + سایدبار راست‌چین | سایدبار ثابت سمت راست (`#0f172a`) با جابه‌جایی بدون رفرش بین نماها و ارقام فارسی استاندارد (`font-feature-settings: "ss01"`) |
| V2 | Proactive Inbox | صندوق پیام‌های پیشگیرانه + Toast اعلان مشکل | با هر ثبت داده که ریسک ایجاد کند، موتور پیام هشدار به همراه راهکار پیشنهادی (`new_messages`) تولید و به صورت Toast و شمارنده خوانده‌نشده نمایش می‌دهد |
| V2 | Iran 31-Province Map | نقشه جغرافیایی واقعی ۳۱ استان ایران (OSM) | نقشه از پیش تصویرشده با تقریب `cos(32.5°)` در `iran_map_svg.json` (~23 KB)، رنگ‌آمیزی ریسک استانی، خطوط ارسال از هاب تهران و عیب‌یابی هوشمند گلوگاه‌های حمل |
| V2.5 | Entry Studio & Cargo | استودیوی ثبت Review-First + مدیریت ۱۷ فیلد بار | استودیوی تب‌دار با کارت «پیش‌نمایش زنده اثر قبل از ثبت»، پشتیبانی از **هر ۳۱ استان + شهر دلخواه** و ویرایش ۱۷ فیلد دقیق بار (وزن، تعداد بسته، بسته‌بندی، اولویت، کدپستی، هزینه ارسال و ...) + بررسی هوشمند ریسک کدپستی و شکستنی |
| V3 | **Feature #2** | **تقویم و پیش‌بینی نقدینگی ۳۰ روزه (`cashflow_runway`)** | پیش‌بینی روزبه‌روز مانده بانک برای ۳۰ روز آینده (چک‌ها + جریان فروش + هزینه‌های ثابت روز ۱۵ و ۲۵)، نمایش ناحیه قرمز منفی و چک‌باکس‌های زنده What-If (`sim_levers`) |
| V3 | **Feature #3** | **رادار سود واقعی کانال‌های فروش (`channel_radar`)** | تفکیک `دیجی‌کالا`، `باسلام`، `سایت شخصی` و `فروش عمده` با محاسبه کمیسیون، هزینه ارسال/مرجوعی و حاشیه سود خالص واقعی (در کنار فیلد `channel` در ثبت فاکتور) |
| V3 | **Feature #4** | **رادار صدای مشتری و نقشه شکایت‌ها (`voc_radar`)** | تجمیع `customer_feedback.csv` + دلایل مرجوعی فاکتورها + یادداشت مشکلات مرسولات در خوشه‌های شکایت با معرفی مقصر اصلی (کالا/شرکت حمل/استان) + فرم ثبت بازخورد جدید |
| V3 | **Feature #8** | **پایش عملکرد تیم و گلوگاه‌های داخلی (`team_sla`)** | سنجش نرخ پایبندی SLA در ۴ واحد (`واحد مالی`، `واحد انبار و تأمین`، `واحد لجستیک و ارسال`، `واحد فروش و پشتیبانی`) با دکمه‌های تذکر فوری، تکمیل و تغییر واحد مسئول |
| V3 | **Feature #9** | **گزارش ۱ صفحه‌ای هیئت‌مدیره (`generate_executive_report`)** | تولید گزارش یک‌صفحه‌ای قابل چاپ (`@media print`) و قابل دانلود در فرمت‌های `html` و `markdown` شامل تمام شاخص‌های حیاتی کسب‌وکار |

---

## ۲. ساختار دقیق فایل‌ها و مسئولیت هر فایل

```text
modiryar/
├── README.md                          # راهنمای اجرای محلی و معرفی قابلیت‌ها
├── FEATURES_HANDOFF.md                # همین سند (مرجع فنی و راهنمای انتقال به مخزن اصلی)
├── run.sh                             # اسکریپت اجرای اجرایی uvicorn روی پورت 8000 (با fallback به python3 -m uvicorn)
├── backend/
│   ├── __init__.py                    # شناسه پکیج backend
│   ├── models.py                      # مدل‌های Pydantic v2 برای درخواست‌ها و پاسخ‌های کامل داشبورد و گزارش
│   ├── engine.py                      # کلاس BusinessEngine(data_dir): تمام محاسبات آفلاین، تحلیل‌ها، شبیه‌سازها و جهش‌های داده
│   └── main.py                        # سرور FastAPI، CORS، سرو فایل‌های استاتیک و فونت، و تمام endpointهای REST
├── data/
│   ├── sales_invoices.csv             # فاکتورهای فروش/مرجوعی ۳۰ روزه + ستون channel (ساختار سازگار با حسابفا)
│   ├── inventory.csv                  # موجودی انبار، lead_time_days، تأمین‌کننده و کالاهای راکد/کم‌موجودی
│   ├── checks_cashflow.csv            # مانده بانک، چک‌های پرداختی و دریافتی
│   ├── customers.csv                  # مشتریان عمده/VIP، چرخه سفارش و ریسک ریزش
│   ├── shipments.csv                  # مرسولات سراسر ایران با ۱۷ فیلد کامل (وزن، بسته، بسته‌بندی، اولویت، کدپستی، تلفن و ...)
│   ├── customer_feedback.csv          # ۲۰ رکورد بازخورد و تیکت مشتریان across کانال‌ها و استان‌ها (ویژه VoC)
│   ├── iran_provinces.geojson         # فایل خام مرز ۳۱ استان ایران از OSM (منبع تولید نقشه)
│   └── iran_map_svg.json              # نقشه سبک و تصویرشده ۳۱ استان (viewBox="0 0 640 580"، حدود ۲۳ KB) + مختصات شهرها و دریاها
├── frontend/
│   ├── index.html                     # اسکلت RTL فارسی (`lang="fa" dir="rtl"`) شامل سایدبار، ۸ نمای اصلی و مودال‌ها
│   ├── styles.css                     # استایل کامل بدون CDN، `@font-face` وزیرمتن، استایل نقشه و قوانین `@media print`
│   ├── app.js                         # منطق Vanilla ES6+، رندر نمودارهای SVG، نقشه ۳۱ استان، What-If نقدینگی و اتصال به API
│   └── fonts/
│       └── Vazirmatn-VF.woff2         # فونت متغیر آفلاین وزیرمتن (~109 KB)
└── tests/
    └── test_api.py                    # مجموعه تست‌های سرتاسری (pytest + TestClient + سرور زنده uvicorn + بررسی قرارداد UI)
```

---

## ۳. فهرست کامل Endpointهای API (`backend/main.py`)

تمام پاسخ‌های خطا از کد `400` برای ورودی نامعتبر و `404` برای شناسه ناموجود استفاده می‌کنند. تمام مقادیر عددی در JSON از نوع `int`/`float` استاندارد پایتون هستند (بدون `numpy.int64`).

### ۳.۱. فایل‌های استاتیک و سلامت سرویس
| متد | مسیر | توضیح |
|---|---|---|
| `GET` | `/` | سرو `frontend/index.html` (`text/html; charset=utf-8`) |
| `GET` | `/static/*` | سرو پوشه `frontend/` از جمله `/static/styles.css`، `/static/app.js` و `/static/fonts/Vazirmatn-VF.woff2` |
| `GET` | `/styles.css`, `/app.js` | مسیرهای کمکی مستقیم برای سازگاری با آدرس نسبی |
| `GET` | `/api/health` | پاسخ: `{"status": "ok", "telegram_enabled": false}` |

### ۳.۲. داشبورد، گزارش هیئت‌مدیره و پرسش‌وپاسخ
| متد | مسیر | پارامترها / بدنه | پاسخ |
|---|---|---|---|
| `GET` | `/api/dashboard` | Query: `role` ∈ `{"ceo","finance","inventory","logistics"}` (پیش‌فرض `"ceo"`) | شیء کامل `DashboardResponse` (بخش ۴) |
| `GET` | `/api/report/executive` | Query: `format` ∈ `{"markdown","html"}` (پیش‌فرض `"markdown"`), `download` (`0`/`1` یا `false`/`true`) | اگر `download=0`: JSON (`ExecutiveReportResponse`)؛ اگر `download=1`: فایل با هدر `Content-Disposition: attachment` |
| `POST` | `/api/ask` | `{"question": "..."}` | `{"answer": str, "supporting_metrics": [{"label", "value"}], "suggested_action_id": str\|null}` |

### ۳.۳. ثبت و ویرایش زنده داده‌ها (Interactive Mutations)
تمام endpointهای این دسته پس از اعمال تغییر و محاسبه مجدد، ساختار استاندارد `MutationResponse` برمی‌گردانند:
`{"message": str, "new_messages": [ProactiveMessage, ...], "dashboard": DashboardResponse}`

| متد | مسیر | بدنه درخواست (JSON) | اعتبارسنجی و خطاها |
|---|---|---|---|
| `POST` | `/api/entries/invoice` | `{customer_id, product_id, qty, unit_price, status="paid", return_reason="", channel="سایت شخصی"}` | `400` اگر `qty<=0`، `unit_price<=0` یا `status` نامعتبر (`paid`/`unpaid`/`returned`) |
| `POST` | `/api/entries/check` | `{type, amount, due_in_days=3, counterparty=""}` | `type` ∈ `{"payable_check","receivable_check","bank_adjustment"}`؛ `400` در ورودی نامعتبر |
| `POST` | `/api/entries/inventory` | `{product_id?, name?, category="لوازم جانبی", stock_delta?, stock_qty?, lead_time_days=4, supplier_name="تأمین‌کننده جدید"}` | `400` اگر نه `product_id` و نه `name` ارسال شود یا `stock_qty<0` |
| `POST` | `/api/entries/shipment` | `{province, city="", carrier="تیپاکس", customer_name, product_name, value_toman=0, status="in_transit", eta_days=2, elapsed_days=1, issue_note="", weight_kg=1.5, package_count=1, packaging="استاندارد", priority="عادی", shipping_cost=180000, postal_code="", receiver_phone=""}` | پشتیبانی از هر ۳۱ استان؛ `400` اگر `weight_kg<=0`، `package_count<1`، `eta_days<1` یا `status` نامعتبر |
| `PATCH` | `/api/shipments/{shipment_id}` | هر زیرمجموعه‌ای از ۱۷ فیلد اختیاری مرسوله (`status`, `carrier`, `issue_note`, `province`, `city`, `customer_name`, `product_name`, `value_toman`, `shipping_cost`, `weight_kg`, `package_count`, `packaging`, `priority`, `postal_code`, `receiver_phone`, `eta_days`, `elapsed_days`) | `404` شناسه ناموجود، `400` مقادیر نامعتبر |
| `PATCH` | `/api/checks/{check_id}/settle` | بدون بدنه | تسویه چک و به‌روزرسانی مانده بانک؛ `404` شناسه ناموجود |
| `PATCH` | `/api/invoices/{invoice_id}/pay` | بدون بدنه | تغییر وضعیت فاکتور به `paid` و واریز به بانک؛ `404` شناسه ناموجود |
| `POST` | `/api/entries/feedback` | `{channel="سایت شخصی", product_name="", province="تهران", rating, category="سایر نظرات", comment}` | `400` اگر `rating` خارج از `1..5` یا `comment` خالی باشد؛ در `rating<=2` پیام هشدار `new_messages` تولید می‌کند |

### ۳.۴. اقدامات، پیام‌ها، تیم SLA، شبیه‌ساز و CSV
| متد | مسیر | بدنه درخواست | خروجی / خطاها |
|---|---|---|---|
| `POST` | `/api/actions/{action_id}/execute` | اختیاری: `{"note": ""}` | `DashboardResponse` به‌روزشده؛ `404` شناسه ناموجود |
| `POST` | `/api/messages/read-all` | بدون بدنه | `MutationResponse` با `unread_messages_count: 0` |
| `POST` | `/api/messages/{message_id}/read` | بدون بدنه | `MutationResponse`؛ `404` شناسه ناموجود |
| `POST` | `/api/team/tasks/{task_id}/nudge` | بدون بدنه | `MutationResponse` (ثبت تذکر فوری + پیام هشدار)؛ `404` شناسه ناموجود |
| `POST` | `/api/team/tasks/{task_id}/complete` | بدون بدنه | `MutationResponse` (تکمیل کار + ارتقای SLA)؛ `404` شناسه ناموجود |
| `POST` | `/api/team/tasks/{task_id}/reassign` | `{"unit": "..."}` | `MutationResponse`؛ `404` شناسه ناموجود، `400` واحد نامعتبر |
| `POST` | `/api/simulate` | `{"event_type": "returns_spike"\|"stock_drain"\|"new_payable_check"}` | `{"event_label": str, "new_messages": [...], "dashboard": DashboardResponse}`؛ `400` نوع نامعتبر |
| `POST` | `/api/upload-csv` | `multipart/form-data` (`file`) **یا** `application/json` (`{"csv_text": "..."}`) | `{"rows_added": int, "new_messages": [...], "dashboard": DashboardResponse}`؛ `400` در CSV خراب |
| `POST` | `/api/upload-csv-text` | `{"csv_text": "..."}` | همانند `/api/upload-csv` |
| `GET` | `/api/sample-csv` | — | فایل نمونه قابل دانلود (`sample_sales_invoices.csv`) |
| `POST` | `/api/reset` | بدون بدنه | بازنشانی کامل تمام DataFrameها، پیام‌ها و کارهای تیمی به حالت اولیه (`DashboardResponse`) |

---

## ۴. قرارداد JSON پاسخ داشبورد (`GET /api/dashboard`)

ساختار کامل کلیدهای سطح اول در `DashboardResponse` (مدل دقیق در `backend/models.py`):

```json
{
  "business_name": "فروشگاه و پخش لوازم دیجیتال آوا",
  "report_date_jalali": "۱۰ دی ۱۴۰۵",
  "role": "ceo",
  "health": { "overall": 55, "cashflow": 35, "inventory": 58, "sales": 68, "customers": 62, "logistics": 52 },
  "kpis": {
    "yesterday_sales": 0, "sales_change_pct": 0.0, "week_sales": 0,
    "estimated_net_profit_week": 0, "bank_balance": 120000000, "upcoming_checks_7d": 180000000,
    "overdue_receivables": 85000000, "return_rate_pct": 4.4, "low_stock_count": 3, "churn_risk_count": 4
  },
  "morning_brief": { "headline": "...", "summary_lines": ["..."], "top_win": "...", "top_risk": "..." },
  "charts": {
    "daily_sales": [{ "date": "۲۶ آذر", "sales": 0, "returns": 0 }],
    "department_risk": [{ "department": "finance", "label": "مالی و چک‌ها", "score": 35 }]
  },
  "alerts": [{ "id": "...", "department": "finance", "department_label": "...", "severity": "critical", "title": "...", "description": "...", "root_cause": "...", "impact_toman": 0, "days_left": 3, "related_action_id": "..." }],
  "actions": [{ "id": "...", "priority": "P0", "priority_label": "...", "department": "...", "department_label": "...", "title": "...", "why": "...", "impact_toman": 0, "assignee": "...", "action_type": "sms_draft", "draft_title": "...", "draft_content": "...", "status": "pending", "note": "" }],
  "messages": [{ "id": "...", "time": "...", "department": "...", "department_label": "...", "severity": "critical", "title": "...", "body": "...", "suggested_fix": "...", "related_action_id": null, "read": false }],
  "unread_messages_count": 5,
  "shipments": {
    "summary": { "total": 24, "delivered": 0, "in_transit": 0, "delayed": 0, "issue": 0, "returned": 0, "on_time_rate_pct": 0.0, "avg_delivery_days": 0.0 },
    "provinces": [{ "province": "خوزستان", "city": "اهواز", "map_x": 0.0, "map_y": 0.0, "total": 3, "delayed_or_issue": 3, "returned": 0, "avg_days": 0.0, "risk_level": "critical", "probable_causes": ["..."], "recommended_action": "..." }],
    "all_provinces": [{ "province": "تهران", "default_city": "تهران", "x": 252.2, "y": 171.5 }],
    "carrier_stats": [{ "carrier": "تیپاکس", "total": 0, "issue_rate_pct": 0.0, "avg_days": 0.0 }],
    "items": [{ "shipment_id": "...", "tracking_code": "...", "date": "...", "origin_city": "تهران", "province": "...", "city": "...", "carrier": "...", "customer_name": "...", "product_name": "...", "value_toman": 0, "status": "delayed", "status_label": "تأخیر خورده", "eta_days": 2, "elapsed_days": 5, "issue_note": "...", "weight_kg": 2.5, "package_count": 1, "packaging": "استاندارد", "priority": "عادی", "shipping_cost": 180000, "postal_code": "...", "receiver_phone": "..." }],
    "bottleneck_diagnoses": [{ "id": "...", "province": "...", "city": "...", "severity": "critical", "title": "...", "probable_cause": "...", "evidence": "...", "recommendation": "..." }],
    "map_geo": { "viewBox": "0 0 640 580", "provinces": [{ "name_fa": "...", "name_en": "...", "d": "M...", "label_x": 0.0, "label_y": 0.0 }], "water_labels": [{ "label": "خلیج فارس", "x": 0.0, "y": 0.0 }], "hub": { "city": "تهران", "x": 0.0, "y": 0.0 }, "city_coords": {} }
  },
  "records": {
    "inventory": [{ "product_id": "P-101", "name": "...", "category": "...", "stock_qty": 0, "lead_time_days": 5, "supplier_name": "...", "daily_velocity": 0.0, "days_of_cover": 0.0, "status": "critical" }],
    "checks": [{ "id": "...", "type": "payable_check", "type_label": "...", "amount": 180000000, "due_date": "...", "days_left": 3, "counterparty": "...", "status": "pending" }],
    "overdue_invoices": [{ "invoice_id": "...", "date": "...", "customer_name": "...", "product_name": "...", "amount": 0, "due_date": "...", "days_overdue": 0 }],
    "customers": [{ "customer_id": "C-01", "name": "...", "tier": "VIP", "phone": "..." }],
    "products": [{ "product_id": "P-101", "name": "...", "default_price": 0, "default_cost": 0 }]
  },
  "cashflow_runway": {
    "starting_balance": 120000000,
    "min_projected_balance": -38800000,
    "danger_days_count": 3,
    "first_danger_day": "۱۳ دی",
    "days": [{ "day_offset": 1, "date_label": "۱۱ دی", "inflow": 0, "outflow": 0, "net_change": 0, "balance": 0, "is_danger": false, "events": [{ "type": "check_out", "label": "...", "amount": 0 }] }],
    "sim_levers": [{ "id": "...", "label": "...", "amount": 0, "day_offset": 2, "kind": "collect_receivable" }]
  },
  "channel_radar": {
    "headline_insight": "...",
    "channels": [{ "channel": "دیجی‌کالا", "orders_count": 0, "gross_sales": 0, "cogs": 0, "commission_pct": 14.0, "commission_toman": 0, "shipping_and_returns_cost": 0, "net_profit": 0, "net_margin_pct": 6.8, "return_rate_pct": 0.0, "status": "warning", "insight": "..." }]
  },
  "voc_radar": {
    "avg_rating": 3.0, "positive_pct": 0.0, "neutral_pct": 0.0, "negative_pct": 0.0, "total_feedback": 20,
    "clusters": [{ "category": "...", "count": 0, "share_pct": 0.0, "severity": "critical", "top_culprit_type": "product", "top_culprit": "...", "sample_quotes": ["..."], "recommended_fix": "..." }],
    "recent_items": [{ "id": "...", "date": "...", "channel": "...", "product_name": "...", "province": "...", "rating": 2, "sentiment": "negative", "category": "...", "comment": "..." }]
  },
  "team_sla": {
    "overall_compliance_pct": 0.0, "overdue_total": 5, "bottleneck_unit": "واحد لجستیک و ارسال",
    "units": [{ "unit": "واحد لجستیک و ارسال", "lead_name": "...", "open_tasks": 0, "overdue_tasks": 0, "done_tasks": 0, "avg_resolution_hours": 0.0, "sla_target_hours": 0.0, "sla_compliance_pct": 0.0, "status": "critical", "bottleneck_note": "..." }],
    "tasks": [{ "task_id": "...", "title": "...", "unit": "...", "priority": "P0", "elapsed_hours": 0.0, "sla_hours": 0.0, "is_overdue": true, "status": "open", "related_action_id": null }]
  },
  "settings": { "hesabfa_mode": "sample_sync", "telegram_enabled": false, "telegram_status_label": "فاز ۲ — فعلاً غیرفعال (ذخیره‌شده برای مرحله بعد)" },
  "event_log": [{ "time": "...", "message": "..." }]
}
```

---

## ۵. الگوهای کلیدی UI/UX و نکات مهم فنی (Lessons Learned)

1. **فونت آفلاین بدون CDN (`Vazirmatn-VF.woff2`)**:
   - فایل فونت در `frontend/fonts/Vazirmatn-VF.woff2` قرار دارد و از مسیر `/static/fonts/Vazirmatn-VF.woff2` سرو می‌شود.
   - در ابتدای `styles.css` تعریف `@font-face` با `font-weight: 100 900; font-display: swap;` و اعمال سراسری `font-family: 'Vazirmatn', Tahoma, sans-serif; font-feature-settings: "ss01";` روی HTML و `svg text` باعث نمایش یکپارچه ارقام فارسی می‌شود.
2. **رندر صحیح SVG در صفحات RTL (`direction: ltr` + RLI/PDI)**:
   - مرورگرها در `<html dir="rtl">` ویژگی `text-anchor="end"` را داخل `<svg>` معکوس می‌کنند که باعث بریدگی یا هم‌پوشانی برچسب‌ها می‌شود.
   - راه‌حل اثبات‌شده: روی تمام `<svg>`ها (نمودار فروش، نمودار ریسک بخش‌ها، منحنی ۳۰ روزه نقدینگی، نمودار کانال‌ها و `.iran-map-svg`) صراحتاً `direction: ltr;` بگذارید و متن‌های فارسی داخل `<text>` را با کاراکترهای ایزوله‌سازی راست‌به‌چپ یونیکد `&#x2067;...&#x2069;` (RLI/PDI) احاطه کنید.
   - همچنین برای برچسب تاریخ محور X، فقط تاریخ‌های ISO (`YYYY-MM-DD`) را برش بزنید و تاریخ‌های شمسی مانند `۲۶ آذر` را دست‌نخورده نگه دارید.
3. **عرض صحیح SVG نقشه ایران داخل کانتینر Flex**:
   - همیشه روی `.iran-map-svg` مقدار `width: 100%; max-width: 620px; height: auto; display: block;` قرار دهید تا مرورگر آن را به عرض پیش‌فرض `300px` کوچک نکند.
   - برای جلوگیری از هم‌پوشانی پین‌های نزدیک `تهران` و `البرز (کرج)`، افست‌های جداگانه برچسب (`تهران`: `+15,+14` و `کرج`: `-15,-11`) حفظ شود.
4. **الگوی Review-First و کاهش شلوغی متنی**:
   - کارت‌های هشدار، پیام‌ها، عیب‌یابی لجستیک و خوشه‌های شکایت VoC در حالت پیش‌فرض فقط تیتر یک‌خطی + نشانگرهای عددی/شدت را نشان می‌دهند و جزئیات کامل داخل `<details class="review-details">جزئیات ▾</details>` قرار می‌گیرد.
   - در استودیوی ثبت (`view-entry`) به جای نمایش هم‌زمان همه فرم‌ها، ۵ تب مجزا + یک کارت **پیش‌نمایش زنده اثر (Live Impact Preview)** استفاده می‌شود تا مدیر قبل از کلیک روی «ثبت نهایی» ریسک‌های احتمالی را ببیند.
5. **چاپ ۱ صفحه‌ای گزارش هیئت‌مدیره (`@media print`)**:
   - مودال گزارش هیئت‌مدیره با کلاس اختصاصی چاپ می‌شود و قوانین `@media print` تمام سایدبار، هدر بالا، Toastها و دکمه‌ها را مخفی کرده (`display: none !important`) و فقط برگه گزارش را با حاشیه استاندارد چاپ/PDF می‌کنند.
6. **آپلود CSV انعطاف‌پذیر**:
   - مسیر `POST /api/upload-csv` از طریق بررسی `Content-Type` هم `multipart/form-data` (فرم مرورگر) و هم `application/json` (`{"csv_text": "..."}`) را پشتیبانی می‌کند و BOM فایل‌های UTF-8 اکسل را با `utf-8-sig` حذف می‌کند.

---

## ۶. راهنمای گام‌به‌گام انتقال به مخزن اصلی (`buildupChallenge` — Step-by-Step Porting Guide)

برای انتقال این ۵ قابلیت جدید (و زیرساخت V2/V2.5) به شاخه `main` در مخزن اصلی `buildupChallenge`، مراحل زیر را به ترتیب اجرا کنید:

### گام ۱: انتقال داده‌ها و فایل نقشه (`data/`)
1. فایل‌های زیر را به مسیر داده اپلیکیشن اصلی کپی کنید (یا جدول‌های متناظر دیتابیس را migrate کنید):
   - `data/iran_map_svg.json` (برای نقشه ۳۱ استان؛ نیازی به کپی `iran_provinces.geojson` در production نیست مگر برای بازتولید نقشه)
   - `data/customer_feedback.csv` (جدول/منبع Feature #4 — VoC)
   - `data/shipments.csv` (شامل ۱۷ ستون کامل بار)
   - ستون `channel` را به جدول/فایل `sales_invoices` اضافه کنید (`دیجی‌کالا`, `باسلام`, `سایت شخصی`, `فروش عمده`).

### گام ۲: انتقال مدل‌ها و منطق تحلیلی (`backend/models.py` و `backend/engine.py`)
1. مدل‌های Pydantic v2 مربوط به `CashflowRunway`, `ChannelRadar`, `VocRadar`, `TeamSla`, `ExecutiveReportResponse`, `ShipmentsDashboard`, `MutationResponse` را از `modiryar/backend/models.py` به اسکیماهای backend اصلی منتقل کنید.
2. متدهای محاسباتی مستقل زیر را از `modiryar/backend/engine.py` به سرویس تحلیلی خود منتقل و به دیتابیس/ORM یا DataFrame متصل کنید:
   - `_build_cashflow_runway(...)` (**Feature #2**)
   - `_build_channel_radar(...)` (**Feature #3**)
   - `_build_voc_radar(...)` و `add_feedback(...)` (**Feature #4**)
   - `_build_team_sla(...)` و `nudge_team_task` / `complete_team_task` / `reassign_team_task` (**Feature #8**)
   - `generate_executive_report(fmt)` (**Feature #9**)
   - `_build_shipments(...)`، `add_shipment(...)` و `update_shipment(...)` (نقشه ۳۱ استان + کنترل هوشمند کدپستی/شکستنی/تأخیر)
   - مکانیزم `_push_message(...)` و برگرداندن `new_messages` در تمام عملیات نوشتن (Write Mutations).
3. اطمینان حاصل کنید خروجی تمام متدها از انواع استاندارد JSON (`int`, `float`, `str`, `bool`) باشد.

### گام ۳: اتصال Endpointهای API (`backend/main.py`)
1. مسیرهای زیر را به روتر FastAPI (یا معادل آن) اضافه کنید:
   - `POST /api/entries/invoice` (با فیلد اختیاری `channel`)
   - `POST /api/entries/feedback`
   - `POST /api/team/tasks/{task_id}/nudge`
   - `POST /api/team/tasks/{task_id}/complete`
   - `POST /api/team/tasks/{task_id}/reassign`
   - `GET /api/report/executive?format=markdown|html&download=0|1`
   - `POST /api/entries/shipment` و `PATCH /api/shipments/{shipment_id}` (با هر ۱۷ فیلد اختیاری)
2. سرو استاتیک فونت `Vazirmatn-VF.woff2` را در مسیر `/static/fonts/Vazirmatn-VF.woff2` بررسی کنید.

### گام ۴: انتقال رابط کاربری (`frontend/`)
1. فایل `frontend/fonts/Vazirmatn-VF.woff2` و قوانین `@font-face` + `@media print` + کلاس‌های `.iran-map-svg` و `.review-details` را از `styles.css` منتقل کنید.
2. بخش‌های زیر را به کامپوننت‌ها یا صفحات اپلیکیشن اصلی اضافه کنید:
   - دکمه و مودال **گزارش هیئت‌مدیره** در هدر بالا (Feature #9)
   - کارت **تقویم نقدینگی ۳۰ روزه** با SVG تعاملی و چک‌باکس‌های What-If در بخش مالی (Feature #2)
   - نمای **کانال‌ها و صدای مشتری** (`view-insights`) در سایدبار (Features #3 & #4) + انتخابگر `channel` در فرم ثبت فاکتور
   - بخش **پایش تیم و SLA** در بالای نمای اقدامات (Feature #8)
   - نقشه ۳۱ استان ایران و استودیوی ثبت Review-First با پیش‌نمایش زنده اثر.

### گام ۵: چک‌لیست تأیید پس از انتقال (Verification Checklist)
- [ ] اجرای `pytest -q tests/test_api.py` با عبور ۱۰۰٪ تست‌ها
- [ ] اجرای `node --check frontend/app.js` بدون خطای نحوی
- [ ] بررسی بازگشت `200 OK` برای `GET /static/fonts/Vazirmatn-VF.woff2` و عدم وجود هیچ لینک CDN خارجی (`http://` / `https://`) در `frontend/`
- [ ] تست دستی چک‌باکس‌های What-If نقدینگی، فیلتر کلیک روی استان‌های نقشه، ثبت بار به یک استان جدید (مثل `زنجان`)، ثبت بازخورد با امتیاز ۱ (تولید Toast هشدار)، تذکر/تکمیل/ارجاع کار تیمی و چاپ/دانلود گزارش هیئت‌مدیره (`html` و `markdown`)
- [ ] تأیید غیرفعال بودن تلگرام در فاز ۱ (`GET /api/health` -> `{"status": "ok", "telegram_enabled": false}`)
