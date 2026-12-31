"""Pydantic v2 request and response schemas for ModirYar (مدیر‌یار) V2."""

from __future__ import annotations

from typing import Literal, Optional

from pydantic import BaseModel, Field


DepartmentType = Literal["finance", "inventory", "sales", "customers", "logistics"]
SeverityType = Literal["critical", "warning", "info"]
PriorityType = Literal["P0", "P1", "P2"]
ActionKindType = Literal["sms_draft", "po_draft", "delegate", "discount_campaign"]
ActionStatusType = Literal["pending", "done"]
RoleType = Literal["ceo", "finance", "inventory", "logistics"]
EventType = Literal["returns_spike", "stock_drain", "new_payable_check"]
ShipmentStatusType = Literal["delivered", "in_transit", "delayed", "issue", "returned"]
RiskLevelType = Literal["critical", "warning", "ok"]
InventoryStatusType = Literal["critical", "warning", "dead_stock", "healthy"]


class HealthScores(BaseModel):
    overall: int = Field(..., ge=0, le=100)
    cashflow: int = Field(..., ge=0, le=100)
    inventory: int = Field(..., ge=0, le=100)
    sales: int = Field(..., ge=0, le=100)
    customers: int = Field(..., ge=0, le=100)
    logistics: int = Field(..., ge=0, le=100)


class DashboardKPIs(BaseModel):
    yesterday_sales: int
    sales_change_pct: float
    week_sales: int
    estimated_net_profit_week: int
    bank_balance: int
    upcoming_checks_7d: int
    overdue_receivables: int
    return_rate_pct: float
    low_stock_count: int
    churn_risk_count: int


class MorningBrief(BaseModel):
    headline: str
    summary_lines: list[str]
    top_win: str
    top_risk: str


class DailySalesPoint(BaseModel):
    date: str
    sales: int
    returns: int


class DepartmentRiskPoint(BaseModel):
    department: str
    label: str
    score: int = Field(..., ge=0, le=100)


class DashboardCharts(BaseModel):
    daily_sales: list[DailySalesPoint]
    department_risk: list[DepartmentRiskPoint]


class AlertItem(BaseModel):
    id: str
    department: DepartmentType
    department_label: str
    severity: SeverityType
    title: str
    description: str
    root_cause: str
    impact_toman: int
    days_left: Optional[int] = None
    related_action_id: Optional[str] = None


class ActionItem(BaseModel):
    id: str
    priority: PriorityType
    priority_label: str
    department: DepartmentType
    department_label: str
    title: str
    why: str
    impact_toman: int
    assignee: str
    action_type: ActionKindType
    draft_title: str
    draft_content: str
    status: ActionStatusType
    note: str = ""


class ProactiveMessage(BaseModel):
    id: str
    time: str
    department: DepartmentType
    department_label: str
    severity: SeverityType
    title: str
    body: str
    suggested_fix: str
    related_action_id: Optional[str] = None
    read: bool = False


class ShipmentSummary(BaseModel):
    total: int
    delivered: int
    in_transit: int
    delayed: int
    issue: int
    returned: int
    on_time_rate_pct: float
    avg_delivery_days: float


class ProvinceShipmentStat(BaseModel):
    province: str
    city: str
    map_x: float
    map_y: float
    total: int
    delayed_or_issue: int
    returned: int
    avg_days: float
    risk_level: RiskLevelType
    probable_causes: list[str]
    recommended_action: str


class MapProvinceGeo(BaseModel):
    name_fa: str
    name_en: str
    d: str
    label_x: float
    label_y: float


class MapWaterLabel(BaseModel):
    label: str
    x: float
    y: float


class MapHub(BaseModel):
    city: str
    x: float
    y: float


class MapCoord(BaseModel):
    x: float
    y: float


class IranMapGeo(BaseModel):
    viewBox: str
    provinces: list[MapProvinceGeo]
    water_labels: list[MapWaterLabel]
    hub: MapHub
    city_coords: dict[str, MapCoord]


class CarrierStat(BaseModel):
    carrier: str
    total: int
    issue_rate_pct: float
    avg_days: float


class AllProvinceOption(BaseModel):
    province: str
    default_city: str
    x: float
    y: float


class ShipmentItem(BaseModel):
    shipment_id: str
    tracking_code: str
    date: str
    origin_city: str
    province: str
    city: str
    carrier: str
    customer_name: str
    product_name: str
    value_toman: int
    status: ShipmentStatusType
    status_label: str
    eta_days: int
    elapsed_days: int
    issue_note: str = ""
    weight_kg: float = 1.5
    package_count: int = 1
    packaging: str = "استاندارد"
    priority: str = "عادی"
    shipping_cost: int = 180_000
    postal_code: str = ""
    receiver_phone: str = ""


class BottleneckDiagnosis(BaseModel):
    id: str
    province: str
    city: str
    severity: SeverityType
    title: str
    probable_cause: str
    evidence: str
    recommendation: str


