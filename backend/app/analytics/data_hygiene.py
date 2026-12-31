from __future__ import annotations

import csv
import io
import re
from datetime import date, timedelta
from pathlib import Path
from typing import Any

import pandas as pd

from ..file_parser import MAX_TABLE_ROWS, verify_xlsx_zip_safety
from ..persian import (
    format_percent_signed,
    normalize_persian_text,
    parse_flexible_date,
    to_persian_digits,
)

# Smart Auto-Mapper vocabulary for Persian & English messy headers
# Note: Use word-safe matching for short Latin tokens (like `cr`, `roi`, `aov`) to avoid false matches
# such as `credit_score` or `description`, and keep `ticket` strictly on support metrics (NOT aov!).
COLUMN_PATTERNS: list[tuple[str, dict[str, Any], list[str]]] = [
    (
        "revenue",
        {"title": "فروش روزانه", "unit": "تومان", "direction": "UP_IS_GOOD", "weight": 1.5},
        ["فروش", "درآمد", "مبلغ", "revenue", "sales", "amount", "income", "جمع فاکتور"],
    ),
    (
        "orders_count",
        {"title": "تعداد سفارش روزانه", "unit": "سفارش", "direction": "UP_IS_GOOD", "weight": 1.1},
        ["تعداد سفارش", "سفارش", "تعداد فاکتور", "orders", "order_count"],
    ),
    (
        "conversion_rate",
        {"title": "نرخ تبدیل وب‌سایت", "unit": "درصد", "direction": "UP_IS_GOOD", "weight": 1.3},
        ["نرخ تبدیل", "تبدیل", "conversion", "cvr", "cr"],
    ),
    (
        "aov",
        {"title": "میانگین سبد خرید", "unit": "تومان", "direction": "UP_IS_GOOD", "weight": 0.9},
        ["سبد", "میانگین فاکتور", "میانگین سفارش", "aov", "avg_order"],
    ),
    (
        "support_response_min",
        {"title": "زمان پاسخگویی پشتیبانی", "unit": "دقیقه", "direction": "DOWN_IS_GOOD", "weight": 1.0},
        ["پشتیبانی", "پاسخگویی", "تیکت", "انتظار", "support", "response", "ticket", "wait"],
    ),
    (
        "roas",
        {"title": "بازگشت هزینه تبلیغات (ROAS)", "unit": "برابر", "direction": "UP_IS_GOOD", "weight": 1.0},
        ["تبلیغات", "roas", "بازگشت", "کمپین", "roi"],
    ),
    (
        "stockout_risk_count",
        {"title": "کالاهای در خطر اتمام موجودی", "unit": "کالا", "direction": "DOWN_IS_GOOD", "weight": 1.1},
        ["موجودی", "انبار", "اتمام", "کالا", "stock", "inventory"],
    ),
    (
        "overdue_invoices",
        {"title": "مطالبات و فاکتورهای معوقه", "unit": "تومان", "direction": "DOWN_IS_GOOD", "weight": 1.3},
        ["معوق", "مطالبات", "بدهی", "چک", "overdue", "receivable"],
    ),
]

# Additive KPIs should be SUMMED across segments on the same date (not averaged)
ADDITIVE_KPI_KEYS = frozenset({"revenue", "orders_count", "overdue_invoices", "stockout_risk_count"})

# Strict date header hints (removed generic "روز"/"زمان" that collide with "فروش روزانه" / "زمان پاسخگویی"!)
DATE_HINTS = ["تاریخ", "date", "timestamp", "تاریخ ثبت", "تاریخ فاکتور", "روز کاری"]
EXACT_DATE_HINTS = frozenset({"روز", "day", "time", "زمان"})
SEGMENT_HINTS = ["کانال", "شعبه", "محصول", "دسته", "بخش", "channel", "branch", "segment", "category", "product"]


def _hint_matches(norm_header: str, hint: str) -> bool:
    """Word-boundary aware matcher for short ASCII abbreviations, substring for Persian/longer words."""
    if hint.isascii() and len(hint) <= 4:
        return bool(re.search(rf"(?<![a-z0-9]){re.escape(hint)}(?![a-z0-9])", norm_header))
    return hint in norm_header


