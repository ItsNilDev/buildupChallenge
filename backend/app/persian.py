from __future__ import annotations

import re
from datetime import date, datetime

PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹"
ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩"
LATIN_DIGITS = "0123456789"

_TO_PERSIAN = str.maketrans(LATIN_DIGITS, PERSIAN_DIGITS)
_TO_LATIN = str.maketrans(PERSIAN_DIGITS + ARABIC_DIGITS, LATIN_DIGITS * 2)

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

PERSIAN_WEEKDAYS = {
    0: "دوشنبه",
    1: "سه‌شنبه",
    2: "چهارشنبه",
    3: "پنج‌شنبه",
    4: "جمعه",
    5: "شنبه",
    6: "یک‌شنبه",
}


def to_persian_digits(text: str | int | float) -> str:
    return str(text).translate(_TO_PERSIAN)


def to_latin_digits(text: str) -> str:
    return text.translate(_TO_LATIN)


def normalize_persian_text(text: str) -> str:
    """Normalize Arabic Yeh/Kaf, digits, zero-width chars, and extra whitespace."""
    if not text:
        return ""
    s = to_latin_digits(str(text))
    s = s.replace("ي", "ی").replace("ك", "ک").replace("ة", "ه").replace("ؤ", "و")
    s = s.replace("\u200c", " ").replace("\ufeff", "")
    s = re.sub(r"\s+", " ", s).strip()
    return s


def gregorian_to_jalali(gy: int, gm: int, gd: int) -> tuple[int, int, int]:
    """Exact Gregorian to Jalali (Shamsi) conversion algorithm."""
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


