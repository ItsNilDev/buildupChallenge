"""Operational ERP, 31-Province Iran Logistics, Finance/Checks, Inventory & Entry Studio routes.

Fused cleanly from ModirYar prototype (`feat/modiryar-prototype`) into the unified FastAPI backend.
"""

from __future__ import annotations

import csv
import json
from pathlib import Path
from typing import Any, Optional

from fastapi import APIRouter, Body, HTTPException, Query, Request
from fastapi.responses import Response
from pydantic import BaseModel, Field

from .ops_engine import BusinessEngine

OPS_DATA_DIR = Path(__file__).resolve().parent / "ops_data"
ops_engine = BusinessEngine(data_dir=str(OPS_DATA_DIR))

router = APIRouter(tags=["ModirYar Operations"])

VALID_ROLES = {"ceo", "finance", "inventory", "logistics"}
VALID_SIMULATE_EVENTS = {"returns_spike", "stock_drain", "new_payable_check"}
VALID_INVOICE_STATUSES = {"paid", "unpaid", "returned"}
VALID_CHECK_TYPES = {"payable_check", "receivable_check", "bank_adjustment"}
VALID_SHIPMENT_STATUSES = {"delivered", "in_transit", "delayed", "issue", "returned"}

SAMPLE_CSV_CONTENT = (
    "invoice_id,date,customer_id,product_id,qty,unit_price,cost_price,status,due_date,return_reason\n"
    "INV-9001,2026-12-30,C-08,P-101,3,1800000,1350000,paid,2026-12-30,\n"
    "INV-9002,2026-12-30,C-09,P-102,2,2400000,1800000,returned,2026-12-30,خرابی کابل شارژ داخل جعبه\n"
)


class OpsExecuteActionRequest(BaseModel):
    note: str = Field(default="")


class OpsSimulateRequest(BaseModel):
    event_type: str


class OpsUploadCsvTextRequest(BaseModel):
    csv_text: str


class OpsAskRequest(BaseModel):
    question: str


class InvoiceEntryRequest(BaseModel):
    customer_id: str
    product_id: str
    qty: int
    unit_price: int
    status: str = Field(default="paid")
    return_reason: str = Field(default="")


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


def _is_not_found_message(msg: str) -> bool:
    lowered = msg.lower()
    return "not found" in lowered or "unknown" in lowered or "یافت نشد" in msg


def build_ops_context_snapshot() -> dict[str, Any]:
    """Build a compact operational snapshot for the Smart Analyst LLM and fallback."""
    dash = ops_engine.get_dashboard(role="ceo")
    kpis = dash.get("kpis", {})
    ship = dash.get("shipments", {})
    ship_sum = ship.get("summary", {})
    bottlenecks = ship.get("bottleneck_diagnoses", [])[:4]
    records = dash.get("records", {})
    low_inv = [
        it for it in records.get("inventory", [])
        if it.get("status") in {"critical", "warning"}
    ][:4]
    pending_checks = [
        c for c in records.get("checks", [])
        if c.get("type") == "payable_check" and c.get("status") == "pending"
    ][:4]
    return {
        "business_name": dash.get("business_name"),
        "kpis": kpis,
        "shipments_summary": ship_sum,
        "bottlenecks": [
            {"province": b.get("province"), "title": b.get("title"), "cause": b.get("probable_cause"), "rec": b.get("recommendation")}
            for b in bottlenecks
        ],
        "low_stock": [
            {"name": i.get("name"), "stock": i.get("stock_qty"), "days_cover": i.get("days_of_cover")}
            for i in low_inv
        ],
        "pending_checks": [
            {"counterparty": c.get("counterparty"), "amount": c.get("amount"), "days_left": c.get("days_left")}
            for c in pending_checks
        ],
        "unread_messages": dash.get("unread_messages_count", 0),
        "ask_fallback": ops_engine.ask_assistant,
    }


@router.get("/api/dashboard")
def get_ops_dashboard(role: str = Query(default="ceo")) -> dict[str, Any]:
    normalized_role = role.strip().lower()
    if normalized_role not in VALID_ROLES:
        raise HTTPException(
            status_code=400,
            detail=f"نقش نامعتبر است. مقادیر مجاز: {sorted(VALID_ROLES)}",
        )
    try:
        return ops_engine.get_dashboard(role=normalized_role)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/api/actions/{action_id}/execute")
@router.post("/api/ops/actions/{action_id}/execute")
def execute_ops_action(
    action_id: str,
    payload: Optional[OpsExecuteActionRequest] = Body(default=None),
) -> dict[str, Any]:
    note = payload.note if payload is not None else ""
    try:
        return ops_engine.execute_action(action_id, note=note)
    except (KeyError, LookupError) as exc:
        raise HTTPException(status_code=404, detail=f"اقدام با شناسه '{action_id}' یافت نشد.") from exc
    except ValueError as exc:
        msg = str(exc)
        if _is_not_found_message(msg):
            raise HTTPException(status_code=404, detail=msg) from exc
        raise HTTPException(status_code=400, detail=msg) from exc


