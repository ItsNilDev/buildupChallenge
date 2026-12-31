from __future__ import annotations

from datetime import date, timedelta
from typing import Any

from .persian import is_iran_weekend

# Anchor end date to competition day (10 Dey 1405 = 2026-12-31)
ANCHOR_END_DATE = date(2026, 12, 31)


def _date_series(days: int = 30) -> list[str]:
    start = ANCHOR_END_DATE - timedelta(days=days - 1)
    return [(start + timedelta(days=i)).isoformat() for i in range(days)]


def _wave(idx: int, amp: float) -> float:
    """Deterministic gentle variance so seeded time series are reproducible."""
    pattern = [0.2, -0.35, 0.45, 0.1, -0.25, 0.3, -0.15, 0.5, -0.4, 0.15]
    return pattern[idx % len(pattern)] * amp


def build_kalamarket_scenario() -> dict[str, Any]:
    dates = _date_series(30)

    rev_points: list[dict[str, Any]] = []
    conv_points: list[dict[str, Any]] = []
    aov_points: list[dict[str, Any]] = []
    supp_points: list[dict[str, Any]] = []
    roas_points: list[dict[str, Any]] = []
    stock_points: list[dict[str, Any]] = []

    for i, iso in enumerate(dates):
        wknd = is_iran_weekend(iso)
        # Last 2 days hold the planted crises
        is_prev_day = i == 28
        is_today = i == 29

        # 1. Revenue (Toman)
        if is_today:
            web, insta, in_store = 18_500_000, 22_000_000, 8_000_000
            rev_val = web + insta + in_store  # 48.5M (-28% vs Iran weekend baseline ~67.5M)
            rev_bd = {"وب‌سایت": web, "اینستاگرام": insta, "فروش حضوری": in_store}
        elif is_prev_day:
            web, insta, in_store = 35_000_000, 24_500_000, 9_500_000
            rev_val = web + insta + in_store  # 69M (-19% vs weekday baseline ~85M)
            rev_bd = {"وب‌سایت": web, "اینستاگرام": insta, "فروش حضوری": in_store}
        else:
            base = 67_500_000 if wknd else 85_000_000
            rev_val = round(base + _wave(i, 4_200_000), -5)
            web = round(rev_val * 0.61, -5)
            insta = round(rev_val * 0.28, -5)
            in_store = rev_val - web - insta
            rev_bd = {"وب‌سایت": web, "اینستاگرام": insta, "فروش حضوری": in_store}
        rev_points.append({"date": iso, "value": rev_val, "breakdown": rev_bd})

        # 2. Website conversion rate (%)
        if is_today:
            conv_val = 2.1
            conv_bd = {"خطای درگاه پرداخت": 46, "انصراف در سبد خرید": 31, "ناموجود شدن کالا": 23}
        elif is_prev_day:
            conv_val = 2.5
            conv_bd = {"خطای درگاه پرداخت": 34, "انصراف در سبد خرید": 41, "ناموجود شدن کالا": 25}
        else:
            base = 3.0 if wknd else 3.45
            conv_val = round(base + _wave(i + 2, 0.22), 2)
            conv_bd = {"خطای درگاه پرداخت": 8, "انصراف در سبد خرید": 64, "ناموجود شدن کالا": 28}
        conv_points.append({"date": iso, "value": conv_val, "breakdown": conv_bd})

        # 3. AOV (Toman)
        base_aov = 1_390_000 if wknd else 1_450_000
        aov_val = 1_510_000 if is_today else round(base_aov + _wave(i + 4, 45_000), -4)
        aov_points.append(
            {
                "date": iso,
                "value": aov_val,
                "breakdown": {"لوازم دیجیتال": 2_100_000, "لوازم جانبی": 880_000, "خانه و آشپزخانه": 1_320_000},
            }
        )

        # 4. Support response time (minutes - DOWN_IS_GOOD)
        if is_today:
            supp_val = 47.0
            supp_bd = {"خطای پرداخت و کسر وجه": 11, "پیگیری ارسال": 5, "سوال موجودی کالا": 3}
        elif is_prev_day:
            supp_val = 29.0
            supp_bd = {"خطای پرداخت و کسر وجه": 6, "پیگیری ارسال": 4, "سوال موجودی کالا": 3}
        else:
            base_s = 15.5 if wknd else 12.0
            supp_val = round(base_s + _wave(i + 1, 2.2), 1)
            supp_bd = {"خطای پرداخت و کسر وجه": 1, "پیگیری ارسال": 4, "سوال موجودی کالا": 2}
        supp_points.append({"date": iso, "value": supp_val, "breakdown": supp_bd})

        # 5. ROAS (x)
        if is_today:
            roas_val = 3.1
            roas_bd = {"تبلیغات گوگل (وب‌سایت)": 2.2, "اینفلوئنسر اینستاگرام": 4.4, "یکتانت": 2.7}
        elif is_prev_day:
            roas_val = 3.5
            roas_bd = {"تبلیغات گوگل (وب‌سایت)": 2.9, "اینفلوئنسر اینستاگرام": 4.3, "یکتانت": 3.3}
        else:
            base_r = 3.9 if wknd else 4.25
            roas_val = round(base_r + _wave(i + 3, 0.25), 2)
            roas_bd = {"تبلیغات گوگل (وب‌سایت)": 4.5, "اینفلوئنسر اینستاگرام": 4.3, "یکتانت": 3.9}
        roas_points.append({"date": iso, "value": roas_val, "breakdown": roas_bd})

        # 6. Stockout risk items count (DOWN_IS_GOOD)
        if is_today:
            stock_val = 4.0
            stock_bd = {
                "گوشی شیائومی نوت ۱۴ (سهم فروش ۲۰٪)": 4,
                "ایرپاد پرو سری ۳ (سهم فروش ۱۵٪)": 6,
                "پاوربانک ۲۰۰۰۰ انکر": 3,
                "کابل فست شارژ تایپ‌سی": 5,
            }
        elif is_prev_day:
            stock_val = 3.0
            stock_bd = {
                "گوشی شیائومی نوت ۱۴ (سهم فروش ۲۰٪)": 7,
                "ایرپاد پرو سری ۳ (سهم فروش ۱۵٪)": 9,
                "پاوربانک ۲۰۰۰۰ انکر": 5,
            }
        else:
            stock_val = float(1 if i % 4 != 0 else 2)
            stock_bd = {"پاوربانک ۲۰۰۰۰ انکر": 14}
        stock_points.append({"date": iso, "value": stock_val, "breakdown": stock_bd})

    return {
        "slug": "kalamarket",
        "name": "فروشگاه آنلاین کالامارکت",
        "industry": "ecommerce",
        "industry_fa": "فروشگاه آنلاین و خرده‌فروشی",
        "currency": "تومان",
        "anomaly_sensitivity": 1.8,
        "iran_weekend_aware": True,
        "privacy_masking": True,
        "data_quality_score": 96,
        "team_members": [
            {"name": "امیر کریمی", "role": "مدیر فنی", "contact_hint": "09123456782"},
            {"name": "مهدی رضایی", "role": "مسئول انبار و تأمین", "contact_hint": "09123456783"},
            {"name": "نگین حسینی", "role": "سرپرست پشتیبانی", "contact_hint": "09123456784"},
            {"name": "سارا احمدی", "role": "مدیر فروش و بازاریابی", "contact_hint": "09123456781"},
        ],
        "metrics": [
            {
                "key": "revenue",
                "title": "فروش روزانه",
                "unit": "تومان",
                "direction": "UP_IS_GOOD",
                "target_value": 85_000_000,
                "weight": 1.5,
                "points": rev_points,
            },
            {
                "key": "conversion_rate",
                "title": "نرخ تبدیل وب‌سایت",
                "unit": "درصد",
                "direction": "UP_IS_GOOD",
                "target_value": 3.4,
                "weight": 1.3,
                "points": conv_points,
            },
            {
                "key": "aov",
                "title": "میانگین سبد خرید",
                "unit": "تومان",
                "direction": "UP_IS_GOOD",
                "target_value": 1_420_000,
                "weight": 0.9,
                "points": aov_points,
            },
            {
                "key": "support_response_min",
                "title": "زمان پاسخگویی پشتیبانی",
                "unit": "دقیقه",
                "direction": "DOWN_IS_GOOD",
                "target_value": 15.0,
                "weight": 1.0,
                "points": supp_points,
            },
            {
                "key": "roas",
                "title": "بازگشت هزینه تبلیغات (ROAS)",
                "unit": "برابر",
                "direction": "UP_IS_GOOD",
                "target_value": 4.0,
                "weight": 1.0,
                "points": roas_points,
            },
            {
                "key": "stockout_risk_count",
                "title": "کالاهای در خطر اتمام موجودی",
                "unit": "کالا",
                "direction": "DOWN_IS_GOOD",
                "target_value": 1.0,
                "weight": 1.1,
                "points": stock_points,
            },
        ],
        "team_notes": [
            {
                "sender": "امیر کریمی (مدیر فنی)",
                "channel": "تلگرام",
                "content": "از دیشب ساعت ۲۲ خطای Timeout درگاه پرداخت اصلی روی صفحه تسویه وب‌سایت بالا رفته و تعدادی از پرداخت‌ها ناموفق برمی‌گردن.",
            },
            {
                "sender": "مهدی رضایی (مسئول انبار)",
                "channel": "بله",
                "content": "موجودی گوشی شیائومی نوت ۱۴ به ۴ عدد و ایرپاد پرو به ۶ عدد رسیده؛ تأمین‌کننده گفت تا ۳ روز دیگه بار جدید می‌رسه اگه امروز پیش‌فاکتور تایید نشه موجودی صفر می‌شه.",
            },
            {
                "sender": "نگین حسینی (سرپرست پشتیبانی)",
                "channel": "واتساپ",
                "content": "از صبح ۱۹ تیکت باز جمع شده و ۱۱ تاش مربوط به کسر وجه ناموفق از درگاه وب‌سایته؛ زمان پاسخگویی به ۴۷ دقیقه رسیده.",
            },
        ],
        "initial_actions": [
            {
                "title": "سوییچ اضطراری به درگاه پرداخت پشتیبان و رفع خطای تسویه وب‌سایت",
                "description": "فعال‌سازی درگاه پرداخت دوم در صفحه Checkout و بررسی لاگ Timeout درگاه اصلی که باعث افت ۲۸٪ فروش وب‌سایت شده است.",
                "rationale": "منبع: نرخ تبدیل وب‌سایت (۲.۱٪) و فروش روزانه (۴۸.۵ میلیون تومان) هم‌زمان با گزارش مدیر فنی و ۱۱ تیکت خطای پرداخت.",
                "category": "عملیات",
                "metric_key": "conversion_rate",
                "financial_impact_toman": 24_000_000,
                "impact_score": 10,
                "urgency_score": 10,
                "estimated_minutes": 20,
                "assignee_name": "امیر کریمی",
                "assignee_role": "مدیر فنی",
                "status": "SUGGESTED",
            },
            {
                "title": "تایید فوری پیش‌فاکتور شارژ ۲ کالای پرفروش (۳۵٪ سهم درآمد)",
                "description": "ثبت سفارش فوری گوشی شیائومی نوت ۱۴ و ایرپاد پرو پیش از اتمام کامل موجودی ظرف ۷۲ ساعت آینده.",
                "rationale": "منبع: شاخص کالاهای در خطر اتمام موجودی (۴ کالا) + پیام انباردار درباره تأخیر ۳ روزه تأمین‌کننده.",
                "category": "انبار",
                "metric_key": "stockout_risk_count",
                "financial_impact_toman": 29_500_000,
                "impact_score": 9,
                "urgency_score": 9,
                "estimated_minutes": 15,
                "assignee_name": "مهدی رضایی",
                "assignee_role": "مسئول انبار و تأمین",
                "status": "SUGGESTED",
            },
            {
                "title": "ارسال پیامک شفاف‌سازی و اولویت‌دهی به ۱۱ تیکت خطای کسر وجه",
                "description": "تفکیک تیکت‌های پرداخت ناموفق، ارسال پیامک زمان برگشت وجه (حداکثر ۷۲ ساعت) و اختصاص موقت ۱ نفر کمکی به پشتیبانی.",
                "rationale": "منبع: زمان پاسخگویی پشتیبانی (۴۷ دقیقه در برابر هدف ۱۵ دقیقه) + ۱۹ تیکت باز.",
                "category": "پشتیبانی",
                "metric_key": "support_response_min",
                "financial_impact_toman": 8_500_000,
                "impact_score": 8,
                "urgency_score": 9,
                "estimated_minutes": 25,
                "assignee_name": "نگین حسینی",
                "assignee_role": "سرپرست پشتیبانی",
                "status": "SUGGESTED",
            },
            {
                "title": "توقف موقت کمپین‌های کلیکی وب‌سایت تا رفع کامل خطای درگاه",
                "description": "جلوگیری از هدررفت بودجه تبلیغات گوگل و یکتانت تا بازگشت نرخ تبدیل به بالای ۳٪.",
                "rationale": "منبع: کاهش ROAS از ۴.۲x به ۳.۱x به دلیل ارسال ترافیک پولی به صفحه تسویه معیوب.",
                "category": "فروش",
                "metric_key": "roas",
                "financial_impact_toman": 6_200_000,
                "impact_score": 7,
                "urgency_score": 8,
                "estimated_minutes": 10,
                "assignee_name": "سارا احمدی",
                "assignee_role": "مدیر فروش و بازاریابی",
                "status": "APPROVED",
            },
        ],
    }


