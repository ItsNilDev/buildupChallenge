"""FastAPI server for ModirYar (مدیر‌یار — دستیار هوشمند مدیر کسب‌وکار)."""

from __future__ import annotations

import csv
import json
from pathlib import Path
from typing import Any, Optional

from fastapi import Body, FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from .engine import BusinessEngine

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BASE_DIR / "data"
FRONTEND_DIR = BASE_DIR / "frontend"

VALID_ROLES = {"ceo", "finance", "inventory", "logistics"}
VALID_SIMULATE_EVENTS = {"returns_spike", "stock_drain", "new_payable_check"}
VALID_INVOICE_STATUSES = {"paid", "unpaid", "returned"}
VALID_CHECK_TYPES = {"payable_check", "receivable_check", "bank_adjustment"}
VALID_SHIPMENT_STATUSES = {"delivered", "in_transit", "delayed", "issue", "returned"}
VALID_REPORT_FORMATS = {"markdown", "html"}

SAMPLE_CSV_CONTENT = (
    "invoice_id,date,customer_id,product_id,qty,unit_price,cost_price,status,due_date,return_reason\n"
    "INV-9001,2026-12-30,C-08,P-101,3,1800000,1350000,paid,2026-12-30,\n"
    "INV-9002,2026-12-30,C-09,P-102,2,2400000,1800000,returned,2026-12-30,خرابی کابل شارژ داخل جعبه\n"
)


class ExecuteActionRequest(BaseModel):
    note: str = Field(default="")


class SimulateRequest(BaseModel):
    event_type: str


class UploadCsvTextRequest(BaseModel):
    csv_text: str


class AskRequest(BaseModel):
    question: str


class InvoiceEntryRequest(BaseModel):
    customer_id: str
    product_id: str
    qty: int
    unit_price: int
    status: str = Field(default="paid")
    return_reason: str = Field(default="")
    channel: str = Field(default="سایت شخصی")


class FeedbackEntryRequest(BaseModel):
    channel: str = Field(default="سایت شخصی")
    product_name: str = Field(default="")
    province: str = Field(default="تهران")
    rating: int
    category: str = Field(default="سایر نظرات")
    comment: str


class ReassignTeamTaskRequest(BaseModel):
    unit: str


class CheckEntryRequest(BaseModel):
    type: str
    amount: int
    due_in_days: int = Field(default=3)
    counterparty: str = Field(default="")


class InventoryEntryRequest(BaseModel):
    product_id: Optional[str] = Field(default=None)
    name: Optional[str] = Field(default=None)
    category: str = Field(default="لوازم جانبی")
    stock_delta: Optional[int] = Field(default=None)
    stock_qty: Optional[int] = Field(default=None)
    lead_time_days: int = Field(default=4)
    supplier_name: str = Field(default="تأمین‌کننده جدید")


class ShipmentEntryRequest(BaseModel):
    province: str
    city: str = Field(default="")
    carrier: str = Field(default="تیپاکس")
    customer_name: str
    product_name: str
    value_toman: int = Field(default=0)
    status: str = Field(default="in_transit")
    eta_days: int = Field(default=2)
    elapsed_days: int = Field(default=1)
    issue_note: str = Field(default="")
    weight_kg: float = Field(default=1.5)
    package_count: int = Field(default=1)
    packaging: str = Field(default="استاندارد")
    priority: str = Field(default="عادی")
    shipping_cost: int = Field(default=180_000)
    postal_code: str = Field(default="")
    receiver_phone: str = Field(default="")


class ShipmentUpdateRequest(BaseModel):
    status: Optional[str] = Field(default=None)
    carrier: Optional[str] = Field(default=None)
    issue_note: Optional[str] = Field(default=None)
    province: Optional[str] = Field(default=None)
    city: Optional[str] = Field(default=None)
    customer_name: Optional[str] = Field(default=None)
    product_name: Optional[str] = Field(default=None)
    value_toman: Optional[int] = Field(default=None)
    shipping_cost: Optional[int] = Field(default=None)
    weight_kg: Optional[float] = Field(default=None)
    package_count: Optional[int] = Field(default=None)
    packaging: Optional[str] = Field(default=None)
    priority: Optional[str] = Field(default=None)
    postal_code: Optional[str] = Field(default=None)
    receiver_phone: Optional[str] = Field(default=None)
    eta_days: Optional[int] = Field(default=None)
    elapsed_days: Optional[int] = Field(default=None)