class ShipmentsDashboard(BaseModel):
    summary: ShipmentSummary
    provinces: list[ProvinceShipmentStat]
    all_provinces: list[AllProvinceOption] = Field(default_factory=list)
    carrier_stats: list[CarrierStat]
    items: list[ShipmentItem]
    bottleneck_diagnoses: list[BottleneckDiagnosis]
    map_geo: Optional[IranMapGeo] = None


class InventoryRecordItem(BaseModel):
    product_id: str
    name: str
    category: str
    stock_qty: int
    lead_time_days: int
    supplier_name: str
    daily_velocity: float
    days_of_cover: Optional[float] = None
    status: InventoryStatusType


class CheckRecordItem(BaseModel):
    id: str
    type: str
    type_label: str
    amount: int
    due_date: str
    days_left: int
    counterparty: str
    status: str


class OverdueInvoiceRecordItem(BaseModel):
    invoice_id: str
    date: str
    customer_name: str
    product_name: str
    amount: int
    due_date: str
    days_overdue: int


class CustomerRecordItem(BaseModel):
    customer_id: str
    name: str
    tier: str
    phone: str


class ProductRecordItem(BaseModel):
    product_id: str
    name: str
    default_price: int
    default_cost: int


class DashboardRecords(BaseModel):
    inventory: list[InventoryRecordItem]
    checks: list[CheckRecordItem]
    overdue_invoices: list[OverdueInvoiceRecordItem]
    customers: list[CustomerRecordItem]
    products: list[ProductRecordItem]


class DashboardSettings(BaseModel):
    hesabfa_mode: str = "sample_sync"
    telegram_enabled: bool = False
    telegram_status_label: str = "فاز ۲ — فعلاً غیرفعال (ذخیره‌شده برای مرحله بعد)"


class EventLogItem(BaseModel):
    time: str
    message: str


class DashboardResponse(BaseModel):
    business_name: str
    report_date_jalali: str
    role: RoleType
    health: HealthScores
    kpis: DashboardKPIs
    morning_brief: MorningBrief
    charts: DashboardCharts
    alerts: list[AlertItem]
    actions: list[ActionItem]
    messages: list[ProactiveMessage]
    unread_messages_count: int
    shipments: ShipmentsDashboard
    records: DashboardRecords
    settings: DashboardSettings
    event_log: list[EventLogItem]


# --- Requests & Mutation Responses ---


class ExecuteActionRequest(BaseModel):
    note: str = ""


class SimulateEventRequest(BaseModel):
    event_type: str


class SimulateEventResponse(BaseModel):
    event_label: str
    new_messages: list[ProactiveMessage] = Field(default_factory=list)
    dashboard: DashboardResponse


class UploadCsvTextRequest(BaseModel):
    csv_text: str


class UploadCsvResponse(BaseModel):
    rows_added: int
    new_messages: list[ProactiveMessage] = Field(default_factory=list)
    dashboard: DashboardResponse


class MutationResponse(BaseModel):
    message: str
    new_messages: list[ProactiveMessage] = Field(default_factory=list)
    dashboard: DashboardResponse


class AddInvoiceRequest(BaseModel):
    customer_id: str
    product_id: str
    qty: int
    unit_price: int
    status: str = "paid"
    return_reason: str = ""


class AddCheckRequest(BaseModel):
    type: str
    amount: int
    due_in_days: int = 3
    counterparty: str = ""


class UpsertInventoryRequest(BaseModel):
    product_id: Optional[str] = None
    name: Optional[str] = None
    category: str = "لوازم جانبی"
    stock_delta: Optional[int] = None
    stock_qty: Optional[int] = None
    lead_time_days: int = 4
    supplier_name: str = "تأمین‌کننده جدید"


class AddShipmentRequest(BaseModel):
    province: str
    city: str = ""
    carrier: str
    customer_name: str
    product_name: str
    value_toman: int
    status: str = "in_transit"
    eta_days: int = 2
    elapsed_days: int = 1
    issue_note: str = ""
    weight_kg: float = 1.5
    package_count: int = 1
    packaging: str = "استاندارد"
    priority: str = "عادی"
    shipping_cost: int = 180_000
    postal_code: str = ""
    receiver_phone: str = ""


class UpdateShipmentRequest(BaseModel):
    status: Optional[str] = None
    carrier: Optional[str] = None
    issue_note: Optional[str] = None
    province: Optional[str] = None
    city: Optional[str] = None
    customer_name: Optional[str] = None
    product_name: Optional[str] = None
    value_toman: Optional[int] = None
    shipping_cost: Optional[int] = None
    weight_kg: Optional[float] = None
    package_count: Optional[int] = None
    packaging: Optional[str] = None
    priority: Optional[str] = None
    postal_code: Optional[str] = None
    receiver_phone: Optional[str] = None
    eta_days: Optional[int] = None
    elapsed_days: Optional[int] = None


class AskAssistantRequest(BaseModel):
    question: str


class SupportingMetric(BaseModel):
    label: str
    value: str


class AskAssistantResponse(BaseModel):
    answer: str
    supporting_metrics: list[SupportingMetric]
    suggested_action_id: Optional[str] = None


class HealthCheckResponse(BaseModel):
    status: str = "ok"
    telegram_enabled: bool = False
