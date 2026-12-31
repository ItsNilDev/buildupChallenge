"""Offline, deterministic business analytics, logistics diagnosis & proactive alert engine for ModirYar V2."""

from __future__ import annotations

import html
import io
import json
import math
from collections import Counter
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Any

import pandas as pd


BUSINESS_NAME = "فروشگاه و پخش لوازم دیجیتال آوا"
REFERENCE_DATE = date(2026, 12, 31)  # 10 Dey 1405
REPORT_DATE_JALALI = "۱۰ دی ۱۴۰۵"

VALID_ROLES = {"ceo", "finance", "inventory", "logistics"}
VALID_EVENT_TYPES = {"returns_spike", "stock_drain", "new_payable_check"}
VALID_INVOICE_STATUSES = {"paid", "unpaid", "returned"}
VALID_SHIPMENT_STATUSES = {"delivered", "in_transit", "delayed", "issue", "returned"}
VALID_CHECK_ENTRY_TYPES = {"payable_check", "receivable_check", "bank_adjustment"}
VALID_PACKAGING = {"استاندارد", "ضدضربه", "شکستنی", "یخچالی"}
VALID_PRIORITIES = {"عادی", "فوری", "ویژه"}

REQUIRED_SALES_COLUMNS = [
    "invoice_id",
    "date",
    "customer_id",
    "product_id",
    "qty",
    "unit_price",
    "cost_price",
    "status",
]

ALL_SALES_COLUMNS = [
    "invoice_id",
    "date",
    "customer_id",
    "product_id",
    "qty",
    "unit_price",
    "cost_price",
    "status",
    "due_date",
    "return_reason",
    "channel",
]

VALID_CHANNELS = ["دیجی‌کالا", "باسلام", "سایت شخصی", "فروش عمده"]

CHANNEL_FEE_CONFIG: dict[str, dict[str, float]] = {
    "دیجی‌کالا": {"commission_pct": 14.0, "ship_pct": 2.4, "return_handling_per_unit": 420_000},
    "باسلام": {"commission_pct": 8.0, "ship_pct": 1.6, "return_handling_per_unit": 240_000},
    "سایت شخصی": {"commission_pct": 1.5, "ship_pct": 1.0, "return_handling_per_unit": 150_000},
    "فروش عمده": {"commission_pct": 0.0, "ship_pct": 1.2, "return_handling_per_unit": 120_000},
}

TEAM_UNITS_META: dict[str, dict[str, Any]] = {
    "واحد مالی": {"lead_name": "خانم کریمی", "sla_target_hours": 12.0},
    "واحد انبار و تأمین": {"lead_name": "آقای رضایی", "sla_target_hours": 8.0},
    "واحد لجستیک و ارسال": {"lead_name": "آقای جلالی", "sla_target_hours": 12.0},
    "واحد فروش و پشتیبانی": {"lead_name": "آقای محمدی", "sla_target_hours": 24.0},
}

VALID_TEAM_UNITS = set(TEAM_UNITS_META.keys())


def _initial_team_tasks() -> list[dict[str, Any]]:
    return [
        {
            "task_id": "TSK-01",
            "title": "پیگیری وصول مطالبه ۳۵ میلیونی فروشگاه موبایل پارس",
            "unit": "واحد مالی",
            "priority": "P0",
            "elapsed_hours": 11.5,
            "sla_hours": 8.0,
            "status": "open",
            "related_action_id": "act-finance-collect",
        },
        {
            "task_id": "TSK-02",
            "title": "تطبیق حساب و چک‌های سررسید هفته جاری",
            "unit": "واحد مالی",
            "priority": "P1",
            "elapsed_hours": 6.0,
            "sla_hours": 24.0,
            "status": "done",
            "related_action_id": None,
        },
        {
            "task_id": "TSK-03",
            "title": "صدور درخواست خرید فوری (PO) پاوربانک ۲۰۰۰۰",
            "unit": "واحد انبار و تأمین",
            "priority": "P0",
            "elapsed_hours": 9.5,
            "sla_hours": 6.0,
            "status": "open",
            "related_action_id": "act-inventory-po",
        },
        {
            "task_id": "TSK-04",
            "title": "تست کابل شارژ پارت B هدفون X-Pro در انبار",
            "unit": "واحد انبار و تأمین",
            "priority": "P0",
            "elapsed_hours": 10.0,
            "sla_hours": 8.0,
            "status": "open",
            "related_action_id": "act-sales-returns",
        },
        {
            "task_id": "TSK-05",
            "title": "پیگیری ۳ مرسوله معطل در هاب جنوب تیپاکس اهواز",
            "unit": "واحد لجستیک و ارسال",
            "priority": "P0",
            "elapsed_hours": 26.0,
            "sla_hours": 12.0,
            "status": "open",
            "related_action_id": "act-logistics-reroute",
        },
        {
            "task_id": "TSK-06",
            "title": "اصلاح کدپستی مرسولات تبریز در پست پیشتاز",
            "unit": "واحد لجستیک و ارسال",
            "priority": "P1",
            "elapsed_hours": 19.5,
            "sla_hours": 16.0,
            "status": "open",
            "related_action_id": "act-logistics-reroute",
        },
        {
            "task_id": "TSK-07",
            "title": "تماس و پیشنهاد بازگشت برای ۴ مشتری عمده VIP",
            "unit": "واحد فروش و پشتیبانی",
            "priority": "P1",
            "elapsed_hours": 14.0,
            "sla_hours": 24.0,
            "status": "open",
            "related_action_id": "act-customers-winback",
        },
        {
            "task_id": "TSK-08",
            "title": "پاسخ‌گویی به تیکت‌ها و نظرات ۱ ستاره دیجی‌کالا",
            "unit": "واحد فروش و پشتیبانی",
            "priority": "P1",
            "elapsed_hours": 5.0,
            "sla_hours": 12.0,
            "status": "done",
            "related_action_id": "act-sales-returns",
        },
    ]

DEPARTMENT_LABELS = {
    "finance": "مالی و چک‌ها",
    "inventory": "انبار و تأمین",
    "sales": "فروش و مرجوعی",
    "customers": "مشتریان و وفاداری",
    "logistics": "لجستیک و ارسال",
}

PRIORITY_LABELS = {
    "P0": "بحرانی — امروز",
    "P1": "مهم — این هفته",
    "P2": "فرصت بهبود",
}

SHIPMENT_STATUS_LABELS = {
    "delivered": "تحویل شده",
    "in_transit": "در مسیر",
    "delayed": "تأخیر خورده",
    "issue": "دارای مشکل",
    "returned": "مرجوعی",
}

CHECK_TYPE_LABELS = {
    "bank_balance": "مانده بانک",
    "payable_check": "چک پرداختی",
    "receivable_check": "چک دریافتی",
}

PRIORITY_ORDER = {"P0": 0, "P1": 1, "P2": 2}
SEVERITY_ORDER = {"critical": 0, "warning": 1, "info": 2}

# 12 Iranian provinces with SVG viewBox="0 0 600 560" coordinates
IRAN_PROVINCES: list[dict[str, Any]] = [
    {"province": "تهران", "city": "تهران", "map_x": 280, "map_y": 195},
    {"province": "البرز", "city": "کرج", "map_x": 258, "map_y": 185},
    {"province": "گیلان", "city": "رشت", "map_x": 222, "map_y": 135},
    {"province": "مازندران", "city": "ساری", "map_x": 315, "map_y": 155},
    {"province": "آذربایجان شرقی", "city": "تبریز", "map_x": 132, "map_y": 125},
    {"province": "اصفهان", "city": "اصفهان", "map_x": 285, "map_y": 295},
    {"province": "یزد", "city": "یزد", "map_x": 355, "map_y": 330},
    {"province": "فارس", "city": "شیراز", "map_x": 310, "map_y": 415},
    {"province": "خوزستان", "city": "اهواز", "map_x": 215, "map_y": 350},
    {"province": "خراسان رضوی", "city": "مشهد", "map_x": 475, "map_y": 165},
    {"province": "کرمان", "city": "کرمان", "map_x": 425, "map_y": 380},
    {"province": "هرمزگان", "city": "بندرعباس", "map_x": 415, "map_y": 470},
]

PROVINCE_LOOKUP = {p["province"]: p for p in IRAN_PROVINCES}

# All 31 Iranian provinces mapped to their default capital city
PROVINCE_DEFAULT_CITIES: dict[str, str] = {
    "آذربایجان شرقی": "تبریز",
    "آذربایجان غربی": "ارومیه",
    "اردبیل": "اردبیل",
    "اصفهان": "اصفهان",
    "البرز": "کرج",
    "ایلام": "ایلام",
    "بوشهر": "بوشهر",
    "تهران": "تهران",
    "چهارمحال و بختیاری": "شهرکرد",
    "خراسان جنوبی": "بیرجند",
    "خراسان رضوی": "مشهد",
    "خراسان شمالی": "بجنورد",
    "خوزستان": "اهواز",
    "زنجان": "زنجان",
    "سمنان": "سمنان",
    "سیستان و بلوچستان": "زاهدان",
    "فارس": "شیراز",
    "قزوین": "قزوین",
    "قم": "قم",
    "کردستان": "سنندج",
    "کرمان": "کرمان",
    "کرمانشاه": "کرمانشاه",
    "کهگیلویه و بویراحمد": "یاسوج",
    "گلستان": "گرگان",
    "گیلان": "رشت",
    "لرستان": "خرم‌آباد",
    "مازندران": "ساری",
    "مرکزی": "اراک",
    "هرمزگان": "بندرعباس",
    "همدان": "همدان",
    "یزد": "یزد",
}

PERSIAN_TO_ASCII_DIGITS = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")


def _clean_digits(text: str) -> str:
    return "".join(ch for ch in str(text or "").translate(PERSIAN_TO_ASCII_DIGITS) if ch.isdigit())


def _evaluate_cargo_risks(
    *,
    carrier: str,
    packaging: str,
    weight_kg: float,
    postal_code: str,
    eta_days: int,
    elapsed_days: int,
    status: str,
    province: str = "",
) -> list[str]:
    """Detect fine-grained operational logistics risks for a shipment."""
    if status == "delivered":
        return []
    risks: list[str] = []
    carr_norm = _normalize_persian(carrier)
    pack_norm = _normalize_persian(packaging)
    postal_digits = _clean_digits(postal_code)

    if "پست" in carr_norm and len(postal_digits) < 10:
        risks.append("نقص کدپستی ۱۰ رقمی برای ارسال با پست پیشتاز")

    if (pack_norm == "شکستنی" or float(weight_kg) >= 15.0) and pack_norm != "ضدضربه":
        risks.append("بار شکستنی/سنگین بدون بسته‌بندی ضدضربه (ریسک آسیب)")

    if int(elapsed_days) > int(eta_days):
        risks.append(
            f"عبور زمان ارسال از مهلت تحویل ({_to_persian_digits(str(elapsed_days))} از {_to_persian_digits(str(eta_days))} روز)"
        )

    return risks

# Fallback estimated unit costs/prices for dead-stock or newly created items
DEAD_STOCK_UNIT_COST_FALLBACK = {
    "P-109": 850_000,
    "P-110": 450_000,
}
DEAD_STOCK_UNIT_PRICE_FALLBACK = {
    "P-109": 1_150_000,
    "P-110": 680_000,
}

PERSIAN_DIGITS = str.maketrans("0123456789", "۰۱۲۳۴۵۶۷۸۹")

JALALI_MONTHS = [
    "",
    "فروردین",
    "اردیبهشت",
    "خرداد",
    "تیر",
    "مرداد",
    "شهریور",
    "مهر",
    "آبان",
    "آذر",
    "دی",
    "بهمن",
    "اسفند",
]


def _to_persian_digits(text: str) -> str:
    return str(text).translate(PERSIAN_DIGITS)


def _fmt_toman(amount: int | float) -> str:
    rounded = int(round(float(amount)))
    return f"{_to_persian_digits(f'{rounded:,}')} تومان"


def _fmt_million(amount: int | float) -> str:
    val = float(amount) / 1_000_000.0
    if abs(val - round(val)) < 0.05:
        return f"{_to_persian_digits(str(int(round(val))))} میلیون تومان"
    return f"{_to_persian_digits(f'{val:.1f}')} میلیون تومان"


def _normalize_persian(text: str) -> str:
    return (
        text.strip()
        .lower()
        .replace("ي", "ی")
        .replace("ك", "ک")
        .replace("‌", " ")
        .replace("\u200c", " ")
    )