def _is_date_header(norm_header: str) -> bool:
    if norm_header in EXACT_DATE_HINTS:
        return True
    return any(_hint_matches(norm_header, h) for h in DATE_HINTS)


def _clean_number_cell(raw: Any) -> tuple[float | None, bool, bool]:
    """
    Parse messy Persian/Arabic numeric strings accurately:
    - Applies scale words: میلیارد (×1e9), میلیون (×1e6), هزار (×1e3)
    - Handles Persian comma `،` (U+060C), Arabic thousands separator `٬`, and decimal `٫`
    - Handles Unicode minus `−`/`–`, trailing RTL minus (`۱۵۰-`), and accounting parentheses `(15,000)`
    Returns: (float_value_or_None, had_persian_digits, explicitly_rial)
    """
    if raw is None or (isinstance(raw, float) and pd.isna(raw)):
        return None, False, False
    if isinstance(raw, (int, float)):
        return float(raw), False, False

    s_orig = str(raw).strip()
    if not s_orig or s_orig in {"-", "—", "–", "nan", "None", "null", "ندارد", "خالی"}:
        return None, False, False

    had_persian = bool(re.search(r"[۰-۹٠-٩٬٫،٪يك]", s_orig))
    explicit_rial = ("ریال" in s_orig) or ("ريال" in s_orig) or ("rial" in s_orig.lower())

    s = normalize_persian_text(s_orig)
    # Detect negative formats before stripping symbols:
    # 1) Accounting parentheses e.g. (15,000)
    # 2) Leading or trailing minus (ASCII -, Unicode − U+2212, en-dash –, RTL trailing minus 150-)
    is_negative = False
    if re.search(r"\(\s*[\d,.٬،٫\s]+\s*\)", s):
        is_negative = True
    s = s.replace("−", "-").replace("–", "-").replace("—", "-")
    if re.search(r"-\s*\d", s) or re.search(r"\d\s*-(?!\d)", s):
        is_negative = True

    # Detect Persian scale multipliers BEFORE stripping unit words
    scale = 1.0
    if "میلیارد" in s or re.search(r"\bbillion\b", s, re.IGNORECASE):
        scale = 1_000_000_000.0
    elif "میلیون" in s or re.search(r"\bmillion\b", s, re.IGNORECASE):
        scale = 1_000_000.0
    elif "هزار" in s or re.search(r"\bthousand\b", s, re.IGNORECASE):
        scale = 1_000.0

    # Strip thousands separators (Arabic ٬, Persian comma ، U+060C, Latin comma ,) and normalize decimal ٫
    s = s.replace("٬", "").replace("،", "").replace(",", "").replace("٫", ".")
    # Strip known unit & scale words
    s = re.sub(
        r"(ریال|تومان|تومن|درصد|دقیقه|ساعت|کالا|عدد|نفر|میلیارد|میلیون|هزار|billion|million|thousand|٪|%|x|X)",
        " ",
        s,
        flags=re.IGNORECASE,
    )
    m = re.search(r"\d+(?:\.\d+)?", s)
    if not m:
        return None, had_persian, explicit_rial
    try:
        val = float(m.group(0)) * scale
        if is_negative and val > 0:
            val = -val
        return val, had_persian, explicit_rial
    except ValueError:
        return None, had_persian, explicit_rial


def _sniff_csv_delimiter(sample_text: str) -> str:
    """Detect `,`, `;`, or `\\t` delimiters (handles Persian Excel `;`-delimited CSVs)."""
    first_lines = "\n".join(sample_text.splitlines()[:10])
    try:
        dialect = csv.Sniffer().sniff(first_lines, delimiters=",;\t")
        if dialect.delimiter in {",", ";", "\t"}:
            return dialect.delimiter
    except Exception:
        pass
    header = first_lines.splitlines()[0] if first_lines.splitlines() else ""
    if header.count(";") > header.count(","):
        return ";"
    if header.count("\t") > header.count(","):
        return "\t"
    return ","