def build_rayapars_scenario() -> dict[str, Any]:
    dates = _date_series(30)
    mrr_pts, leads_pts, stalled_pts, overdue_pts, sla_pts = [], [], [], [], []
    for i, iso in enumerate(dates):
        wknd = is_iran_weekend(iso)
        is_today = i == 29
        is_prev = i == 28

        # Daily collected contracts (Toman)
        base_mrr = 22_000_000 if wknd else 62_000_000
        mrr_val = 39_000_000 if is_today else round(base_mrr + _wave(i, 5_000_000), -5)
        mrr_pts.append(
            {
                "date": iso,
                "value": mrr_val,
                "breakdown": {"تمدید سالانه": round(mrr_val * 0.55, -5), "قرارداد جدید سازمانی": round(mrr_val * 0.45, -5)},
            }
        )

        # Qualified B2B leads
        base_l = 4 if wknd else 16
        leads_val = 15 if is_today else round(base_l + _wave(i + 1, 2.5))
        leads_pts.append(
            {
                "date": iso,
                "value": float(max(2, leads_val)),
                "breakdown": {"لینکدین": 6, "ارجاع مشتری": 5, "دموی سایت": 4},
            }
        )

        # Stalled deals > 14 days (DOWN_IS_GOOD)
        stalled_val = 9.0 if is_today else (7.0 if is_prev else float(3 + (i % 2)))
        stalled_pts.append(
            {
                "date": iso,
                "value": stalled_val,
                "breakdown": {"مرحله ارسال پروپوزال": 5, "تایید حقوقی قرارداد": 3, "منتظر جلسه دمو": 1},
            }
        )

        # Overdue invoices (Toman - DOWN_IS_GOOD)
        over_val = 420_000_000 if is_today else (310_000_000 if is_prev else round(155_000_000 + _wave(i, 18_000_000), -6))
        overdue_pts.append(
            {
                "date": iso,
                "value": over_val,
                "breakdown": {"شرکت پخش سپهر (معوق ۲۵ روزه)": 195_000_000, "گروه صنعتی آریا": 140_000_000, "سایر مشتریان": 85_000_000},
            }
        )

        # Enterprise support SLA compliance (%)
        sla_val = 96.4 if is_today else round(95.5 + _wave(i + 2, 1.4), 1)
        sla_pts.append({"date": iso, "value": sla_val, "breakdown": {"سطح طلایی": 98.0, "سطح استاندارد": 94.8}})

    return {
        "slug": "rayapars",
        "name": "شرکت نرم‌افزاری رایاپارس (B2B)",
        "industry": "b2b_sales",
        "industry_fa": "نرم‌افزار سازمانی و فروش B2B",
        "currency": "تومان",
        "anomaly_sensitivity": 1.8,
        "iran_weekend_aware": True,
        "privacy_masking": True,
        "data_quality_score": 94,
        "team_members": [
            {"name": "حسین نادری", "role": "مدیر فروش سازمانی", "contact_hint": "09121112233"},
            {"name": "الهام شریفی", "role": "مدیر مالی و وصول مطالبات", "contact_hint": "09121112244"},
            {"name": "پویا مرادی", "role": "مدیر موفقیت مشتری", "contact_hint": "09121112255"},
        ],
        "metrics": [
            {"key": "revenue", "title": "وصول قراردادهای روزانه", "unit": "تومان", "direction": "UP_IS_GOOD", "target_value": 60_000_000, "weight": 1.4, "points": mrr_pts},
            {"key": "overdue_invoices", "title": "مطالبات و فاکتورهای معوقه", "unit": "تومان", "direction": "DOWN_IS_GOOD", "target_value": 160_000_000, "weight": 1.4, "points": overdue_pts},
            {"key": "stalled_deals", "title": "معاملات راکد قیف فروش (>۱۴ روز)", "unit": "معامله", "direction": "DOWN_IS_GOOD", "target_value": 3.0, "weight": 1.2, "points": stalled_pts},
            {"key": "new_leads", "title": "سرنخ‌های واجد شرایط جدید", "unit": "سرنخ", "direction": "UP_IS_GOOD", "target_value": 15.0, "weight": 0.9, "points": leads_pts},
            {"key": "sla_compliance", "title": "پایبندی به SLA پشتیبانی", "unit": "درصد", "direction": "UP_IS_GOOD", "target_value": 95.0, "weight": 0.8, "points": sla_pts},
        ],
        "team_notes": [
            {
                "sender": "الهام شریفی (مدیر مالی)",
                "channel": "تلگرام",
                "content": "دو فاکتور بزرگ شرکت پخش سپهر و گروه آریا مجموعاً ۳۳۵ میلیون تومان بیش از ۳ هفته عقب افتاده و برای حقوق پایان ماه فشار نقدینگی ایجاد می‌کنه.",
            },
            {
                "sender": "حسین نادری (مدیر فروش)",
                "channel": "واتساپ",
                "content": "۵ پروپوزال سازمانی دو هفته‌ست بدون پیگیری تلفنی مونده؛ مشتری‌ها درخواست اصلاح بند ضمانت اجرا در قرارداد دارن.",
            },
        ],
        "initial_actions": [
            {
                "title": "تماس مدیریتی و ارسال یادآور رسمی وصول ۲ فاکتور معوقه (۳۳۵ میلیون تومان)",
                "description": "پیگیری مستقیم مدیرعامل/مالی با شرکت پخش سپهر و گروه صنعتی آریا و ارائه گزینه تسویه دو مرحله‌ای تا پایان هفته.",
                "rationale": "منبع: جهش مطالبات معوقه به ۴۲۰ میلیون تومان (+۱۷۰٪ نسبت به میانگین ماهانه).",
                "category": "مالی",
                "metric_key": "overdue_invoices",
                "financial_impact_toman": 335_000_000,
                "impact_score": 10,
                "urgency_score": 10,
                "estimated_minutes": 30,
                "assignee_name": "الهام شریفی",
                "assignee_role": "مدیر مالی و وصول مطالبات",
                "status": "SUGGESTED",
            },
            {
                "title": "برگزاری جلسه ۱۵ دقیقه‌ای رفع گره ۵ معامله راکد در مرحله پروپوزال",
                "description": "تایید متن اصلاح‌شده بند ضمانت اجرا و تعیین تماس پیگیری امروز با ۵ سرنخ کلیدی.",
                "rationale": "منبع: رشد معاملات راکد از ۳ به ۹ معامله + گزارش مدیر فروش.",
                "category": "فروش",
                "metric_key": "stalled_deals",
                "financial_impact_toman": 180_000_000,
                "impact_score": 9,
                "urgency_score": 8,
                "estimated_minutes": 25,
                "assignee_name": "حسین نادری",
                "assignee_role": "مدیر فروش سازمانی",
                "status": "SUGGESTED",
            },
        ],
    }