def _gregorian_to_jalali(gy: int, gm: int, gd: int) -> tuple[int, int, int]:
    """Pure-Python Gregorian to Jalali conversion (no external libraries)."""
    g_d_m = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334]
    gy2 = gy + 1 if gm > 2 else gy
    days = (
        355666
        + (365 * gy)
        + ((gy2 + 3) // 4)
        - ((gy2 + 99) // 100)
        + ((gy2 + 399) // 400)
        + gd
        + g_d_m[gm - 1]
    )
    jy = -1595 + (33 * (days // 12053))
    days %= 12053
    jy += 4 * (days // 1461)
    days %= 1461
    if days > 365:
        jy += (days - 1) // 365
        days = (days - 1) % 365
    if days < 186:
        jm = 1 + (days // 31)
        jd = 1 + (days % 31)
    else:
        jm = 7 + ((days - 186) // 30)
        jd = 1 + ((days - 186) % 30)
    return jy, jm, jd


def _jalali_short(d: date) -> str:
    _, jm, jd = _gregorian_to_jalali(d.year, d.month, d.day)
    return f"{_to_persian_digits(str(jd))} {JALALI_MONTHS[jm]}"


def _clamp(value: float, low: int = 0, high: int = 100) -> int:
    return int(max(low, min(high, round(value))))


def _current_time_str() -> str:
    return _to_persian_digits(datetime.now().strftime("%H:%M"))


def _extract_logistics_causes(notes: list[str], carriers: list[str], returned_count: int) -> list[str]:
    """Derive human-readable probable root causes from shipment notes and carriers."""
    causes: list[str] = []
    seen: set[str] = set()

    def _add(cause: str) -> None:
        if cause and cause not in seen:
            seen.add(cause)
            causes.append(cause)

    for raw in notes:
        if not raw:
            continue
        norm = _normalize_persian(raw)
        matched = False
        if "هاب جنوب" in norm or ("توقف" in norm and "72" in norm or "۷۲" in raw):
            _add("توقف بیش از ۷۲ ساعت مرسولات در هاب جنوب تیپاکس")
            matched = True
        if "گرما" in norm or "بسته بندی" in norm or "بسته‌بندی" in raw:
            _add("آسیب بسته‌بندی در اثر گرمای انبار و جابه‌جایی نامناسب")
            matched = True
        if "کدپستی" in norm or "کد پستی" in norm or "باجه" in norm or "توزیع محلی" in norm:
            _add("نقص کدپستی گیرنده و کندی توزیع محلی در مرکز تجزیه پست پیشتاز")
            matched = True
        if "کابل شارژ" in norm or "پارت" in norm:
            _add("خرابی کابل شارژ داخل جعبه (پارت B هدفون X-Pro) — ریشه کیفی محصول")
            matched = True
        if "بندری" in norm or "باربری" in norm:
            _add("طولانی شدن مسیر حمل جاده‌ای/بندری باربری و تأخیر در بارگیری")
            matched = True
        if not matched:
            _add(raw.strip())

    if not causes:
        if returned_count > 0:
            _add("مرجوعی کالا توسط مشتری به دلیل نقص فنی یا عدم تطابق")
        elif carriers:
            top_carrier = Counter(carriers).most_common(1)[0][0]
            _add(f"تأخیر عملیاتی در شبکه توزیع {top_carrier} فراتر از زمان استاندارد (ETA)")
    return causes


def _recommend_province_action(province: str, causes: list[str], risk_level: str, carriers: list[str]) -> str:
    if risk_level == "ok":
        return "مسیر نرمال است؛ حفظ شرکت حمل فعلی."
    joined = " ".join(causes)
    if "کابل شارژ" in joined or "پارت" in joined:
        return "توقف ارسال پارت B هدفون X-Pro تا تست کابل در انبار."
    if "هاب جنوب" in joined or "خوزستان" in province:
        return "تغییر موقت ارسال اهواز از تیپاکس به چاپار + کارتن ضدضربه."
    if "کدپستی" in joined or "آذربایجان" in province:
        return "تأیید کدپستی ۱۰ رقمی پیش از چاپ لیبل پست پیشتاز."
    if "بندری" in joined or "باربری" in joined or "هرمزگان" in province:
        return "انتقال بسته‌های سبک بندرعباس از باربری به چاپار اکسپرس."
    if "ضدضربه" in joined or "شکستنی" in joined:
        return "تعویض بسته‌بندی به کارتن ضدضربه پیش از تحویل به حامل."
    top_carrier = Counter(carriers).most_common(1)[0][0] if carriers else "شرکت حمل"
    return f"پیگیری کد رهگیری از {top_carrier} یا تغییر شرکت حمل مسیر {province}."


class BusinessEngine:
    """Core offline analytics & interactive operations engine over Hesabfa-compatible tables."""

    def __init__(self, data_dir: str | Path) -> None:
        self.data_dir = Path(data_dir)
        self.sales_df: pd.DataFrame = pd.DataFrame()
        self.inventory_df: pd.DataFrame = pd.DataFrame()
        self.checks_df: pd.DataFrame = pd.DataFrame()
        self.customers_df: pd.DataFrame = pd.DataFrame()
        self.shipments_df: pd.DataFrame = pd.DataFrame()
        self.feedback_df: pd.DataFrame = pd.DataFrame()
        self.team_tasks: list[dict[str, Any]] = []
        self.map_geo: dict[str, Any] | None = None
        self.completed_actions: dict[str, str] = {}
        self.event_log: list[dict[str, str]] = []
        self.messages: list[dict[str, Any]] = []
        self._sim_seq: int = 1
        self._msg_seq: int = 1
        self._entry_seq: int = 1
        self.reset()

    def _load_dataframes(self) -> None:
        sales_path = self.data_dir / "sales_invoices.csv"
        inv_path = self.data_dir / "inventory.csv"
        checks_path = self.data_dir / "checks_cashflow.csv"
        cust_path = self.data_dir / "customers.csv"
        ship_path = self.data_dir / "shipments.csv"
        map_geo_path = self.data_dir / "iran_map_svg.json"
        if map_geo_path.is_file():
            with open(map_geo_path, "r", encoding="utf-8") as mf:
                self.map_geo = json.load(mf)
        else:
            self.map_geo = None

        self.sales_df = pd.read_csv(sales_path, dtype={"invoice_id": str, "customer_id": str, "product_id": str})
        self.sales_df["date"] = pd.to_datetime(self.sales_df["date"]).dt.date
        self.sales_df["due_date"] = pd.to_datetime(self.sales_df["due_date"], errors="coerce").dt.date
        self.sales_df["qty"] = self.sales_df["qty"].astype(int)
        self.sales_df["unit_price"] = self.sales_df["unit_price"].astype(int)
        self.sales_df["cost_price"] = self.sales_df["cost_price"].astype(int)
        self.sales_df["status"] = self.sales_df["status"].astype(str).str.strip().str.lower()
        self.sales_df["return_reason"] = self.sales_df["return_reason"].fillna("").astype(str).str.strip()
        if "channel" not in self.sales_df.columns:
            self.sales_df["channel"] = "سایت شخصی"
        else:
            self.sales_df["channel"] = self.sales_df["channel"].fillna("سایت شخصی").astype(str).str.strip()
            self.sales_df.loc[self.sales_df["channel"] == "", "channel"] = "سایت شخصی"

        self.inventory_df = pd.read_csv(inv_path, dtype={"product_id": str})
        self.inventory_df["stock_qty"] = self.inventory_df["stock_qty"].astype(int)
        self.inventory_df["lead_time_days"] = self.inventory_df["lead_time_days"].astype(int)
        self.inventory_df["last_sold_date"] = pd.to_datetime(self.inventory_df["last_sold_date"]).dt.date

        self.checks_df = pd.read_csv(checks_path, dtype={"id": str})
        self.checks_df["amount"] = self.checks_df["amount"].astype(int)
        self.checks_df["due_date"] = pd.to_datetime(self.checks_df["due_date"]).dt.date
        self.checks_df["type"] = self.checks_df["type"].astype(str).str.strip().str.lower()
        self.checks_df["status"] = self.checks_df["status"].astype(str).str.strip().str.lower()

        self.customers_df = pd.read_csv(cust_path, dtype={"customer_id": str, "phone": str})
        self.customers_df["avg_order_cycle_days"] = self.customers_df["avg_order_cycle_days"].astype(int)
        self.customers_df["last_order_date"] = pd.to_datetime(self.customers_df["last_order_date"]).dt.date
        self.customers_df["tier"] = self.customers_df["tier"].astype(str).str.strip()

        if ship_path.is_file():
            self.shipments_df = pd.read_csv(
                ship_path,
                dtype={"shipment_id": str, "tracking_code": str, "postal_code": str, "receiver_phone": str},
            )
            self.shipments_df["date"] = pd.to_datetime(self.shipments_df["date"]).dt.date
            self.shipments_df["value_toman"] = self.shipments_df["value_toman"].astype(int)
            self.shipments_df["eta_days"] = self.shipments_df["eta_days"].astype(int)
            self.shipments_df["elapsed_days"] = self.shipments_df["elapsed_days"].astype(int)
            self.shipments_df["status"] = self.shipments_df["status"].astype(str).str.strip().str.lower()
            self.shipments_df["issue_note"] = self.shipments_df["issue_note"].fillna("").astype(str).str.strip()
            self.shipments_df["weight_kg"] = (
                pd.to_numeric(self.shipments_df.get("weight_kg", 1.5), errors="coerce").fillna(1.5).astype(float)
            )
            self.shipments_df["package_count"] = (
                pd.to_numeric(self.shipments_df.get("package_count", 1), errors="coerce").fillna(1).astype(int)
            )
            self.shipments_df["packaging"] = (
                self.shipments_df.get("packaging", pd.Series(["استاندارد"] * len(self.shipments_df)))
                .fillna("استاندارد")
                .astype(str)
                .str.strip()
            )
            self.shipments_df["priority"] = (
                self.shipments_df.get("priority", pd.Series(["عادی"] * len(self.shipments_df)))
                .fillna("عادی")
                .astype(str)
                .str.strip()
            )
            self.shipments_df["shipping_cost"] = (
                pd.to_numeric(self.shipments_df.get("shipping_cost", 180000), errors="coerce").fillna(180000).astype(int)
            )
            self.shipments_df["postal_code"] = (
                self.shipments_df.get("postal_code", pd.Series([""] * len(self.shipments_df)))
                .fillna("")
                .astype(str)
                .str.strip()
            )
            self.shipments_df["receiver_phone"] = (
                self.shipments_df.get("receiver_phone", pd.Series([""] * len(self.shipments_df)))
                .fillna("")
                .astype(str)
                .str.strip()
            )
        else:
            self.shipments_df = pd.DataFrame(
                columns=[
                    "shipment_id",
                    "tracking_code",
                    "date",
                    "origin_city",
                    "province",
                    "city",
                    "carrier",
                    "customer_name",
                    "product_name",
                    "value_toman",
                    "status",
                    "eta_days",
                    "elapsed_days",
                    "issue_note",
                    "weight_kg",
                    "package_count",
                    "packaging",
                    "priority",
                    "shipping_cost",
                    "postal_code",
                    "receiver_phone",
                ]
            )

        fb_path = self.data_dir / "customer_feedback.csv"
        if fb_path.is_file():
            self.feedback_df = pd.read_csv(fb_path, dtype={"feedback_id": str, "product_id": str})
            self.feedback_df["date"] = pd.to_datetime(self.feedback_df["date"]).dt.date
            self.feedback_df["rating"] = pd.to_numeric(self.feedback_df["rating"], errors="coerce").fillna(3).astype(int)
            for col in ("channel", "product_name", "province", "carrier", "sentiment", "category", "comment"):
                self.feedback_df[col] = self.feedback_df[col].fillna("").astype(str).str.strip()
        else:
            self.feedback_df = pd.DataFrame(
                columns=[
                    "feedback_id",
                    "date",
                    "channel",
                    "product_id",
                    "product_name",
                    "province",
                    "carrier",
                    "rating",
                    "sentiment",
                    "category",
                    "comment",
                ]
            )

    def _log_event(self, message: str, time_str: str | None = None) -> None:
        self.event_log.insert(0, {"time": time_str or _current_time_str(), "message": message})
        if len(self.event_log) > 35:
            self.event_log = self.event_log[:35]

    def _push_message(
        self,
        *,
        department: str,
        severity: str,
        title: str,
        body: str,
        suggested_fix: str,
        related_action_id: str | None = None,
        time_str: str | None = None,
        read: bool = False,
    ) -> dict[str, Any]:
        msg = {
            "id": f"msg-{self._msg_seq:03d}",
            "time": time_str or _current_time_str(),
            "department": department,
            "department_label": DEPARTMENT_LABELS.get(department, department),
            "severity": severity,
            "title": title,
            "body": body,
            "suggested_fix": suggested_fix,
            "related_action_id": related_action_id,
            "read": bool(read),
        }
        self._msg_seq += 1
        self.messages.insert(0, msg)
        if len(self.messages) > 60:
            self.messages = self.messages[:60]
        return dict(msg)

    def _seed_initial_messages(self) -> None:
        """Generate initial unread proactive problem messages from detected baseline issues."""
        computed = self._compute_analytics()
        self.messages = []
        self._msg_seq = 1

        # Seed in reverse chronological order so the most critical sits at index 0
        seed_times = ["۰۸:۳۱", "۰۸:۳۲", "۰۸:۳۳", "۰۸:۳۴", "۰۸:۳۵", "۰۸:۳۶"]
        alerts = computed["alerts"]
        # Pick up to 6 key alerts covering all 5 departments
        chosen: list[dict[str, Any]] = []
        seen_depts: set[str] = set()
        for a in alerts:
            if a["department"] not in seen_depts or a["severity"] == "critical":
                chosen.append(a)
                seen_depts.add(a["department"])
            if len(chosen) >= 6:
                break

        action_map = {act["id"]: act for act in computed["actions"]}
        for idx, alert in enumerate(reversed(chosen)):
            rel_id = alert.get("related_action_id")
            rel_act = action_map.get(rel_id) if rel_id else None
            suggested_fix = rel_act["title"] if rel_act else alert["root_cause"]
            self._push_message(
                department=alert["department"],
                severity=alert["severity"],
                title=alert["title"],
                body=f"{alert['description']} — ریشه احتمالی: {alert['root_cause']}",
                suggested_fix=suggested_fix,
                related_action_id=rel_id,
                time_str=seed_times[min(idx, len(seed_times) - 1)],
                read=False,
            )

    def reset(self) -> dict[str, Any]:
        """Reload initial Hesabfa & logistics sample datasets and clear transient state."""
        self._load_dataframes()
        self.completed_actions = {}
        self.team_tasks = _initial_team_tasks()
        self._sim_seq = 1
        self._entry_seq = 1
        self.event_log = [
            {
                "time": "۰۸:۳۰",
                "message": "همگام‌سازی خودکار با ساختار داده حسابفا، سامانه ارسال و صدای مشتری انجام شد.",
            }
        ]
        self._seed_initial_messages()
        return self.get_dashboard(role="ceo")

    # ------------------------------------------------------------------
    # Logistics & Shipments Analytics
    # ------------------------------------------------------------------

    def _compute_shipments(self) -> tuple[dict[str, Any], int]:
        df = self.shipments_df.copy()
        total = int(len(df))
        delivered = int((df["status"] == "delivered").sum()) if total else 0
        in_transit = int((df["status"] == "in_transit").sum()) if total else 0
        delayed = int((df["status"] == "delayed").sum()) if total else 0
        issue = int((df["status"] == "issue").sum()) if total else 0
        returned = int((df["status"] == "returned").sum()) if total else 0

        on_time_count = int(
            df[df["status"].isin(["delivered", "in_transit"]) & (df["elapsed_days"] <= df["eta_days"])].shape[0]
        ) if total else 0
        on_time_rate_pct = round((float(on_time_count) / float(total)) * 100.0, 1) if total > 0 else 100.0
        avg_delivery_days = round(float(df["elapsed_days"].mean()), 1) if total > 0 else 0.0

        summary = {
            "total": total,
            "delivered": delivered,
            "in_transit": in_transit,
            "delayed": delayed,
            "issue": issue,
            "returned": returned,
            "on_time_rate_pct": float(on_time_rate_pct),
            "avg_delivery_days": float(avg_delivery_days),
        }

        # Build all_provinces list (all 31 Iranian provinces from iran_map_svg.json)
        city_coords = (self.map_geo or {}).get("city_coords", {})
        all_provinces: list[dict[str, Any]] = []
        all_prov_lookup: dict[str, dict[str, Any]] = {}
        if self.map_geo and self.map_geo.get("provinces"):
            for gprov in self.map_geo["provinces"]:
                pname = str(gprov["name_fa"])
                coord = city_coords.get(pname)
                px = float(coord["x"]) if coord else float(gprov["label_x"])
                py = float(coord["y"]) if coord else float(gprov["label_y"])
                dcity = PROVINCE_DEFAULT_CITIES.get(pname, pname)
                entry = {"province": pname, "default_city": dcity, "x": px, "y": py}
                all_provinces.append(entry)
                all_prov_lookup[pname] = entry
        else:
            for pmeta in IRAN_PROVINCES:
                pname = pmeta["province"]
                entry = {
                    "province": pname,
                    "default_city": pmeta["city"],
                    "x": float(pmeta["map_x"]),
                    "y": float(pmeta["map_y"]),
                }
                all_provinces.append(entry)
                all_prov_lookup[pname] = entry

        # Active province list: 12 core provinces + any other Iranian province with shipments
        active_prov_names: list[str] = [p["province"] for p in IRAN_PROVINCES]
        if total > 0:
            for pname in df["province"].dropna().astype(str).unique().tolist():
                if pname not in active_prov_names:
                    active_prov_names.append(pname)

        provinces_list: list[dict[str, Any]] = []
        bottleneck_diagnoses: list[dict[str, Any]] = []

        for prov_name in active_prov_names:
            sub = df[df["province"] == prov_name] if total else df
            p_total = int(len(sub))
            p_delayed_issue = int(sub["status"].isin(["delayed", "issue"]).sum()) if p_total else 0
            p_returned = int((sub["status"] == "returned").sum()) if p_total else 0
            p_avg_days = round(float(sub["elapsed_days"].mean()), 1) if p_total else 0.0

            # Also detect fine-grained cargo risks on active shipments in this province
            fine_risks: list[str] = []
            if p_total > 0:
                for _, srow in sub.iterrows():
                    fine_risks.extend(
                        _evaluate_cargo_risks(
                            carrier=str(srow["carrier"]),
                            packaging=str(srow["packaging"]),
                            weight_kg=float(srow["weight_kg"]),
                            postal_code=str(srow["postal_code"]),
                            eta_days=int(srow["eta_days"]),
                            elapsed_days=int(srow["elapsed_days"]),
                            status=str(srow["status"]),
                            province=prov_name,
                        )
                    )

            problem_sub = sub[sub["status"].isin(["delayed", "issue", "returned"])] if p_total else sub
            problem_count = p_delayed_issue + p_returned
            if p_delayed_issue >= 2 or problem_count >= 2:
                risk_level = "critical"
            elif problem_count == 1 or len(fine_risks) > 0:
                risk_level = "warning"
            else:
                risk_level = "ok"

            notes = [n for n in problem_sub["issue_note"].tolist() if n] if not problem_sub.empty else []
            carriers = [str(c) for c in problem_sub["carrier"].tolist()] if not problem_sub.empty else []
            if not carriers and p_total > 0:
                carriers = [str(c) for c in sub["carrier"].tolist()]

            if risk_level != "ok":
                probable_causes = _extract_logistics_causes(notes, carriers, p_returned)
                for fr in fine_risks:
                    if fr not in probable_causes:
                        probable_causes.append(fr)
            else:
                probable_causes = ["ارسال در بازه استاندارد و بدون گزارش مشکل."]

            recommendation = _recommend_province_action(prov_name, probable_causes, risk_level, carriers)

            # Resolve map coordinates & display city
            ap_info = all_prov_lookup.get(prov_name)
            pmeta_core = PROVINCE_LOOKUP.get(prov_name)
            map_x = float(ap_info["x"]) if ap_info else (float(pmeta_core["map_x"]) if pmeta_core else 320.0)
            map_y = float(ap_info["y"]) if ap_info else (float(pmeta_core["map_y"]) if pmeta_core else 290.0)
            default_city = (
                pmeta_core["city"]
                if pmeta_core
                else (ap_info["default_city"] if ap_info else PROVINCE_DEFAULT_CITIES.get(prov_name, prov_name))
            )
            display_city = default_city
            if p_total > 0 and prov_name not in PROVINCE_LOOKUP:
                # For newly activated custom provinces, prefer latest shipment's city if provided
                last_city = str(sub["city"].iloc[-1]).strip()
                if last_city:
                    display_city = last_city

            provinces_list.append(
                {
                    "province": prov_name,
                    "city": display_city,
                    "map_x": map_x,
                    "map_y": map_y,
                    "total": p_total,
                    "delayed_or_issue": p_delayed_issue,
                    "returned": p_returned,
                    "avg_days": float(p_avg_days),
                    "risk_level": risk_level,
                    "probable_causes": probable_causes,
                    "recommended_action": recommendation,
                }
            )

            if risk_level in ("critical", "warning"):
                top_carrier = Counter(carriers).most_common(1)[0][0] if carriers else "شرکت حمل"
                sev = "critical" if risk_level == "critical" else "warning"
                evidence_parts = []
                if p_delayed_issue > 0:
                    evidence_parts.append(f"{_to_persian_digits(str(p_delayed_issue))} تأخیر/مشکل")
                if p_returned > 0:
                    evidence_parts.append(f"{_to_persian_digits(str(p_returned))} مرجوعی")
                evidence_parts.append(f"میانگین {_to_persian_digits(str(p_avg_days))} روز")
                evidence_parts.append(top_carrier)

                bottleneck_diagnoses.append(
                    {
                        "id": f"diag-{prov_name}",
                        "province": prov_name,
                        "city": display_city,
                        "severity": sev,
                        "title": f"{prov_name} ({display_city}) — {top_carrier}",
                        "probable_cause": "؛ ".join(probable_causes[:2]),
                        "evidence": " · ".join(evidence_parts),
                        "recommendation": recommendation,
                    }
                )

        # Carrier stats
        carrier_stats: list[dict[str, Any]] = []
        if total > 0:
            for carrier_name, grp in df.groupby("carrier"):
                c_total = int(len(grp))
                c_problems = int(grp["status"].isin(["delayed", "issue", "returned"]).sum())
                c_issue_rate = round((float(c_problems) / float(c_total)) * 100.0, 1) if c_total > 0 else 0.0
                c_avg_days = round(float(grp["elapsed_days"].mean()), 1) if c_total > 0 else 0.0
                carrier_stats.append(
                    {
                        "carrier": str(carrier_name),
                        "total": c_total,
                        "issue_rate_pct": float(c_issue_rate),
                        "avg_days": float(c_avg_days),
                    }
                )
        carrier_stats.sort(key=lambda x: (-x["issue_rate_pct"], -x["total"]))

        # Items (newest first, using date descending and reverse insertion order)
        items: list[dict[str, Any]] = []
        if total > 0:
            ordered = df.copy()
            ordered["_order"] = range(len(ordered))
            ordered = ordered.sort_values(by=["date", "_order"], ascending=[False, False])
            for _, row in ordered.iterrows():
                st = str(row["status"])
                items.append(
                    {
                        "shipment_id": str(row["shipment_id"]),
                        "tracking_code": str(row["tracking_code"]),
                        "date": row["date"].isoformat() if hasattr(row["date"], "isoformat") else str(row["date"]),
                        "origin_city": str(row["origin_city"]),
                        "province": str(row["province"]),
                        "city": str(row["city"]),
                        "carrier": str(row["carrier"]),
                        "customer_name": str(row["customer_name"]),
                        "product_name": str(row["product_name"]),
                        "value_toman": int(row["value_toman"]),
                        "status": st,
                        "status_label": SHIPMENT_STATUS_LABELS.get(st, st),
                        "eta_days": int(row["eta_days"]),
                        "elapsed_days": int(row["elapsed_days"]),
                        "issue_note": str(row["issue_note"]),
                        "weight_kg": round(float(row["weight_kg"]), 2),
                        "package_count": int(row["package_count"]),
                        "packaging": str(row["packaging"]),
                        "priority": str(row["priority"]),
                        "shipping_cost": int(row["shipping_cost"]),
                        "postal_code": str(row["postal_code"]),
                        "receiver_phone": str(row["receiver_phone"]),
                    }
                )

        bottleneck_diagnoses.sort(key=lambda b: (SEVERITY_ORDER.get(b["severity"], 9), b["province"]))

        # Logistics health score (0..100)
        log_score = 96.0
        log_score -= float(delayed + issue) * 6.0
        log_score -= float(returned) * 4.0
        if on_time_rate_pct < 80.0:
            log_score -= (80.0 - on_time_rate_pct) * 0.4
        logistics_health = _clamp(log_score, 10, 100)

        return (
            {
                "summary": summary,
                "provinces": provinces_list,
                "all_provinces": all_provinces,
                "carrier_stats": carrier_stats,
                "items": items,
                "bottleneck_diagnoses": bottleneck_diagnoses,
                "map_geo": self.map_geo,
            },
            logistics_health,
        )

    # ------------------------------------------------------------------
    # Core Analytics Computation
    # ------------------------------------------------------------------

    def _compute_analytics(self) -> dict[str, Any]:
        sales = self.sales_df.copy()
        inv = self.inventory_df.copy()
        checks = self.checks_df.copy()
        customers = self.customers_df.copy()

        sales["line_total"] = sales["qty"] * sales["unit_price"]
        sales["line_cost"] = sales["qty"] * sales["cost_price"]
        sales["line_margin"] = sales["line_total"] - sales["line_cost"]

        yesterday_default = REFERENCE_DATE - timedelta(days=1)
        max_sales_date = sales["date"].max() if not sales.empty else yesterday_default
        anchor_date = max(yesterday_default, max_sales_date)
        week_start = anchor_date - timedelta(days=6)
        prior_week_start = anchor_date - timedelta(days=13)
        prior_week_end = anchor_date - timedelta(days=7)

        non_returned = sales[sales["status"].isin(["paid", "unpaid"])]
        returned = sales[sales["status"] == "returned"]

        # Sales KPIs
        yesterday_sales = int(non_returned.loc[non_returned["date"] == anchor_date, "line_total"].sum())
        week_non_ret = non_returned[(non_returned["date"] >= week_start) & (non_returned["date"] <= anchor_date)]
        week_ret = returned[(returned["date"] >= week_start) & (returned["date"] <= anchor_date)]
        prior_non_ret = non_returned[(non_returned["date"] >= prior_week_start) & (non_returned["date"] <= prior_week_end)]

        week_sales = int(week_non_ret["line_total"].sum())
        prior_week_daily_avg = float(prior_non_ret["line_total"].sum()) / 7.0 if not prior_non_ret.empty else 0.0
        if prior_week_daily_avg > 0:
            sales_change_pct = round(((float(yesterday_sales) - prior_week_daily_avg) / prior_week_daily_avg) * 100.0, 1)
        else:
            sales_change_pct = 0.0

        week_gross_profit = int(week_non_ret["line_margin"].sum())
        week_return_value = int(week_ret["line_total"].sum())
        week_return_loss = int(week_ret["line_margin"].sum())
        weekly_fixed_opex = 14_000_000
        estimated_net_profit_week = int(week_gross_profit - week_return_loss - weekly_fixed_opex)

        denom_value = week_sales + week_return_value
        return_rate_pct = round((float(week_return_value) / float(denom_value)) * 100.0, 1) if denom_value > 0 else 0.0

        # Cashflow & Checks
        bank_balance = int(
            checks.loc[(checks["type"] == "bank_balance") & (checks["status"] == "active"), "amount"].sum()
        )
        seven_days_horizon = REFERENCE_DATE + timedelta(days=7)
        upcoming_payable_df = checks[
            (checks["type"] == "payable_check")
            & (checks["status"] == "pending")
            & (checks["due_date"] >= REFERENCE_DATE)
            & (checks["due_date"] <= seven_days_horizon)
        ].sort_values("due_date")
        upcoming_checks_7d = int(upcoming_payable_df["amount"].sum())
        cash_deficit = int(max(0, upcoming_checks_7d - bank_balance))
        nearest_check_days: int | None = None
        nearest_check_counterparty = ""
        if not upcoming_payable_df.empty:
            first_chk = upcoming_payable_df.iloc[0]
            nearest_check_days = int((first_chk["due_date"] - REFERENCE_DATE).days)
            nearest_check_counterparty = str(first_chk["counterparty"])

        upcoming_receivable_df = checks[
            (checks["type"] == "receivable_check")
            & (checks["status"] == "pending")
            & (checks["due_date"] >= REFERENCE_DATE)
            & (checks["due_date"] <= seven_days_horizon)
        ]
        upcoming_receivables_7d = int(upcoming_receivable_df["amount"].sum())

        # Overdue Receivables
        overdue_df = sales[
            (sales["status"] == "unpaid")
            & (sales["due_date"].notna())
            & (sales["due_date"] < REFERENCE_DATE)
        ].copy()
        overdue_receivables = int(overdue_df["line_total"].sum())
        cust_map = customers.set_index("customer_id").to_dict(orient="index")
        prod_map = inv.set_index("product_id").to_dict(orient="index")

        overdue_debtors: list[dict[str, Any]] = []
        overdue_invoice_records: list[dict[str, Any]] = []
        if not overdue_df.empty:
            grouped_overdue = (
                overdue_df.groupby("customer_id", as_index=False)
                .agg(total_amount=("line_total", "sum"), earliest_due=("due_date", "min"), invoice_count=("invoice_id", "count"))
                .sort_values("total_amount", ascending=False)
            )
            for _, row in grouped_overdue.iterrows():
                cid = str(row["customer_id"])
                cinfo = cust_map.get(cid, {})
                overdue_debtors.append(
                    {
                        "customer_id": cid,
                        "name": str(cinfo.get("name", cid)),
                        "phone": str(cinfo.get("phone", "")),
                        "amount": int(row["total_amount"]),
                        "days_overdue": int((REFERENCE_DATE - row["earliest_due"]).days),
                        "invoice_count": int(row["invoice_count"]),
                    }
                )
            for _, row in overdue_df.sort_values("due_date").iterrows():
                cid = str(row["customer_id"])
                pid = str(row["product_id"])
                overdue_invoice_records.append(
                    {
                        "invoice_id": str(row["invoice_id"]),
                        "date": row["date"].isoformat(),
                        "customer_name": str(cust_map.get(cid, {}).get("name", cid)),
                        "product_name": str(prod_map.get(pid, {}).get("name", pid)),
                        "amount": int(row["line_total"]),
                        "due_date": row["due_date"].isoformat(),
                        "days_overdue": int((REFERENCE_DATE - row["due_date"]).days),
                    }
                )

        # Inventory Velocity & Stockout / Dead Stock Analysis + Interactive Inventory Records
        price_lookup: dict[str, int] = {}
        cost_lookup: dict[str, int] = {}
        for pid, grp in sales.groupby("product_id"):
            price_lookup[str(pid)] = int(round(float(grp["unit_price"].mean())))
            cost_lookup[str(pid)] = int(round(float(grp["cost_price"].mean())))

        week_qty_by_prod = week_non_ret.groupby("product_id")["qty"].sum().to_dict()
        low_stock_items: list[dict[str, Any]] = []
        dead_stock_items: list[dict[str, Any]] = []
        inventory_records: list[dict[str, Any]] = []
        product_records: list[dict[str, Any]] = []

        for _, row in inv.iterrows():
            pid = str(row["product_id"])
            name = str(row["name"])
            category = str(row["category"])
            stock_qty = int(row["stock_qty"])
            lead_time = int(row["lead_time_days"])
            supplier = str(row["supplier_name"])
            last_sold = row["last_sold_date"]
            days_unsold = int((REFERENCE_DATE - last_sold).days)

            weekly_qty = int(week_qty_by_prod.get(pid, 0))
            daily_vel = float(weekly_qty) / 7.0
            unit_price = int(price_lookup.get(pid, DEAD_STOCK_UNIT_PRICE_FALLBACK.get(pid, 1_500_000)))
            unit_cost = int(cost_lookup.get(pid, DEAD_STOCK_UNIT_COST_FALLBACK.get(pid, 1_000_000)))

            days_of_cover: float | None = round(float(stock_qty) / daily_vel, 1) if daily_vel > 0 else None
            inv_status = "healthy"

            if (daily_vel > 0 and days_of_cover is not None and days_of_cover < float(lead_time)) or stock_qty <= 5:
                eff_vel = daily_vel if daily_vel > 0 else 1.5
                eff_days = days_of_cover if days_of_cover is not None else round(float(stock_qty) / eff_vel, 1)
                inv_status = "critical" if (eff_days <= 3.0 or stock_qty <= 5) else "warning"
                rec_qty = max(10, int(math.ceil(eff_vel * (14 + lead_time) - stock_qty)))
                gap_days = max(1.0, float(lead_time) - eff_days + 1.0)
                est_lost_revenue = int(round(gap_days * eff_vel * unit_price))
                low_stock_items.append(
                    {
                        "product_id": pid,
                        "name": name,
                        "stock_qty": stock_qty,
                        "daily_velocity": round(daily_vel, 1),
                        "days_left": eff_days,
                        "lead_time_days": lead_time,
                        "supplier_name": supplier,
                        "recommended_order_qty": rec_qty,
                        "estimated_impact": est_lost_revenue,
                        "unit_cost": unit_cost,
                    }
                )
            elif days_unsold > 45 and stock_qty > 0:
                inv_status = "dead_stock"
                frozen_capital = int(stock_qty * unit_cost)
                dead_stock_items.append(
                    {
                        "product_id": pid,
                        "name": name,
                        "stock_qty": stock_qty,
                        "days_unsold": days_unsold,
                        "frozen_capital": frozen_capital,
                        "supplier_name": supplier,
                    }
                )

            inventory_records.append(
                {
                    "product_id": pid,
                    "name": name,
                    "category": category,
                    "stock_qty": stock_qty,
                    "lead_time_days": lead_time,
                    "supplier_name": supplier,
                    "daily_velocity": round(daily_vel, 1),
                    "days_of_cover": days_of_cover,
                    "status": inv_status,
                }
            )
            product_records.append(
                {
                    "product_id": pid,
                    "name": name,
                    "default_price": unit_price,
                    "default_cost": unit_cost,
                }
            )

        low_stock_items.sort(key=lambda x: (x["days_left"], -x["estimated_impact"]))
        dead_stock_items.sort(key=lambda x: -x["frozen_capital"])
        low_stock_count = int(len(low_stock_items))

        # Check Ledger Records (payable & receivable checks, pending first)
        check_records: list[dict[str, Any]] = []
        only_checks = checks[checks["type"].isin(["payable_check", "receivable_check"])].copy()
        if not only_checks.empty:
            only_checks["_pending_rank"] = only_checks["status"].apply(lambda s: 0 if s == "pending" else 1)
            only_checks = only_checks.sort_values(["_pending_rank", "due_date"])
            for _, row in only_checks.iterrows():
                ctype = str(row["type"])
                due_d = row["due_date"]
                check_records.append(
                    {
                        "id": str(row["id"]),
                        "type": ctype,
                        "type_label": CHECK_TYPE_LABELS.get(ctype, ctype),
                        "amount": int(row["amount"]),
                        "due_date": due_d.isoformat(),
                        "days_left": int((due_d - REFERENCE_DATE).days),
                        "counterparty": str(row["counterparty"]),
                        "status": str(row["status"]),
                    }
                )

        customer_records = [
            {
                "customer_id": str(row["customer_id"]),
                "name": str(row["name"]),
                "tier": str(row["tier"]),
                "phone": str(row["phone"]),
            }
            for _, row in customers.iterrows()
        ]

        # Product Return Spike & Root-Cause Text Analysis
        product_returns: list[dict[str, Any]] = []
        if not week_ret.empty:
            for pid, grp in week_ret.groupby("product_id"):
                pid_str = str(pid)
                ret_qty = int(grp["qty"].sum())
                ret_val = int(grp["line_total"].sum())
                ret_invoices = int(len(grp))
                sold_qty = int(week_qty_by_prod.get(pid_str, 0))
                prod_ret_rate = round((float(ret_qty) / float(max(1, sold_qty + ret_qty))) * 100.0, 1)

                reasons = [r for r in grp["return_reason"].tolist() if r]
                canonical_reasons: list[str] = []
                for r in reasons:
                    norm = _normalize_persian(r)
                    if "کابل شارژ" in norm:
                        canonical_reasons.append("خرابی کابل شارژ داخل جعبه")
                    elif "صدا" in norm:
                        canonical_reasons.append("قطعی یا افت کیفیت صدا")
                    elif "بسته بندی" in norm or "بسته‌بندی" in r:
                        canonical_reasons.append("آسیب بسته‌بندی هنگام ارسال")
                    else:
                        canonical_reasons.append(r)
                top_reason = Counter(canonical_reasons).most_common(1)[0][0] if canonical_reasons else "نامشخص"
                top_reason_count = Counter(canonical_reasons).most_common(1)[0][1] if canonical_reasons else 0
                top_reason_share = int(round((top_reason_count / max(1, len(canonical_reasons))) * 100))

                pinfo = prod_map.get(pid_str, {})
                product_returns.append(
                    {
                        "product_id": pid_str,
                        "name": str(pinfo.get("name", pid_str)),
                        "supplier_name": str(pinfo.get("supplier_name", "تأمین‌کننده")),
                        "returned_qty": ret_qty,
                        "returned_invoices": ret_invoices,
                        "returned_value": ret_val,
                        "return_rate_pct": prod_ret_rate,
                        "top_reason": top_reason,
                        "top_reason_share_pct": top_reason_share,
                    }
                )
        product_returns.sort(key=lambda x: (-x["returned_value"], -x["return_rate_pct"]))

        # Best-selling product this week
        top_seller_name = "پاوربانک شیائومی ۲۰۰۰۰ میلی‌آمپر"
        top_seller_rev = 0
        if not week_non_ret.empty:
            rev_by_prod = week_non_ret.groupby("product_id")["line_total"].sum().sort_values(ascending=False)
            top_pid = str(rev_by_prod.index[0])
            top_seller_rev = int(rev_by_prod.iloc[0])
            top_seller_name = str(prod_map.get(top_pid, {}).get("name", top_pid))

        # VIP Customer Churn Risk (>40 days since last order)
        churn_customers: list[dict[str, Any]] = []
        for _, row in customers.iterrows():
            tier = str(row["tier"])
            days_inactive = int((REFERENCE_DATE - row["last_order_date"]).days)
            avg_cycle = int(row["avg_order_cycle_days"])
            if tier.upper() == "VIP" and days_inactive > 40:
                est_monthly_val = 28_000_000 if avg_cycle <= 18 else 24_000_000
                churn_customers.append(
                    {
                        "customer_id": str(row["customer_id"]),
                        "name": str(row["name"]),
                        "phone": str(row["phone"]),
                        "days_inactive": days_inactive,
                        "avg_order_cycle_days": avg_cycle,
                        "est_monthly_value": est_monthly_val,
                    }
                )
        churn_customers.sort(key=lambda x: -x["days_inactive"])
        churn_risk_count = int(len(churn_customers))

        # Shipments & Logistics Health
        shipments_data, logistics_health = self._compute_shipments()

        # 14-day Daily Sales & Returns Chart
        daily_sales_chart: list[dict[str, Any]] = []
        chart_start = anchor_date - timedelta(days=13)
        for offset in range(14):
            d = chart_start + timedelta(days=offset)
            d_sales = int(non_returned.loc[non_returned["date"] == d, "line_total"].sum())
            d_ret = int(returned.loc[returned["date"] == d, "line_total"].sum())
            daily_sales_chart.append(
                {
                    "date": _jalali_short(d),
                    "sales": d_sales,
                    "returns": d_ret,
                }
            )

        # Health Scores (0..100)
        cf_score = 95.0
        if cash_deficit > 0:
            deficit_ratio = float(cash_deficit) / float(max(1, bank_balance))
            cf_score -= min(70.0, deficit_ratio * 45.0 + 20.0)
        if overdue_receivables > 0:
            cf_score -= min(18.0, (float(overdue_receivables) / 10_000_000.0) * 1.9)
        cashflow_health = _clamp(cf_score, 5, 100)

        inv_score = 95.0
        for item in low_stock_items:
            if item["days_left"] < 1.5:
                inv_score -= 16.0
            elif item["days_left"] <= 3.0:
                inv_score -= 12.0
            else:
                inv_score -= 7.0
        inv_score -= min(18.0, float(len(dead_stock_items)) * 6.0)
        inventory_health = _clamp(inv_score, 8, 100)

        sales_score = 92.0
        if return_rate_pct > 2.5:
            sales_score -= min(45.0, (return_rate_pct - 2.5) * 4.5)
        if product_returns:
            max_prod_ret = product_returns[0]["return_rate_pct"]
            if max_prod_ret >= 30.0:
                sales_score -= 22.0
            elif max_prod_ret >= 15.0:
                sales_score -= 14.0
        if sales_change_pct >= 5.0:
            sales_score += 4.0
        elif sales_change_pct <= -10.0:
            sales_score -= 8.0
        sales_health = _clamp(sales_score, 10, 100)

        cust_score = 92.0 - min(50.0, float(churn_risk_count) * 8.0)
        customers_health = _clamp(cust_score, 15, 100)

        overall_health = _clamp(
            cashflow_health * 0.30
            + inventory_health * 0.20
            + sales_health * 0.20
            + customers_health * 0.12
            + logistics_health * 0.18,
            5,
            100,
        )

        health = {
            "overall": int(overall_health),
            "cashflow": int(cashflow_health),
            "inventory": int(inventory_health),
            "sales": int(sales_health),
            "customers": int(customers_health),
            "logistics": int(logistics_health),
        }

        kpis = {
            "yesterday_sales": int(yesterday_sales),
            "sales_change_pct": float(sales_change_pct),
            "week_sales": int(week_sales),
            "estimated_net_profit_week": int(estimated_net_profit_week),
            "bank_balance": int(bank_balance),
            "upcoming_checks_7d": int(upcoming_checks_7d),
            "overdue_receivables": int(overdue_receivables),
            "return_rate_pct": float(return_rate_pct),
            "low_stock_count": int(low_stock_count),
            "churn_risk_count": int(churn_risk_count),
        }

        alerts, actions = self._build_alerts_and_actions(
            kpis=kpis,
            cash_deficit=cash_deficit,
            nearest_check_days=nearest_check_days,
            nearest_check_counterparty=nearest_check_counterparty,
            upcoming_checks_count=int(len(upcoming_payable_df)),
            upcoming_receivables_7d=upcoming_receivables_7d,
            overdue_debtors=overdue_debtors,
            low_stock_items=low_stock_items,
            dead_stock_items=dead_stock_items,
            product_returns=product_returns,
            churn_customers=churn_customers,
            shipments_data=shipments_data,
        )

        # V3 Features (#2, #3, #4, #8)
        cashflow_runway = self._compute_cashflow_runway(
            bank_balance=bank_balance,
            checks=checks,
            week_sales=week_sales,
            overdue_debtors=overdue_debtors,
        )
        channel_radar = self._compute_channel_radar(sales=sales)
        voc_radar = self._compute_voc_radar(sales=sales, prod_map=prod_map)
        team_sla = self._compute_team_sla()

        return {
            "health": health,
            "kpis": kpis,
            "charts": {
                "daily_sales": daily_sales_chart,
                "department_risk": [
                    {"department": "finance", "label": DEPARTMENT_LABELS["finance"], "score": int(cashflow_health)},
                    {"department": "inventory", "label": DEPARTMENT_LABELS["inventory"], "score": int(inventory_health)},
                    {"department": "sales", "label": DEPARTMENT_LABELS["sales"], "score": int(sales_health)},
                    {"department": "customers", "label": DEPARTMENT_LABELS["customers"], "score": int(customers_health)},
                    {"department": "logistics", "label": DEPARTMENT_LABELS["logistics"], "score": int(logistics_health)},
                ],
            },
            "alerts": alerts,
            "actions": actions,
            "shipments": shipments_data,
            "records": {
                "inventory": inventory_records,
                "checks": check_records,
                "overdue_invoices": overdue_invoice_records,
                "customers": customer_records,
                "products": product_records,
            },
            "cashflow_runway": cashflow_runway,
            "channel_radar": channel_radar,
            "voc_radar": voc_radar,
            "team_sla": team_sla,
            "meta": {
                "cash_deficit": cash_deficit,
                "nearest_check_days": nearest_check_days,
                "overdue_debtors": overdue_debtors,
                "low_stock_items": low_stock_items,
                "dead_stock_items": dead_stock_items,
                "product_returns": product_returns,
                "churn_customers": churn_customers,
                "top_seller_name": top_seller_name,
                "top_seller_rev": top_seller_rev,
                "price_lookup": price_lookup,
                "cost_lookup": cost_lookup,
            },
        }

    def _build_alerts_and_actions(
        self,
        *,
        kpis: dict[str, Any],
        cash_deficit: int,
        nearest_check_days: int | None,
        nearest_check_counterparty: str,
        upcoming_checks_count: int,
        upcoming_receivables_7d: int,
        overdue_debtors: list[dict[str, Any]],
        low_stock_items: list[dict[str, Any]],
        dead_stock_items: list[dict[str, Any]],
        product_returns: list[dict[str, Any]],
        churn_customers: list[dict[str, Any]],
        shipments_data: dict[str, Any],
    ) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
        alerts: list[dict[str, Any]] = []
        actions: list[dict[str, Any]] = []

        def _action_status(aid: str) -> tuple[str, str]:
            if aid in self.completed_actions:
                return "done", self.completed_actions[aid]
            return "pending", ""

        # --- 1. FINANCE ALERTS & ACTIONS ---
        if cash_deficit > 0:
            days_txt = _to_persian_digits(str(nearest_check_days if nearest_check_days is not None else 3))
            alerts.append(
                {
                    "id": "alert-finance-crunch",
                    "department": "finance",
                    "department_label": DEPARTMENT_LABELS["finance"],
                    "severity": "critical",
                    "title": f"کسری نقدینگی {_fmt_million(cash_deficit)} تا {days_txt} روز آینده",
                    "description": (
                        f"بانک {_fmt_million(kpis['bank_balance'])} در برابر {_fmt_million(kpis['upcoming_checks_7d'])} چک ۷ روزه ({nearest_check_counterparty})."
                    ),
                    "root_cause": (
                        f"تأخیر وصول {_fmt_million(kpis['overdue_receivables'])} فاکتور عمده هم‌زمان با سررسید {_to_persian_digits(str(upcoming_checks_count))} چک پرداختی."
                    ),
                    "impact_toman": int(cash_deficit),
                    "days_left": int(nearest_check_days) if nearest_check_days is not None else 3,
                    "related_action_id": "act-finance-collect" if overdue_debtors else "act-finance-reschedule",
                }
            )

        if overdue_debtors:
            debtor_lines = "\n".join(
                f"• {d['name']} ({_to_persian_digits(d['phone'])}): {_fmt_toman(d['amount'])} — {_to_persian_digits(str(d['days_overdue']))} روز تأخیر"
                for d in overdue_debtors
            )
            top_debtor = overdue_debtors[0]
            alerts.append(
                {
                    "id": "alert-finance-overdue",
                    "department": "finance",
                    "department_label": DEPARTMENT_LABELS["finance"],
                    "severity": "warning",
                    "title": f"مطالبات معوق {_fmt_million(kpis['overdue_receivables'])} ({_to_persian_digits(str(len(overdue_debtors)))} مشتری)",
                    "description": (
                        f"بیشترین بدهی: {top_debtor['name']} ({_fmt_million(top_debtor['amount'])} — {_to_persian_digits(str(top_debtor['days_overdue']))} روز تأخیر)."
                    ),
                    "root_cause": "نبود یادآور خودکار در روز سررسید فاکتورهای اعتباری عمده.",
                    "impact_toman": int(kpis["overdue_receivables"]),
                    "days_left": 0,
                    "related_action_id": "act-finance-collect",
                }
            )

            status, note = _action_status("act-finance-collect")
            actions.append(
                {
                    "id": "act-finance-collect",
                    "priority": "P0" if cash_deficit > 0 else "P1",
                    "priority_label": PRIORITY_LABELS["P0"] if cash_deficit > 0 else PRIORITY_LABELS["P1"],
                    "department": "finance",
                    "department_label": DEPARTMENT_LABELS["finance"],
                    "title": f"پیگیری فوری وصول {_fmt_million(kpis['overdue_receivables'])} مطالبات سررسیدگذشته",
                    "why": (
                        f"وصول حداقل {_fmt_million(max(cash_deficit, top_debtor['amount']))} طی ۴۸ ساعت آینده از برگشت چک "
                        f"{_fmt_million(kpis['upcoming_checks_7d'])} جلوگیری می‌کند."
                    ),
                    "impact_toman": int(max(cash_deficit, kpis["overdue_receivables"])),
                    "assignee": "مسئول مالی (خانم کریمی)",
                    "action_type": "sms_draft",
                    "draft_title": "پیش‌نویس پیامک و واتساپ پیگیری وصول مطالبات",
                    "draft_content": (
                        f"سلام و احترام خدمت مدیریت محترم {top_debtor['name']}\n"
                        f"سپاس از همکاری ارزشمند شما با مجموعه لوازم دیجیتال آوا.\n"
                        f"با توجه به گذشت {_to_persian_digits(str(top_debtor['days_overdue']))} روز از سررسید فاکتور به مبلغ {_fmt_toman(top_debtor['amount'])}، "
                        f"خواهشمندیم جهت تسویه یا هماهنگی واریز تا پایان فردا با واحد مالی ما در ارتباط باشید.\n\n"
                        f"لیست کامل بدهکاران اولویت‌دار امروز:\n{debtor_lines}"
                    ),
                    "status": status,
                    "note": note,
                }
            )

        if cash_deficit > kpis["overdue_receivables"]:
            gap_after_collect = int(cash_deficit - kpis["overdue_receivables"])
            status, note = _action_status("act-finance-reschedule")
            actions.append(
                {
                    "id": "act-finance-reschedule",
                    "priority": "P0",
                    "priority_label": PRIORITY_LABELS["P0"],
                    "department": "finance",
                    "department_label": DEPARTMENT_LABELS["finance"],
                    "title": f"هماهنگی استمهال یا تأمین {_fmt_million(gap_after_collect)} کسری مازاد چک‌ها",
                    "why": (
                        f"حتی با وصول کامل مطالبات سررسیدگذشته، همچنان {_fmt_million(gap_after_collect)} کسری نقدینگی باقی می‌ماند "
                        f"(چک دریافتی ۷ روز آینده: {_fmt_million(upcoming_receivables_7d)})."
                    ),
                    "impact_toman": int(gap_after_collect),
                    "assignee": "مدیرعامل و مدیر مالی",
                    "action_type": "delegate",
                    "draft_title": "پیش‌نویس هماهنگی جابه‌جایی زمان چک با تأمین‌کننده",
                    "draft_content": (
                        f"با سلام خدمت مدیریت مالی {nearest_check_counterparty or 'تأمین‌کننده'}،\n"
                        f"ضمن تشکر از همکاری مستمر، به دلیل همزمانی سررسید چند تعهد بانکی در هفته جاری، "
                        f"درخواست داریم مبلغ {_fmt_toman(gap_after_collect)} از تسویه چک پیش‌رو با یک هفته تنفس جایگزین شود. "
                        f"باقیمانده مبلغ در سررسید مقرر کارسازی خواهد شد."
                    ),
                    "status": status,
                    "note": note,
                }
            )

        # --- 2. INVENTORY ALERTS & ACTIONS ---
        if low_stock_items:
            top_low = low_stock_items[0]
            days_left_int = int(math.floor(top_low["days_left"]))
            total_stockout_impact = int(sum(x["estimated_impact"] for x in low_stock_items))
            low_names = "، ".join(
                f"{x['name']} ({_to_persian_digits(str(x['stock_qty']))} عدد / {_to_persian_digits(str(x['days_left']))} روز)"
                for x in low_stock_items[:3]
            )
            alerts.append(
                {
                    "id": "alert-inventory-stockout",
                    "department": "inventory",
                    "department_label": DEPARTMENT_LABELS["inventory"],
                    "severity": "critical" if top_low["days_left"] <= 3.0 else "warning",
                    "title": (
                        f"اتمام موجودی «{top_low['name']}» تا {_to_persian_digits(str(top_low['days_left']))} روز دیگر"
                    ),
                    "description": (
                        f"{_to_persian_digits(str(len(low_stock_items)))} کالا در خطر اتمام: {low_names}."
                    ),
                    "root_cause": (
                        f"سرعت فروش {_to_persian_digits(str(top_low['daily_velocity']))} عدد/روز در برابر زمان تأمین {_to_persian_digits(str(top_low['lead_time_days']))} روزه تأمین‌کننده."
                    ),
                    "impact_toman": int(total_stockout_impact),
                    "days_left": int(max(0, days_left_int)),
                    "related_action_id": "act-inventory-po",
                }
            )

            po_lines = "\n".join(
                f"• {x['name']} (کد {x['product_id']}): سفارش پیشنهادی {_to_persian_digits(str(x['recommended_order_qty']))} عدد "
                f"— تأمین‌کننده: {x['supplier_name']} (موجودی فعلی: {_to_persian_digits(str(x['stock_qty']))})"
                for x in low_stock_items
            )
            status, note = _action_status("act-inventory-po")
            actions.append(
                {
                    "id": "act-inventory-po",
                    "priority": "P0" if top_low["days_left"] <= 3.0 else "P1",
                    "priority_label": PRIORITY_LABELS["P0"] if top_low["days_left"] <= 3.0 else PRIORITY_LABELS["P1"],
                    "department": "inventory",
                    "department_label": DEPARTMENT_LABELS["inventory"],
                    "title": f"صدور فوری درخواست خرید (PO) برای {_to_persian_digits(str(len(low_stock_items)))} کالای در خطر اتمام",
                    "why": (
                        f"تأخیر در ثبت سفارش «{top_low['name']}» باعث حداقل "
                        f"{_to_persian_digits(str(max(1, int(math.ceil(top_low['lead_time_days'] - top_low['days_left'])))))} روز توقف فروش و زیان عدم‌النفع می‌شود."
                    ),
                    "impact_toman": int(total_stockout_impact),
                    "assignee": "مسئول انبار و تدارکات (آقای رضایی)",
                    "action_type": "po_draft",
                    "draft_title": "پیش‌نویس درخواست خرید فوری (PO) برای تأمین‌کنندگان",
                    "draft_content": (
                        f"درخواست خرید فوری — {BUSINESS_NAME}\n"
                        f"تاریخ: {REPORT_DATE_JALALI}\n\n"
                        f"با سلام، لطفاً پیش‌فاکتور اقلام زیر را با اولویت ارسال سریع صادر فرمایید:\n"
                        f"{po_lines}\n\n"
                        f"توجه: موجودی پاوربانک زیر پوشش زمان تحویل است؛ ارسال بخشی از سفارش ظرف ۴۸ ساعت بسیار حیاتی است."
                    ),
                    "status": status,
                    "note": note,
                }
            )

        if dead_stock_items:
            total_frozen = int(sum(x["frozen_capital"] for x in dead_stock_items))
            dead_names = " و ".join(
                f"«{x['name']}» ({_to_persian_digits(str(x['days_unsold']))} روز بدون فروش)"
                for x in dead_stock_items
            )
            alerts.append(
                {
                    "id": "alert-inventory-deadstock",
                    "department": "inventory",
                    "department_label": DEPARTMENT_LABELS["inventory"],
                    "severity": "warning",
                    "title": f"خواب سرمایه {_fmt_million(total_frozen)} در {_to_persian_digits(str(len(dead_stock_items)))} کالای راکد",
                    "description": f"{dead_names} بالای ۴۵ روز بدون فروش مانده‌اند.",
                    "root_cause": "نبود کمپین حراج فصلی یا فروش ترکیبی (باندل) برای مدل‌های قدیمی‌تر.",
                    "impact_toman": int(total_frozen),
                    "days_left": None,
                    "related_action_id": "act-inventory-clearance",
                }
            )

            status, note = _action_status("act-inventory-clearance")
            actions.append(
                {
                    "id": "act-inventory-clearance",
                    "priority": "P2",
                    "priority_label": PRIORITY_LABELS["P2"],
                    "department": "inventory",
                    "department_label": DEPARTMENT_LABELS["inventory"],
                    "title": f"اجرای کمپین آزادسازی {_fmt_million(total_frozen)} سرمایه کالاهای راکد",
                    "why": "تبدیل سریع موجودی راکد به نقدینگی از طریق تخفیف ۱۵٪ یا باندل با کالاهای پرفروش، به جریان نقدی کمک می‌کند.",
                    "impact_toman": int(total_frozen),
                    "assignee": "مسئول فروش آنلاین (خانم شریفی)",
                    "action_type": "discount_campaign",
                    "draft_title": "پیش‌نویس کمپین فروش ویژه کالاهای راکد",
                    "draft_content": (
                        "پیشنهاد ویژه پایان هفته دیجیتال آوا!\n"
                        "با خرید هر دستگاه ساعت هوشمند یا پاوربانک، پایه خنک‌کننده لپ‌تاپ و کیف تبلت چرمی را با ۲۰٪ تخفیف نقدی دریافت کنید.\n"
                        f"هدف کمپین: آزادسازی سریع {_fmt_million(total_frozen)} سرمایه راکد انبار ظرف ۱۰ روز."
                    ),
                    "status": status,
                    "note": note,
                }
            )

        # --- 3. SALES & RETURNS ALERTS & ACTIONS ---
        if product_returns:
            top_ret = product_returns[0]
            is_severe = top_ret["return_rate_pct"] >= 25.0 or kpis["return_rate_pct"] >= 8.0
            alerts.append(
                {
                    "id": "alert-sales-returns",
                    "department": "sales",
                    "department_label": DEPARTMENT_LABELS["sales"],
                    "severity": "critical" if top_ret["return_rate_pct"] >= 15.0 else "warning",
                    "title": (
                        f"مرجوعی «{top_ret['name']}» به {_to_persian_digits(str(top_ret['return_rate_pct']))}٪ رسید"
                    ),
                    "description": (
                        f"{_to_persian_digits(str(top_ret['returned_qty']))} عدد ({_fmt_million(top_ret['returned_value'])}) در هفته اخیر مرجوع شد."
                    ),
                    "root_cause": (
                        f"علت پرتکرار ({_to_persian_digits(str(top_ret['top_reason_share_pct']))}٪ موارد): «{top_ret['top_reason']}»."
                    ),
                    "impact_toman": int(top_ret["returned_value"]),
                    "days_left": 1,
                    "related_action_id": "act-sales-returns",
                }
            )

            status, note = _action_status("act-sales-returns")
            actions.append(
                {
                    "id": "act-sales-returns",
                    "priority": "P0" if is_severe else "P1",
                    "priority_label": PRIORITY_LABELS["P0"] if is_severe else PRIORITY_LABELS["P1"],
                    "department": "sales",
                    "department_label": DEPARTMENT_LABELS["sales"],
                    "title": f"توقف پارت معیوب «{top_ret['name']}» و پیگیری گارانتی از {top_ret['supplier_name']}",
                    "why": (
                        f"ادامه ارسال پارت فعلی بدون تست کابل شارژ باعث تشدید مرجوعی ({_fmt_million(top_ret['returned_value'])} زیان هفته اخیر) "
                        f"و افت اعتبار برند فروشگاه می‌شود."
                    ),
                    "impact_toman": int(top_ret["returned_value"]),
                    "assignee": "مسئول کنترل کیفیت و انبار",
                    "action_type": "delegate",
                    "draft_title": "دستور کار کنترل کیفیت و نامه پیگیری به تأمین‌کننده",
                    "draft_content": (
                        f"ارجاع فوری به واحد انبار و کنترل کیفیت:\n"
                        f"۱. ارسال «{top_ret['name']}» تا زمان تست کابل شارژ داخل جعبه متوقف شود.\n"
                        f"۲. تمام جعبه‌های موجود در انبار قبل از ارسال بررسی و کابل‌های معیوب جدا شوند.\n"
                        f"۳. گزارش {_to_persian_digits(str(top_ret['returned_qty']))} عدد مرجوعی با علت «{top_ret['top_reason']}» "
                        f"جهت دریافت کابل جایگزین و جبران خسارت به «{top_ret['supplier_name']}» ارسال گردد."
                    ),
                    "status": status,
                    "note": note,
                }
            )

        # --- 4. CUSTOMERS (CRM) ALERTS & ACTIONS ---
        if churn_customers:
            total_at_risk = int(sum(c["est_monthly_value"] for c in churn_customers))
            cust_names = "، ".join(c["name"] for c in churn_customers[:3])
            alerts.append(
                {
                    "id": "alert-customers-churn",
                    "department": "customers",
                    "department_label": DEPARTMENT_LABELS["customers"],
                    "severity": "warning",
                    "title": f"خطر ریزش {_to_persian_digits(str(len(churn_customers)))} مشتری عمده VIP",
                    "description": f"{cust_names} بیش از ۴۰ روز بدون سفارش جدید هستند.",
                    "root_cause": "عبور از چرخه ۱۵ تا ۲۱ روزه خرید بدون پیگیری فعال فروش.",
                    "impact_toman": int(total_at_risk),
                    "days_left": 5,
                    "related_action_id": "act-customers-winback",
                }
            )

            vip_list = "\n".join(
                f"• {c['name']} ({_to_persian_digits(c['phone'])}) — {_to_persian_digits(str(c['days_inactive']))} روز بدون خرید"
                for c in churn_customers
            )
            status, note = _action_status("act-customers-winback")
            actions.append(
                {
                    "id": "act-customers-winback",
                    "priority": "P1",
                    "priority_label": PRIORITY_LABELS["P1"],
                    "department": "customers",
                    "department_label": DEPARTMENT_LABELS["customers"],
                    "title": f"تماس و ارسال پیشنهاد بازگشت برای {_to_persian_digits(str(len(churn_customers)))} مشتری عمده VIP",
                    "why": f"حفظ این مشتریان از از دست رفتن حدود {_fmt_million(total_at_risk)} فروش ماهانه جلوگیری می‌کند.",
                    "impact_toman": int(total_at_risk),
                    "assignee": "کارشناس فروش عمده (آقای محمدی)",
                    "action_type": "discount_campaign",
                    "draft_title": "پیش‌نویس پیام بازگشت مشتریان وفادار عمده (Win-back)",
                    "draft_content": (
                        "سلام و وقت بخیر خدمت همکار گرامی،\n"
                        "مدتی است افتخار ثبت سفارش جدید شما در پخش لوازم دیجیتال آوا را نداشته‌ایم.\n"
                        "به پاس همکاری گذشته، برای سفارش عمده این هفته شما ۳٪ تخفیف ویژه همکاری + ارسال رایگان در نظر گرفته‌ایم.\n"
                        "لیست قیمت جدید پاوربانک و گجت‌های پرفروش آماده ارسال است.\n\n"
                        f"لیست مشتریان هدف:\n{vip_list}"
                    ),
                    "status": status,
                    "note": note,
                }
            )

        # --- 5. LOGISTICS & SHIPMENTS ALERTS & ACTIONS ---
        diags = shipments_data["bottleneck_diagnoses"]
        ship_summary = shipments_data["summary"]
        problem_ship_count = int(ship_summary["delayed"] + ship_summary["issue"])
        if diags and (problem_ship_count > 0 or ship_summary["returned"] > 0):
            top_diag = diags[0]
            problem_value = int(
                sum(
                    item["value_toman"]
                    for item in shipments_data["items"]
                    if item["status"] in ("delayed", "issue", "returned")
                )
            )
            prov_names = "، ".join(f"{d['province']} ({d['city']})" for d in diags[:3])
            alerts.append(
                {
                    "id": "alert-logistics-bottlenecks",
                    "department": "logistics",
                    "department_label": DEPARTMENT_LABELS["logistics"],
                    "severity": "critical" if problem_ship_count >= 3 else "warning",
                    "title": (
                        f"{_to_persian_digits(str(problem_ship_count))} مرسوله معطل در {_to_persian_digits(str(len(diags)))} استان"
                    ),
                    "description": (
                        f"مسیرهای بحرانی: {prov_names} | نرخ به‌موقع: {_to_persian_digits(str(ship_summary['on_time_rate_pct']))}٪."
                    ),
                    "root_cause": f"{top_diag['province']}: {top_diag['probable_cause']}",
                    "impact_toman": int(problem_value),
                    "days_left": 1,
                    "related_action_id": "act-logistics-reroute",
                }
            )

            diag_lines = "\n".join(
                f"• {d['province']} ({d['city']}): {d['probable_cause']} ← اقدام: {d['recommendation']}"
                for d in diags[:4]
            )
            status, note = _action_status("act-logistics-reroute")
            actions.append(
                {
                    "id": "act-logistics-reroute",
                    "priority": "P1",
                    "priority_label": PRIORITY_LABELS["P1"],
                    "department": "logistics",
                    "department_label": DEPARTMENT_LABELS["logistics"],
                    "title": f"تغییر شرکت حمل و پیگیری فوری {_to_persian_digits(str(problem_ship_count))} مرسوله معطل در استان‌ها",
                    "why": (
                        f"توقف بیش از ۷۲ ساعت مرسولات به ارزش {_fmt_million(problem_value)} خطر لغو سفارش و نارضایتی مشتریان استانی را افزایش می‌دهد."
                    ),
                    "impact_toman": int(problem_value),
                    "assignee": "مسئول لجستیک و ارسال (آقای جلالی)",
                    "action_type": "delegate",
                    "draft_title": "دستور کار اصلاح مسیر ارسال و پیگیری شرکت‌های حمل",
                    "draft_content": (
                        f"دستور کار فوری واحد ارسال و لجستیک — {BUSINESS_NAME}\n"
                        f"تاریخ: {REPORT_DATE_JALALI}\n\n"
                        f"گلوگاه‌های شناسایی‌شده روی نقشه ارسال ایران:\n{diag_lines}\n\n"
                        f"لطفاً وضعیت مرسولات معطل را تا پایان امروز تعیین تکلیف کرده و در سامانه به‌روزرسانی کنید."
                    ),
                    "status": status,
                    "note": note,
                }
            )

        alerts.sort(key=lambda a: (SEVERITY_ORDER.get(a["severity"], 9), -int(a["impact_toman"])))
        actions.sort(key=lambda a: (PRIORITY_ORDER.get(a["priority"], 9), -int(a["impact_toman"])))
        return alerts, actions

    def _build_morning_brief(self, role: str, computed: dict[str, Any]) -> dict[str, Any]:
        health = computed["health"]
        kpis = computed["kpis"]
        meta = computed["meta"]
        ship_sum = computed["shipments"]["summary"]

        change_sign = "رشد" if kpis["sales_change_pct"] >= 0 else "افت"
        change_abs = _to_persian_digits(f"{abs(kpis['sales_change_pct']):.1f}")

        top_win = (
            f"فروش دیروز {_fmt_million(kpis['yesterday_sales'])} ({change_sign} {change_abs}٪) · پرفروش‌ترین: {meta['top_seller_name']}"
            if kpis["sales_change_pct"] >= 0
            else f"فروش هفته {_fmt_million(kpis['week_sales'])} · پرفروش‌ترین: {meta['top_seller_name']}"
        )

        if meta["cash_deficit"] > 0:
            days_txt = _to_persian_digits(str(meta["nearest_check_days"] if meta["nearest_check_days"] is not None else 3))
            top_risk = f"کسری {_fmt_million(meta['cash_deficit'])} تا {days_txt} روز دیگر (چک {_fmt_million(kpis['upcoming_checks_7d'])})"
        elif meta["low_stock_items"]:
            top_low = meta["low_stock_items"][0]
            top_risk = f"اتمام «{top_low['name']}» تا {_to_persian_digits(str(top_low['days_left']))} روز دیگر"
        elif ship_sum["delayed"] + ship_sum["issue"] > 0:
            top_risk = f"{_to_persian_digits(str(ship_sum['delayed'] + ship_sum['issue']))} مرسوله استانی دارای تأخیر/مشکل"
        else:
            top_risk = "ریسک بحرانی فعال ثبت نشده است."

        if role == "finance":
            headline = f"نقدینگی {_to_persian_digits(str(health['cashflow']))}/۱۰۰ — اولویت: پوشش کسری {_fmt_million(meta['cash_deficit'])}"
            summary_lines = [
                f"بانک {_fmt_million(kpis['bank_balance'])} در برابر {_fmt_million(kpis['upcoming_checks_7d'])} چک ۷ روزه",
                f"{_fmt_million(kpis['overdue_receivables'])} مطالبه معوق نزد {_to_persian_digits(str(len(meta['overdue_debtors'])))} مشتری عمده",
                f"سود خالص تخمینی هفته: {_fmt_million(kpis['estimated_net_profit_week'])}",
            ]
        elif role == "inventory":
            top_low_name = meta["low_stock_items"][0]["name"] if meta["low_stock_items"] else "کالای پرفروش"
            frozen_total = int(sum(x["frozen_capital"] for x in meta["dead_stock_items"]))
            headline = f"انبار {_to_persian_digits(str(health['inventory']))}/۱۰۰ — {_to_persian_digits(str(kpis['low_stock_count']))} کالا در خطر اتمام"
            summary_lines = [
                f"فوری‌ترین سفارش خرید (PO): «{top_low_name}»",
                f"{_to_persian_digits(str(len(meta['dead_stock_items'])))} کالای راکد ({_fmt_million(frozen_total)} سرمایه قفل‌شده)",
                "لزوم تست کابل هدفون‌های X-Pro پیش از ارسال",
            ]
        elif role == "logistics":
            headline = f"ارسال ایران {_to_persian_digits(str(health['logistics']))}/۱۰۰ — نرخ به‌موقع {_to_persian_digits(str(ship_sum['on_time_rate_pct']))}٪"
            summary_lines = [
                f"{_to_persian_digits(str(ship_sum['delayed'] + ship_sum['issue']))} مرسوله تأخیری/مشکل‌دار و {_to_persian_digits(str(ship_sum['returned']))} مرجوعی از {_to_persian_digits(str(ship_sum['total']))} بار",
                "گلوگاه اصلی: اهواز (تیپاکس) و تبریز (کدپستی پست)",
                f"میانگین زمان ارسال کشوری: {_to_persian_digits(str(ship_sum['avg_delivery_days']))} روز",
            ]
        else:
            status_word = "نیازمند اقدام فوری" if health["overall"] < 65 else ("قابل‌قبول با هشدار" if health["overall"] < 80 else "پایدار")
            headline = f"وضعیت امروز: {status_word} ({_to_persian_digits(str(health['overall']))}/۱۰۰) — ۳ محور فوری نیاز به تصمیم دارد"
            summary_lines = [
                f"فروش هفته {_fmt_million(kpis['week_sales'])} · سود خالص تخمینی {_fmt_million(kpis['estimated_net_profit_week'])}",
                f"کسری نقدینگی {_fmt_million(meta['cash_deficit'])} تا ۳ روز آینده · مطالبات معوق {_fmt_million(kpis['overdue_receivables'])}",
                f"{_to_persian_digits(str(kpis['low_stock_count']))} کالای کم‌موجودی · {_to_persian_digits(str(ship_sum['delayed'] + ship_sum['issue']))} مرسوله معطل استانی",
            ]

        return {
            "headline": headline,
            "summary_lines": summary_lines,
            "top_win": top_win,
            "top_risk": top_risk,
        }

    # ------------------------------------------------------------------
    # Public Read & Action API Methods
    # ------------------------------------------------------------------

    def get_dashboard(self, role: str = "ceo") -> dict[str, Any]:
        role_norm = (role or "ceo").strip().lower()
        if role_norm not in VALID_ROLES:
            raise ValueError(f"Invalid role '{role}'. Expected one of {sorted(VALID_ROLES)}.")

        computed = self._compute_analytics()
        alerts = computed["alerts"]
        actions = computed["actions"]

        if role_norm in ("finance", "inventory", "logistics"):
            alerts = [a for a in alerts if a["department"] == role_norm]
            actions = [a for a in actions if a["department"] == role_norm]

        morning_brief = self._build_morning_brief(role_norm, computed)
        unread_count = int(sum(1 for m in self.messages if not m["read"]))

        return {
            "business_name": BUSINESS_NAME,
            "report_date_jalali": REPORT_DATE_JALALI,
            "role": role_norm,
            "health": computed["health"],
            "kpis": computed["kpis"],
            "morning_brief": morning_brief,
            "charts": computed["charts"],
            "alerts": alerts,
            "actions": actions,
            "messages": [dict(m) for m in self.messages],
            "unread_messages_count": unread_count,
            "shipments": computed["shipments"],
            "records": computed["records"],
            "cashflow_runway": computed["cashflow_runway"],
            "channel_radar": computed["channel_radar"],
            "voc_radar": computed["voc_radar"],
            "team_sla": computed["team_sla"],
            "settings": {
                "hesabfa_mode": "sample_sync",
                "telegram_enabled": False,
                "telegram_status_label": "فاز ۲ — فعلاً غیرفعال (ذخیره‌شده برای مرحله بعد)",
            },
            "event_log": list(self.event_log),
        }

    def execute_action(self, action_id: str, note: str = "") -> dict[str, Any]:
        computed = self._compute_analytics()
        action_lookup = {a["id"]: a for a in computed["actions"]}
        if action_id not in action_lookup:
            raise KeyError(f"Action '{action_id}' not found.")

        action_obj = action_lookup[action_id]
        clean_note = (note or "").strip()
        self.completed_actions[action_id] = clean_note

        note_suffix = f" (یادداشت: {clean_note})" if clean_note else ""
        self._log_event(f"اقدام «{action_obj['title']}» توسط مدیر تأیید و اجرا شد{note_suffix}.")
        return self.get_dashboard(role="ceo")

    # ------------------------------------------------------------------
    # Live Interactive Data Entry & Operational Mutations (V2)
    # ------------------------------------------------------------------

    def add_invoice(
        self,
        customer_id: str,
        product_id: str,
        qty: int,
        unit_price: int,
        status: str = "paid",
        return_reason: str = "",
        channel: str = "سایت شخصی",
    ) -> dict[str, Any]:
        cid = (customer_id or "").strip()
        pid = (product_id or "").strip()
        st = (status or "paid").strip().lower()
        reason = (return_reason or "").strip()
        ch = (channel or "سایت شخصی").strip()
        if not ch:
            ch = "سایت شخصی"

        if not cid or not pid:
            raise ValueError("انتخاب مشتری و کالا الزامی است.")
        if int(qty) <= 0:
            raise ValueError("تعداد کالا باید بیشتر از صفر باشد.")
        if int(unit_price) < 0:
            raise ValueError("قیمت واحد نمی‌تواند منفی باشد.")
        if st not in VALID_INVOICE_STATUSES:
            raise ValueError(f"وضعیت فاکتور نامعتبر است ({st}). مقادیر مجاز: paid, unpaid, returned.")

        qty_int = int(qty)
        price_int = int(unit_price)
        line_total = qty_int * price_int

        # Resolve cost_price and product/customer names
        prev_computed = self._compute_analytics()
        cost_lookup = prev_computed["meta"]["cost_lookup"]
        cost_int = int(cost_lookup.get(pid, DEAD_STOCK_UNIT_COST_FALLBACK.get(pid, int(price_int * 0.75))))

        prod_name = pid
        imask = self.inventory_df["product_id"] == pid
        if imask.any():
            prod_name = str(self.inventory_df.loc[imask, "name"].iloc[0])

        cust_name = cid
        cmask = self.customers_df["customer_id"] == cid
        if cmask.any():
            cust_name = str(self.customers_df.loc[cmask, "name"].iloc[0])

        anchor_date = max(REFERENCE_DATE - timedelta(days=1), self.sales_df["date"].max())
        inv_id = f"INV-LIVE-{self._entry_seq:03d}"
        self._entry_seq += 1

        # If unpaid, set due_date in past only if explicitly needed? No, set due_date = anchor_date + 7d for new credit sale
        due_d = anchor_date + timedelta(days=7) if st == "unpaid" else anchor_date
        new_row = pd.DataFrame(
            [
                {
                    "invoice_id": inv_id,
                    "date": anchor_date,
                    "customer_id": cid,
                    "product_id": pid,
                    "qty": qty_int,
                    "unit_price": price_int,
                    "cost_price": cost_int,
                    "status": st,
                    "due_date": due_d,
                    "return_reason": reason if st == "returned" else "",
                    "channel": ch,
                }
            ]
        )
        self.sales_df = pd.concat([self.sales_df, new_row], ignore_index=True)

        # Deduct stock if paid/unpaid
        new_stock: int | None = None
        if st in ("paid", "unpaid"):
            if imask.any():
                cur_stock = int(self.inventory_df.loc[imask, "stock_qty"].iloc[0])
                new_stock = max(0, cur_stock - qty_int)
                self.inventory_df.loc[imask, "stock_qty"] = new_stock
                self.inventory_df.loc[imask, "last_sold_date"] = anchor_date
            if cmask.any():
                self.customers_df.loc[cmask, "last_order_date"] = anchor_date

        new_messages: list[dict[str, Any]] = []
        post = self._compute_analytics()

        if st == "returned":
            reason_txt = reason or "علت مشخص نشده"
            new_messages.append(
                self._push_message(
                    department="sales",
                    severity="critical",
                    title=f"ثبت مرجوعی جدید برای «{prod_name}» ({_to_persian_digits(str(qty_int))} عدد)",
                    body=(
                        f"فاکتور مرجوعی {inv_id} به ارزش {_fmt_toman(line_total)} از «{cust_name}» ثبت شد. "
                        f"علت ثبت‌شده: «{reason_txt}». نرخ مرجوعی کل فروشگاه اکنون به "
                        f"{_to_persian_digits(str(post['kpis']['return_rate_pct']))}٪ رسید."
                    ),
                    suggested_fix="بررسی کیفی پارت کالا در انبار و پیگیری از تأمین‌کننده پیش از ارسال سفارش‌های جدید.",
                    related_action_id="act-sales-returns",
                )
            )
            log_msg = f"فاکتور مرجوعی جدید {inv_id} برای «{prod_name}» ({_to_persian_digits(str(qty_int))} عدد) ثبت شد."
        else:
            # Check if stock became low
            low_match = [x for x in post["meta"]["low_stock_items"] if x["product_id"] == pid]
            if low_match:
                lm = low_match[0]
                new_messages.append(
                    self._push_message(
                        department="inventory",
                        severity="critical" if lm["days_left"] <= 3.0 else "warning",
                        title=f"هشدار افت موجودی «{prod_name}» پس از ثبت فروش جدید",
                        body=(
                            f"با ثبت فروش {_to_persian_digits(str(qty_int))} عدد، موجودی «{prod_name}» به "
                            f"{_to_persian_digits(str(lm['stock_qty']))} عدد رسید (پوشش تقریبی {_to_persian_digits(str(lm['days_left']))} روز "
                            f"در برابر زمان تأمین {_to_persian_digits(str(lm['lead_time_days']))} روز)."
                        ),
                        suggested_fix=f"صدور فوری درخواست خرید {_to_persian_digits(str(lm['recommended_order_qty']))} عدد از {lm['supplier_name']}.",
                        related_action_id="act-inventory-po",
                    )
                )
            if st == "unpaid" and line_total >= 10_000_000:
                new_messages.append(
                    self._push_message(
                        department="finance",
                        severity="warning",
                        title=f"ثبت فروش اعتباری جدید {_fmt_million(line_total)} برای «{cust_name}»",
                        body=(
                            f"فاکتور اعتباری {inv_id} بدون تسویه نقدی ثبت شد. با توجه به کسری نقدینگی پیش‌رو، "
                            f"ثبت یادآور وصول در سررسید ۷ روزه توصیه می‌شود."
                        ),
                        suggested_fix="پیگیری تسویه نقدی یا دریافت چک صیادی معتبر برای فاکتورهای عمده.",
                        related_action_id="act-finance-collect",
                    )
                )
            status_fa = "نقدی" if st == "paid" else "اعتباری"
            log_msg = f"فاکتور فروش {status_fa} {inv_id} برای «{prod_name}» ({_fmt_toman(line_total)}) ثبت شد."

        self._log_event(log_msg)
        return {
            "message": log_msg,
            "new_messages": new_messages,
            "dashboard": self.get_dashboard(role="ceo"),
        }

    def add_check_or_cash(
        self,
        entry_type: str,
        amount: int,
        due_in_days: int = 3,
        counterparty: str = "",
    ) -> dict[str, Any]:
        etype = (entry_type or "").strip().lower()
        if etype not in VALID_CHECK_ENTRY_TYPES:
            raise ValueError(
                f"نوع تراکنش مالی نامعتبر است ({entry_type}). مقادیر مجاز: payable_check, receivable_check, bank_adjustment."
            )

        amt = int(amount)
        if etype != "bank_adjustment" and amt <= 0:
            raise ValueError("مبلغ چک باید بیشتر از صفر باشد.")
        if etype == "bank_adjustment" and amt == 0:
            raise ValueError("مبلغ تعدیل مانده بانک نمی‌تواند صفر باشد.")

        cp = (counterparty or "").strip() or ("تعدیل حساب بانکی" if etype == "bank_adjustment" else "طرف حساب جدید")
        new_messages: list[dict[str, Any]] = []

        if etype == "bank_adjustment":
            bmask = (self.checks_df["type"] == "bank_balance") & (self.checks_df["status"] == "active")
            if bmask.any():
                idx = self.checks_df[bmask].index[0]
                old_bal = int(self.checks_df.loc[idx, "amount"])
                new_bal = max(0, old_bal + amt)
                self.checks_df.loc[idx, "amount"] = new_bal
            else:
                new_bal = max(0, amt)
                self.checks_df = pd.concat(
                    [
                        self.checks_df,
                        pd.DataFrame(
                            [
                                {
                                    "id": f"CF-BANK-{self._entry_seq:03d}",
                                    "type": "bank_balance",
                                    "amount": new_bal,
                                    "due_date": REFERENCE_DATE,
                                    "counterparty": cp,
                                    "status": "active",
                                }
                            ]
                        ),
                    ],
                    ignore_index=True,
                )
            self._entry_seq += 1
            verb = "افزایش" if amt > 0 else "برداشت"
            log_msg = f"{verb} مانده بانک به مبلغ {_fmt_toman(abs(amt))} ({cp}) ثبت شد."
        else:
            chk_id = f"CF-LIVE-{self._entry_seq:03d}"
            self._entry_seq += 1
            due_d = REFERENCE_DATE + timedelta(days=int(due_in_days))
            new_row = pd.DataFrame(
                [
                    {
                        "id": chk_id,
                        "type": etype,
                        "amount": amt,
                        "due_date": due_d,
                        "counterparty": cp,
                        "status": "pending",
                    }
                ]
            )
            self.checks_df = pd.concat([self.checks_df, new_row], ignore_index=True)
            type_fa = "چک پرداختی" if etype == "payable_check" else "چک دریافتی"
            log_msg = f"{type_fa} جدید {chk_id} به مبلغ {_fmt_toman(amt)} ({cp} — سررسید {_to_persian_digits(str(due_in_days))} روز دیگر) ثبت شد."

        post = self._compute_analytics()
        deficit = post["meta"]["cash_deficit"]
        if (etype == "payable_check" or (etype == "bank_adjustment" and amt < 0)) and deficit > 0:
            new_messages.append(
                self._push_message(
                    department="finance",
                    severity="critical",
                    title=f"تشدید کسری نقدینگی به {_fmt_million(deficit)} پس از ثبت تعهد جدید",
                    body=(
                        f"{log_msg} مانده بانک فعلی {_fmt_million(post['kpis']['bank_balance'])} در برابر "
                        f"{_fmt_million(post['kpis']['upcoming_checks_7d'])} چک پرداختی ۷ روز آینده است."
                    ),
                    suggested_fix="پیگیری فوری وصول مطالبات معوق یا هماهنگی استمهال چک با تأمین‌کننده.",
                    related_action_id="act-finance-collect" if post["meta"]["overdue_debtors"] else "act-finance-reschedule",
                )
            )
        elif etype == "bank_adjustment" and amt > 0:
            new_messages.append(
                self._push_message(
                    department="finance",
                    severity="info",
                    title=f"افزایش نقدینگی بانک به {_fmt_million(post['kpis']['bank_balance'])}",
                    body=(
                        f"{log_msg} کسری پیش‌بینی‌شده ۷ روز آینده اکنون {_fmt_million(deficit)} است."
                    ),
                    suggested_fix="پایش ادامه تسویه چک‌ها در بخش مالی و چک‌ها.",
                    related_action_id=None,
                )
            )

        self._log_event(log_msg)
        return {
            "message": log_msg,
            "new_messages": new_messages,
            "dashboard": self.get_dashboard(role="ceo"),
        }

    def upsert_inventory(
        self,
        product_id: str | None = None,
        name: str | None = None,
        category: str = "لوازم جانبی",
        stock_delta: int | None = None,
        stock_qty: int | None = None,
        lead_time_days: int = 4,
        supplier_name: str = "تأمین‌کننده جدید",
    ) -> dict[str, Any]:
        pid = (product_id or "").strip() if product_id else ""
        pname = (name or "").strip() if name else ""
        new_messages: list[dict[str, Any]] = []

        if pid and (self.inventory_df["product_id"] == pid).any():
            imask = self.inventory_df["product_id"] == pid
            prev_qty = int(self.inventory_df.loc[imask, "stock_qty"].iloc[0])
            existing_name = str(self.inventory_df.loc[imask, "name"].iloc[0])
            if stock_delta is not None:
                new_qty = max(0, prev_qty + int(stock_delta))
            elif stock_qty is not None:
                if int(stock_qty) < 0:
                    raise ValueError("موجودی انبار نمی‌تواند منفی باشد.")
                new_qty = int(stock_qty)
            else:
                raise ValueError("برای به‌روزرسانی موجودی باید stock_delta یا stock_qty ارسال شود.")

            self.inventory_df.loc[imask, "stock_qty"] = new_qty
            target_pid = pid
            target_name = existing_name
            log_msg = (
                f"موجودی «{target_name}» از {_to_persian_digits(str(prev_qty))} به "
                f"{_to_persian_digits(str(new_qty))} عدد تغییر یافت."
            )
            was_increase = new_qty > prev_qty
        else:
            if not pname:
                raise ValueError("برای افزودن کالای جدید، وارد کردن نام کالا الزامی است.")
            if int(lead_time_days) < 1:
                raise ValueError("زمان تأمین باید حداقل ۱ روز باشد.")
            init_qty = int(stock_qty) if stock_qty is not None else (max(0, int(stock_delta)) if stock_delta is not None else 0)
            if init_qty < 0:
                raise ValueError("موجودی اولیه نمی‌تواند منفی باشد.")

            target_pid = pid or f"P-{110 + self._entry_seq}"
            while (self.inventory_df["product_id"] == target_pid).any():
                self._entry_seq += 1
                target_pid = f"P-{110 + self._entry_seq}"
            self._entry_seq += 1
            target_name = pname

            new_row = pd.DataFrame(
                [
                    {
                        "product_id": target_pid,
                        "name": target_name,
                        "category": (category or "لوازم جانبی").strip(),
                        "stock_qty": init_qty,
                        "lead_time_days": int(lead_time_days),
                        "supplier_name": (supplier_name or "تأمین‌کننده جدید").strip(),
                        "last_sold_date": REFERENCE_DATE - timedelta(days=1),
                    }
                ]
            )
            self.inventory_df = pd.concat([self.inventory_df, new_row], ignore_index=True)
            new_qty = init_qty
            was_increase = True
            log_msg = f"کالای جدید «{target_name}» (کد {target_pid}) با موجودی {_to_persian_digits(str(init_qty))} عدد به انبار اضافه شد."

        post = self._compute_analytics()
        low_match = [x for x in post["meta"]["low_stock_items"] if x["product_id"] == target_pid]
        if low_match or new_qty <= 10:
            lm = low_match[0] if low_match else None
            days_str = f"{_to_persian_digits(str(lm['days_left']))} روز" if lm else "کمتر از حد ایمن"
            new_messages.append(
                self._push_message(
                    department="inventory",
                    severity="critical" if new_qty <= 8 else "warning",
                    title=f"هشدار کمبود موجودی «{target_name}» ({_to_persian_digits(str(new_qty))} عدد)",
                    body=(
                        f"{log_msg} پوشش فعلی موجودی ({days_str}) زیر آستانه ایمن انبار قرار گرفته است."
                    ),
                    suggested_fix="صدور درخواست خرید (PO) برای شارژ سریع موجودی پیش از توقف فروش.",
                    related_action_id="act-inventory-po",
                )
            )
        elif was_increase:
            new_messages.append(
                self._push_message(
                    department="inventory",
                    severity="info",
                    title=f"شارژ موجودی «{target_name}» به {_to_persian_digits(str(new_qty))} عدد",
                    body=f"{log_msg} وضعیت موجودی این کالا در محدوده ایمن قرار گرفت.",
                    suggested_fix="پایش سرعت فروش هفتگی کالا در بخش انبار و فروش.",
                    related_action_id=None,
                )
            )

        self._log_event(log_msg)
        return {
            "message": log_msg,
            "new_messages": new_messages,
            "dashboard": self.get_dashboard(role="ceo"),
        }

    def add_shipment(
        self,
        province: str,
        city: str = "",
        carrier: str = "تیپاکس",
        customer_name: str = "",
        product_name: str = "",
        value_toman: int = 0,
        status: str = "in_transit",
        eta_days: int = 2,
        elapsed_days: int = 1,
        issue_note: str = "",
        weight_kg: float = 1.5,
        package_count: int = 1,
        packaging: str = "استاندارد",
        priority: str = "عادی",
        shipping_cost: int = 180_000,
        postal_code: str = "",
        receiver_phone: str = "",
    ) -> dict[str, Any]:
        prov = (province or "").strip().replace("ي", "ی").replace("ك", "ک")
        if prov.startswith("استان "):
            prov = prov[len("استان "):].strip()
        carr = (carrier or "").strip()
        cust = (customer_name or "").strip()
        prod = (product_name or "").strip()
        st = (status or "in_transit").strip().lower()
        note = (issue_note or "").strip()
        pack = (packaging or "استاندارد").strip()
        prio = (priority or "عادی").strip()
        pcode = (postal_code or "").strip()
        rphone = (receiver_phone or "").strip()

        if not prov or not carr or not cust or not prod:
            raise ValueError("استان، شرکت حمل، نام مشتری و نام کالا الزامی هستند.")
        if st not in VALID_SHIPMENT_STATUSES:
            raise ValueError(f"وضعیت مرسوله نامعتبر است ({status}).")
        if int(value_toman) < 0 or int(eta_days) < 1 or int(elapsed_days) < 0:
            raise ValueError("مقادیر ارزش مرسوله یا روزهای ارسال نامعتبر هستند.")
        if float(weight_kg) <= 0 or int(package_count) < 1 or int(shipping_cost) < 0:
            raise ValueError("وزن باید مثبت، تعداد بسته حداقل ۱ و هزینه ارسال غیرمنفی باشد.")
        if pack not in VALID_PACKAGING:
            pack = "استاندارد"
        if prio not in VALID_PRIORITIES:
            prio = "عادی"

        resolved_city = (city or "").strip() or PROVINCE_DEFAULT_CITIES.get(prov, prov)
        shp_id = f"SHP-{2024 + self._entry_seq}"
        trk = f"IR-905{self._entry_seq:03d}"
        self._entry_seq += 1

        cargo_risks = _evaluate_cargo_risks(
            carrier=carr,
            packaging=pack,
            weight_kg=float(weight_kg),
            postal_code=pcode,
            eta_days=int(eta_days),
            elapsed_days=int(elapsed_days),
            status=st,
            province=prov,
        )
        effective_note = note or ("؛ ".join(cargo_risks) if cargo_risks else "")

        new_row = pd.DataFrame(
            [
                {
                    "shipment_id": shp_id,
                    "tracking_code": trk,
                    "date": REFERENCE_DATE,
                    "origin_city": "تهران",
                    "province": prov,
                    "city": resolved_city,
                    "carrier": carr,
                    "customer_name": cust,
                    "product_name": prod,
                    "value_toman": int(value_toman),
                    "status": st,
                    "eta_days": int(eta_days),
                    "elapsed_days": int(elapsed_days),
                    "issue_note": effective_note,
                    "weight_kg": round(float(weight_kg), 2),
                    "package_count": int(package_count),
                    "packaging": pack,
                    "priority": prio,
                    "shipping_cost": int(shipping_cost),
                    "postal_code": pcode,
                    "receiver_phone": rphone,
                }
            ]
        )
        self.shipments_df = pd.concat([self.shipments_df, new_row], ignore_index=True)

        post = self._compute_analytics()
        prov_stat = next((p for p in post["shipments"]["provinces"] if p["province"] == prov), None)
        new_messages: list[dict[str, Any]] = []

        if st in ("delayed", "issue", "returned") or cargo_risks or (prov_stat and prov_stat["risk_level"] in ("critical", "warning")):
            causes_combined = []
            if note:
                causes_combined.append(note)
            for cr in cargo_risks:
                if cr not in causes_combined:
                    causes_combined.append(cr)
            if not causes_combined and prov_stat:
                causes_combined.append(prov_stat["probable_causes"][0])
            cause_txt = "؛ ".join(causes_combined) or f"ریسک مسیر {prov}"
            rec_txt = prov_stat["recommended_action"] if prov_stat else f"پیگیری کد رهگیری {trk} از {carr}."
            sev = "critical" if (st in ("delayed", "issue", "returned") or len(cargo_risks) >= 2) else "warning"
            new_messages.append(
                self._push_message(
                    department="logistics",
                    severity=sev,
                    title=f"ریسک ارسال {prov} ({resolved_city}) · {shp_id}",
                    body=f"{prod} ({carr}، {pack}) — {cause_txt}.",
                    suggested_fix=rec_txt,
                    related_action_id="act-logistics-reroute",
                )
            )

        log_msg = f"مرسوله {shp_id} به {prov} ({resolved_city}) با {carr} ({SHIPMENT_STATUS_LABELS[st]}) ثبت شد."
        self._log_event(log_msg)
        return {
            "message": log_msg,
            "new_messages": new_messages,
            "dashboard": self.get_dashboard(role="ceo"),
        }

    def update_shipment(
        self,
        shipment_id: str,
        status: str | None = None,
        carrier: str | None = None,
        issue_note: str | None = None,
        province: str | None = None,
        city: str | None = None,
        customer_name: str | None = None,
        product_name: str | None = None,
        value_toman: int | None = None,
        shipping_cost: int | None = None,
        weight_kg: float | None = None,
        package_count: int | None = None,
        packaging: str | None = None,
        priority: str | None = None,
        postal_code: str | None = None,
        receiver_phone: str | None = None,
        eta_days: int | None = None,
        elapsed_days: int | None = None,
    ) -> dict[str, Any]:
        sid = (shipment_id or "").strip()
        mask = self.shipments_df["shipment_id"] == sid
        if not mask.any():
            raise KeyError(f"Shipment '{shipment_id}' not found.")

        idx = self.shipments_df[mask].index[0]
        prev_status = str(self.shipments_df.loc[idx, "status"])

        if status is not None:
            st = status.strip().lower()
            if st not in VALID_SHIPMENT_STATUSES:
                raise ValueError(f"وضعیت مرسوله نامعتبر است ({status}).")
            self.shipments_df.loc[idx, "status"] = st
        else:
            st = prev_status

        if province is not None and province.strip():
            pnorm = province.strip().replace("ي", "ی").replace("ك", "ک")
            if pnorm.startswith("استان "):
                pnorm = pnorm[len("استان "):].strip()
            self.shipments_df.loc[idx, "province"] = pnorm
        if city is not None and city.strip():
            self.shipments_df.loc[idx, "city"] = city.strip()
        if carrier is not None and carrier.strip():
            self.shipments_df.loc[idx, "carrier"] = carrier.strip()
        if customer_name is not None and customer_name.strip():
            self.shipments_df.loc[idx, "customer_name"] = customer_name.strip()
        if product_name is not None and product_name.strip():
            self.shipments_df.loc[idx, "product_name"] = product_name.strip()
        if value_toman is not None:
            if int(value_toman) < 0:
                raise ValueError("ارزش مرسوله نمی‌تواند منفی باشد.")
            self.shipments_df.loc[idx, "value_toman"] = int(value_toman)
        if shipping_cost is not None:
            if int(shipping_cost) < 0:
                raise ValueError("هزینه ارسال نمی‌تواند منفی باشد.")
            self.shipments_df.loc[idx, "shipping_cost"] = int(shipping_cost)
        if weight_kg is not None:
            if float(weight_kg) <= 0:
                raise ValueError("وزن بار باید بیشتر از صفر باشد.")
            self.shipments_df.loc[idx, "weight_kg"] = round(float(weight_kg), 2)
        if package_count is not None:
            if int(package_count) < 1:
                raise ValueError("تعداد بسته باید حداقل ۱ باشد.")
            self.shipments_df.loc[idx, "package_count"] = int(package_count)
        if packaging is not None and packaging.strip():
            if packaging.strip() in VALID_PACKAGING:
                self.shipments_df.loc[idx, "packaging"] = packaging.strip()
        if priority is not None and priority.strip():
            if priority.strip() in VALID_PRIORITIES:
                self.shipments_df.loc[idx, "priority"] = priority.strip()
        if postal_code is not None:
            self.shipments_df.loc[idx, "postal_code"] = postal_code.strip()
        if receiver_phone is not None:
            self.shipments_df.loc[idx, "receiver_phone"] = receiver_phone.strip()
        if eta_days is not None:
            if int(eta_days) < 1:
                raise ValueError("مهلت تحویل باید حداقل ۱ روز باشد.")
            self.shipments_df.loc[idx, "eta_days"] = int(eta_days)
        if elapsed_days is not None:
            if int(elapsed_days) < 0:
                raise ValueError("روزهای سپری‌شده نمی‌تواند منفی باشد.")
            self.shipments_df.loc[idx, "elapsed_days"] = int(elapsed_days)
        if issue_note is not None:
            self.shipments_df.loc[idx, "issue_note"] = issue_note.strip()

        prov = str(self.shipments_df.loc[idx, "province"])
        cur_city = str(self.shipments_df.loc[idx, "city"])
        cur_carrier = str(self.shipments_df.loc[idx, "carrier"])
        cur_note = str(self.shipments_df.loc[idx, "issue_note"])
        cargo_risks = _evaluate_cargo_risks(
            carrier=cur_carrier,
            packaging=str(self.shipments_df.loc[idx, "packaging"]),
            weight_kg=float(self.shipments_df.loc[idx, "weight_kg"]),
            postal_code=str(self.shipments_df.loc[idx, "postal_code"]),
            eta_days=int(self.shipments_df.loc[idx, "eta_days"]),
            elapsed_days=int(self.shipments_df.loc[idx, "elapsed_days"]),
            status=st,
            province=prov,
        )
        if cargo_risks and not cur_note:
            cur_note = "؛ ".join(cargo_risks)
            self.shipments_df.loc[idx, "issue_note"] = cur_note

        new_messages: list[dict[str, Any]] = []
        if st in ("delayed", "issue", "returned") or cargo_risks:
            detail_txt = cur_note or ("؛ ".join(cargo_risks) if cargo_risks else "نیاز به پیگیری فوری")
            new_messages.append(
                self._push_message(
                    department="logistics",
                    severity="critical" if st in ("issue", "returned") else "warning",
                    title=f"هشدار مرسوله {sid} ({prov} — {cur_city})",
                    body=f"وضعیت «{SHIPMENT_STATUS_LABELS[st]}» ({cur_carrier}) — {detail_txt}.",
                    suggested_fix=f"پیگیری با {cur_carrier} یا اصلاح بسته‌بندی/کدپستی مسیر {prov}.",
                    related_action_id="act-logistics-reroute",
                )
            )
        elif st == "delivered" and prev_status in ("delayed", "issue", "returned"):
            new_messages.append(
                self._push_message(
                    department="logistics",
                    severity="info",
                    title=f"تحویل موفق مرسوله {sid} ({cur_city})",
                    body=f"مرسوله {sid} در {prov} تحویل شد و از لیست بحرانی خارج گردید.",
                    suggested_fix="ادامه پایش سایر مرسولات روی نقشه.",
                    related_action_id=None,
                )
            )

        log_msg = f"مرسوله {sid} ({cur_city}) ویرایش شد: {SHIPMENT_STATUS_LABELS[st]} · {cur_carrier}."
        self._log_event(log_msg)
        return {
            "message": log_msg,
            "new_messages": new_messages,
            "dashboard": self.get_dashboard(role="ceo"),
        }

    def settle_check(self, check_id: str) -> dict[str, Any]:
        cid = (check_id or "").strip()
        mask = (self.checks_df["id"] == cid) & (self.checks_df["type"].isin(["payable_check", "receivable_check"]))
        if not mask.any():
            raise KeyError(f"Check '{check_id}' not found.")

        idx = self.checks_df[mask].index[0]
        cur_status = str(self.checks_df.loc[idx, "status"])
        ctype = str(self.checks_df.loc[idx, "type"])
        amt = int(self.checks_df.loc[idx, "amount"])
        cp = str(self.checks_df.loc[idx, "counterparty"])

        new_messages: list[dict[str, Any]] = []
        if cur_status in ("settled", "cleared"):
            return {
                "message": f"چک {cid} پیش‌تر تسویه شده است.",
                "new_messages": [],
                "dashboard": self.get_dashboard(role="ceo"),
            }

        self.checks_df.loc[idx, "status"] = "settled"
        bmask = (self.checks_df["type"] == "bank_balance") & (self.checks_df["status"] == "active")
        if bmask.any():
            bidx = self.checks_df[bmask].index[0]
            old_bal = int(self.checks_df.loc[bidx, "amount"])
            new_bal = max(0, old_bal - amt) if ctype == "payable_check" else old_bal + amt
            self.checks_df.loc[bidx, "amount"] = new_bal

        post = self._compute_analytics()
        type_fa = "پرداختی" if ctype == "payable_check" else "دریافتی"
        log_msg = f"چک {type_fa} {cid} ({cp}) به مبلغ {_fmt_toman(amt)} پاس/تسویه شد."

        new_messages.append(
            self._push_message(
                department="finance",
                severity="warning" if post["meta"]["cash_deficit"] > 0 else "info",
                title=f"تسویه چک {type_fa} {_fmt_million(amt)} ({cp})",
                body=(
                    f"{log_msg} مانده جدید بانک: {_fmt_million(post['kpis']['bank_balance'])} "
                    f"| چک‌های باقی‌مانده ۷ روزه: {_fmt_million(post['kpis']['upcoming_checks_7d'])}."
                ),
                suggested_fix=(
                    "پیگیری وصول مطالبات معوق برای پوشش چک‌های باقی‌مانده."
                    if post["meta"]["cash_deficit"] > 0
                    else "وضعیت نقدینگی کوتاه‌مدت در محدوده پایدار قرار دارد."
                ),
                related_action_id="act-finance-collect" if post["meta"]["cash_deficit"] > 0 else None,
            )
        )

        self._log_event(log_msg)
        return {
            "message": log_msg,
            "new_messages": new_messages,
            "dashboard": self.get_dashboard(role="ceo"),
        }

    def pay_invoice(self, invoice_id: str) -> dict[str, Any]:
        iid = (invoice_id or "").strip()
        mask = self.sales_df["invoice_id"] == iid
        if not mask.any():
            raise KeyError(f"Invoice '{invoice_id}' not found.")

        idx = self.sales_df[mask].index[0]
        cur_status = str(self.sales_df.loc[idx, "status"])
        if cur_status == "paid":
            return {
                "message": f"فاکتور {iid} پیش‌تر وصول شده است.",
                "new_messages": [],
                "dashboard": self.get_dashboard(role="ceo"),
            }

        amt = int(self.sales_df.loc[idx, "qty"]) * int(self.sales_df.loc[idx, "unit_price"])
        cid = str(self.sales_df.loc[idx, "customer_id"])
        cmask = self.customers_df["customer_id"] == cid
        cust_name = str(self.customers_df.loc[cmask, "name"].iloc[0]) if cmask.any() else cid

        self.sales_df.loc[idx, "status"] = "paid"

        bmask = (self.checks_df["type"] == "bank_balance") & (self.checks_df["status"] == "active")
        if bmask.any():
            bidx = self.checks_df[bmask].index[0]
            self.checks_df.loc[bidx, "amount"] = int(self.checks_df.loc[bidx, "amount"]) + amt

        post = self._compute_analytics()
        deficit = post["meta"]["cash_deficit"]
        log_msg = f"فاکتور {iid} از «{cust_name}» به مبلغ {_fmt_toman(amt)} وصول شد و به مانده بانک اضافه گردید."

        new_messages = [
            self._push_message(
                department="finance",
                severity="info",
                title=f"وصول موفق {_fmt_million(amt)} از «{cust_name}»",
                body=(
                    f"مانده بانک اکنون به {_fmt_million(post['kpis']['bank_balance'])} رسید. "
                    + (
                        f"کسری نقدینگی ۷ روزه به {_fmt_million(deficit)} کاهش یافت."
                        if deficit > 0
                        else "کسری نقدینگی ۷ روز آینده به‌طور کامل برطرف شد!"
                    )
                ),
                suggested_fix=(
                    "ادامه پیگیری وصول سایر فاکتورهای سررسیدگذشته."
                    if deficit > 0
                    else "وضعیت پوشش چک‌های ۷ روز آینده اکنون ایمن است."
                ),
                related_action_id="act-finance-collect" if deficit > 0 else None,
            )
        ]

        self._log_event(log_msg)
        return {
            "message": log_msg,
            "new_messages": new_messages,
            "dashboard": self.get_dashboard(role="ceo"),
        }

    def mark_message_read(self, message_id: str) -> dict[str, Any]:
        mid = (message_id or "").strip()
        for m in self.messages:
            if m["id"] == mid:
                m["read"] = True
                return {
                    "message": "پیام به عنوان خوانده‌شده علامت‌گذاری شد.",
                    "new_messages": [],
                    "dashboard": self.get_dashboard(role="ceo"),
                }
        raise KeyError(f"Message '{message_id}' not found.")

    def mark_all_messages_read(self) -> dict[str, Any]:
        for m in self.messages:
            m["read"] = True
        return {
            "message": "تمام پیام‌ها به عنوان خوانده‌شده علامت‌گذاری شدند.",
            "new_messages": [],
            "dashboard": self.get_dashboard(role="ceo"),
        }

    # ------------------------------------------------------------------
    # V3 Analytics Builders (#2 Cashflow Runway, #3 Channel Radar, #4 VoC, #8 Team SLA)
    # ------------------------------------------------------------------

    def _compute_cashflow_runway(
        self,
        *,
        bank_balance: int,
        checks: pd.DataFrame,
        week_sales: int,
        overdue_debtors: list[dict[str, Any]],
    ) -> dict[str, Any]:
        # Conservative daily net operating cash inflow after variable restocking costs
        daily_gross = float(week_sales) / 7.0 if week_sales > 0 else 50_000_000.0
        base_daily_inflow = int(max(5_000_000, min(11_000_000, round(daily_gross * 0.155 / 1_000_000) * 1_000_000)))

        pending_checks = checks[checks["status"] == "pending"].copy()
        running_bal = int(bank_balance)
        days_list: list[dict[str, Any]] = []
        min_balance = int(bank_balance)
        danger_days_count = 0
        first_danger_day: str | None = None

        fixed_costs = {
            15: ("اجاره فروشگاه و انبار", 38_000_000),
            25: ("حقوق و دستمزد پرسنل", 55_000_000),
        }

        for offset in range(1, 31):
            d = REFERENCE_DATE + timedelta(days=offset)
            date_lbl = _jalali_short(d)
            day_events: list[dict[str, Any]] = []

            # Baseline retail cash inflow (slightly lower on Fridays: weekday()==4)
            sales_in = int(round(base_daily_inflow * (0.65 if d.weekday() == 4 else 1.0)))
            inflow = sales_in
            outflow = 0
            day_events.append({"type": "sales", "label": "ورودی نقدی فروش روزانه", "amount": sales_in})

            # Pending checks falling on this exact date
            if not pending_checks.empty:
                day_chks = pending_checks[pending_checks["due_date"] == d]
                for _, chk in day_chks.iterrows():
                    ctype = str(chk["type"])
                    amt = int(chk["amount"])
                    cp = str(chk["counterparty"])
                    if ctype == "payable_check":
                        outflow += amt
                        day_events.append({"type": "check_out", "label": f"چک پرداختی ({cp})", "amount": amt})
                    elif ctype == "receivable_check":
                        inflow += amt
                        day_events.append({"type": "check_in", "label": f"چک دریافتی ({cp})", "amount": amt})

            # Recurring fixed costs on days 15 & 25
            if offset in fixed_costs:
                fc_label, fc_amt = fixed_costs[offset]
                outflow += fc_amt
                day_events.append({"type": "fixed_cost", "label": fc_label, "amount": fc_amt})

            net_change = int(inflow - outflow)
            running_bal = int(running_bal + net_change)
            is_danger = bool(running_bal < 0)
            if running_bal < min_balance:
                min_balance = running_bal
            if is_danger:
                danger_days_count += 1
                if first_danger_day is None:
                    first_danger_day = date_lbl

            days_list.append(
                {
                    "day_offset": int(offset),
                    "date_label": date_lbl,
                    "inflow": int(inflow),
                    "outflow": int(outflow),
                    "net_change": int(net_change),
                    "balance": int(running_bal),
                    "is_danger": is_danger,
                    "events": day_events,
                }
            )

        # Build 3-4 interactive What-If recovery levers from live overdue debtors + nearest payable check
        sim_levers: list[dict[str, Any]] = []
        for idx_d, debtor in enumerate(overdue_debtors[:3]):
            sim_levers.append(
                {
                    "id": f"lever-collect-{debtor['customer_id']}",
                    "label": f"وصول مطالبه {debtor['name']} ({_fmt_million(debtor['amount'])})",
                    "amount": int(debtor["amount"]),
                    "day_offset": int(1 if idx_d == 0 else 2),
                    "kind": "collect_receivable",
                }
            )

        upcoming_payables = pending_checks[
            (pending_checks["type"] == "payable_check")
            & (pending_checks["due_date"] > REFERENCE_DATE)
            & (pending_checks["due_date"] <= REFERENCE_DATE + timedelta(days=20))
        ].sort_values("due_date")
        if not upcoming_payables.empty:
            first_p = upcoming_payables.iloc[0]
            p_offset = int((first_p["due_date"] - REFERENCE_DATE).days)
            p_amt = int(first_p["amount"])
            p_cp = str(first_p["counterparty"])
            sim_levers.append(
                {
                    "id": f"lever-delay-{first_p['id']}",
                    "label": f"استمهال ۷ روزه چک {p_cp} ({_fmt_million(p_amt)})",
                    "amount": p_amt,
                    "day_offset": max(1, min(23, p_offset)),
                    "kind": "delay_check",
                }
            )

        return {
            "starting_balance": int(bank_balance),
            "min_projected_balance": int(min_balance),
            "danger_days_count": int(danger_days_count),
            "first_danger_day": first_danger_day,
            "days": days_list,
            "sim_levers": sim_levers,
        }

    def _compute_channel_radar(self, *, sales: pd.DataFrame) -> dict[str, Any]:
        df = sales.copy()
        if "channel" not in df.columns:
            df["channel"] = "سایت شخصی"
        df["channel"] = df["channel"].fillna("سایت شخصی").astype(str).str.strip()
        df.loc[df["channel"] == "", "channel"] = "سایت شخصی"

        # Ensure all 4 standard channels plus any custom channel appear cleanly
        channel_names = list(VALID_CHANNELS)
        for ch in df["channel"].unique().tolist():
            if ch not in channel_names:
                channel_names.append(ch)

        total_gross_all = int(df[df["status"] != "returned"]["line_total"].sum()) or 1
        channel_stats: list[dict[str, Any]] = []

        for ch in channel_names:
            sub = df[df["channel"] == ch]
            non_ret = sub[sub["status"] != "returned"]
            ret = sub[sub["status"] == "returned"]

            orders_count = int(len(sub))
            gross_sales = int(non_ret["line_total"].sum())
            cogs = int(non_ret["line_cost"].sum())
            ret_value = int(ret["line_total"].sum())
            ret_qty = int(ret["qty"].sum())

            cfg = CHANNEL_FEE_CONFIG.get(ch, {"commission_pct": 2.0, "ship_pct": 1.2, "return_handling_per_unit": 150_000})
            comm_pct = float(cfg["commission_pct"])
            comm_toman = int(round(gross_sales * (comm_pct / 100.0)))
            ship_and_ret_cost = int(
                round(gross_sales * (float(cfg["ship_pct"]) / 100.0))
                + ret_qty * int(cfg["return_handling_per_unit"])
                + int(ret["line_margin"].sum())
            )
            net_profit = int(gross_sales - cogs - comm_toman - ship_and_ret_cost)
            net_margin_pct = round((float(net_profit) / float(gross_sales)) * 100.0, 1) if gross_sales > 0 else 0.0
            denom = gross_sales + ret_value
            ret_rate_pct = round((float(ret_value) / float(denom)) * 100.0, 1) if denom > 0 else 0.0

            if net_margin_pct >= 18.0:
                status = "strong"
                insight = f"سودآورترین کانال با حاشیه خالص {_to_persian_digits(str(net_margin_pct))}٪ و کارمزد حداقلی."
            elif net_margin_pct >= 12.0:
                status = "watch"
                insight = f"حاشیه سود متوسط ({_to_persian_digits(str(net_margin_pct))}٪)؛ قابل بهبود با کاهش هزینه ارسال."
            else:
                status = "warning"
                insight = (
                    f"کمیسیون {_to_persian_digits(str(comm_pct))}٪ و مرجوعی، حاشیه سود واقعی را به {_to_persian_digits(str(net_margin_pct))}٪ رسانده است."
                )

            channel_stats.append(
                {
                    "channel": ch,
                    "orders_count": orders_count,
                    "gross_sales": gross_sales,
                    "cogs": cogs,
                    "commission_pct": comm_pct,
                    "commission_toman": comm_toman,
                    "shipping_and_returns_cost": ship_and_ret_cost,
                    "net_profit": net_profit,
                    "net_margin_pct": float(net_margin_pct),
                    "return_rate_pct": float(ret_rate_pct),
                    "status": status,
                    "insight": insight,
                }
            )

        channel_stats.sort(key=lambda c: -c["gross_sales"])
        top_gross = channel_stats[0] if channel_stats else None
        best_margin = max(channel_stats, key=lambda c: c["net_margin_pct"]) if channel_stats else None

        if top_gross and best_margin:
            top_share = round((float(top_gross["gross_sales"]) / float(total_gross_all)) * 100.0, 0)
            headline_insight = (
                f"{top_gross['channel']} {_to_persian_digits(str(int(top_share)))}٪ فروش را می‌سازد اما سود واقعی آن "
                f"{_to_persian_digits(str(top_gross['net_margin_pct']))}٪ است — در مقابل {best_margin['channel']} "
                f"با {_to_persian_digits(str(best_margin['net_margin_pct']))}٪ سود خالص."
            )
        else:
            headline_insight = "تحلیل سود واقعی کانال‌های فروش آماده است."

        return {
            "headline_insight": headline_insight,
            "channels": channel_stats,
        }

    def _compute_voc_radar(self, *, sales: pd.DataFrame, prod_map: dict[str, Any]) -> dict[str, Any]:
        fb = self.feedback_df.copy()
        fb_count = int(len(fb))

        # Ratings & sentiment percentages from feedback records
        if fb_count > 0:
            avg_rating = round(float(fb["rating"].mean()), 2)
            pos = int((fb["sentiment"] == "positive").sum())
            neu = int((fb["sentiment"] == "neutral").sum())
            neg = int((fb["sentiment"] == "negative").sum())
            positive_pct = round((float(pos) / float(fb_count)) * 100.0, 1)
            neutral_pct = round((float(neu) / float(fb_count)) * 100.0, 1)
            negative_pct = round((float(neg) / float(fb_count)) * 100.0, 1)
        else:
            avg_rating, positive_pct, neutral_pct, negative_pct = 0.0, 0.0, 0.0, 0.0

        # Build unified complaint signals from:
        # 1) negative/neutral customer_feedback rows
        # 2) live return_reason rows from sales_invoices
        # 3) live issue_note rows from shipments
        complaint_signals: list[dict[str, str]] = []

        def _classify_complaint(text: str, raw_cat: str = "") -> str:
            norm = _normalize_persian(f"{raw_cat} {text}")
            if "کابل" in norm or "کیفیت" in norm or "صدا" in norm or "پارت" in norm or "خراب" in norm:
                return "خرابی کابل و کیفیت محصول"
            if "کدپستی" in norm or "کد پستی" in norm or "آدرس" in norm or "باجه" in norm:
                return "نقص آدرس و کدپستی"
            if "بسته بندی" in norm or "ضربه" in norm or "گرما" in norm or "شکست" in norm or "له" in norm:
                return "آسیب بسته‌بندی در حمل"
            if "تاخیر" in norm or "تأخیر" in norm or "هاب" in norm or "معطل" in norm or "توقف" in norm or "باربری" in norm:
                return "تأخیر ارسال و هاب"
            return raw_cat.strip() or "سایر شکایت‌ها"

        if fb_count > 0:
            for _, row in fb[fb["rating"] <= 3].iterrows():
                cat = _classify_complaint(str(row["comment"]), str(row["category"]))
                if cat == "رضایت از کیفیت و سرعت":
                    continue
                complaint_signals.append(
                    {
                        "category": cat,
                        "product": str(row["product_name"]),
                        "carrier": str(row["carrier"]),
                        "province": str(row["province"]),
                        "quote": str(row["comment"]),
                    }
                )

        ret_sales = sales[(sales["status"] == "returned") & (sales["return_reason"] != "")]
        for _, row in ret_sales.iterrows():
            pid = str(row["product_id"])
            pname = str(prod_map.get(pid, {}).get("name", pid))
            reason = str(row["return_reason"])
            cat = _classify_complaint(reason)
            complaint_signals.append(
                {
                    "category": cat,
                    "product": pname,
                    "carrier": "",
                    "province": "",
                    "quote": f"مرجوعی {pname}: {reason}",
                }
            )

        prob_ships = self.shipments_df[
            self.shipments_df["status"].isin(["delayed", "issue", "returned"]) & (self.shipments_df["issue_note"] != "")
        ]
        for _, row in prob_ships.iterrows():
            note = str(row["issue_note"])
            cat = _classify_complaint(note)
            complaint_signals.append(
                {
                    "category": cat,
                    "product": str(row["product_name"]),
                    "carrier": str(row["carrier"]),
                    "province": str(row["province"]),
                    "quote": f"ارسال {row['province']} ({row['carrier']}): {note}",
                }
            )

        total_complaints = max(1, len(complaint_signals))
        grouped: dict[str, list[dict[str, str]]] = {}
        for sig in complaint_signals:
            grouped.setdefault(sig["category"], []).append(sig)

        fix_map = {
            "خرابی کابل و کیفیت محصول": "تست کابل شارژ پارت B در انبار پیش از ارسال + مطالبه خسارت از تأمین‌کننده.",
            "تأخیر ارسال و هاب": "انتقال موقت ارسال‌های جنوب از تیپاکس به چاپار و پیگیری ترخیص هاب اهواز.",
            "آسیب بسته‌بندی در حمل": "الزامی کردن کارتن ضدضربه برای کالاهای الکترونیکی و مسیرهای گرمسیری.",
            "نقص آدرس و کدپستی": "اعتبارسنجی خودکار کدپستی ۱۰ رقمی پیش از صدور برچسب پست پیشتاز.",
        }

        clusters: list[dict[str, Any]] = []
        for cat, items in grouped.items():
            cnt = int(len(items))
            share = round((float(cnt) / float(total_complaints)) * 100.0, 1)
            # Determine culprit type by category domain
            if "کابل" in cat or "کیفیت" in cat:
                culprit_type = "product"
                vals = [i["product"] for i in items if i["product"]]
                top_culprit = Counter(vals).most_common(1)[0][0] if vals else "هدفون بلوتوثی مدل X-Pro"
            elif "هاب" in cat or "تأخیر" in cat or "کدپستی" in cat:
                culprit_type = "carrier"
                vals = [i["carrier"] for i in items if i["carrier"]]
                top_culprit = Counter(vals).most_common(1)[0][0] if vals else "تیپاکس"
            else:
                culprit_type = "province"
                vals = [i["province"] for i in items if i["province"]]
                top_culprit = Counter(vals).most_common(1)[0][0] if vals else "خوزستان"

            quotes: list[str] = []
            for it in items:
                qtxt = it["quote"].strip()
                if qtxt and qtxt not in quotes:
                    quotes.append(qtxt)
                if len(quotes) >= 3:
                    break

            severity = "critical" if (share >= 30.0 or cnt >= 7) else ("warning" if cnt >= 3 else "info")
            clusters.append(
                {
                    "category": cat,
                    "count": cnt,
                    "share_pct": float(share),
                    "severity": severity,
                    "top_culprit_type": culprit_type,
                    "top_culprit": top_culprit,
                    "sample_quotes": quotes,
                    "recommended_fix": fix_map.get(cat, "پیگیری مستقیم با مشتری و رفع ریشه تکرار شکایت."),
                }
            )
        clusters.sort(key=lambda c: -c["count"])

        # Recent 10 feedback records (newest first)
        recent_items: list[dict[str, Any]] = []
        if fb_count > 0:
            ordered_fb = fb.copy()
            ordered_fb["_ord"] = range(len(ordered_fb))
            ordered_fb = ordered_fb.sort_values(by=["date", "_ord"], ascending=[False, False]).head(10)
            for _, row in ordered_fb.iterrows():
                sent = str(row["sentiment"]).lower()
                if sent not in ("positive", "neutral", "negative"):
                    rval = int(row["rating"])
                    sent = "positive" if rval >= 4 else ("neutral" if rval == 3 else "negative")
                recent_items.append(
                    {
                        "id": str(row["feedback_id"]),
                        "date": row["date"].isoformat() if hasattr(row["date"], "isoformat") else str(row["date"]),
                        "channel": str(row["channel"]),
                        "product_name": str(row["product_name"]),
                        "province": str(row["province"]),
                        "rating": int(row["rating"]),
                        "sentiment": sent,
                        "category": str(row["category"]),
                        "comment": str(row["comment"]),
                    }
                )

        return {
            "avg_rating": float(avg_rating),
            "positive_pct": float(positive_pct),
            "neutral_pct": float(neutral_pct),
            "negative_pct": float(negative_pct),
            "total_feedback": int(fb_count),
            "clusters": clusters,
            "recent_items": recent_items,
        }

    def _compute_team_sla(self) -> dict[str, Any]:
        tasks_out: list[dict[str, Any]] = []
        for t in self.team_tasks:
            is_overdue = bool(t["status"] != "done" and float(t["elapsed_hours"]) > float(t["sla_hours"]))
            tasks_out.append(
                {
                    "task_id": str(t["task_id"]),
                    "title": str(t["title"]),
                    "unit": str(t["unit"]),
                    "priority": str(t["priority"]),
                    "elapsed_hours": round(float(t["elapsed_hours"]), 1),
                    "sla_hours": round(float(t["sla_hours"]), 1),
                    "is_overdue": is_overdue,
                    "status": str(t["status"]),
                    "related_action_id": t.get("related_action_id"),
                }
            )

        units_out: list[dict[str, Any]] = []
        for unit_name, umeta in TEAM_UNITS_META.items():
            utasks = [t for t in tasks_out if t["unit"] == unit_name]
            open_cnt = int(sum(1 for t in utasks if t["status"] != "done"))
            overdue_cnt = int(sum(1 for t in utasks if t["is_overdue"]))
            done_cnt = int(sum(1 for t in utasks if t["status"] == "done"))
            avg_res = round(
                sum(float(t["elapsed_hours"]) for t in utasks) / float(len(utasks)), 1
            ) if utasks else 0.0
            compliant_cnt = int(sum(1 for t in utasks if not t["is_overdue"]))
            compliance_pct = round((float(compliant_cnt) / float(len(utasks))) * 100.0, 1) if utasks else 100.0

            if overdue_cnt >= 2 or compliance_pct < 40.0:
                status = "critical"
                note = f"{_to_persian_digits(str(overdue_cnt))} کار عقب‌افتاده از SLA — گلوگاه فوری."
            elif overdue_cnt == 1 or compliance_pct < 80.0:
                status = "warning"
                note = f"{_to_persian_digits(str(overdue_cnt))} کار نیازمند پیگیری امروز."
            else:
                status = "ok"
                note = "تمام کارها در چارچوب زمان استاندارد (SLA)."

            units_out.append(
                {
                    "unit": unit_name,
                    "lead_name": str(umeta["lead_name"]),
                    "open_tasks": open_cnt,
                    "overdue_tasks": overdue_cnt,
                    "done_tasks": done_cnt,
                    "avg_resolution_hours": float(avg_res),
                    "sla_target_hours": float(umeta["sla_target_hours"]),
                    "sla_compliance_pct": float(compliance_pct),
                    "status": status,
                    "bottleneck_note": note,
                }
            )

        total_tasks = max(1, len(tasks_out))
        overdue_total = int(sum(1 for t in tasks_out if t["is_overdue"]))
        overall_compliance_pct = round((float(total_tasks - overdue_total) / float(total_tasks)) * 100.0, 1)

        # Bottleneck unit = most overdue tasks, tie-break by lowest compliance then highest avg elapsed
        bottleneck_obj = max(
            units_out,
            key=lambda u: (u["overdue_tasks"], -u["sla_compliance_pct"], u["avg_resolution_hours"]),
        )
        bottleneck_unit = bottleneck_obj["unit"] if bottleneck_obj["overdue_tasks"] > 0 else "بدون گلوگاه"

        # Sort tasks: overdue open first, then open, then done
        tasks_out.sort(
            key=lambda t: (
                0 if t["is_overdue"] else (1 if t["status"] != "done" else 2),
                PRIORITY_ORDER.get(t["priority"], 9),
                -t["elapsed_hours"],
            )
        )

        return {
            "overall_compliance_pct": float(overall_compliance_pct),
            "overdue_total": overdue_total,
            "bottleneck_unit": bottleneck_unit,
            "units": units_out,
            "tasks": tasks_out,
        }

    # ------------------------------------------------------------------
    # V3 Interactive Mutations (Feedback, Team SLA) & Executive Report
    # ------------------------------------------------------------------

    def add_feedback(
        self,
        channel: str,
        product_name: str,
        province: str,
        rating: int,
        category: str,
        comment: str,
    ) -> dict[str, Any]:
        ch = (channel or "سایت شخصی").strip() or "سایت شخصی"
        prod = (product_name or "").strip()
        prov = (province or "تهران").strip() or "تهران"
        cat = (category or "سایر نظرات").strip() or "سایر نظرات"
        txt = (comment or "").strip()

        try:
            r_int = int(rating)
        except Exception as exc:
            raise ValueError("امتیاز باید عددی بین ۱ تا ۵ باشد.") from exc
        if r_int < 1 or r_int > 5:
            raise ValueError("امتیاز مشتری باید بین ۱ تا ۵ باشد.")
        if not txt:
            raise ValueError("متن نظر یا شکایت مشتری نمی‌تواند خالی باشد.")
        if not prod:
            raise ValueError("نام کالا الزامی است.")

        sentiment = "positive" if r_int >= 4 else ("neutral" if r_int == 3 else "negative")
        fb_id = f"FB-LIVE-{self._entry_seq:03d}"
        self._entry_seq += 1

        new_row = pd.DataFrame(
            [
                {
                    "feedback_id": fb_id,
                    "date": REFERENCE_DATE,
                    "channel": ch,
                    "product_id": "",
                    "product_name": prod,
                    "province": prov,
                    "carrier": "",
                    "rating": r_int,
                    "sentiment": sentiment,
                    "category": cat,
                    "comment": txt,
                }
            ]
        )
        self.feedback_df = pd.concat([self.feedback_df, new_row], ignore_index=True)

        new_messages: list[dict[str, Any]] = []
        if r_int <= 2:
            norm_cat = _normalize_persian(f"{cat} {txt}")
            is_log = any(k in norm_cat for k in ["ارسال", "تاخیر", "تأخیر", "تیپاکس", "پست", "بسته"])
            dept = "logistics" if is_log else "sales"
            rel_act = "act-logistics-reroute" if is_log else "act-sales-returns"
            new_messages.append(
                self._push_message(
                    department=dept,
                    severity="critical" if r_int == 1 else "warning",
                    title=f"شکایت {_to_persian_digits(str(r_int))} ستاره جدید در {ch} ({prod})",
                    body=f"استان {prov} · دسته «{cat}»: {txt}",
                    suggested_fix="تماس فوری پشتیبانی با مشتری و بررسی ریشه مشکل در محصول/ارسال.",
                    related_action_id=rel_act,
                )
            )

        log_msg = f"بازخورد جدید {fb_id} ({_to_persian_digits(str(r_int))} ستاره، {ch}) برای «{prod}» ثبت شد."
        self._log_event(log_msg)
        return {
            "message": log_msg,
            "new_messages": new_messages,
            "dashboard": self.get_dashboard(role="ceo"),
        }

    def nudge_team_task(self, task_id: str) -> dict[str, Any]:
        tid = (task_id or "").strip()
        target = next((t for t in self.team_tasks if t["task_id"] == tid), None)
        if target is None:
            raise KeyError(f"Task '{task_id}' not found.")

        if target["status"] != "done":
            target["status"] = "nudged"

        lead = TEAM_UNITS_META.get(target["unit"], {}).get("lead_name", target["unit"])
        new_messages = [
            self._push_message(
                department="sales" if "فروش" in target["unit"] else ("finance" if "مالی" in target["unit"] else ("inventory" if "انبار" in target["unit"] else "logistics")),
                severity="warning",
                title=f"تذکر فوری SLA به {target['unit']} ({lead})",
                body=f"کار «{target['title']}» ({_to_persian_digits(str(target['elapsed_hours']))} ساعت سپری‌شده در برابر SLA {_to_persian_digits(str(target['sla_hours']))} ساعته) پیگیری شد.",
                suggested_fix="دریافت گزارش پیشرفت از مسئول واحد طی ۲ ساعت آینده.",
                related_action_id=target.get("related_action_id"),
            )
        ]
        log_msg = f"تذکر فوری برای کار {tid} («{target['title']}») به {target['unit']} ارسال شد."
        self._log_event(log_msg)
        return {
            "message": log_msg,
            "new_messages": new_messages,
            "dashboard": self.get_dashboard(role="ceo"),
        }

    def complete_team_task(self, task_id: str) -> dict[str, Any]:
        tid = (task_id or "").strip()
        target = next((t for t in self.team_tasks if t["task_id"] == tid), None)
        if target is None:
            raise KeyError(f"Task '{task_id}' not found.")

        target["status"] = "done"
        new_messages = [
            self._push_message(
                department="sales" if "فروش" in target["unit"] else ("finance" if "مالی" in target["unit"] else ("inventory" if "انبار" in target["unit"] else "logistics")),
                severity="info",
                title=f"تکمیل کار تیمی {tid} در {target['unit']}",
                body=f"کار «{target['title']}» به عنوان انجام‌شده ثبت شد و شاخص SLA به‌روزرسانی گردید.",
                suggested_fix="بررسی سایر کارهای باز در بخش اقدامات و پیگیری‌ها.",
                related_action_id=None,
            )
        ]
        log_msg = f"کار تیمی {tid} («{target['title']}») در {target['unit']} تکمیل شد."
        self._log_event(log_msg)
        return {
            "message": log_msg,
            "new_messages": new_messages,
            "dashboard": self.get_dashboard(role="ceo"),
        }

    def reassign_team_task(self, task_id: str, unit: str) -> dict[str, Any]:
        tid = (task_id or "").strip()
        new_unit = (unit or "").strip()
        if new_unit not in VALID_TEAM_UNITS:
            raise ValueError(f"واحد سازمانی نامعتبر است ({unit}). مقادیر مجاز: {sorted(VALID_TEAM_UNITS)}")

        target = next((t for t in self.team_tasks if t["task_id"] == tid), None)
        if target is None:
            raise KeyError(f"Task '{task_id}' not found.")

        old_unit = target["unit"]
        target["unit"] = new_unit
        log_msg = f"مسئولیت کار {tid} («{target['title']}») از {old_unit} به {new_unit} منتقل شد."
        new_messages = [
            self._push_message(
                department="sales" if "فروش" in new_unit else ("finance" if "مالی" in new_unit else ("inventory" if "انبار" in new_unit else "logistics")),
                severity="info",
                title=f"بازتخصیص کار {tid} به {new_unit}",
                body=log_msg,
                suggested_fix="پایش زمان تحویل کار در واحد جدید.",
                related_action_id=target.get("related_action_id"),
            )
        ]
        self._log_event(log_msg)
        return {
            "message": log_msg,
            "new_messages": new_messages,
            "dashboard": self.get_dashboard(role="ceo"),
        }

    def generate_executive_report(self, fmt: str = "markdown") -> dict[str, Any]:
        fmt_norm = (fmt or "markdown").strip().lower()
        if fmt_norm not in ("markdown", "html"):
            raise ValueError(f"فرمت گزارش نامعتبر است ({fmt}). مقادیر مجاز: markdown, html.")

        dash = self.get_dashboard(role="ceo")
        health = dash["health"]
        kpis = dash["kpis"]
        brief = dash["morning_brief"]
        runway = dash["cashflow_runway"]
        ch_radar = dash["channel_radar"]
        ship_sum = dash["shipments"]["summary"]
        diags = dash["shipments"]["bottleneck_diagnoses"]
        voc = dash["voc_radar"]
        sla = dash["team_sla"]
        top_actions = [a for a in dash["actions"] if a["status"] == "pending"][:4] or dash["actions"][:4]
        generated_at = f"{REPORT_DATE_JALALI} — ساعت {_current_time_str()}"

        summary_data = {
            "business_name": BUSINESS_NAME,
            "report_date_jalali": REPORT_DATE_JALALI,
            "health": health,
            "kpis": kpis,
            "morning_brief": brief,
            "cashflow_runway": {
                "starting_balance": runway["starting_balance"],
                "min_projected_balance": runway["min_projected_balance"],
                "danger_days_count": runway["danger_days_count"],
                "first_danger_day": runway["first_danger_day"],
            },
            "channel_radar": ch_radar,
            "shipments_summary": ship_sum,
            "voc_summary": {
                "avg_rating": voc["avg_rating"],
                "negative_pct": voc["negative_pct"],
                "total_feedback": voc["total_feedback"],
                "top_cluster": voc["clusters"][0]["category"] if voc["clusters"] else "",
            },
            "team_sla_summary": {
                "overall_compliance_pct": sla["overall_compliance_pct"],
                "overdue_total": sla["overdue_total"],
                "bottleneck_unit": sla["bottleneck_unit"],
            },
            "top_actions": [
                {"id": a["id"], "priority": a["priority"], "title": a["title"], "assignee": a["assignee"], "impact_toman": a["impact_toman"]}
                for a in top_actions
            ],
        }

        if fmt_norm == "markdown":
            ch_rows = "\n".join(
                f"| {c['channel']} | {_fmt_million(c['gross_sales'])} | {_to_persian_digits(str(c['commission_pct']))}٪ | {_to_persian_digits(str(c['net_margin_pct']))}٪ |"
                for c in ch_radar["channels"]
            )
            diag_lines = "\n".join(
                f"- **{d['province']} ({d['city']})**: {d['probable_cause']} ← {d['recommendation']}"
                for d in diags[:3]
            ) or "- هیچ گلوگاه بحرانی ثبت نشده است."
            voc_lines = "\n".join(
                f"- **{cl['category']}** ({_to_persian_digits(str(cl['count']))} مورد · مقصر اصلی: {cl['top_culprit']}) — {cl['recommended_fix']}"
                for cl in voc["clusters"][:3]
            ) or "- شکایت بحرانی ثبت نشده است."
            act_lines = "\n".join(
                f"{_to_persian_digits(str(i + 1))}. **[{a['priority']}]** {a['title']} — مسئول: {a['assignee']} (اثر: {_fmt_million(a['impact_toman'])})"
                for i, a in enumerate(top_actions)
            )
            md_content = (
                f"# گزارش یک‌صفحه‌ای هیئت‌مدیره — {BUSINESS_NAME}\n"
                f"**تاریخ گزارش:** {generated_at} | **امتیاز سلامت کل:** {_to_persian_digits(str(health['overall']))} از ۱۰۰\n\n"
                f"## ۱. خلاصه وضعیت اجرایی\n"
                f"**{brief['headline']}**\n"
                + "\n".join(f"- {line}" for line in brief["summary_lines"])
                + f"\n- **نقطه قوت:** {brief['top_win']}\n"
                f"- **مهم‌ترین ریسک:** {brief['top_risk']}\n\n"
                f"## ۲. شاخص‌های سلامت و تقویم نقدینگی ۳۰ روزه\n"
                f"- سلامت بخش‌ها: نقدینگی `{_to_persian_digits(str(health['cashflow']))}` | انبار `{_to_persian_digits(str(health['inventory']))}` | "
                f"فروش `{_to_persian_digits(str(health['sales']))}` | مشتریان `{_to_persian_digits(str(health['customers']))}` | لجستیک `{_to_persian_digits(str(health['logistics']))}`\n"
                f"- مانده بانک: **{_fmt_million(runway['starting_balance'])}** | حداقل تراز ۳۰ روزه: **{_fmt_million(runway['min_projected_balance'])}** | "
                f"روزهای خطر نقدینگی: **{_to_persian_digits(str(runway['danger_days_count']))} روز** (اولین روز: {runway['first_danger_day'] or 'ندارد'})\n\n"
                f"## ۳. رادار سود واقعی کانال‌های فروش\n"
                f"{ch_radar['headline_insight']}\n\n"
                f"| کانال فروش | فروش اسمی | کمیسیون | حاشیه سود واقعی |\n"
                f"| :--- | :---: | :---: | :---: |\n"
                f"{ch_rows}\n\n"
                f"## ۴. لجستیک سراسر ایران (نرخ تحویل به‌موقع: {_to_persian_digits(str(ship_sum['on_time_rate_pct']))}٪)\n"
                f"{diag_lines}\n\n"
                f"## ۵. صدای مشتری (میانگین امتیاز: {_to_persian_digits(str(voc['avg_rating']))} از ۵)\n"
                f"{voc_lines}\n\n"
                f"## ۶. عملکرد تیم و SLA\n"
                f"- پایبندی کل به SLA: **{_to_persian_digits(str(sla['overall_compliance_pct']))}٪** | کارهای عقب‌افتاده: **{_to_persian_digits(str(sla['overdue_total']))}** | گلوگاه فعلی: **{sla['bottleneck_unit']}**\n\n"
                f"## ۷. اولویت‌های تصمیم‌گیری و اقدام امروز\n"
                f"{act_lines}\n"
            )
            return {
                "filename": "modiryar-executive-report-1405-10-10.md",
                "content_type": "text/markdown; charset=utf-8",
                "content": md_content,
                "generated_at": generated_at,
                "summary_data": summary_data,
            }

        # HTML 1-page printable board report (zero external CDN links)
        esc = html.escape
        ch_html = "".join(
            f"<tr><td>{esc(c['channel'])}</td><td>{esc(_fmt_million(c['gross_sales']))}</td>"
            f"<td>{esc(_to_persian_digits(str(c['commission_pct'])))}٪</td>"
            f"<td><strong>{esc(_to_persian_digits(str(c['net_margin_pct'])))}٪</strong></td></tr>"
            for c in ch_radar["channels"]
        )
        act_html = "".join(
            f"<li><span class='badge'>{esc(a['priority'])}</span> <strong>{esc(a['title'])}</strong> "
            f"— {esc(a['assignee'])} ({esc(_fmt_million(a['impact_toman']))})</li>"
            for a in top_actions
        )
        voc_html = "".join(
            f"<li><strong>{esc(cl['category'])}</strong> ({esc(_to_persian_digits(str(cl['count'])))} مورد · {esc(cl['top_culprit'])})</li>"
            for cl in voc["clusters"][:3]
        )
        diag_html = "".join(
            f"<li><strong>{esc(d['province'])} ({esc(d['city'])})</strong>: {esc(d['probable_cause'])}</li>"
            for d in diags[:3]
        )
        brief_html = "".join(f"<li>{esc(line)}</li>" for line in brief["summary_lines"])
        html_content = f"""<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head>
<meta charset="utf-8" />
<title>گزارش هیئت‌مدیره — {esc(BUSINESS_NAME)}</title>
<style>
  body {{ font-family: 'Vazirmatn', Tahoma, sans-serif; color: #0f172a; background: #fff; margin: 20px auto; max-width: 820px; line-height: 1.6; font-size: 13px; }}
  header {{ display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #0f172a; padding-bottom: 10px; margin-bottom: 14px; }}
  h1 {{ margin: 0; font-size: 18px; }}
  h2 {{ font-size: 14px; margin: 14px 0 6px; color: #1e293b; border-right: 3px solid #2563eb; padding-right: 8px; }}
  .score {{ background: #0f172a; color: #fff; padding: 6px 14px; border-radius: 8px; font-weight: 700; }}
  .grid {{ display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin: 10px 0; }}
  .kpi {{ border: 1px solid #cbd5e1; border-radius: 8px; padding: 8px; background: #f8fafc; }}
  .kpi span {{ display: block; font-size: 11px; color: #475569; }}
  .kpi strong {{ font-size: 14px; }}
  table {{ width: 100%; border-collapse: collapse; margin-top: 6px; font-size: 12px; }}
  th, td {{ border: 1px solid #cbd5e1; padding: 6px 8px; text-align: right; }}
  th {{ background: #f1f5f9; }}
  ul, ol {{ margin: 4px 0 8px; padding-right: 20px; }}
  .badge {{ display: inline-block; background: #fee2e2; color: #b91c1c; padding: 1px 6px; border-radius: 4px; font-weight: 700; font-size: 11px; }}
  .two-col {{ display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }}
  @media print {{ body {{ margin: 0; font-size: 12px; }} }}
</style>
</head>
<body>
  <header>
    <div>
      <h1>گزارش یک‌صفحه‌ای هیئت‌مدیره — {esc(BUSINESS_NAME)}</h1>
      <div style="color:#475569;font-size:12px;">تاریخ: {esc(generated_at)}</div>
    </div>
    <div class="score">سلامت کل: {esc(_to_persian_digits(str(health['overall'])))} / ۱۰۰</div>
  </header>
  <p><strong>{esc(brief['headline'])}</strong></p>
  <ul>{brief_html}</ul>
  <div class="grid">
    <div class="kpi"><span>فروش ۷ روزه</span><strong>{esc(_fmt_million(kpis['week_sales']))}</strong></div>
    <div class="kpi"><span>حداقل تراز ۳۰ روزه</span><strong>{esc(_fmt_million(runway['min_projected_balance']))}</strong></div>
    <div class="kpi"><span>نرخ تحویل به‌موقع ایران</span><strong>{esc(_to_persian_digits(str(ship_sum['on_time_rate_pct'])))}٪</strong></div>
    <div class="kpi"><span>پایبندی SLA تیم</span><strong>{esc(_to_persian_digits(str(sla['overall_compliance_pct'])))}٪</strong></div>
  </div>
  <h2>رادار سود واقعی کانال‌های فروش</h2>
  <p style="margin:2px 0 6px;color:#334155;">{esc(ch_radar['headline_insight'])}</p>
  <table><thead><tr><th>کانال</th><th>فروش اسمی</th><th>کمیسیون</th><th>سود واقعی</th></tr></thead><tbody>{ch_html}</tbody></table>
  <div class="two-col">
    <div>
      <h2>گلوگاه‌های ارسال ایران</h2>
      <ul>{diag_html}</ul>
    </div>
    <div>
      <h2>صدای مشتری (امتیاز {esc(_to_persian_digits(str(voc['avg_rating'])))}/۵)</h2>
      <ul>{voc_html}</ul>
    </div>
  </div>
  <h2>اولویت‌های اقدام امروز (گلوگاه تیم: {esc(sla['bottleneck_unit'])})</h2>
  <ol>{act_html}</ol>
</body>
</html>"""
        return {
            "filename": "modiryar-executive-report-1405-10-10.html",
            "content_type": "text/html; charset=utf-8",
            "content": html_content,
            "generated_at": generated_at,
            "summary_data": summary_data,
        }

    # ------------------------------------------------------------------
    # Simulation, CSV Upload & Assistant Q&A
    # ------------------------------------------------------------------

    def simulate_event(self, event_type: str) -> dict[str, Any]:
        etype = (event_type or "").strip().lower()
        if etype not in VALID_EVENT_TYPES:
            raise ValueError(f"Invalid event_type '{event_type}'. Expected one of {sorted(VALID_EVENT_TYPES)}.")

        anchor_date = max(REFERENCE_DATE - timedelta(days=1), self.sales_df["date"].max())
        new_messages: list[dict[str, Any]] = []

        if etype == "returns_spike":
            new_rows = []
            reasons = [
                "خرابی کابل شارژ داخل جعبه (گزارش جدید مشتری)",
                "خرابی کابل شارژ داخل جعبه و عدم شارژدهی",
                "خرابی کابل شارژ داخل جعبه",
                "خرابی کابل شارژ داخل جعبه — درخواست تعویض فوری",
                "خرابی کابل شارژ داخل جعبه",
            ]
            for idx, reason in enumerate(reasons):
                inv_id = f"SIM-RET-{self._sim_seq}-{idx + 1}"
                new_rows.append(
                    {
                        "invoice_id": inv_id,
                        "date": anchor_date,
                        "customer_id": "C-08" if idx % 2 == 0 else "C-12",
                        "product_id": "P-102",
                        "qty": 2,
                        "unit_price": 2_400_000,
                        "cost_price": 1_800_000,
                        "status": "returned",
                        "due_date": anchor_date,
                        "return_reason": reason,
                        "channel": "دیجی‌کالا",
                    }
                )
            self._sim_seq += 1
            self.sales_df = pd.concat([self.sales_df, pd.DataFrame(new_rows)], ignore_index=True)
            event_label = "ثبت ۵ فاکتور مرجوعی جدید برای هدفون بلوتوثی مدل X-Pro"
            self._log_event(f"شبیه‌سازی زنده: {event_label} (۱۰ عدد به ارزش ۲۴ میلیون تومان).")
            post = self._compute_analytics()
            new_messages.append(
                self._push_message(
                    department="sales",
                    severity="critical",
                    title="جهش ناگهانی ۵ مرجوعی جدید روی هدفون X-Pro",
                    body=(
                        f"۱۰ عدد هدفون بلوتوثی مدل X-Pro به ارزش ۲۴ میلیون تومان مرجوع شد. "
                        f"نرخ مرجوعی کل فروشگاه به {_to_persian_digits(str(post['kpis']['return_rate_pct']))}٪ افزایش یافت (علت مشترک: خرابی کابل شارژ داخل جعبه)."
                    ),
                    suggested_fix="توقف فوری ارسال پارت فعلی هدفون X-Pro و ارسال گزارش خسارت به پخش صوتی‌گستر.",
                    related_action_id="act-sales-returns",
                )
            )

        elif etype == "stock_drain":
            drain_specs = [
                ("P-101", 12, 1_800_000, 1_350_000),
                ("P-103", 10, 1_450_000, 1_050_000),
                ("P-105", 24, 3_500_000, 2_750_000),
            ]
            new_rows = []
            for idx, (pid, qty, uprice, cprice) in enumerate(drain_specs):
                inv_id = f"SIM-SALE-{self._sim_seq}-{idx + 1}"
                new_rows.append(
                    {
                        "invoice_id": inv_id,
                        "date": anchor_date,
                        "customer_id": "C-01",
                        "product_id": pid,
                        "qty": int(qty),
                        "unit_price": int(uprice),
                        "cost_price": int(cprice),
                        "status": "paid",
                        "due_date": anchor_date,
                        "return_reason": "",
                        "channel": "فروش عمده",
                    }
                )
                mask = self.inventory_df["product_id"] == pid
                if mask.any():
                    current_qty = int(self.inventory_df.loc[mask, "stock_qty"].iloc[0])
                    self.inventory_df.loc[mask, "stock_qty"] = max(2, current_qty - int(qty))
                    self.inventory_df.loc[mask, "last_sold_date"] = anchor_date
            self._sim_seq += 1
            self.sales_df = pd.concat([self.sales_df, pd.DataFrame(new_rows)], ignore_index=True)
            event_label = "ثبت فروش عمده سنگین و افت شدید موجودی انبار"
            self._log_event(f"شبیه‌سازی زنده: {event_label} (پاوربانک، شارژر ۶۵ وات و ساعت هوشمند).")
            post = self._compute_analytics()
            new_messages.append(
                self._push_message(
                    department="inventory",
                    severity="critical",
                    title="هشدار بحرانی تخلیه موجودی انبار پس از فروش عمده",
                    body=(
                        f"موجودی پاوربانک ۲۰۰۰۰ و شارژر ۶۵ وات به آستانه صفر رسید و اکنون "
                        f"{_to_persian_digits(str(post['kpis']['low_stock_count']))} کالا در وضعیت بحرانی تأمین قرار دارند."
                    ),
                    suggested_fix="صدور فوری درخواست خرید (PO) برای پارس‌تک و آترین همراه.",
                    related_action_id="act-inventory-po",
                )
            )

        else:  # new_payable_check
            check_id = f"SIM-CHK-{self._sim_seq}"
            self._sim_seq += 1
            due_d = REFERENCE_DATE + timedelta(days=4)
            new_chk = pd.DataFrame(
                [
                    {
                        "id": check_id,
                        "type": "payable_check",
                        "amount": 95_000_000,
                        "due_date": due_d,
                        "counterparty": "بازرگانی کیان دیجیتال",
                        "status": "pending",
                    }
                ]
            )
            self.checks_df = pd.concat([self.checks_df, new_chk], ignore_index=True)
            event_label = "ثبت چک پرداختی ۹۵ میلیون تومانی جدید با سررسید ۴ روز دیگر"
            self._log_event(f"شبیه‌سازی زنده: {event_label} در وجه بازرگانی کیان دیجیتال.")
            post = self._compute_analytics()
            new_messages.append(
                self._push_message(
                    department="finance",
                    severity="critical",
                    title=f"بحران جدید نقدینگی: کسری {_fmt_million(post['meta']['cash_deficit'])} تا ۴ روز دیگر",
                    body=(
                        f"ثبت چک ۹۵ میلیون تومانی بازرگانی کیان دیجیتال، جمع چک‌های ۷ روز آینده را به "
                        f"{_fmt_million(post['kpis']['upcoming_checks_7d'])} رساند (مانده بانک: {_fmt_million(post['kpis']['bank_balance'])})."
                    ),
                    suggested_fix="وصول فوری مطالبات معوق + هماهنگی استمهال چک با تأمین‌کننده.",
                    related_action_id="act-finance-reschedule",
                )
            )

        return {
            "event_label": event_label,
            "new_messages": new_messages,
            "dashboard": self.get_dashboard(role="ceo"),
        }

    def upload_sales_csv(self, csv_text: str) -> dict[str, Any]:
        if not csv_text or not csv_text.strip():
            raise ValueError("فایل CSV خالی است.")

        cleaned = csv_text.lstrip("\ufeff").strip()
        try:
            df = pd.read_csv(io.StringIO(cleaned), dtype={"invoice_id": str, "customer_id": str, "product_id": str})
        except Exception as exc:
            raise ValueError(f"خطا در خواندن ساختار CSV: {exc}") from exc

        if df.empty:
            raise ValueError("فایل CSV هیچ ردیف داده‌ای ندارد.")

        df.columns = [str(c).strip() for c in df.columns]
        missing = [c for c in REQUIRED_SALES_COLUMNS if c not in df.columns]
        if missing:
            raise ValueError(f"ستون‌های ضروری در CSV موجود نیستند: {', '.join(missing)}")

        if "due_date" not in df.columns:
            df["due_date"] = df["date"]
        if "return_reason" not in df.columns:
            df["return_reason"] = ""
        if "channel" not in df.columns:
            df["channel"] = "سایت شخصی"
        else:
            df["channel"] = df["channel"].fillna("سایت شخصی").astype(str).str.strip()
            df.loc[df["channel"] == "", "channel"] = "سایت شخصی"

        try:
            df["date"] = pd.to_datetime(df["date"], errors="raise").dt.date
            df["due_date"] = pd.to_datetime(df["due_date"], errors="coerce").dt.date
            df["due_date"] = df["due_date"].fillna(df["date"])
            df["qty"] = pd.to_numeric(df["qty"], errors="raise").astype(int)
            df["unit_price"] = pd.to_numeric(df["unit_price"], errors="raise").astype(int)
            df["cost_price"] = pd.to_numeric(df["cost_price"], errors="raise").astype(int)
        except Exception as exc:
            raise ValueError(f"مقادیر تاریخ یا عددی در فایل CSV نامعتبر هستند: {exc}") from exc

        df["status"] = df["status"].astype(str).str.strip().str.lower()
        invalid_statuses = set(df["status"].unique()) - VALID_INVOICE_STATUSES
        if invalid_statuses:
            raise ValueError(
                f"مقدار status نامعتبر است ({', '.join(sorted(invalid_statuses))}). مقادیر مجاز: paid, unpaid, returned."
            )

        if (df["qty"] <= 0).any() or (df["unit_price"] < 0).any() or (df["cost_price"] < 0).any():
            raise ValueError("مقادیر qty باید مثبت و قیمت‌ها غیرمنفی باشند.")

        df["return_reason"] = df["return_reason"].fillna("").astype(str).str.strip()
        df = df[ALL_SALES_COLUMNS].copy()

        self.sales_df = pd.concat([self.sales_df, df], ignore_index=True)

        for _, row in df.iterrows():
            pid = str(row["product_id"])
            cid = str(row["customer_id"])
            if row["status"] in ("paid", "unpaid"):
                imask = self.inventory_df["product_id"] == pid
                if imask.any():
                    cur = int(self.inventory_df.loc[imask, "stock_qty"].iloc[0])
                    self.inventory_df.loc[imask, "stock_qty"] = max(0, cur - int(row["qty"]))
                    prev_sold = self.inventory_df.loc[imask, "last_sold_date"].iloc[0]
                    if row["date"] > prev_sold:
                        self.inventory_df.loc[imask, "last_sold_date"] = row["date"]
                cmask = self.customers_df["customer_id"] == cid
                if cmask.any():
                    prev_ord = self.customers_df.loc[cmask, "last_order_date"].iloc[0]
                    if row["date"] > prev_ord:
                        self.customers_df.loc[cmask, "last_order_date"] = row["date"]

        rows_added = int(len(df))
        returned_in_upload = int((df["status"] == "returned").sum())
        new_messages: list[dict[str, Any]] = []
        post = self._compute_analytics()

        if returned_in_upload > 0:
            new_messages.append(
                self._push_message(
                    department="sales",
                    severity="warning",
                    title=f"شناسایی {_to_persian_digits(str(returned_in_upload))} فاکتور مرجوعی در فایل CSV آپلودشده",
                    body=(
                        f"پس از بارگذاری {_to_persian_digits(str(rows_added))} ردیف جدید، نرخ مرجوعی کل فروشگاه به "
                        f"{_to_persian_digits(str(post['kpis']['return_rate_pct']))}٪ تغییر یافت."
                    ),
                    suggested_fix="بررسی علت مرجوعی و کنترل کیفیت کالا پیش از ارسال‌های آتی.",
                    related_action_id="act-sales-returns",
                )
            )
        else:
            new_messages.append(
                self._push_message(
                    department="sales",
                    severity="info",
                    title=f"بارگذاری موفق {_to_persian_digits(str(rows_added))} فاکتور جدید از CSV",
                    body=f"تمام شاخص‌های فروش، سود و موجودی انبار بر اساس فایل بارگذاری‌شده به‌روزرسانی شدند.",
                    suggested_fix="مشاهده تغییرات روی نمودار فروش ۱۴ روزه و بخش انبار.",
                    related_action_id=None,
                )
            )

        self._log_event(
            f"آپلود موفق CSV فروش: {_to_persian_digits(str(rows_added))} ردیف فاکتور جدید اضافه و شاخص‌ها بازمحاسبه شدند."
        )
        return {
            "rows_added": rows_added,
            "new_messages": new_messages,
            "dashboard": self.get_dashboard(role="ceo"),
        }

    def ask_assistant(self, question: str) -> dict[str, Any]:
        q = _normalize_persian(question or "")
        computed = self._compute_analytics()
        health = computed["health"]
        kpis = computed["kpis"]
        meta = computed["meta"]
        ship = computed["shipments"]
        actions = computed["actions"]
        action_ids = {a["id"] for a in actions}

        def _pick_action(preferred: str | None) -> str | None:
            if preferred and preferred in action_ids:
                return preferred
            for a in actions:
                if a["status"] == "pending":
                    return a["id"]
            return actions[0]["id"] if actions else None

        # 0A. 30-Day Cashflow Runway
        if any(k in q for k in ["۳۰ روز", "30 روز", "تقویم نقدینگ", "runway", "پیش بینی نقدینگ", "پیش‌بینی نقدینگ"]):
            rw = computed["cashflow_runway"]
            answer = (
                f"بر اساس پیش‌بینی نقدینگی ۳۰ روزه از مانده فعلی {_fmt_million(rw['starting_balance'])}، "
                f"حداقل تراز پیش‌بینی‌شده {_fmt_million(rw['min_projected_balance'])} و تعداد روزهای خطر "
                f"{_to_persian_digits(str(rw['danger_days_count']))} روز (اولین روز خطر: {rw['first_danger_day'] or 'ندارد'}) است. "
                f"با فعال‌سازی اهرم‌های وصول مطالبات در تقویم نقدینگی می‌توانید روزهای قرمز را به سبز تبدیل کنید."
            )
            return {
                "answer": answer,
                "supporting_metrics": [
                    {"label": "مانده شروع", "value": _fmt_million(rw["starting_balance"])},
                    {"label": "حداقل تراز ۳۰ روزه", "value": _fmt_million(rw["min_projected_balance"])},
                    {"label": "روزهای خطر نقدینگی", "value": f"{_to_persian_digits(str(rw['danger_days_count']))} روز"},
                    {"label": "اولین روز خطر", "value": rw["first_danger_day"] or "ندارد"},
                ],
                "suggested_action_id": _pick_action("act-finance-collect"),
            }

        # 0B. Channels / Digikala / Commission / Real Margin
        if any(k in q for k in ["کانال", "دیجی کالا", "دیجیکالا", "دیجی‌کالا", "باسلام", "کمیسیون", "سود واقعی", "مارجین"]):
            cr = computed["channel_radar"]
            ch_metrics = [
                {
                    "label": c["channel"],
                    "value": f"{_to_persian_digits(str(c['net_margin_pct']))}٪ سود واقعی ({_fmt_million(c['gross_sales'])})",
                }
                for c in cr["channels"][:4]
            ]
            return {
                "answer": (
                    f"{cr['headline_insight']} "
                    f"توصیه می‌شود مشتریان تکراری را به سایت شخصی هدایت کرده و پارت معیوب هدفون را برای کاهش هزینه مرجوعی دیجی‌کالا متوقف کنید."
                ),
                "supporting_metrics": ch_metrics,
                "suggested_action_id": _pick_action("act-sales-returns"),
            }

        # 0C. Voice of Customer / Sentiment / Complaints
        if any(k in q for k in ["صدای مشتری", "نظرات", "نظر مشتری", "شکایت", "رضایت", "ستاره", "بازخورد"]):
            vr = computed["voc_radar"]
            top_cl = vr["clusters"][0] if vr["clusters"] else None
            cl_txt = (
                f"بیشترین شکایت مربوط به «{top_cl['category']}» ({_to_persian_digits(str(top_cl['count']))} مورد · مقصر اصلی: {top_cl['top_culprit']}) است."
                if top_cl
                else "خوشه شکایت بحرانی ثبت نشده است."
            )
            return {
                "answer": (
                    f"میانگین امتیاز مشتریان {_to_persian_digits(str(vr['avg_rating']))} از ۵ است "
                    f"({_to_persian_digits(str(vr['positive_pct']))}٪ مثبت، {_to_persian_digits(str(vr['negative_pct']))}٪ منفی). {cl_txt}"
                ),
                "supporting_metrics": [
                    {"label": "میانگین امتیاز", "value": f"{_to_persian_digits(str(vr['avg_rating']))} از ۵"},
                    {"label": "نظرات منفی", "value": f"{_to_persian_digits(str(vr['negative_pct']))}٪"},
                    {"label": "تعداد کل بازخوردها", "value": f"{_to_persian_digits(str(vr['total_feedback']))} مورد"},
                    {"label": "بیشترین شکایت", "value": top_cl["category"] if top_cl else "—"},
                ],
                "suggested_action_id": _pick_action("act-sales-returns"),
            }

        # 0D. Team SLA / Internal Bottlenecks
        if any(k in q for k in ["تیم", "sla", "واحد", "گلوگاه داخلی", "تسک", "عملکرد تیم", "عقب افتاده"]):
            ts = computed["team_sla"]
            return {
                "answer": (
                    f"پایبندی کل تیم به SLA برابر {_to_persian_digits(str(ts['overall_compliance_pct']))}٪ است "
                    f"و {_to_persian_digits(str(ts['overdue_total']))} کار از زمان استاندارد عبور کرده‌اند. "
                    f"اصلی‌ترین گلوگاه فعلی «{ts['bottleneck_unit']}» است که می‌توانید از بخش اقدامات برای آن تذکر فوری بفرستید."
                ),
                "supporting_metrics": [
                    {"label": "پایبندی کل SLA", "value": f"{_to_persian_digits(str(ts['overall_compliance_pct']))}٪"},
                    {"label": "کارهای عقب‌افتاده", "value": f"{_to_persian_digits(str(ts['overdue_total']))} کار"},
                    {"label": "واحد گلوگاه", "value": ts["bottleneck_unit"]},
                ],
                "suggested_action_id": _pick_action("act-logistics-reroute"),
            }

        # 1. Logistics / Shipments / Provinces / Carriers
        if any(
            k in q
            for k in [
                "مرسول",
                "ارسال",
                "لجستیک",
                "استان",
                "تیپاکس",
                "پست",
                "باربری",
                "چاپار",
                "اهواز",
                "خوزستان",
                "تبریز",
                "اذربایجان",
                "آذربایجان",
                "مشهد",
                "خراسان",
                "بندرعباس",
                "هرمزگان",
                "نقشه",
                "تاخیر",
                "تأخیر",
            ]
        ):
            s = ship["summary"]
            diags = ship["bottleneck_diagnoses"]
            top_carrier = ship["carrier_stats"][0] if ship["carrier_stats"] else None
            diag_summary = (
                "؛ ".join(f"{d['province']} ({d['city']}): {d['probable_cause']}" for d in diags[:3])
                if diags
                else "هیچ گلوگاه بحرانی در استان‌ها ثبت نشده است"
            )
            answer = (
                f"از مجموع {_to_persian_digits(str(s['total']))} مرسوله سراسر ایران، "
                f"نرخ تحویل به‌موقع {_to_persian_digits(str(s['on_time_rate_pct']))}٪ و تعداد مرسولات دچار تأخیر/مشکل "
                f"{_to_persian_digits(str(s['delayed'] + s['issue']))} مورد ({_to_persian_digits(str(s['returned']))} مرجوعی) است. "
                f"مهم‌ترین گلوگاه‌های شناسایی‌شده: {diag_summary}."
            )
            metrics = [
                {"label": "نرخ تحویل به‌موقع", "value": f"{_to_persian_digits(str(s['on_time_rate_pct']))}٪"},
                {"label": "مرسولات تأخیری/مشکل‌دار", "value": f"{_to_persian_digits(str(s['delayed'] + s['issue']))} مرسوله"},
                {"label": "میانگین زمان ارسال", "value": f"{_to_persian_digits(str(s['avg_delivery_days']))} روز"},
                {
                    "label": "پرمشکل‌ترین شرکت حمل",
                    "value": (
                        f"{top_carrier['carrier']} ({_to_persian_digits(str(top_carrier['issue_rate_pct']))}٪)"
                        if top_carrier
                        else "—"
                    ),
                },
            ]
            return {
                "answer": answer,
                "supporting_metrics": metrics,
                "suggested_action_id": _pick_action("act-logistics-reroute"),
            }

        # 2. Liquidity / Checks / Debtors
        if any(k in q for k in ["نقدینگ", "چک", "بدهکار", "بانک", "مالی", "کسری", "مطالب", "وصول", "پرداخت"]):
            deficit = meta["cash_deficit"]
            debtors = meta["overdue_debtors"]
            top_debtors_str = "، ".join(f"{d['name']} ({_fmt_million(d['amount'])})" for d in debtors[:3]) or "موردی ثبت نشده"
            days_txt = _to_persian_digits(str(meta["nearest_check_days"] if meta["nearest_check_days"] is not None else 3))
            if deficit > 0:
                answer = (
                    f"در حال حاضر مانده بانک شما {_fmt_million(kpis['bank_balance'])} است، اما طی ۷ روز آینده "
                    f"{_fmt_million(kpis['upcoming_checks_7d'])} چک پرداختی (نزدیک‌ترین سررسید تا {days_txt} روز دیگر) دارید "
                    f"که باعث کسری نقدینگی {_fmt_million(deficit)} می‌شود. "
                    f"سریع‌ترین راهکار، پیگیری {_fmt_million(kpis['overdue_receivables'])} مطالبات سررسیدگذشته از {top_debtors_str} است."
                )
            else:
                answer = (
                    f"نقدینگی فعلی شما ({_fmt_million(kpis['bank_balance'])}) چک‌های ۷ روز آینده "
                    f"({_fmt_million(kpis['upcoming_checks_7d'])}) را پوشش می‌دهد. "
                    f"مطالبات سررسیدگذشته فعلی {_fmt_million(kpis['overdue_receivables'])} است."
                )
            return {
                "answer": answer,
                "supporting_metrics": [
                    {"label": "مانده بانک فعلی", "value": _fmt_million(kpis["bank_balance"])},
                    {"label": "چک‌های پرداختی ۷ روزه", "value": _fmt_million(kpis["upcoming_checks_7d"])},
                    {"label": "کسری نقدینگی پیش‌بینی‌شده", "value": _fmt_million(deficit)},
                    {"label": "مطالبات سررسیدگذشته", "value": _fmt_million(kpis["overdue_receivables"])},
                ],
                "suggested_action_id": _pick_action("act-finance-collect"),
            }

        # 3. Inventory / Low stock / Dead stock
        if any(k in q for k in ["انبار", "موجودی", "راکد", "اتمام", "تموم", "تامین", "پاوربانک", "شارژر", "کالا", "سفارش خرید"]):
            low = meta["low_stock_items"]
            dead = meta["dead_stock_items"]
            low_str = (
                "، ".join(
                    f"«{x['name']}» ({_to_persian_digits(str(x['stock_qty']))} عدد — {_to_persian_digits(str(x['days_left']))} روز تا اتمام)"
                    for x in low[:3]
                )
                if low
                else "هیچ کالایی در وضعیت بحرانی نیست"
            )
            frozen = int(sum(x["frozen_capital"] for x in dead))
            dead_str = (
                " و ".join(f"«{x['name']}» ({_to_persian_digits(str(x['days_unsold']))} روز بدون فروش)" for x in dead)
                if dead
                else "موردی یافت نشد"
            )
            answer = (
                f"در بخش انبار {_to_persian_digits(str(len(low)))} کالا در خطر اتمام موجودی هستند: {low_str}. "
                f"همچنین {_to_persian_digits(str(len(dead)))} کالای راکد ({dead_str}) حدود {_fmt_million(frozen)} سرمایه شما را بلوکه کرده‌اند. "
                f"پیشنهاد می‌شود امروز درخواست خرید (PO) برای کالاهای پرفروش صادر شود."
            )
            top_low_days = f"{_to_persian_digits(str(low[0]['days_left']))} روز" if low else "ایمن"
            return {
                "answer": answer,
                "supporting_metrics": [
                    {"label": "کالاهای در خطر اتمام", "value": f"{_to_persian_digits(str(len(low)))} قلم"},
                    {"label": "کمترین پوشش موجودی", "value": top_low_days},
                    {"label": "سرمایه قفل‌شده در کالای راکد", "value": _fmt_million(frozen)},
                    {"label": "امتیاز سلامت انبار", "value": f"{_to_persian_digits(str(health['inventory']))} از ۱۰۰"},
                ],
                "suggested_action_id": _pick_action("act-inventory-po"),
            }

        # 4. Returns / Defects / Headphone
        if any(k in q for k in ["مرجوع", "خراب", "برگشت", "هدفون", "کابل", "کیفیت", "علت", "چرا"]):
            rets = meta["product_returns"]
            if rets:
                top_r = rets[0]
                answer = (
                    f"نرخ مرجوعی کل فروشگاه در هفته اخیر {_to_persian_digits(str(kpis['return_rate_pct']))}٪ بوده است "
                    f"که بخش عمده آن مربوط به «{top_r['name']}» با نرخ مرجوعی {_to_persian_digits(str(top_r['return_rate_pct']))}٪ "
                    f"({_to_persian_digits(str(top_r['returned_qty']))} عدد به ارزش {_fmt_million(top_r['returned_value'])}) است. "
                    f"بر اساس تحلیل توضیحات مشتریان، علت مشترک در {_to_persian_digits(str(top_r['top_reason_share_pct']))}٪ موارد «{top_r['top_reason']}» بوده است."
                )
                return {
                    "answer": answer,
                    "supporting_metrics": [
                        {"label": "نرخ مرجوعی کل هفته", "value": f"{_to_persian_digits(str(kpis['return_rate_pct']))}٪"},
                        {"label": "نرخ مرجوعی هدفون X-Pro", "value": f"{_to_persian_digits(str(top_r['return_rate_pct']))}٪"},
                        {"label": "ارزش مرجوعی هفته", "value": _fmt_million(top_r["returned_value"])},
                        {"label": "علت پرتکرار", "value": top_r["top_reason"]},
                    ],
                    "suggested_action_id": _pick_action("act-sales-returns"),
                }

        # 5. Customers / Churn
        if any(k in q for k in ["مشتری", "ریزش", "وفادار", "عمده", "خرید نکرد", "vip"]):
            churn = meta["churn_customers"]
            total_risk = int(sum(c["est_monthly_value"] for c in churn))
            names = "، ".join(
                f"{c['name']} ({_to_persian_digits(str(c['days_inactive']))} روز)" for c in churn[:4]
            )
            answer = (
                f"تعداد {_to_persian_digits(str(len(churn)))} مشتری عمده وفادار (VIP) بیش از ۴۰ روز است سفارشی ثبت نکرده‌اند: {names}. "
                f"ارزش فروش ماهانه در معرض خطر حدود {_fmt_million(total_risk)} برآورد می‌شود. "
                f"ارسال پیشنهاد تخفیف ۳٪ و ارسال رایگان برای سفارش این هفته می‌تواند آن‌ها را به چرخه خرید برگرداند."
            )
            return {
                "answer": answer,
                "supporting_metrics": [
                    {"label": "مشتریان VIP در خطر ریزش", "value": f"{_to_persian_digits(str(len(churn)))} مشتری"},
                    {"label": "فروش ماهانه در معرض خطر", "value": _fmt_million(total_risk)},
                    {"label": "امتیاز سلامت مشتریان", "value": f"{_to_persian_digits(str(health['customers']))} از ۱۰۰"},
                ],
                "suggested_action_id": _pick_action("act-customers-winback"),
            }

        # 6. Sales / Profit / Discount
        if any(k in q for k in ["فروش", "سود", "درآمد", "تخفیف", "دیروز", "هفته", "پرفروش"]):
            sign_lbl = "رشد" if kpis["sales_change_pct"] >= 0 else "افت"
            change_abs_str = _to_persian_digits(f"{abs(kpis['sales_change_pct']):.1f}")
            answer = (
                f"فروش دیروز {_fmt_million(kpis['yesterday_sales'])} ({sign_lbl} {change_abs_str}٪ "
                f"نسبت به میانگین هفته قبل) و مجموع فروش ۷ روز اخیر {_fmt_million(kpis['week_sales'])} بوده است. "
                f"سود خالص تخمینی هفته حدود {_fmt_million(kpis['estimated_net_profit_week'])} است و «{meta['top_seller_name']}» "
                f"با {_fmt_million(meta['top_seller_rev'])} پرفروش‌ترین کالای هفته بوده است."
            )
            return {
                "answer": answer,
                "supporting_metrics": [
                    {"label": "فروش دیروز", "value": _fmt_million(kpis["yesterday_sales"])},
                    {"label": "فروش ۷ روز اخیر", "value": _fmt_million(kpis["week_sales"])},
                    {"label": "سود خالص تخمینی هفته", "value": _fmt_million(kpis["estimated_net_profit_week"])},
                    {"label": "پرفروش‌ترین کالا", "value": meta["top_seller_name"]},
                ],
                "suggested_action_id": _pick_action("act-sales-returns"),
            }

        # 7. Priority / Today / Overview / Fallback
        pending_actions = [a for a in actions if a["status"] == "pending"]
        top_actions = pending_actions[:3] if pending_actions else actions[:3]
        prio_lines = "؛ ".join(
            f"{_to_persian_digits(str(i + 1))}) {a['title']} ({a['priority_label']})"
            for i, a in enumerate(top_actions)
        )
        answer = (
            f"امتیاز سلامت امروز کسب‌وکار {_to_persian_digits(str(health['overall']))} از ۱۰۰ است. "
            f"اولویت‌های اصلی امروز شما به ترتیب اثر مالی و فوریت: {prio_lines}. "
            f"برای جزئیات بیشتر می‌توانید درباره چک‌ها، موجودی انبار، مرجوعی، مرسولات استان‌ها یا مشتریان VIP بپرسید."
        )
        return {
            "answer": answer,
            "supporting_metrics": [
                {"label": "امتیاز سلامت کل", "value": f"{_to_persian_digits(str(health['overall']))} از ۱۰۰"},
                {"label": "اقدامات در انتظار اجرا", "value": f"{_to_persian_digits(str(len(pending_actions)))} مورد"},
                {"label": "کسری نقدینگی ۷ روزه", "value": _fmt_million(meta["cash_deficit"])},
                {"label": "مرسولات تأخیری/مشکل‌دار", "value": f"{_to_persian_digits(str(ship['summary']['delayed'] + ship['summary']['issue']))} مورد"},
            ],
            "suggested_action_id": _pick_action(None),
        }