@router.post("/api/entries/invoice")
def create_invoice_entry(payload: InvoiceEntryRequest) -> dict[str, Any]:
    customer_id = payload.customer_id.strip()
    product_id = payload.product_id.strip()
    status = payload.status.strip().lower()
    if not customer_id or not product_id:
        raise HTTPException(status_code=400, detail="شناسه مشتری و شناسه کالا الزامی است.")
    if payload.qty <= 0 or payload.unit_price <= 0:
        raise HTTPException(status_code=400, detail="تعداد و قیمت واحد باید بزرگ‌تر از صفر باشد.")
    if status not in VALID_INVOICE_STATUSES:
        raise HTTPException(status_code=400, detail=f"وضعیت فاکتور نامعتبر است: {sorted(VALID_INVOICE_STATUSES)}")
    try:
        return ops_engine.add_invoice(
            customer_id=customer_id,
            product_id=product_id,
            qty=payload.qty,
            unit_price=payload.unit_price,
            status=status,
            return_reason=payload.return_reason.strip(),
        )
    except (ValueError, KeyError, LookupError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/api/entries/check")
def create_check_entry(payload: CheckEntryRequest) -> dict[str, Any]:
    entry_type = payload.type.strip().lower()
    if entry_type not in VALID_CHECK_TYPES:
        raise HTTPException(status_code=400, detail=f"نوع تراکنش مالی نامعتبر است: {sorted(VALID_CHECK_TYPES)}")
    if entry_type == "bank_adjustment":
        if payload.amount == 0:
            raise HTTPException(status_code=400, detail="مبلغ تعدیل موجودی بانک نمی‌تواند صفر باشد.")
    elif payload.amount <= 0:
        raise HTTPException(status_code=400, detail="مبلغ چک باید بزرگ‌تر از صفر باشد.")
    try:
        return ops_engine.add_check_or_cash(
            entry_type=entry_type,
            amount=payload.amount,
            due_in_days=payload.due_in_days,
            counterparty=payload.counterparty.strip(),
        )
    except (ValueError, KeyError, LookupError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/api/entries/inventory")
def upsert_inventory_entry(payload: InventoryEntryRequest) -> dict[str, Any]:
    product_id = payload.product_id.strip() if payload.product_id else None
    name = payload.name.strip() if payload.name else None
    if not product_id and not name:
        raise HTTPException(status_code=400, detail="شناسه کالا یا نام کالای جدید الزامی است.")
    if payload.stock_qty is not None and payload.stock_qty < 0:
        raise HTTPException(status_code=400, detail="موجودی کالا نمی‌تواند منفی باشد.")
    try:
        return ops_engine.upsert_inventory(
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


@router.post("/api/entries/shipment")
def create_shipment_entry(payload: ShipmentEntryRequest) -> dict[str, Any]:
    province = payload.province.strip()
    city = payload.city.strip()
    carrier = payload.carrier.strip()
    customer_name = payload.customer_name.strip()
    product_name = payload.product_name.strip()
    status = payload.status.strip().lower()
    if not all([province, carrier, customer_name, product_name]):
        raise HTTPException(status_code=400, detail="استان، شرکت ارسال، نام مشتری و نام کالا الزامی هستند.")
    if status not in VALID_SHIPMENT_STATUSES:
        raise HTTPException(status_code=400, detail=f"وضعیت مرسوله نامعتبر است: {sorted(VALID_SHIPMENT_STATUSES)}")
    try:
        return ops_engine.add_shipment(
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


@router.patch("/api/shipments/{shipment_id}")
def update_shipment(shipment_id: str, payload: ShipmentUpdateRequest) -> dict[str, Any]:
    status = payload.status.strip().lower() if payload.status is not None else None
    if status is not None and status not in VALID_SHIPMENT_STATUSES:
        raise HTTPException(status_code=400, detail=f"وضعیت مرسوله نامعتبر است: {sorted(VALID_SHIPMENT_STATUSES)}")
    try:
        return ops_engine.update_shipment(
            shipment_id,
            status=status,
            carrier=payload.carrier.strip() if payload.carrier is not None else None,
            issue_note=payload.issue_note.strip() if payload.issue_note is not None else None,
            province=payload.province.strip() if payload.province is not None else None,
            city=payload.city.strip() if payload.city is not None else None,
            customer_name=payload.customer_name.strip() if payload.customer_name is not None else None,
            product_name=payload.product_name.strip() if payload.product_name is not None else None,
            value_toman=payload.value_toman,
            shipping_cost=payload.shipping_cost,
            weight_kg=payload.weight_kg,
            package_count=payload.package_count,
            packaging=payload.packaging.strip() if payload.packaging is not None else None,
            priority=payload.priority.strip() if payload.priority is not None else None,
            postal_code=payload.postal_code.strip() if payload.postal_code is not None else None,
            receiver_phone=payload.receiver_phone.strip() if payload.receiver_phone is not None else None,
            eta_days=payload.eta_days,
            elapsed_days=payload.elapsed_days,
        )
    except (KeyError, LookupError) as exc:
        raise HTTPException(status_code=404, detail=f"مرسوله با شناسه '{shipment_id}' یافت نشد.") from exc
    except ValueError as exc:
        msg = str(exc)
        if _is_not_found_message(msg):
            raise HTTPException(status_code=404, detail=msg) from exc
        raise HTTPException(status_code=400, detail=msg) from exc


@router.patch("/api/checks/{check_id}/settle")
def settle_check(check_id: str) -> dict[str, Any]:
    try:
        return ops_engine.settle_check(check_id)
    except (KeyError, LookupError) as exc:
        raise HTTPException(status_code=404, detail=f"چک با شناسه '{check_id}' یافت نشد.") from exc
    except ValueError as exc:
        msg = str(exc)
        if _is_not_found_message(msg):
            raise HTTPException(status_code=404, detail=msg) from exc
        raise HTTPException(status_code=400, detail=msg) from exc


@router.patch("/api/invoices/{invoice_id}/pay")
def pay_invoice(invoice_id: str) -> dict[str, Any]:
    try:
        return ops_engine.pay_invoice(invoice_id)
    except (KeyError, LookupError) as exc:
        raise HTTPException(status_code=404, detail=f"فاکتور با شناسه '{invoice_id}' یافت نشد.") from exc
    except ValueError as exc:
        msg = str(exc)
        if _is_not_found_message(msg):
            raise HTTPException(status_code=404, detail=msg) from exc
        raise HTTPException(status_code=400, detail=msg) from exc


@router.post("/api/messages/read-all")
def mark_all_messages_read() -> dict[str, Any]:
    return ops_engine.mark_all_messages_read()


@router.post("/api/messages/{message_id}/read")
def mark_message_read(message_id: str) -> dict[str, Any]:
    try:
        return ops_engine.mark_message_read(message_id)
    except (KeyError, LookupError) as exc:
        raise HTTPException(status_code=404, detail=f"پیام با شناسه '{message_id}' یافت نشد.") from exc
    except ValueError as exc:
        msg = str(exc)
        if _is_not_found_message(msg):
            raise HTTPException(status_code=404, detail=msg) from exc
        raise HTTPException(status_code=400, detail=msg) from exc


@router.post("/api/simulate")
def simulate_ops_event(payload: OpsSimulateRequest) -> dict[str, Any]:
    event_type = payload.event_type.strip()
    if event_type not in VALID_SIMULATE_EVENTS:
        raise HTTPException(status_code=400, detail=f"نوع رویداد نامعتبر است: {sorted(VALID_SIMULATE_EVENTS)}")
    try:
        return ops_engine.simulate_event(event_type)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


def _ingest_csv_text(csv_text: str) -> dict[str, Any]:
    if not csv_text or not csv_text.strip():
        raise HTTPException(status_code=400, detail="محتوای فایل CSV خالی است.")
    try:
        return ops_engine.upload_sales_csv(csv_text)
    except (ValueError, KeyError, csv.Error) as exc:
        raise HTTPException(status_code=400, detail=f"ساختار CSV نامعتبر است: {exc}") from exc
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"خطا در پردازش CSV: {exc}") from exc


@router.post("/api/upload-csv")
async def upload_ops_csv(request: Request) -> dict[str, Any]:
    content_type = (request.headers.get("content-type") or "").lower()
    csv_text: Optional[str] = None
    if "multipart/form-data" in content_type:
        form = await request.form()
        upload = form.get("file") or next((v for v in form.values() if hasattr(v, "read")), None)
        if upload is None:
            text_field = form.get("csv_text")
            if isinstance(text_field, str):
                csv_text = text_field
            else:
                raise HTTPException(status_code=400, detail="فایل CSV ارسال نشده است.")
        elif hasattr(upload, "read"):
            raw_bytes = await upload.read()
            csv_text = raw_bytes.decode("utf-8-sig")
        elif isinstance(upload, str):
            csv_text = upload
    elif "application/json" in content_type:
        body = await request.json()
        csv_text = body.get("csv_text") if isinstance(body, dict) else None
    else:
        raw = await request.body()
        decoded = raw.decode("utf-8-sig")
        if decoded.lstrip().startswith("{"):
            csv_text = json.loads(decoded).get("csv_text")
        else:
            csv_text = decoded
    return _ingest_csv_text(csv_text or "")


@router.post("/api/upload-csv-text")
def upload_ops_csv_text(payload: OpsUploadCsvTextRequest) -> dict[str, Any]:
    return _ingest_csv_text(payload.csv_text)


@router.post("/api/ask")
def ask_ops_assistant(payload: OpsAskRequest) -> dict[str, Any]:
    question = payload.question.strip()
    if not question:
        raise HTTPException(status_code=400, detail="متن سؤال نمی‌تواند خالی باشد.")
    return ops_engine.ask_assistant(question)


@router.post("/api/reset")
def reset_ops_demo() -> dict[str, Any]:
    return ops_engine.reset()


@router.get("/api/sample-csv")
def download_ops_sample_csv() -> Response:
    return Response(
        content=SAMPLE_CSV_CONTENT.encode("utf-8"),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="sample_sales_invoices.csv"'},
    )
