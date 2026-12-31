from __future__ import annotations

import base64
import io
from pathlib import Path
from typing import Any

import pandas as pd
from PIL import Image
from pypdf import PdfReader

MAX_TEXT_CHARS = 12_000


def parse_uploaded_file(filename: str, raw_bytes: bytes) -> dict[str, Any]:
    """Extract readable text, tabular stats, or image metadata from uploaded files."""
    ext = Path(filename).suffix.lower()

    if ext == ".pdf":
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

    if ext in {".csv", ".xlsx", ".xls"}:
        if ext == ".csv":
            df = pd.read_csv(io.BytesIO(raw_bytes))
        else:
            df = pd.read_excel(io.BytesIO(raw_bytes))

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
        img = Image.open(io.BytesIO(raw_bytes))
        width, height = img.size
        mime = f"image/{'jpeg' if ext in {'.jpg', '.jpeg'} else ext.lstrip('.')}"
        b64 = base64.b64encode(raw_bytes).decode("ascii")
        return {
            "file_type": "image",
            "width": width,
            "height": height,
            "format": img.format or ext.lstrip(".").upper(),
            "data_url": f"data:{mime};base64,{b64}",
            "preview_text": f"تصویر {filename} با ابعاد {width}×{height} پیکسل و فرمت {img.format}.",
        }

    # Plain text / JSON / Markdown fallback
    decoded = raw_bytes.decode("utf-8", errors="replace")
    return {
        "file_type": "text",
        "char_count": len(decoded),
        "preview_text": decoded[:MAX_TEXT_CHARS],
    }
