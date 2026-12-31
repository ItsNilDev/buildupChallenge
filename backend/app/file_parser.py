from __future__ import annotations

import base64
import io
import zipfile
from pathlib import Path
from typing import Any

import pandas as pd
from PIL import Image
from pypdf import PdfReader

MAX_TEXT_CHARS = 12_000
MAX_XLSX_UNCOMPRESSED_BYTES = 40 * 1024 * 1024  # 40 MB zip-bomb ceiling
MAX_TABLE_ROWS = 25_000


def verify_xlsx_zip_safety(raw_bytes: bytes) -> None:
    """Reject corrupted or Zip-Bomb .xlsx files before handing them to openpyxl."""
    if not raw_bytes.startswith(b"PK"):
        raise ValueError("ساختار فایل اکسل (.xlsx) معتبر نیست.")
    try:
        with zipfile.ZipFile(io.BytesIO(raw_bytes)) as zf:
            total_uncompressed = sum(info.file_size for info in zf.infolist())
            if total_uncompressed > MAX_XLSX_UNCOMPRESSED_BYTES:
                raise ValueError("حجم بازشده فایل اکسل بیش از حد مجاز است (محدودیت امنیتی).")
            if len(zf.infolist()) > 500:
                raise ValueError("ساختار داخلی فایل اکسل غیرعادی است.")
    except zipfile.BadZipFile as exc:
        raise ValueError("فایل اکسل آسیب‌دیده یا نامعتبر است.") from exc


def parse_uploaded_file(filename: str, raw_bytes: bytes) -> dict[str, Any]:
    """Extract readable text, tabular stats, or image metadata from uploaded files safely."""
    ext = Path(filename).suffix.lower()

    if ext == ".pdf":
        if not raw_bytes.startswith(b"%PDF"):
            raise ValueError("ساختار فایل PDF معتبر نیست.")
        reader = PdfReader(io.BytesIO(raw_bytes))
        pages_text = []
        for idx, page in enumerate(reader.pages[:15], start=1):
            text = (page.extract_text() or "").strip()
            if text:
                pages_text.append(f"--- صفحه {idx} ---\n{text}")
        full_text = "\n\n".join(pages_text)
        return {
            "file_type": "pdf",
            "pages": len(reader.pages),
            "preview_text": full_text[:MAX_TEXT_CHARS],
            "char_count": len(full_text),
        }

    if ext in {".csv", ".xlsx"}:
        if ext == ".csv":
            df = pd.read_csv(io.BytesIO(raw_bytes), nrows=MAX_TABLE_ROWS)
        else:
            verify_xlsx_zip_safety(raw_bytes)
            df = pd.read_excel(io.BytesIO(raw_bytes), nrows=MAX_TABLE_ROWS)

        rows, cols = df.shape
        columns = [str(c) for c in df.columns.tolist()]
        sample_records = df.head(10).fillna("").astype(str).to_dict(orient="records")
        numeric_summary = {}
        for col in df.select_dtypes(include="number").columns[:8]:
            series = df[col].dropna()
            if not series.empty:
                numeric_summary[str(col)] = {
                    "min": round(float(series.min()), 2),
                    "max": round(float(series.max()), 2),
                    "mean": round(float(series.mean()), 2),
                    "sum": round(float(series.sum()), 2),
                }

        preview_text = (
            f"فایل جدولی شامل {rows} ردیف و {cols} ستون.\n"
            f"ستون‌ها: {', '.join(columns)}\n\n"
            f"نمونه ۵ ردیف اول:\n{df.head(5).to_string(index=False)}"
        )
        return {
            "file_type": "table",
            "rows": int(rows),
            "columns": columns,
            "numeric_summary": numeric_summary,
            "sample_records": sample_records,
            "preview_text": preview_text[:MAX_TEXT_CHARS],
        }

    if ext in {".png", ".jpg", ".jpeg", ".webp"}:
        with Image.open(io.BytesIO(raw_bytes)) as img:
            img.verify()
        with Image.open(io.BytesIO(raw_bytes)) as img:
            width, height = img.size
            fmt = img.format or ext.lstrip(".").upper()
        if width * height > 25_000_000:
            raise ValueError("ابعاد تصویر بیش از حد مجاز است.")
        mime = f"image/{'jpeg' if ext in {'.jpg', '.jpeg'} else ext.lstrip('.')}"
        b64 = base64.b64encode(raw_bytes).decode("ascii")
        return {
            "file_type": "image",
            "width": width,
            "height": height,
            "format": fmt,
            "data_url": f"data:{mime};base64,{b64}",
            "preview_text": f"تصویر {filename} با ابعاد {width}×{height} پیکسل و فرمت {fmt}.",
        }

    decoded = raw_bytes.decode("utf-8", errors="replace")
    return {
        "file_type": "text",
        "char_count": len(decoded),
        "preview_text": decoded[:MAX_TEXT_CHARS],
    }