def _read_dataframe(filename: str, raw_bytes: bytes) -> pd.DataFrame:
    ext = Path(filename).suffix.lower()
    if ext == ".xlsx":
        verify_xlsx_zip_safety(raw_bytes)
        return pd.read_excel(io.BytesIO(raw_bytes), dtype=str, nrows=MAX_TABLE_ROWS)
    if ext == ".xls":
        raise ValueError("فرمت قدیمی .xls پشتیبانی نمی‌شود؛ لطفاً فایل را با فرمت .xlsx یا .csv ذخیره کنید.")

    # Try common Persian CSV encodings with delimiter sniffing
    for enc in ("utf-8-sig", "utf-8", "cp1256", "latin-1"):
        try:
            text = raw_bytes.decode(enc)
            delim = _sniff_csv_delimiter(text)
            df = pd.read_csv(io.StringIO(text), dtype=str, sep=delim, nrows=MAX_TABLE_ROWS)
            if len(df.columns) >= 2:
                return df
        except Exception:
            continue
    raise ValueError("فرمت یا کدگذاری فایل CSV قابل خواندن نیست.")


def process_uploaded_business_file(
    filename: str,
    raw_bytes: bytes,
    workspace_name: str | None = None,
) -> dict[str, Any]:
    """
    Data Hygiene Gate + Smart CSV/Excel Auto-Mapper:
    Cleans Persian/Arabic digits, applies scale multipliers (میلیون/میلیارد/هزار),
    handles Persian comma & negatives, detects Rial vs Toman safely, deduplicates
    AFTER normalization, fixes missing numeric cells, flags outliers, parses
    Jalali/Gregorian dates, and computes an honest Data Quality Score (0-100).
    """
    df = _read_dataframe(filename, raw_bytes)
    if df.empty or len(df.columns) < 2:
        raise ValueError("فایل حداقل باید دارای یک ستون تاریخ/ردیف و یک ستون عددی باشد.")

    raw_columns = [str(c).strip() for c in df.columns.tolist()]
    norm_columns = [normalize_persian_text(c).lower() for c in raw_columns]
    total_rows = len(df)

    issues: list[dict[str, str]] = []
    persian_digits_normalized = 0
    rial_to_toman_converted = False
    missing_cells_fixed = 0
    outliers_flagged: list[dict[str, Any]] = []

    # 1. Detect duplicate rows AFTER normalizing Persian/Arabic digits, separators, and whitespace
    norm_for_dedup = df.apply(
        lambda col: col.map(
            lambda v: normalize_persian_text(str(v)).replace("٬", "").replace("،", "").replace(",", "").lower()
            if pd.notna(v)
            else ""
        )
    )
    dup_mask = norm_for_dedup.duplicated(keep="first")
    duplicate_rows_removed = int(dup_mask.sum())
    if duplicate_rows_removed > 0:
        df = df[~dup_mask].reset_index(drop=True)
        issues.append(
            {
                "severity": "WARNING",
                "message": f"{to_persian_digits(duplicate_rows_removed)} ردیف تکراری (پس از نرمال‌سازی ارقام فارسی/انگلیسی) شناسایی و حذف شد.",
            }
        )

    # 2. Auto-map columns (check exact/strong date headers FIRST across all columns so sales columns never steal Date!)
    date_col: str | None = None
    segment_col: str | None = None
    metric_cols: dict[str, dict[str, Any]] = {}  # orig_col -> spec
    column_mapping: dict[str, str] = {}

    for raw_c, norm_c in zip(raw_columns, norm_columns):
        if date_col is None and _is_date_header(norm_c):
            date_col = raw_c
            column_mapping[raw_c] = "تاریخ (Date)"
            break

    for raw_c, norm_c in zip(raw_columns, norm_columns):
        if raw_c == date_col:
            continue
        if segment_col is None and any(_hint_matches(norm_c, h) for h in SEGMENT_HINTS):
            segment_col = raw_c
            column_mapping[raw_c] = "بخش / کانال تفکیک (Breakdown)"
            continue

        header_is_rial = ("ریال" in norm_c) or ("rial" in norm_c)
        header_is_toman = ("تومان" in norm_c) or ("تومن" in norm_c) or ("toman" in norm_c)

        matched = False
        for key, meta, hints in COLUMN_PATTERNS:
            if any(_hint_matches(norm_c, h) for h in hints) and key not in {v["key"] for v in metric_cols.values()}:
                metric_cols[raw_c] = {
                    "key": key,
                    "title": meta["title"],
                    "unit": meta["unit"],
                    "direction": meta["direction"],
                    "weight": meta["weight"],
                    "header_is_rial": header_is_rial,
                    "header_is_toman": header_is_toman,
                }
                column_mapping[raw_c] = f"{meta['title']} ({key})"
                matched = True
                break
        if not matched:
            parsed_test = [_clean_number_cell(v)[0] for v in df[raw_c].head(10).tolist()]
            valid_n = sum(1 for x in parsed_test if x is not None)
            if valid_n >= max(2, len(parsed_test) // 2):
                safe_key = f"kpi_{len(metric_cols) + 1}"
                clean_title = normalize_persian_text(raw_c) or f"شاخص {len(metric_cols) + 1}"
                metric_cols[raw_c] = {
                    "key": safe_key,
                    "title": clean_title,
                    "unit": "تومان" if (header_is_rial or header_is_toman) else "عدد",
                    "direction": "UP_IS_GOOD",
                    "weight": 1.0,
                    "header_is_rial": header_is_rial,
                    "header_is_toman": header_is_toman,
                }
                column_mapping[raw_c] = f"{clean_title} ({safe_key})"

    if not metric_cols:
        raise ValueError("هیچ ستون عددی قابل تحلیلی در فایل شناسایی نشد.")

    # 3. Parse dates (Jalali or Gregorian; synthesize sequential dates ending today if absent)
    parsed_dates: list[str] = []
    anchor = date(2026, 12, 31)
    if date_col is not None:
        raw_date_vals = df[date_col].tolist()
        for idx, raw_d in enumerate(raw_date_vals):
            if raw_d and re.search(r"[۰-۹٠-٩]", str(raw_d)):
                persian_digits_normalized += 1
            iso = parse_flexible_date(str(raw_d)) if raw_d is not None else None
            if iso is None:
                iso = (anchor - timedelta(days=len(df) - 1 - idx)).isoformat()
                missing_cells_fixed += 1
            parsed_dates.append(iso)
    else:
        issues.append(
            {
                "severity": "INFO",
                "message": "ستون تاریخ یافت نشد؛ تاریخ‌های روزانه به‌صورت خودکار تا امروز چیده شدند.",
            }
        )
        for idx in range(len(df)):
            parsed_dates.append((anchor - timedelta(days=len(df) - 1 - idx)).isoformat())

    # 4. Clean each mapped KPI column
    cleaned_metrics: list[dict[str, Any]] = []
    segments = (
        [normalize_persian_text(x) for x in df[segment_col].fillna("عمومی").tolist()]
        if segment_col
        else ["عمومی"] * len(df)
    )

    for raw_col, spec in metric_cols.items():
        vals: list[float | None] = []
        cell_rial_flags: list[bool] = []
        cell_toman_hits = 0
        for raw_v in df[raw_col].tolist():
            val, had_fa, is_rial = _clean_number_cell(raw_v)
            if had_fa:
                persian_digits_normalized += 1
            if raw_v and ("تومان" in str(raw_v) or "تومن" in str(raw_v)):
                cell_toman_hits += 1
            cell_rial_flags.append(is_rial)
            vals.append(val)

        non_null = [v for v in vals if v is not None]
        if not non_null:
            continue

        # Smart Rial -> Toman conversion:
        # - If header explicitly says "تومان" and NO cell says "ریال", NEVER divide by 10!
        # - If mixed (some cells say "ریال" and either header says "تومان" or other cells say "تومان"), convert ONLY Rial cells!
        # - If whole header says "ریال" or all labeled cells say "ریال", convert whole column.
        is_currency = spec["unit"] == "تومان"
        cell_rial_hits = sum(1 for f in cell_rial_flags if f)
        if is_currency and cell_rial_hits > 0 and (cell_toman_hits > 0 or spec.get("header_is_toman")):
            vals = [
                (v / 10.0) if (v is not None and is_r) else v
                for v, is_r in zip(vals, cell_rial_flags)
            ]
            non_null = [v for v in vals if v is not None]
            rial_to_toman_converted = True
            issues.append(
                {
                    "severity": "INFO",
                    "message": f"{to_persian_digits(cell_rial_hits)} ردیف ریالی در ستون ترکیبی «{spec['title']}» به تومان یکسان‌سازی شد (÷ ۱۰).",
                }
            )
        elif is_currency and not spec.get("header_is_toman"):
            median_val = sorted(abs(x) for x in non_null)[len(non_null) // 2]
            convert_whole = False
            if spec["header_is_rial"] or cell_rial_hits > 0:
                convert_whole = True
            elif median_val >= 500_000_000 and cell_toman_hits == 0:
                convert_whole = True

            if convert_whole:
                vals = [(v / 10.0) if v is not None else None for v in vals]
                non_null = [v for v in vals if v is not None]
                rial_to_toman_converted = True
                issues.append(
                    {
                        "severity": "INFO",
                        "message": f"ستون «{spec['title']}» به ریال بود و خودکار به تومان تبدیل شد (÷ ۱۰).",
                    }
                )

        # Fill missing cells with column median
        fill_val = sorted(non_null)[len(non_null) // 2]
        fixed_here = 0
        filled_vals: list[float] = []
        for v in vals:
            if v is None:
                fixed_here += 1
                filled_vals.append(round(fill_val, 2))
            else:
                filled_vals.append(round(v, 2))

        if fixed_here > 0:
            missing_cells_fixed += fixed_here
            issues.append(
                {
                    "severity": "WARNING",
                    "message": f"{to_persian_digits(fixed_here)} سلول خالی در ستون «{spec['title']}» با میانه منطقی بازسازی شد.",
                }
            )

        # Flag extreme outliers using leave-one-out Z-score (|z| > 3.2)
        if len(filled_vals) >= 5:
            for idx, fv in enumerate(filled_vals):
                others = filled_vals[:idx] + filled_vals[idx + 1 :]
                mean_v = sum(others) / len(others)
                var_v = sum((x - mean_v) ** 2 for x in others) / max(1, len(others) - 1)
                sd_v = var_v ** 0.5
                if sd_v > 0:
                    z = (fv - mean_v) / sd_v
                    if abs(z) >= 3.2:
                        outliers_flagged.append(
                            {
                                "column": spec["title"],
                                "date": parsed_dates[idx],
                                "value": fv,
                                "z_score": round(z, 2),
                            }
                        )

        # Build points grouped by date (sum additive KPIs like revenue/orders across segments; average rates)
        by_date: dict[str, dict[str, Any]] = {}
        for d_iso, fv, seg in zip(parsed_dates, filled_vals, segments):
            entry = by_date.setdefault(d_iso, {"values": [], "breakdown": {}})
            entry["values"].append(fv)
            if seg:
                if spec["key"] in ADDITIVE_KPI_KEYS:
                    entry["breakdown"][seg] = round(entry["breakdown"].get(seg, 0.0) + fv, 2)
                else:
                    entry["breakdown"][seg] = round(fv, 2)

        points: list[dict[str, Any]] = []
        is_additive = spec["key"] in ADDITIVE_KPI_KEYS
        for d_iso in sorted(by_date.keys()):
            e = by_date[d_iso]
            agg_val = sum(e["values"]) if is_additive else (sum(e["values"]) / len(e["values"]))
            points.append({"date": d_iso, "value": round(agg_val, 2), "breakdown": e["breakdown"]})

        target_pool = [p["value"] for p in points[:-2]] or [p["value"] for p in points]
        target_est = round(sum(target_pool) / max(1, len(target_pool)), 2)
        cleaned_metrics.append(
            {
                "key": spec["key"],
                "title": spec["title"],
                "unit": spec["unit"],
                "direction": spec["direction"],
                "target_value": target_est,
                "weight": spec["weight"],
                "points": points,
            }
        )

    if persian_digits_normalized > 0:
        issues.append(
            {
                "severity": "INFO",
                "message": f"{to_persian_digits(persian_digits_normalized)} سلول حاوی ارقام/نویسه‌های فارسی و عربی نرمال‌سازی شد.",
            }
        )
    if outliers_flagged:
        issues.append(
            {
                "severity": "WARNING",
                "message": f"{to_persian_digits(len(outliers_flagged))} مقدار پرت/مشکوک در داده‌ها شناسایی و نشانه‌گذاری شد.",
            }
        )

    # Calculate Data Quality Score (0..100)
    dq_score = 100
    dq_score -= min(20, duplicate_rows_removed * 5)
    dq_score -= min(20, missing_cells_fixed * 4)
    dq_score -= min(15, len(outliers_flagged) * 5)
    if rial_to_toman_converted:
        dq_score -= 4
    if persian_digits_normalized > 0:
        dq_score -= 3
    dq_score = max(35, min(100, dq_score))

    ws_title = (workspace_name or "").strip() or f"داده آپلودی ({Path(filename).stem})"

    return {
        "workspace_name": ws_title,
        "metrics": cleaned_metrics,
        "hygiene": {
            "data_quality_score": dq_score,
            "total_rows": total_rows,
            "valid_rows": len(df),
            "duplicate_rows_removed": duplicate_rows_removed,
            "missing_cells_fixed": missing_cells_fixed,
            "persian_digits_normalized": persian_digits_normalized,
            "rial_to_toman_converted": rial_to_toman_converted,
            "outliers_flagged": outliers_flagged[:6],
            "column_mapping": column_mapping,
            "issues": issues,
        },
    }


# ---------- Cross-Source Correlator (Excel KPIs + Scattered Team Messages) ----------

_CORRELATION_RULES: list[dict[str, Any]] = [
    {
        "keywords": ["درگاه", "پرداخت", "شاپرک", "زرین", "timeout", "تسویه", "وبسایت", "وب‌سایت", "سایت", "کسر وجه", "ارور", "خطا"],
        "metric_keys": ["conversion_rate", "revenue", "roas"],
        "category": "عملیات",
        "role": "مدیر فنی",
        "insight_template": "تطبیق پیام تیم با اعداد نشان می‌دهد افت {metric} ({chg}) ناشی از اختلال فنی/درگاه پرداخت است، نه کاهش تقاضای بازار.",
        "action_title": "رفع فوری اختلال درگاه پرداخت و فعال‌سازی درگاه پشتیبان",
    },
    {
        "keywords": ["انبار", "موجودی", "تمام", "ته کشید", "صفر", "تامین", "تأمین", "پیش‌فاکتور", "بار جدید", "کالا", "شارژ"],
        "metric_keys": ["stockout_risk_count", "low_stock_skus", "revenue"],
        "category": "انبار",
        "role": "مسئول انبار و تأمین",
        "insight_template": "پیام انباردار علت ریشه‌ای ریسک در {metric} ({chg}) را تایید می‌کند: کمبود موجودی کالاهای پرفروش مستقیماً فروش روزهای آینده را تهدید می‌کند.",
        "action_title": "تایید اضطراری پیش‌فاکتور شارژ کالاهای پرفروش پیش از اتمام موجودی",
    },
    {
        "keywords": ["تیکت", "پشتیبانی", "پاسخگویی", "مشتری", "تماس", "اعتراض", "شکایت", "صف", "انتظار"],
        "metric_keys": ["support_response_min", "peak_wait_min", "csat_score", "customer_csat"],
        "category": "پشتیبانی",
        "role": "سرپرست پشتیبانی",
        "insight_template": "انباشت پیام‌های پشتیبانی هم‌راستا با جهش {metric} ({chg}) است و نشان می‌دهد بحران فعلی به نارضایتی مشتریان سرریز شده است.",
        "action_title": "تفکیک فوری تیکت‌های بحرانی و اطلاع‌رسانی شفاف به مشتریان منتظر",
    },
    {
        "keywords": ["فاکتور", "معوق", "چک", "وصول", "نقدینگی", "حقوق", "بدهی", "پروپوزال", "قرارداد", "ضمانت"],
        "metric_keys": ["overdue_invoices", "overdue_invoices_m", "stalled_deals", "revenue", "monthly_bookings"],
        "category": "مالی",
        "role": "مدیر مالی و فروش",
        "insight_template": "تطبیق گزارش مالی/فروش تیم با {metric} ({chg}) نشان‌دهنده گلوگاه وصول مطالبات و توقف قراردادهاست که نقدینگی ماه جاری را تحت فشار می‌گذارد.",
        "action_title": "پیگیری مستقیم مدیریتی برای وصول فاکتورهای معوقه و تعیین تکلیف معاملات راکد",
    },
    {
        "keywords": ["اسپرسو", "دستگاه", "خراب", "ضایعات", "کیک", "دسر", "شعبه", "مواد اولیه"],
        "metric_keys": ["ingredient_waste_pct", "raw_material_waste_pct", "peak_wait_min", "revenue", "branch_revenue"],
        "category": "عملیات",
        "role": "سرپرست شعبه",
        "insight_template": "گزارش میدانی شعبه دقیقاً توضیح می‌دهد چرا {metric} ({chg}) دچار ناهنجاری شده: افت ظرفیت تجهیز باعث صف طولانی و افزایش ضایعات شده است.",
        "action_title": "تعمیر اضطراری تجهیزات شعبه و تعدیل سفارش روزانه مواد فاسدشدنی",
    },
]


def split_raw_team_messages(raw_text: str, default_sender: str = "گزارش تیم", default_channel: str = "تلگرام") -> list[dict[str, str]]:
    lines = [ln.strip(" •-*\t") for ln in raw_text.splitlines() if ln.strip()]
    parsed: list[dict[str, str]] = []
    for ln in lines:
        if ":" in ln and len(ln.split(":", 1)[0]) <= 40:
            sender, content = ln.split(":", 1)
            parsed.append({"sender": sender.strip(), "channel": default_channel, "content": content.strip()})
        else:
            parsed.append({"sender": default_sender, "channel": default_channel, "content": ln})
    return parsed


def correlate_messages_with_metrics(
    notes: list[dict[str, Any]],
    evaluated_metrics: list[dict[str, Any]],
    team_members: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    """
    Cross-Source Context Correlator:
    Deterministically matches scattered Telegram/WhatsApp team messages against anomalous KPIs!
    """
    metrics_by_key = {m["key"]: m for m in evaluated_metrics}
    correlations: list[dict[str, Any]] = []
    seen_pairs: set[tuple[str, str]] = set()

    for note in notes:
        raw_content = note.get("content", "")
        norm = normalize_persian_text(raw_content).lower()
        for rule in _CORRELATION_RULES:
            hits = [kw for kw in rule["keywords"] if kw in norm]
            if not hits:
                continue
            candidates = [metrics_by_key[k] for k in rule["metric_keys"] if k in metrics_by_key]
            if not candidates:
                candidates = [m for m in evaluated_metrics if m["status"] in {"CRITICAL", "WARNING"}][:1]
            if not candidates:
                continue
            candidates.sort(
                key=lambda m: (
                    0 if m["status"] == "CRITICAL" else (1 if m["status"] == "WARNING" else 2),
                    -abs(m["z_score"]),
                )
            )
            target = candidates[0]
            pair_id = (target["key"], raw_content[:40])
            if pair_id in seen_pairs:
                continue
            seen_pairs.add(pair_id)

            chg_fa = format_percent_signed(target["change_percent"])
            insight = rule["insight_template"].format(metric=target["title"], chg=chg_fa)

            assignee_name = note.get("sender", rule["role"]).split("(")[0].strip()
            assignee_role = rule["role"]
            for tm in team_members:
                if any(w in tm["role"] for w in rule["role"].split()):
                    assignee_name = tm["name"]
                    assignee_role = tm["role"]
                    break

            confidence = min(98, 74 + len(hits) * 7 + (8 if target["status"] == "CRITICAL" else 0))
            correlations.append(
                {
                    "kpi_key": target["key"],
                    "kpi_title": target["title"],
                    "kpi_status": target["status"],
                    "metric_change_percent": target["change_percent"],
                    "linked_sender": note.get("sender", "عضو تیم"),
                    "linked_message": raw_content,
                    "matched_keywords": hits[:4],
                    "root_cause_insight": insight,
                    "confidence": confidence,
                    "evidence_badge": f"{target['evidence_badge']} + تطبیق با پیام {note.get('sender', 'تیم')}",
                    "suggested_action": {
                        "title": rule["action_title"],
                        "category": rule["category"],
                        "assignee_name": assignee_name,
                        "assignee_role": assignee_role,
                        "impact_score": 9 if target["status"] == "CRITICAL" else 8,
                        "urgency_score": 9 if target["status"] == "CRITICAL" else 8,
                    },
                }
            )
            break

    return correlations