def build_cafedidar_scenario() -> dict[str, Any]:
    dates = _date_series(30)
    sales_pts, waste_pts, ticket_pts, wait_pts, csat_pts = [], [], [], [], []
    for i, iso in enumerate(dates):
        wknd = is_iran_weekend(iso)
        is_today = i == 29

        # In cafes, Iran weekends (Thu/Fri) have HIGHER sales!
        base_s = 58_000_000 if wknd else 41_000_000
        s_val = 34_000_000 if is_today else round(base_s + _wave(i, 3_000_000), -5)
        sales_pts.append(
            {
                "date": iso,
                "value": s_val,
                "breakdown": {"شعبه بابل": round(s_val * 0.42, -5), "شعبه ساری": round(s_val * 0.25, -5), "شعبه آمل": round(s_val * 0.33, -5)},
            }
        )

        waste_val = 11.4 if is_today else round((5.2 if wknd else 4.6) + _wave(i + 1, 0.5), 1)
        waste_pts.append(
            {
                "date": iso,
                "value": waste_val,
                "breakdown": {"شعبه ساری (شیر و کیک روز)": 18.2, "شعبه بابل": 4.9, "شعبه آمل": 5.1},
            }
        )

        t_val = 285_000 if is_today else round(275_000 + _wave(i + 2, 12_000), -3)
        ticket_pts.append({"date": iso, "value": t_val, "breakdown": {"نوشیدنی گرم": 165_000, "کیک و دسر": 120_000}})

        w_val = 19.0 if is_today else round((11.0 if wknd else 7.5) + _wave(i + 3, 1.1), 1)
        wait_pts.append({"date": iso, "value": w_val, "breakdown": {"شعبه ساری": 26, "شعبه بابل": 11, "شعبه آمل": 10}})

        c_val = 4.2 if is_today else round(4.7 + _wave(i, 0.1), 2)
        csat_pts.append({"date": iso, "value": c_val, "breakdown": {"شعبه بابل": 4.8, "شعبه آمل": 4.7, "شعبه ساری": 3.5}})

    return {
        "slug": "cafedidar",
        "name": "کافه زنجیره‌ای دیدار (۳ شعبه)",
        "industry": "cafe_chain",
        "industry_fa": "کافه و رستوران چندشعبه",
        "currency": "تومان",
        "anomaly_sensitivity": 1.8,
        "iran_weekend_aware": True,
        "privacy_masking": True,
        "data_quality_score": 95,
        "team_members": [
            {"name": "آرش فرهادی", "role": "سرپرست شعبه ساری", "contact_hint": "09111234561"},
            {"name": "مریم جلالی", "role": "مدیر خرید و انبار", "contact_hint": "09111234562"},
        ],
        "metrics": [
            {"key": "revenue", "title": "فروش روزانه شعب", "unit": "تومان", "direction": "UP_IS_GOOD", "target_value": 42_000_000, "weight": 1.4, "points": sales_pts},
            {"key": "ingredient_waste_pct", "title": "درصد ضایعات مواد اولیه", "unit": "درصد", "direction": "DOWN_IS_GOOD", "target_value": 5.0, "weight": 1.3, "points": waste_pts},
            {"key": "peak_wait_min", "title": "زمان انتظار ساعات پیک", "unit": "دقیقه", "direction": "DOWN_IS_GOOD", "target_value": 10.0, "weight": 1.1, "points": wait_pts},
            {"key": "aov", "title": "میانگین هر فاکتور", "unit": "تومان", "direction": "UP_IS_GOOD", "target_value": 270_000, "weight": 0.8, "points": ticket_pts},
            {"key": "csat_score", "title": "امتیاز رضایت مشتری", "unit": "امتیاز", "direction": "UP_IS_GOOD", "target_value": 4.6, "weight": 1.0, "points": csat_pts},
        ],
        "team_notes": [
            {
                "sender": "آرش فرهادی (سرپرست شعبه ساری)",
                "channel": "واتساپ",
                "content": "دستگاه اسپرسوساز دوم شعبه ساری از دیروز خرابه و صف عصر به ۲۶ دقیقه رسیده؛ دسرهای سفارش‌داده‌شده هم به‌خاطر افت مشتری روی دست مونده.",
            }
        ],
        "initial_actions": [
            {
                "title": "اعزام فوری تکنسین اسپرسوساز شعبه ساری و کاهش ۳۰٪ سفارش روزانه کیک",
                "description": "تعمیر دستگاه دوم شعبه ساری و تطبیق موقت سفارش دسر تا بازگشت ظرفیت سرویس‌دهی.",
                "rationale": "منبع: جهش ضایعات به ۱۱.۴٪ و زمان انتظار به ۱۹ دقیقه (شعبه ساری ۲۶ دقیقه).",
                "category": "عملیات",
                "metric_key": "ingredient_waste_pct",
                "financial_impact_toman": 11_500_000,
                "impact_score": 9,
                "urgency_score": 9,
                "estimated_minutes": 20,
                "assignee_name": "آرش فرهادی",
                "assignee_role": "سرپرست شعبه ساری",
                "status": "SUGGESTED",
            }
        ],
    }