def jalali_to_gregorian(jy: int, jm: int, jd: int) -> tuple[int, int, int]:
    """Exact Jalali (Shamsi) to Gregorian conversion algorithm."""
    jy += 1595
    days = (
        -355668
        + (365 * jy)
        + ((jy // 33) * 8)
        + (((jy % 33) + 3) // 4)
        + jd
        + ((jm - 1) * 31 if jm < 7 else ((jm - 7) * 30) + 186)
    )
    gy = 400 * (days // 146097)
    days %= 146097
    if days > 36524:
        days -= 1
        gy += 100 * (days // 36524)
        days %= 36524
        if days >= 365:
            days += 1
    gy += 4 * (days // 1461)
    days %= 1461
    if days > 365:
        gy += (days - 1) // 365
        days = (days - 1) % 365
    gd = days + 1
    sal_a = [
        0,
        31,
        29 if (gy % 4 == 0 and gy % 100 != 0) or (gy % 400 == 0) else 28,
        31,
        30,
        31,
        30,
        31,
        31,
        30,
        31,
        30,
        31,
    ]
    gm = 0
    while gm < 13 and gd > sal_a[gm]:
        gd -= sal_a[gm]
        gm += 1
    return gy, gm, gd


def is_valid_jalali_date(jy: int, jm: int, jd: int) -> bool:
    """Strictly validate Jalali year/month/day including leap-year Esfand 30."""
    if not (1300 <= jy <= 1500) or not (1 <= jm <= 12) or jd < 1:
        return False
    if jm <= 6:
        max_day = 31
    elif jm <= 11:
        max_day = 30
    else:
        # Round-trip check against exact algorithm: Esfand 30 is valid iff it converts back to (jy, 12, 30)
        gy, gm, gd = jalali_to_gregorian(jy, 12, 30)
        try:
            d = date(gy, gm, gd)
        except ValueError:
            return False
        rt = gregorian_to_jalali(d.year, d.month, d.day)
        max_day = 30 if rt == (jy, 12, 30) else 29
    return jd <= max_day


def iso_to_jalali_str(iso_date: str, with_year: bool = False) -> str:
    d = date.fromisoformat(iso_date[:10])
    jy, jm, jd = gregorian_to_jalali(d.year, d.month, d.day)
    if with_year:
        return to_persian_digits(f"{jd} {JALALI_MONTHS[jm]} {jy}")
    return to_persian_digits(f"{jd} {JALALI_MONTHS[jm]}")


def is_iran_weekend(iso_date: str) -> bool:
    """In Iran, Thursday (weekday=3) and Friday (weekday=4) are weekend days."""
    d = date.fromisoformat(iso_date[:10])
    return d.weekday() in (3, 4)


def weekday_fa(iso_date: str) -> str:
    d = date.fromisoformat(iso_date[:10])
    return PERSIAN_WEEKDAYS[d.weekday()]


def parse_flexible_date(raw: str) -> str | None:
    """Parse Gregorian (YYYY-MM-DD / YYYY/MM/DD) or validated Jalali (1405/10/10) dates into ISO YYYY-MM-DD."""
    s = normalize_persian_text(raw)
    if not s:
        return None
    m = re.search(r"(\d{4})[/\-.](\d{1,2})[/\-.](\d{1,2})", s)
    if not m:
        return None
    y, mo, da = int(m.group(1)), int(m.group(2)), int(m.group(3))
    try:
        if 1300 <= y <= 1500:
            if not is_valid_jalali_date(y, mo, da):
                return None
            gy, gm, gd = jalali_to_gregorian(y, mo, da)
            return date(gy, gm, gd).isoformat()
        if 1990 <= y <= 2100:
            return date(y, mo, da).isoformat()
    except ValueError:
        return None
    return None


def format_toman(value: float, compact: bool = True) -> str:
    sign = "-" if value < 0 else ""
    av = abs(float(value))
    if compact and av >= 1_000_000_000:
        num = f"{av / 1_000_000_000:.2f}".rstrip("0").rstrip(".")
        return to_persian_digits(f"{sign}{num} میلیارد تومان")
    if compact and av >= 1_000_000:
        num = f"{av / 1_000_000:.1f}".rstrip("0").rstrip(".")
        return to_persian_digits(f"{sign}{num} میلیون تومان")
    return to_persian_digits(f"{sign}{int(round(av)):,} تومان")


def format_metric_value(value: float, unit: str) -> str:
    if unit == "تومان":
        return format_toman(value, compact=True)
    if unit == "میلیون تومان":
        num = f"{value:.1f}".rstrip("0").rstrip(".")
        return to_persian_digits(f"{num} میلیون تومان")
    if unit == "درصد":
        num = f"{value:.1f}".rstrip("0").rstrip(".")
        return to_persian_digits(f"{num}٪")
    if unit == "دقیقه":
        return to_persian_digits(f"{int(round(value))} دقیقه")
    if unit == "روز":
        num = f"{value:.1f}".rstrip("0").rstrip(".")
        return to_persian_digits(f"{num} روز")
    if unit == "برابر":
        return to_persian_digits(f"{value:.1f} برابر")
    if unit in {"کالا", "قلم کالا", "سفارش", "معامله", "فاکتور", "عدد", "مشتری", "سرنخ"}:
        return to_persian_digits(f"{int(round(value)):,} {unit}")
    if unit in {"امتیاز", "از ۵"}:
        return to_persian_digits(f"{value:.1f} از ۵")
    num = f"{value:.2f}".rstrip("0").rstrip(".")
    return to_persian_digits(f"{num} {unit}".strip())


def format_percent_signed(pct: float) -> str:
    num = f"{abs(pct):.1f}".rstrip("0").rstrip(".")
    if pct > 0:
        return to_persian_digits(f"+{num}٪")
    if pct < 0:
        return to_persian_digits(f"-{num}٪")
    return to_persian_digits("۰٪")


def today_jalali_str() -> str:
    now = datetime.now()
    jy, jm, jd = gregorian_to_jalali(now.year, now.month, now.day)
    return to_persian_digits(f"{jd} {JALALI_MONTHS[jm]} {jy}")