app = FastAPI(
    title="ModirYar API",
    description="دستیار هوشمند مدیر کسب‌وکار (مدیر‌یار) — پروتوتایپ فاز ۱ (تلگرام در فاز ۲)",
    version="3.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

engine = BusinessEngine(data_dir=str(DATA_DIR))

app.mount(
    "/static",
    StaticFiles(directory=str(FRONTEND_DIR), check_dir=False),
    name="static",
)


def _is_not_found_message(msg: str) -> bool:
    lowered = msg.lower()
    return "not found" in lowered or "unknown" in lowered or "یافت نشد" in msg


def _serve_frontend_file(filename: str, media_type: Optional[str] = None) -> FileResponse:
    file_path = FRONTEND_DIR / filename
    if not file_path.is_file():
        raise HTTPException(status_code=404, detail=f"فایل رابط کاربری یافت نشد: {filename}")
    return FileResponse(path=str(file_path), media_type=media_type)


@app.get("/", include_in_schema=False)
def serve_index() -> FileResponse:
    return _serve_frontend_file("index.html", media_type="text/html; charset=utf-8")


@app.get("/styles.css", include_in_schema=False)
def serve_styles() -> FileResponse:
    return _serve_frontend_file("styles.css", media_type="text/css; charset=utf-8")


@app.get("/app.js", include_in_schema=False)
def serve_app_js() -> FileResponse:
    return _serve_frontend_file("app.js", media_type="application/javascript; charset=utf-8")


@app.get("/api/health")
def health_check() -> dict[str, Any]:
    return {"status": "ok", "telegram_enabled": False}


@app.get("/api/dashboard")
def get_dashboard(role: str = Query(default="ceo")) -> dict[str, Any]:
    normalized_role = role.strip().lower()
    if normalized_role not in VALID_ROLES:
        raise HTTPException(
            status_code=400,
            detail=f"نقش نامعتبر است. مقادیر مجاز: {sorted(VALID_ROLES)}",
        )
    try:
        return engine.get_dashboard(role=normalized_role)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/actions/{action_id}/execute")
def execute_action(
    action_id: str,
    payload: Optional[ExecuteActionRequest] = Body(default=None),
) -> dict[str, Any]:
    note = payload.note if payload is not None else ""
    try:
        return engine.execute_action(action_id, note=note)
    except (KeyError, LookupError) as exc:
        raise HTTPException(
            status_code=404,
            detail=f"اقدام با شناسه '{action_id}' یافت نشد.",
        ) from exc
    except ValueError as exc:
        msg = str(exc)
        if _is_not_found_message(msg):
            raise HTTPException(status_code=404, detail=msg) from exc
        raise HTTPException(status_code=400, detail=msg) from exc


@app.post("/api/entries/invoice")
def create_invoice_entry(payload: InvoiceEntryRequest) -> dict[str, Any]:
    customer_id = payload.customer_id.strip()
    product_id = payload.product_id.strip()
    status = payload.status.strip().lower()
    if not customer_id or not product_id:
        raise HTTPException(status_code=400, detail="شناسه مشتری و شناسه کالا الزامی است.")
    if payload.qty <= 0:
        raise HTTPException(status_code=400, detail="تعداد کالا باید بزرگ‌تر از صفر باشد.")
    if payload.unit_price <= 0:
        raise HTTPException(status_code=400, detail="قیمت واحد باید بزرگ‌تر از صفر باشد.")
    if status not in VALID_INVOICE_STATUSES:
        raise HTTPException(
            status_code=400,
            detail=f"وضعیت فاکتور نامعتبر است. مقادیر مجاز: {sorted(VALID_INVOICE_STATUSES)}",
        )
    try:
        return engine.add_invoice(
            customer_id=customer_id,
            product_id=product_id,
            qty=payload.qty,
            unit_price=payload.unit_price,
            status=status,
            return_reason=payload.return_reason.strip(),
            channel=payload.channel.strip() or "سایت شخصی",
        )
    except (ValueError, KeyError, LookupError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/entries/feedback")
def create_feedback_entry(payload: FeedbackEntryRequest) -> dict[str, Any]:
    comment = payload.comment.strip()
    if payload.rating < 1 or payload.rating > 5:
        raise HTTPException(status_code=400, detail="امتیاز بازخورد باید عددی بین ۱ تا ۵ باشد.")
    if not comment:
        raise HTTPException(status_code=400, detail="متن نظر یا شکایت مشتری نمی‌تواند خالی باشد.")
    try:
        return engine.add_feedback(
            channel=payload.channel.strip() or "سایت شخصی",
            product_name=payload.product_name.strip(),
            province=payload.province.strip() or "تهران",
            rating=payload.rating,
            category=payload.category.strip() or "سایر نظرات",
            comment=comment,
        )
    except (ValueError, KeyError, LookupError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/team/tasks/{task_id}/nudge")
def nudge_team_task(task_id: str) -> dict[str, Any]:
    try:
        return engine.nudge_team_task(task_id)
    except (KeyError, LookupError) as exc:
        raise HTTPException(
            status_code=404,
            detail=f"کار تیمی با شناسه '{task_id}' یافت نشد.",
        ) from exc
    except ValueError as exc:
        msg = str(exc)
        if _is_not_found_message(msg):
            raise HTTPException(status_code=404, detail=msg) from exc
        raise HTTPException(status_code=400, detail=msg) from exc


@app.post("/api/team/tasks/{task_id}/complete")
def complete_team_task(task_id: str) -> dict[str, Any]:
    try:
        return engine.complete_team_task(task_id)
    except (KeyError, LookupError) as exc:
        raise HTTPException(
            status_code=404,
            detail=f"کار تیمی با شناسه '{task_id}' یافت نشد.",
        ) from exc
    except ValueError as exc:
        msg = str(exc)
        if _is_not_found_message(msg):
            raise HTTPException(status_code=404, detail=msg) from exc
        raise HTTPException(status_code=400, detail=msg) from exc


@app.post("/api/team/tasks/{task_id}/reassign")
def reassign_team_task(task_id: str, payload: ReassignTeamTaskRequest) -> dict[str, Any]:
    unit = payload.unit.strip()
    if not unit:
        raise HTTPException(status_code=400, detail="نام واحد سازمانی مقصد الزامی است.")
    try:
        return engine.reassign_team_task(task_id, unit=unit)
    except (KeyError, LookupError) as exc:
        raise HTTPException(
            status_code=404,
            detail=f"کار تیمی با شناسه '{task_id}' یافت نشد.",
        ) from exc
    except ValueError as exc:
        msg = str(exc)
        if _is_not_found_message(msg):
            raise HTTPException(status_code=404, detail=msg) from exc
        raise HTTPException(status_code=400, detail=msg) from exc


@app.get("/api/report/executive")
def get_executive_report(
    format: str = Query(default="markdown"),
    download: bool = Query(default=False),
) -> Any:
    fmt = format.strip().lower()
    if fmt not in VALID_REPORT_FORMATS:
        raise HTTPException(
            status_code=400,
            detail=f"فرمت گزارش نامعتبر است. مقادیر مجاز: {sorted(VALID_REPORT_FORMATS)}",
        )
    try:
        report = engine.generate_executive_report(fmt=fmt)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    if download:
        return Response(
            content=report["content"].encode("utf-8"),
            media_type=report["content_type"],
            headers={
                "Content-Disposition": f'attachment; filename="{report["filename"]}"',
            },
        )
    return report


@app.post("/api/entries/check")
def create_check_entry(payload: CheckEntryRequest) -> dict[str, Any]:
    entry_type = payload.type.strip().lower()
    if entry_type not in VALID_CHECK_TYPES:
        raise HTTPException(
            status_code=400,
            detail=f"نوع تراکنش مالی نامعتبر است. مقادیر مجاز: {sorted(VALID_CHECK_TYPES)}",
        )
    if entry_type == "bank_adjustment":
        if payload.amount == 0:
            raise HTTPException(status_code=400, detail="مبلغ تعدیل موجودی بانک نمی‌تواند صفر باشد.")
    else:
        if payload.amount <= 0:
            raise HTTPException(status_code=400, detail="مبلغ چک باید بزرگ‌تر از صفر باشد.")
    try:
        return engine.add_check_or_cash(
            entry_type=entry_type,
            amount=payload.amount,
            due_in_days=payload.due_in_days,
            counterparty=payload.counterparty.strip(),
        )
    except (ValueError, KeyError, LookupError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/entries/inventory")
def upsert_inventory_entry(payload: InventoryEntryRequest) -> dict[str, Any]:
    product_id = payload.product_id.strip() if payload.product_id else None
    name = payload.name.strip() if payload.name else None
    if not product_id and not name:
        raise HTTPException(
            status_code=400,
            detail="برای ثبت یا ویرایش انبار باید شناسه کالا یا نام کالای جدید مشخص شود.",
        )
    if payload.stock_qty is not None and payload.stock_qty < 0:
        raise HTTPException(status_code=400, detail="موجودی کالا نمی‌تواند منفی باشد.")
    if payload.lead_time_days < 0:
        raise HTTPException(status_code=400, detail="زمان تأمین نمی‌تواند منفی باشد.")
    try:
        return engine.upsert_inventory(
            product_id=product_id,
            name=name,
            category=payload.category.strip() or "لوازم جانبی",
            stock_delta=payload.stock_delta,
            stock_qty=payload.stock_qty,
            lead_time_days=payload.lead_time_days,
            supplier_name=payload.supplier_name.strip() or "تأمین‌کننده جدید",
        )
    except (ValueError, KeyError, LookupError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/entries/shipment")
def create_shipment_entry(payload: ShipmentEntryRequest) -> dict[str, Any]:
    province = payload.province.strip()
    city = payload.city.strip()
    carrier = payload.carrier.strip()
    customer_name = payload.customer_name.strip()
    product_name = payload.product_name.strip()
    status = payload.status.strip().lower()

    if not all([province, carrier, customer_name, product_name]):
        raise HTTPException(
            status_code=400,
            detail="استان، شرکت ارسال، نام مشتری و نام کالا الزامی هستند.",
        )
    if payload.value_toman < 0:
        raise HTTPException(status_code=400, detail="ارزش مرسوله نمی‌تواند منفی باشد.")
    if payload.eta_days < 1 or payload.elapsed_days < 0:
        raise HTTPException(status_code=400, detail="مهلت تحویل باید حداقل ۱ روز و روزهای سپری‌شده غیرمنفی باشد.")
    if payload.weight_kg <= 0 or payload.package_count < 1 or payload.shipping_cost < 0:
        raise HTTPException(
            status_code=400,
            detail="وزن باید مثبت، تعداد بسته حداقل ۱ و هزینه ارسال غیرمنفی باشد.",
        )
    if status not in VALID_SHIPMENT_STATUSES:
        raise HTTPException(
            status_code=400,
            detail=f"وضعیت مرسوله نامعتبر است. مقادیر مجاز: {sorted(VALID_SHIPMENT_STATUSES)}",
        )
    try:
        return engine.add_shipment(
            province=province,
            city=city,
            carrier=carrier,
            customer_name=customer_name,
            product_name=product_name,
            value_toman=payload.value_toman,
            status=status,
            eta_days=payload.eta_days,
            elapsed_days=payload.elapsed_days,
            issue_note=payload.issue_note.strip(),
            weight_kg=payload.weight_kg,
            package_count=payload.package_count,
            packaging=payload.packaging.strip() or "استاندارد",
            priority=payload.priority.strip() or "عادی",
            shipping_cost=payload.shipping_cost,
            postal_code=payload.postal_code.strip(),
            receiver_phone=payload.receiver_phone.strip(),
        )
    except (ValueError, KeyError, LookupError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.patch("/api/shipments/{shipment_id}")
def update_shipment(
    shipment_id: str,
    payload: ShipmentUpdateRequest,
) -> dict[str, Any]:
    status = payload.status.strip().lower() if payload.status is not None else None
    carrier = payload.carrier.strip() if payload.carrier is not None else None
    issue_note = payload.issue_note.strip() if payload.issue_note is not None else None
    province = payload.province.strip() if payload.province is not None else None
    city = payload.city.strip() if payload.city is not None else None
    customer_name = payload.customer_name.strip() if payload.customer_name is not None else None
    product_name = payload.product_name.strip() if payload.product_name is not None else None
    packaging = payload.packaging.strip() if payload.packaging is not None else None
    priority = payload.priority.strip() if payload.priority is not None else None
    postal_code = payload.postal_code.strip() if payload.postal_code is not None else None
    receiver_phone = payload.receiver_phone.strip() if payload.receiver_phone is not None else None

    if status is not None and status not in VALID_SHIPMENT_STATUSES:
        raise HTTPException(
            status_code=400,
            detail=f"وضعیت مرسوله نامعتبر است. مقادیر مجاز: {sorted(VALID_SHIPMENT_STATUSES)}",
        )
    if payload.value_toman is not None and payload.value_toman < 0:
        raise HTTPException(status_code=400, detail="ارزش مرسوله نمی‌تواند منفی باشد.")
    if payload.shipping_cost is not None and payload.shipping_cost < 0:
        raise HTTPException(status_code=400, detail="هزینه ارسال نمی‌تواند منفی باشد.")
    if payload.weight_kg is not None and payload.weight_kg <= 0:
        raise HTTPException(status_code=400, detail="وزن مرسوله باید بزرگ‌تر از صفر باشد.")
    if payload.package_count is not None and payload.package_count < 1:
        raise HTTPException(status_code=400, detail="تعداد بسته باید حداقل ۱ باشد.")
    if payload.eta_days is not None and payload.eta_days < 1:
        raise HTTPException(status_code=400, detail="مهلت تحویل باید حداقل ۱ روز باشد.")
    if payload.elapsed_days is not None and payload.elapsed_days < 0:
        raise HTTPException(status_code=400, detail="روزهای سپری‌شده نمی‌تواند منفی باشد.")

    try:
        return engine.update_shipment(
            shipment_id,
            status=status,
            carrier=carrier,
            issue_note=issue_note,
            province=province,
            city=city,
            customer_name=customer_name,
            product_name=product_name,
            value_toman=payload.value_toman,
            shipping_cost=payload.shipping_cost,
            weight_kg=payload.weight_kg,
            package_count=payload.package_count,
            packaging=packaging,
            priority=priority,
            postal_code=postal_code,
            receiver_phone=receiver_phone,
            eta_days=payload.eta_days,
            elapsed_days=payload.elapsed_days,
        )
    except (KeyError, LookupError) as exc:
        raise HTTPException(
            status_code=404,
            detail=f"مرسوله با شناسه '{shipment_id}' یافت نشد.",
        ) from exc
    except ValueError as exc:
        msg = str(exc)
        if _is_not_found_message(msg):
            raise HTTPException(status_code=404, detail=msg) from exc
        raise HTTPException(status_code=400, detail=msg) from exc


@app.patch("/api/checks/{check_id}/settle")
def settle_check(check_id: str) -> dict[str, Any]:
    try:
        return engine.settle_check(check_id)
    except (KeyError, LookupError) as exc:
        raise HTTPException(
            status_code=404,
            detail=f"چک با شناسه '{check_id}' یافت نشد.",
        ) from exc
    except ValueError as exc:
        msg = str(exc)
        if _is_not_found_message(msg):
            raise HTTPException(status_code=404, detail=msg) from exc
        raise HTTPException(status_code=400, detail=msg) from exc


@app.patch("/api/invoices/{invoice_id}/pay")
def pay_invoice(invoice_id: str) -> dict[str, Any]:
    try:
        return engine.pay_invoice(invoice_id)
    except (KeyError, LookupError) as exc:
        raise HTTPException(
            status_code=404,
            detail=f"فاکتور با شناسه '{invoice_id}' یافت نشد.",
        ) from exc
    except ValueError as exc:
        msg = str(exc)
        if _is_not_found_message(msg):
            raise HTTPException(status_code=404, detail=msg) from exc
        raise HTTPException(status_code=400, detail=msg) from exc


@app.post("/api/messages/read-all")
def mark_all_messages_read() -> dict[str, Any]:
    return engine.mark_all_messages_read()


@app.post("/api/messages/{message_id}/read")
def mark_message_read(message_id: str) -> dict[str, Any]:
    try:
        return engine.mark_message_read(message_id)
    except (KeyError, LookupError) as exc:
        raise HTTPException(
            status_code=404,
            detail=f"پیام با شناسه '{message_id}' یافت نشد.",
        ) from exc
    except ValueError as exc:
        msg = str(exc)
        if _is_not_found_message(msg):
            raise HTTPException(status_code=404, detail=msg) from exc
        raise HTTPException(status_code=400, detail=msg) from exc


@app.post("/api/simulate")
def simulate_event(payload: SimulateRequest) -> dict[str, Any]:
    event_type = payload.event_type.strip()
    if event_type not in VALID_SIMULATE_EVENTS:
        raise HTTPException(
            status_code=400,
            detail=f"نوع رویداد شبیه‌سازی نامعتبر است. مقادیر مجاز: {sorted(VALID_SIMULATE_EVENTS)}",
        )
    try:
        return engine.simulate_event(event_type)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


def _ingest_csv_text(csv_text: str) -> dict[str, Any]:
    if not csv_text or not csv_text.strip():
        raise HTTPException(status_code=400, detail="محتوای فایل CSV خالی است.")
    try:
        return engine.upload_sales_csv(csv_text)
    except HTTPException:
        raise
    except (ValueError, KeyError, csv.Error) as exc:
        raise HTTPException(status_code=400, detail=f"ساختار CSV نامعتبر است: {exc}") from exc
    except Exception as exc:
        exc_name = type(exc).__name__
        if exc_name in {"EmptyDataError", "ParserError"}:
            raise HTTPException(status_code=400, detail=f"خطا در خواندن CSV: {exc}") from exc
        raise HTTPException(status_code=400, detail=f"خطا در پردازش CSV: {exc}") from exc


@app.post("/api/upload-csv")
async def upload_csv(request: Request) -> dict[str, Any]:
    content_type = (request.headers.get("content-type") or "").lower()
    csv_text: Optional[str] = None

    if "multipart/form-data" in content_type:
        try:
            form = await request.form()
        except Exception as exc:
            raise HTTPException(status_code=400, detail=f"فرم آپلود نامعتبر است: {exc}") from exc

        upload = form.get("file")
        if upload is None:
            for value in form.values():
                if hasattr(value, "read"):
                    upload = value
                    break
        if upload is None:
            text_field = form.get("csv_text")
            if isinstance(text_field, str):
                csv_text = text_field
            else:
                raise HTTPException(status_code=400, detail="فایل CSV در فیلد 'file' ارسال نشده است.")
        elif hasattr(upload, "read"):
            raw_bytes = await upload.read()
            try:
                csv_text = raw_bytes.decode("utf-8-sig")
            except UnicodeDecodeError as exc:
                raise HTTPException(
                    status_code=400,
                    detail="کدگذاری فایل CSV باید UTF-8 باشد.",
                ) from exc
        elif isinstance(upload, str):
            csv_text = upload
    elif "application/json" in content_type:
        try:
            body = await request.json()
        except Exception as exc:
            raise HTTPException(status_code=400, detail=f"بدنه JSON نامعتبر است: {exc}") from exc
        if not isinstance(body, dict) or not isinstance(body.get("csv_text"), str):
            raise HTTPException(status_code=400, detail="فیلد 'csv_text' در بدنه JSON الزامی است.")
        csv_text = body["csv_text"]
    else:
        raw_bytes = await request.body()
        if not raw_bytes:
            raise HTTPException(status_code=400, detail="داده‌ای برای بارگذاری CSV ارسال نشده است.")
        try:
            decoded = raw_bytes.decode("utf-8-sig")
        except UnicodeDecodeError as exc:
            raise HTTPException(status_code=400, detail="کدگذاری محتوای ارسالی نامعتبر است.") from exc
        if decoded.lstrip().startswith("{"):
            try:
                parsed = json.loads(decoded)
                if isinstance(parsed, dict) and isinstance(parsed.get("csv_text"), str):
                    csv_text = parsed["csv_text"]
                else:
                    raise HTTPException(status_code=400, detail="فیلد 'csv_text' نامعتبر است.")
            except HTTPException:
                raise
            except Exception as exc:
                raise HTTPException(status_code=400, detail=f"بدنه JSON نامعتبر است: {exc}") from exc
        else:
            csv_text = decoded

    return _ingest_csv_text(csv_text or "")


@app.post("/api/upload-csv-text")
def upload_csv_text(payload: UploadCsvTextRequest) -> dict[str, Any]:
    return _ingest_csv_text(payload.csv_text)


@app.post("/api/ask")
def ask_assistant(payload: AskRequest) -> dict[str, Any]:
    question = payload.question.strip()
    if not question:
        raise HTTPException(status_code=400, detail="متن سوال نمی‌تواند خالی باشد.")
    return engine.ask_assistant(question)


@app.post("/api/reset")
def reset_demo() -> dict[str, Any]:
    return engine.reset()


@app.get("/api/sample-csv")
def download_sample_csv() -> Response:
    return Response(
        content=SAMPLE_CSV_CONTENT.encode("utf-8"),
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": 'attachment; filename="sample_sales_invoices.csv"',
        },
    )