def get_default_scenarios() -> list[dict[str, Any]]:
    return [
        build_kalamarket_scenario(),
        build_rayapars_scenario(),
        build_cafedidar_scenario(),
    ]


SAMPLE_DIRTY_CSV = """تاریخ,فروش روزانه (ریال),نرخ تبدیل,زمان پاسخگویی پشتیبانی,کالاهای در خطر اتمام,کانال فروش
۱۴۰۵/۰۹/۲۵,۸۴۰٬۰۰۰٬۰۰۰,۳.۴٪,۱۲ دقیقه,۱,وب‌سایت
۱۴۰۵/۰۹/۲۶,۸۶۵٬۰۰۰٬۰۰۰,۳.۵٪,۱۱ دقیقه,۱,وب‌سایت
۱۴۰۵/۰۹/۲۶,۸۶۵٬۰۰۰٬۰۰۰,۳.۵٪,۱۱ دقیقه,۱,وب‌سایت
۱۴۰۵/۰۹/۲۷,۶۹۰٬۰۰۰٬۰۰۰,۳.۱٪,۱۴ دقیقه,۱,اینستاگرام
۱۴۰۵/۰۹/۲۸,۶۷۵٬۰۰۰٬۰۰۰,۳.۰٪,۱۵ دقیقه,۱,اینستاگرام
۱۴۰۵/۰۹/۲۹,۸۵۰٬۰۰۰٬۰۰۰,۳.۶٪,,۲,وب‌سایت
۱۴۰۵/۰۹/۳۰,۸۳۰٬۰۰۰٬۰۰۰,۳.۳٪,۱۳ دقیقه,۱,وب‌سایت
۱۴۰۵/۱۰/۰۱,۸۷۰٬۰۰۰٬۰۰۰,۳.۵٪,۱۲ دقیقه,۱,وب‌سایت
۱۴۰۵/۱۰/۰۲,۸۴۵٬۰۰۰٬۰۰۰,۳.۴٪,۱۲ دقیقه,۱,وب‌سایت
۱۴۰۵/۱۰/۰۳,۸۶۰٬۰۰۰٬۰۰۰,۳.۵٪,۱۳ دقیقه,۲,وب‌سایت
۱۴۰۵/۱۰/۰۴,۶۸۵٬۰۰۰٬۰۰۰,۳.۱٪,۱۵ دقیقه,۱,اینستاگرام
۱۴۰۵/۱۰/۰۵,۶۷۰٬۰۰۰٬۰۰۰,۲.۹٪,۱۶ دقیقه,۱,اینستاگرام
۱۴۰۵/۱۰/۰۶,۸۵۵٬۰۰۰٬۰۰۰,۳.۴٪,۱۱ دقیقه,۱,وب‌سایت
۱۴۰۵/۱۰/۰۷,۸۴۰٬۰۰۰٬۰۰۰,۳.۳٪,۱۲ دقیقه,۲,وب‌سایت
۱۴۰۵/۱۰/۰۸,۸۲۰٬۰۰۰٬۰۰۰,۳.۲٪,۱۴ دقیقه,۲,وب‌سایت
۱۴۰۵/۱۰/۰۹,۶۹۰٬۰۰۰٬۰۰۰,۲.۵٪,۲۸ دقیقه,۳,وب‌سایت
۱۴۰۵/۱۰/۱۰,۵۹۵٬۰۰۰٬۰۰۰,۲.۰٪,۴۸ دقیقه,۴,وب‌سایت
"""

SAMPLE_TEAM_MESSAGES = """امیر کریمی (مدیر فنی): از دیشب خطای Timeout درگاه پرداخت روی صفحه تسویه وب‌سایت بالا رفته و خیلی از پرداخت‌ها ناموفق می‌شن.
مهدی رضایی (انباردار): موجودی گوشی شیائومی نوت ۱۴ به ۴ عدد و ایرپاد پرو به ۶ عدد رسیده؛ بدون تایید پیش‌فاکتور امروز تا سه روز دیگه موجودی صفر می‌شه.
نگین حسینی (پشتیبانی): صف تیکت‌ها ۱۹ تا شده و بیش از نصفش اعتراض به کسر وجه ناموفق از درگاه وب‌سایته.
"""
