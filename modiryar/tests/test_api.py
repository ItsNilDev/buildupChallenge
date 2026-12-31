"""Comprehensive V2 QA & Integration Verification suite for ModirYar (مدیر‌یار)."""

from __future__ import annotations

import csv
import json
import re
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

from fastapi.testclient import TestClient

MODIRYAR_DIR = Path(__file__).resolve().parent.parent
WORKSPACE_DIR = MODIRYAR_DIR.parent
DATA_DIR = MODIRYAR_DIR / "data"
FRONTEND_DIR = MODIRYAR_DIR / "frontend"
BACKEND_DIR = MODIRYAR_DIR / "backend"

if str(MODIRYAR_DIR) not in sys.path:
    sys.path.insert(0, str(MODIRYAR_DIR))

from backend.main import app  # noqa: E402
from backend.models import (  # noqa: E402
    AskAssistantResponse,
    DashboardResponse,
    ExecutiveReportResponse,
    HealthCheckResponse,
    MutationResponse,
    SimulateEventResponse,
    UploadCsvResponse,
)

client = TestClient(app)


def assert_js_dashboard_contract(data: dict, expected_role: str) -> None:
    """Validate Pydantic V2 schema and every field accessed by frontend/app.js."""
    parsed = DashboardResponse.model_validate(data)
    assert parsed.role == expected_role

    # Pure JSON serializability (no numpy types, no NaN/Infinity)
    serialized = json.dumps(data, ensure_ascii=False)
    assert "NaN" not in serialized and "Infinity" not in serialized

    assert isinstance(data["business_name"], str) and data["business_name"]
    assert isinstance(data["report_date_jalali"], str) and data["report_date_jalali"]
    assert data["role"] == expected_role

    # settings (Telegram Phase 2 disabled)
    settings = data["settings"]
    assert settings["telegram_enabled"] is False
    assert isinstance(settings["telegram_status_label"], str) and settings["telegram_status_label"]
    assert settings["hesabfa_mode"] == "sample_sync"

    # health (V2 includes logistics)
    health = data["health"]
    for key in ("overall", "cashflow", "inventory", "sales", "customers", "logistics"):
        assert isinstance(health[key], int), f"health.{key} must be int"
        assert 0 <= health[key] <= 100, f"health.{key} out of range: {health[key]}"

    # kpis
    kpis = data["kpis"]
    for key in (
        "yesterday_sales",
        "sales_change_pct",
        "week_sales",
        "estimated_net_profit_week",
        "bank_balance",
        "upcoming_checks_7d",
        "overdue_receivables",
        "return_rate_pct",
        "low_stock_count",
        "churn_risk_count",
    ):
        assert key in kpis and kpis[key] is not None
        assert isinstance(kpis[key], (int, float))

    # morning_brief
    brief = data["morning_brief"]
    assert brief["headline"] and len(brief["summary_lines"]) >= 3
    assert brief["top_win"] and brief["top_risk"]

    # charts (5 departments including logistics)
    charts = data["charts"]
    assert len(charts["daily_sales"]) >= 14
    assert len(charts["department_risk"]) == 5
    dept_keys = {d["department"] for d in charts["department_risk"]}
    assert dept_keys == {"finance", "inventory", "sales", "customers", "logistics"}

    # messages & unread_messages_count
    messages = data["messages"]
    assert isinstance(messages, list) and len(messages) >= 1
    unread_calc = sum(1 for m in messages if not m["read"])
    assert data["unread_messages_count"] == unread_calc
    for msg in messages:
        for field in (
            "id",
            "time",
            "department",
            "department_label",
            "severity",
            "title",
            "body",
            "suggested_fix",
            "read",
        ):
            assert field in msg and msg[field] is not None, f"Message missing {field}"

    # shipments (Iran 31-province real SVG map + all_provinces + fine-grained items + diagnosis)
    shipments = data["shipments"]
    summary = shipments["summary"]
    assert summary["total"] == len(shipments["items"])
    assert len(shipments["provinces"]) >= 12

    map_geo = shipments.get("map_geo")
    assert isinstance(map_geo, dict), "Missing shipments.map_geo"
    assert map_geo.get("viewBox") == "0 0 640 580"
    geo_provinces = map_geo.get("provinces", [])
    assert len(geo_provinces) == 31, f"Expected 31 real provinces in map_geo, got {len(geo_provinces)}"
    geo_names = set()
    for gp in geo_provinces:
        assert gp["name_fa"] and gp["d"].startswith("M")
        assert 0 <= gp["label_x"] <= 640 and 0 <= gp["label_y"] <= 580
        geo_names.add(gp["name_fa"])
    assert len(map_geo.get("water_labels", [])) == 3
    hub = map_geo.get("hub", {})
    assert hub.get("city") == "تهران" and 0 <= hub.get("x", -1) <= 640 and 0 <= hub.get("y", -1) <= 580

    all_provs = shipments.get("all_provinces", [])
    assert len(all_provs) == 31, f"Expected 31 provinces in all_provinces, got {len(all_provs)}"
    assert {p["province"] for p in all_provs} == geo_names
    for ap in all_provs:
        assert ap["default_city"] and 0 <= ap["x"] <= 640 and 0 <= ap["y"] <= 580

    for prov in shipments["provinces"]:
        assert prov["province"] in geo_names, (
            f"Shipment province '{prov['province']}' not found in map_geo.provinces name_fa"
        )
        assert 0 <= prov["map_x"] <= 640 and 0 <= prov["map_y"] <= 580
        assert prov["risk_level"] in {"critical", "warning", "ok"}
        assert isinstance(prov["probable_causes"], list) and len(prov["probable_causes"]) >= 1
        assert prov["recommended_action"]
    assert len(shipments["carrier_stats"]) >= 3
    assert isinstance(shipments["bottleneck_diagnoses"], list)
    for item in shipments["items"]:
        assert item["status"] in {"delivered", "in_transit", "delayed", "issue", "returned"}
        assert item["status_label"]
        for fg_field in (
            "weight_kg",
            "package_count",
            "packaging",
            "priority",
            "shipping_cost",
            "postal_code",
            "receiver_phone",
        ):
            assert fg_field in item and item[fg_field] is not None, f"Shipment missing {fg_field}"

    # records (for interactive tables & dropdown forms)
    records = data["records"]
    assert len(records["inventory"]) >= 5
    assert len(records["checks"]) >= 3
    assert len(records["customers"]) >= 5
    assert len(records["products"]) >= 5
    assert isinstance(records["overdue_invoices"], list)

    # alerts & actions link integrity
    action_ids = {a["id"] for a in data["actions"]}
    for alert in data["alerts"]:
        if alert.get("related_action_id") is not None and expected_role == "ceo":
            assert alert["related_action_id"] in action_ids

    # V3 Feature #2: 30-day Cashflow Runway
    runway = data["cashflow_runway"]
    assert len(runway["days"]) == 30
    assert isinstance(runway["starting_balance"], int)
    assert isinstance(runway["min_projected_balance"], int)
    assert isinstance(runway["danger_days_count"], int)
    assert isinstance(runway["sim_levers"], list) and len(runway["sim_levers"]) >= 1

    # V3 Feature #3: Omnichannel Real Margin Radar
    ch_radar = data["channel_radar"]
    assert ch_radar["headline_insight"]
    assert len(ch_radar["channels"]) == 4
    assert {c["channel"] for c in ch_radar["channels"]} == {
        "دیجی‌کالا",
        "باسلام",
        "سایت شخصی",
        "فروش عمده",
    }

    # V3 Feature #4: VoC & Complaint Map
    voc = data["voc_radar"]
    assert voc["total_feedback"] >= 20
    assert 1.0 <= voc["avg_rating"] <= 5.0
    assert len(voc["clusters"]) >= 3
    assert len(voc["recent_items"]) >= 5

    # V3 Feature #8: Team SLA Tracker
    sla = data["team_sla"]
    assert len(sla["units"]) == 4
    assert len(sla["tasks"]) >= 4
    assert sla["bottleneck_unit"]


def test_1_csv_data_integrity_including_shipments() -> None:
    """Verify all 5 CSV files exist in modiryar/data/ with valid schemas and planted scenarios."""
    expected_schemas = {
        "sales_invoices.csv": [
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
        ],
        "inventory.csv": [
            "product_id",
            "name",
            "category",
            "stock_qty",
            "lead_time_days",
            "supplier_name",
            "last_sold_date",
        ],
        "checks_cashflow.csv": [
            "id",
            "type",
            "amount",
            "due_date",
            "counterparty",
            "status",
        ],
        "customers.csv": [
            "customer_id",
            "name",
            "tier",
            "phone",
            "avg_order_cycle_days",
            "last_order_date",
        ],
        "shipments.csv": [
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
        ],
        "customer_feedback.csv": [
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
        ],
    }

    rows_by_file = {}
    for filename, cols in expected_schemas.items():
        path = DATA_DIR / filename
        assert path.is_file(), f"Missing CSV: {path}"
        with path.open("r", encoding="utf-8-sig", newline="") as f:
            reader = csv.DictReader(f)
            assert reader.fieldnames == cols, f"{filename} header mismatch: {reader.fieldnames}"
            rows = list(reader)
            assert len(rows) >= 5, f"{filename} has too few rows: {len(rows)}"
            rows_by_file[filename] = rows

    # Planted financial & return scenarios
    sales = rows_by_file["sales_invoices.csv"]
    overdue_total = sum(int(r["qty"]) * int(r["unit_price"]) for r in sales if r["status"] == "unpaid")
    assert overdue_total >= 70_000_000
    returned = [r for r in sales if r["status"] == "returned"]
    assert any("خرابی کابل شارژ داخل جعبه" in r["return_reason"] for r in returned)

    # Planted Iran-wide shipments scenarios
    shipments = rows_by_file["shipments.csv"]
    assert len(shipments) >= 20
    provinces = {r["province"] for r in shipments}
    assert len(provinces) == 12, f"Expected 12 provinces, got {len(provinces)}"
    khuzestan_issues = [
        r for r in shipments if r["province"] == "خوزستان" and r["status"] in {"delayed", "issue"}
    ]
    assert len(khuzestan_issues) >= 3, "Expected planted Khuzestan logistics bottleneck"


def test_2_frontend_v2_font_sidebar_svg_and_dom_contract() -> None:
    """Verify Vazirmatn font, node --check, right sidebar views, Iran SVG safety, zero CDNs & DOM IDs."""
    app_js_path = FRONTEND_DIR / "app.js"
    index_path = FRONTEND_DIR / "index.html"
    css_path = FRONTEND_DIR / "styles.css"
    font_path = FRONTEND_DIR / "fonts" / "Vazirmatn-VF.woff2"

    assert font_path.is_file() and font_path.stat().st_size > 50_000, "Missing Vazirmatn-VF.woff2"

    res = subprocess.run(
        ["node", "--check", str(app_js_path)],
        capture_output=True,
        text=True,
        check=False,
    )
    assert res.returncode == 0, f"node --check failed: {res.stderr}"

    index_html = index_path.read_text(encoding="utf-8")
    app_js = app_js_path.read_text(encoding="utf-8")
    styles_css = css_path.read_text(encoding="utf-8")

    # RTL Persian & Vazirmatn font wiring
    assert 'lang="fa"' in index_html and 'dir="rtl"' in index_html
    assert 'href="/static/styles.css"' in index_html
    assert 'src="/static/app.js"' in index_html
    assert "/static/fonts/Vazirmatn-VF.woff2" in styles_css
    assert "font-family: 'Vazirmatn'" in styles_css or "Vazirmatn" in styles_css
    assert 'font-feature-settings: "ss01"' in styles_css

    # All 8 sidebar views present (including V3 insights) + @media print rules
    for view_id in (
        "view-overview",
        "view-messages",
        "view-shipments",
        "view-insights",
        "view-entry",
        "view-finance",
        "view-inventory",
        "view-actions",
    ):
        assert f'id="{view_id}"' in index_html, f"Missing sidebar view section: {view_id}"
    assert "@media print" in styles_css, "Missing @media print rules for 1-page board report"

    # SVG RTL safety & ISO-only date slicing
    assert "direction: ltr" in styles_css
    assert 'id="iranMapHost" class="svg-chart-host"' in index_html
    assert "&#x2067;" in app_js and "&#x2069;" in app_js
    assert "rawDate.length > 5 ? rawDate.slice(5)" not in app_js

    # Zero external CDN URLs in frontend
    for name, content in [
        ("index.html", index_html),
        ("styles.css", styles_css),
        ("app.js", app_js),
    ]:
        assert "http://" not in content and "https://" not in content, f"External URL in {name}"

    # Every static getElementById(...) in app.js exists in index.html
    html_ids = set(re.findall(r'id="([^"]+)"', index_html))
    js_static_ids = set(re.findall(r'getElementById\("([^"]+)"\)', app_js))
    dynamic_ids = {"qaSuggestedActionBtn"}
    missing_ids = js_static_ids - html_ids - dynamic_ids
    assert not missing_ids, f"Missing DOM IDs in index.html: {missing_ids}"


def test_3_static_font_and_health_routes() -> None:
    """Verify GET /, CSS, JS, Vazirmatn font, and /api/health."""
    r_index = client.get("/")
    assert r_index.status_code == 200
    assert 'dir="rtl"' in r_index.text and "مدیر‌یار" in r_index.text

    for path in ("/static/styles.css", "/styles.css", "/static/app.js", "/app.js"):
        resp = client.get(path)
        assert resp.status_code == 200 and len(resp.text) > 100

    r_font = client.get("/static/fonts/Vazirmatn-VF.woff2")
    assert r_font.status_code == 200
    assert len(r_font.content) > 50_000

    r_health = client.get("/api/health")
    assert r_health.status_code == 200
    payload = r_health.json()
    HealthCheckResponse.model_validate(payload)
    assert payload == {"status": "ok", "telegram_enabled": False}


def test_4_dashboard_all_four_roles_and_validation() -> None:
    """Verify GET /api/dashboard for ceo, finance, inventory, logistics + 400 on invalid role."""
    client.post("/api/reset")
    dashboards = {}
    for role in ("ceo", "finance", "inventory", "logistics"):
        resp = client.get(f"/api/dashboard?role={role}")
        assert resp.status_code == 200, f"Role {role} failed: {resp.text}"
        data = resp.json()
        assert_js_dashboard_contract(data, role)
        dashboards[role] = data

    ceo_alert_depts = {a["department"] for a in dashboards["ceo"]["alerts"]}
    assert {"finance", "inventory", "sales", "customers", "logistics"}.issubset(ceo_alert_depts)
    assert dashboards["ceo"]["unread_messages_count"] >= 4
    assert len(dashboards["ceo"]["shipments"]["bottleneck_diagnoses"]) >= 3

    assert client.get("/api/dashboard?role=invalid_role").status_code == 400


def test_5_execute_action_and_not_found() -> None:
    """Verify POST /api/actions/{action_id}/execute marks done, logs event, and 404s on unknown."""
    client.post("/api/reset")
    before = client.get("/api/dashboard?role=ceo").json()
    target = before["actions"][0]
    log_len_before = len(before["event_log"])

    note_text = "هماهنگی تلفنی با واحد مالی انجام شد"
    r_exec = client.post(f"/api/actions/{target['id']}/execute", json={"note": note_text})
    assert r_exec.status_code == 200
    after = r_exec.json()
    assert_js_dashboard_contract(after, "ceo")

    updated = next(a for a in after["actions"] if a["id"] == target["id"])
    assert updated["status"] == "done" and updated["note"] == note_text
    assert len(after["event_log"]) > log_len_before

    assert client.post("/api/actions/nonexistent-999/execute", json={"note": "x"}).status_code == 404


def test_6_simulate_all_three_events_with_proactive_messages() -> None:
    """Verify POST /api/simulate for all 3 events returns new_messages and mutates state."""
    for event_type in ("returns_spike", "stock_drain", "new_payable_check"):
        client.post("/api/reset")
        base = client.get("/api/dashboard?role=ceo").json()
        resp = client.post("/api/simulate", json={"event_type": event_type})
        assert resp.status_code == 200, resp.text
        payload = resp.json()
        SimulateEventResponse.model_validate(payload)
        assert_js_dashboard_contract(payload["dashboard"], "ceo")
        assert payload["event_label"]
        assert len(payload["new_messages"]) >= 1, f"{event_type} should emit proactive message"
        assert payload["dashboard"]["unread_messages_count"] > base["unread_messages_count"]

        if event_type == "returns_spike":
            assert payload["dashboard"]["kpis"]["return_rate_pct"] > base["kpis"]["return_rate_pct"]
        elif event_type == "stock_drain":
            assert payload["dashboard"]["kpis"]["week_sales"] > base["kpis"]["week_sales"]
        elif event_type == "new_payable_check":
            assert (
                payload["dashboard"]["kpis"]["upcoming_checks_7d"]
                > base["kpis"]["upcoming_checks_7d"]
            )

    assert client.post("/api/simulate", json={"event_type": "bogus"}).status_code == 400


def test_7_sample_csv_and_upload_multipart_and_json() -> None:
    """Verify GET /api/sample-csv and POST /api/upload-csv (multipart + JSON + errors)."""
    client.post("/api/reset")
    base = client.get("/api/dashboard?role=ceo").json()

    r_sample = client.get("/api/sample-csv")
    assert r_sample.status_code == 200 and "text/csv" in r_sample.headers.get("content-type", "")
    sample_text = r_sample.text
    assert sample_text.startswith("invoice_id,date,customer_id,product_id")

    r_multi = client.post(
        "/api/upload-csv",
        files={"file": ("sample.csv", sample_text.encode("utf-8"), "text/csv")},
    )
    assert r_multi.status_code == 200, r_multi.text
    p_multi = r_multi.json()
    UploadCsvResponse.model_validate(p_multi)
    assert p_multi["rows_added"] == 2
    assert isinstance(p_multi["new_messages"], list)
    assert_js_dashboard_contract(p_multi["dashboard"], "ceo")
    assert p_multi["dashboard"]["kpis"]["week_sales"] > base["kpis"]["week_sales"]

    extra_csv = (
        "invoice_id,date,customer_id,product_id,qty,unit_price,cost_price,status,due_date,return_reason\n"
        "INV-9901,2026-12-30,C-08,P-103,4,1500000,1100000,paid,2026-12-30,\n"
    )
    r_json = client.post("/api/upload-csv", json={"csv_text": extra_csv})
    assert r_json.status_code == 200
    p_json = r_json.json()
    UploadCsvResponse.model_validate(p_json)
    assert p_json["rows_added"] == 1

    assert client.post("/api/upload-csv", json={"csv_text": "bad1,bad2\n1,2\n"}).status_code == 400
    assert client.post("/api/upload-csv", json={"csv_text": "  "}).status_code == 400


def test_8_v2_interactive_entries_and_proactive_problem_messages() -> None:
    """Verify all new V2 live write endpoints mutate state and push proactive problem messages."""
    client.post("/api/reset")
    base = client.get("/api/dashboard?role=ceo").json()

    # 1. POST /api/entries/invoice (returned invoice -> triggers proactive message)
    r_inv = client.post(
        "/api/entries/invoice",
        json={
            "customer_id": "C-08",
            "product_id": "P-102",
            "qty": 3,
            "unit_price": 2400000,
            "status": "returned",
            "return_reason": "خرابی دکمه پاور",
        },
    )
    assert r_inv.status_code == 200, r_inv.text
    p_inv = r_inv.json()
    MutationResponse.model_validate(p_inv)
    assert_js_dashboard_contract(p_inv["dashboard"], "ceo")
    assert len(p_inv["new_messages"]) >= 1
    assert p_inv["dashboard"]["kpis"]["return_rate_pct"] > base["kpis"]["return_rate_pct"]
    assert client.post(
        "/api/entries/invoice",
        json={"customer_id": "C-08", "product_id": "P-101", "qty": 0, "unit_price": 1000},
    ).status_code == 400

    # 2. POST /api/entries/check (new payable check -> triggers cashflow message)
    r_chk = client.post(
        "/api/entries/check",
        json={
            "type": "payable_check",
            "amount": 50000000,
            "due_in_days": 2,
            "counterparty": "پخش دیجیتال مهر",
        },
    )
    assert r_chk.status_code == 200, r_chk.text
    p_chk = r_chk.json()
    MutationResponse.model_validate(p_chk)
    assert len(p_chk["new_messages"]) >= 1
    assert (
        p_chk["dashboard"]["kpis"]["upcoming_checks_7d"]
        == base["kpis"]["upcoming_checks_7d"] + 50_000_000
    )
    assert client.post(
        "/api/entries/check",
        json={"type": "bad_type", "amount": 1000000},
    ).status_code == 400

    # 3. POST /api/entries/inventory (drain stock -> proactive message; add new SKU)
    r_inv_upd = client.post(
        "/api/entries/inventory",
        json={"product_id": "P-101", "stock_delta": -14},
    )
    assert r_inv_upd.status_code == 200, r_inv_upd.text
    p_inv_upd = r_inv_upd.json()
    MutationResponse.model_validate(p_inv_upd)
    assert len(p_inv_upd["new_messages"]) >= 1
    p101 = next(i for i in p_inv_upd["dashboard"]["records"]["inventory"] if i["product_id"] == "P-101")
    assert p101["stock_qty"] == 4

    r_new_sku = client.post(
        "/api/entries/inventory",
        json={
            "name": "هاب تایپ‌سی ۷ پورت",
            "category": "لوازم جانبی",
            "stock_qty": 25,
            "lead_time_days": 3,
            "supplier_name": "تأمین‌کننده پارس‌تک",
        },
    )
    assert r_new_sku.status_code == 200, r_new_sku.text
    assert len(r_new_sku.json()["dashboard"]["records"]["inventory"]) == len(base["records"]["inventory"]) + 1
    assert client.post("/api/entries/inventory", json={}).status_code == 400

    # 4. POST /api/entries/shipment (delayed shipment -> proactive logistics message)
    r_ship = client.post(
        "/api/entries/shipment",
        json={
            "province": "فارس",
            "city": "شیراز",
            "carrier": "تیپاکس",
            "customer_name": "فروشگاه شیراز دیجیتال",
            "product_name": "پاوربانک شیائومی ۲۰۰۰۰",
            "value_toman": 12000000,
            "status": "delayed",
            "eta_days": 2,
            "elapsed_days": 5,
            "issue_note": "توقف در انبار بین‌راهی اصفهان",
        },
    )
    assert r_ship.status_code == 200, r_ship.text
    p_ship = r_ship.json()
    MutationResponse.model_validate(p_ship)
    assert len(p_ship["new_messages"]) >= 1
    assert p_ship["dashboard"]["shipments"]["summary"]["total"] == base["shipments"]["summary"]["total"] + 1
    new_ship_id = p_ship["dashboard"]["shipments"]["items"][0]["shipment_id"]
    assert client.post(
        "/api/entries/shipment",
        json={
            "province": "فارس",
            "city": "شیراز",
            "carrier": "تیپاکس",
            "customer_name": "تست",
            "product_name": "تست",
            "value_toman": 1000,
            "status": "invalid_status",
        },
    ).status_code == 400

    # 5. PATCH /api/shipments/{shipment_id}
    r_patch_ship = client.patch(
        f"/api/shipments/{new_ship_id}",
        json={"status": "delivered", "carrier": "چاپار", "issue_note": ""},
    )
    assert r_patch_ship.status_code == 200, r_patch_ship.text
    updated_ship = next(
        s for s in r_patch_ship.json()["dashboard"]["shipments"]["items"] if s["shipment_id"] == new_ship_id
    )
    assert updated_ship["status"] == "delivered" and updated_ship["carrier"] == "چاپار"
    assert client.patch("/api/shipments/NO-SUCH-SHP", json={"status": "delivered"}).status_code == 404
    assert client.patch(f"/api/shipments/{new_ship_id}", json={"status": "bad"}).status_code == 400

    # 6. PATCH /api/invoices/{invoice_id}/pay (overdue receivable collection boosts bank balance)
    overdue_inv = p_ship["dashboard"]["records"]["overdue_invoices"][0]
    bank_before_pay = r_patch_ship.json()["dashboard"]["kpis"]["bank_balance"]
    r_pay = client.patch(f"/api/invoices/{overdue_inv['invoice_id']}/pay")
    assert r_pay.status_code == 200, r_pay.text
    p_pay = r_pay.json()
    MutationResponse.model_validate(p_pay)
    assert p_pay["dashboard"]["kpis"]["bank_balance"] == bank_before_pay + overdue_inv["amount"]
    assert all(
        inv["invoice_id"] != overdue_inv["invoice_id"]
        for inv in p_pay["dashboard"]["records"]["overdue_invoices"]
    )
    assert client.patch("/api/invoices/INV-UNKNOWN/pay").status_code == 404

    # 7. PATCH /api/checks/{check_id}/settle
    pending_chk = next(
        c for c in p_pay["dashboard"]["records"]["checks"] if c["status"] == "pending" and c["type"] == "payable_check"
    )
    r_settle = client.patch(f"/api/checks/{pending_chk['id']}/settle")
    assert r_settle.status_code == 200, r_settle.text
    p_settle = r_settle.json()
    MutationResponse.model_validate(p_settle)
    settled_row = next(c for c in p_settle["dashboard"]["records"]["checks"] if c["id"] == pending_chk["id"])
    assert settled_row["status"] == "settled"
    assert client.patch("/api/checks/CF-UNKNOWN/settle").status_code == 404

    # 8. POST /api/messages/{id}/read & /api/messages/read-all
    unread_msg = next(m for m in p_settle["dashboard"]["messages"] if not m["read"])
    unread_before = p_settle["dashboard"]["unread_messages_count"]
    r_read_one = client.post(f"/api/messages/{unread_msg['id']}/read")
    assert r_read_one.status_code == 200, r_read_one.text
    assert r_read_one.json()["dashboard"]["unread_messages_count"] == unread_before - 1
    assert client.post("/api/messages/MSG-NONEXISTENT/read").status_code == 404

    r_read_all = client.post("/api/messages/read-all")
    assert r_read_all.status_code == 200, r_read_all.text
    assert r_read_all.json()["dashboard"]["unread_messages_count"] == 0


def test_8b_v25_all_31_provinces_fine_grained_cargo_and_patch() -> None:
    """Verify V2.5 non-initial province cargo creation, fine-grained risk detection, and full PATCH."""
    client.post("/api/reset")
    base = client.get("/api/dashboard?role=ceo").json()
    base_active_provs = {p["province"] for p in base["shipments"]["provinces"]}
    assert "زنجان" not in base_active_provs
    assert any(p["province"] == "زنجان" for p in base["shipments"]["all_provinces"])

    # Create cargo to non-initial province زنجان (custom city ابهر) with multiple risk triggers:
    # short postal code on پست پیشتاز + fragile heavy cargo (18.5kg شکستنی) + elapsed_days > eta_days
    r_create = client.post(
        "/api/entries/shipment",
        json={
            "province": "زنجان",
            "city": "ابهر",
            "carrier": "پست پیشتاز",
            "customer_name": "فروشگاه دیجیتال ابهر",
            "product_name": "مانیتور ۲۷ اینچ گیمینگ",
            "value_toman": 28000000,
            "shipping_cost": 450000,
            "weight_kg": 18.5,
            "package_count": 3,
            "packaging": "شکستنی",
            "priority": "فوری",
            "postal_code": "12345",
            "receiver_phone": "09120001122",
            "status": "in_transit",
            "eta_days": 2,
            "elapsed_days": 4,
            "issue_note": "",
        },
    )
    assert r_create.status_code == 200, r_create.text
    p_create = r_create.json()
    MutationResponse.model_validate(p_create)
    assert_js_dashboard_contract(p_create["dashboard"], "ceo")

    # Dynamically added زنجان to active map provinces and generated proactive risk messages
    new_active_provs = {p["province"] for p in p_create["dashboard"]["shipments"]["provinces"]}
    assert "زنجان" in new_active_provs
    assert len(p_create["new_messages"]) >= 1, "Expected fine-grained risk proactive message"

    created = p_create["dashboard"]["shipments"]["items"][0]
    assert created["province"] == "زنجان"
    assert created["city"] == "ابهر"
    assert created["weight_kg"] == 18.5
    assert created["package_count"] == 3
    assert created["packaging"] == "شکستنی"
    assert created["priority"] == "فوری"
    assert created["shipping_cost"] == 450000
    assert created["postal_code"] == "12345"
    assert created["receiver_phone"] == "09120001122"

    # Full fine-grained PATCH update
    sid = created["shipment_id"]
    r_patch = client.patch(
        f"/api/shipments/{sid}",
        json={
            "province": "گیلان",
            "city": "لاهیجان",
            "carrier": "چاپار",
            "customer_name": "پخش لاهیجان تک",
            "product_name": "مانیتور ۲۷ اینچ (بسته‌بندی ایمن)",
            "value_toman": 29500000,
            "shipping_cost": 380000,
            "weight_kg": 12.0,
            "package_count": 2,
            "packaging": "ضدضربه",
            "priority": "ویژه",
            "postal_code": "4413912345",
            "receiver_phone": "09112223344",
            "eta_days": 3,
            "elapsed_days": 2,
            "status": "delivered",
            "issue_note": "تحویل سالم با بسته‌بندی ضدضربه",
        },
    )
    assert r_patch.status_code == 200, r_patch.text
    p_patch = r_patch.json()
    MutationResponse.model_validate(p_patch)
    assert_js_dashboard_contract(p_patch["dashboard"], "ceo")

    edited = next(s for s in p_patch["dashboard"]["shipments"]["items"] if s["shipment_id"] == sid)
    assert edited["province"] == "گیلان" and edited["city"] == "لاهیجان"
    assert edited["carrier"] == "چاپار" and edited["status"] == "delivered"
    assert edited["weight_kg"] == 12.0 and edited["package_count"] == 2
    assert edited["packaging"] == "ضدضربه" and edited["priority"] == "ویژه"
    assert edited["shipping_cost"] == 380000 and edited["postal_code"] == "4413912345"
    assert edited["receiver_phone"] == "09112223344"


def test_9_ask_assistant_including_logistics() -> None:
    """Verify POST /api/ask across all domains including Iran shipments/logistics."""
    client.post("/api/reset")
    ceo_actions = {a["id"] for a in client.get("/api/dashboard?role=ceo").json()["actions"]}

    questions = [
        "چک‌های این هفته و وضعیت نقدینگی چطوره؟",
        "کدوم کالا داره تموم می‌شه و وضعیت انبار چیه؟",
        "چرا مرجوعی زیاد شده؟",
        "فروش و سود هفته چقدر بوده؟",
        "کدوم مشتری‌ها در خطر ریزش هستند؟",
        "وضعیت مرسولات اهواز و تیپاکس در استان‌ها چطوره؟",
        "اولویت اول امروز چیه؟",
    ]

    for q in questions:
        resp = client.post("/api/ask", json={"question": q})
        assert resp.status_code == 200, f"Question failed: {q} -> {resp.text}"
        payload = resp.json()
        AskAssistantResponse.model_validate(payload)
        assert len(payload["answer"]) > 25
        assert len(payload["supporting_metrics"]) >= 2
        if payload.get("suggested_action_id"):
            assert payload["suggested_action_id"] in ceo_actions

    assert client.post("/api/ask", json={"question": "   "}).status_code == 400


def test_10_reset_restores_initial_v2_state() -> None:
    """Verify POST /api/reset cleanly restores initial KPIs, health, shipments, messages & actions."""
    initial = client.post("/api/reset").json()
    assert_js_dashboard_contract(initial, "ceo")

    client.post("/api/simulate", json={"event_type": "returns_spike"})
    client.post("/api/messages/read-all")
    client.post(
        "/api/entries/shipment",
        json={
            "province": "یزد",
            "city": "یزد",
            "carrier": "چاپار",
            "customer_name": "تست یزد",
            "product_name": "شارژر",
            "value_toman": 2000000,
            "status": "issue",
        },
    )

    restored = client.post("/api/reset").json()
    assert_js_dashboard_contract(restored, "ceo")
    assert restored["kpis"] == initial["kpis"]
    assert restored["health"] == initial["health"]
    assert restored["unread_messages_count"] == initial["unread_messages_count"]
    assert restored["shipments"]["summary"] == initial["shipments"]["summary"]
    assert all(a["status"] == "pending" for a in restored["actions"])


def test_11_no_telegram_or_external_requests_and_workspace_scope() -> None:
    """Verify NO Telegram bot / network calls exist and files outside modiryar/ are intact."""
    forbidden_patterns = [
        r"api\.telegram\.org",
        r"\btelebot\b",
        r"\baiogram\b",
        r"python-telegram-bot",
        r"\btelegram\.ext\b",
        r"requests\.(get|post|put|delete)",
        r"httpx\.(get|post|AsyncClient|Client)",
    ]
    for directory in (BACKEND_DIR, FRONTEND_DIR):
        for file_path in directory.rglob("*"):
            if not file_path.is_file() or "__pycache__" in file_path.parts or file_path.suffix == ".woff2":
                continue
            text = file_path.read_text(encoding="utf-8", errors="ignore")
            for pat in forbidden_patterns:
                assert not re.search(pat, text), f"Forbidden pattern {pat} in {file_path}"

    for orig in ("plan.md", "payfact.html", "mining_prompt.txt", "apiEndpoints"):
        assert (WORKSPACE_DIR / orig).exists(), f"Expected workspace item intact: {orig}"


def test_12_live_uvicorn_http_smoke() -> None:
    """Boot a temporary local uvicorn server and verify live HTTP responses including Vazirmatn font."""
    port = 18766
    proc = subprocess.Popen(
        [
            sys.executable,
            "-m",
            "uvicorn",
            "backend.main:app",
            "--host",
            "127.0.0.1",
            "--port",
            str(port),
        ],
        cwd=str(MODIRYAR_DIR),
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
    )
    try:
        ready = False
        for _ in range(40):
            try:
                with urllib.request.urlopen(f"http://127.0.0.1:{port}/api/health", timeout=1) as r:
                    if r.status == 200:
                        health = json.loads(r.read().decode("utf-8"))
                        assert health == {"status": "ok", "telegram_enabled": False}
                        ready = True
                        break
            except Exception:
                time.sleep(0.15)
        assert ready, f"uvicorn failed to start: {proc.stderr.read() if proc.stderr else ''}"

        with urllib.request.urlopen(f"http://127.0.0.1:{port}/", timeout=2) as r:
            html = r.read().decode("utf-8")
            assert r.status == 200 and 'dir="rtl"' in html and 'id="iranMapHost"' in html
        with urllib.request.urlopen(f"http://127.0.0.1:{port}/static/fonts/Vazirmatn-VF.woff2", timeout=2) as r:
            assert r.status == 200 and len(r.read()) > 50_000
        with urllib.request.urlopen(f"http://127.0.0.1:{port}/static/styles.css", timeout=2) as r:
            assert r.status == 200 and len(r.read()) > 100
        with urllib.request.urlopen(f"http://127.0.0.1:{port}/static/app.js", timeout=2) as r:
            assert r.status == 200 and len(r.read()) > 100
        with urllib.request.urlopen(
            f"http://127.0.0.1:{port}/api/dashboard?role=ceo", timeout=2
        ) as r:
            dash = json.loads(r.read().decode("utf-8"))
            assert_js_dashboard_contract(dash, "ceo")
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()


def test_13_v3_features_runway_channels_voc_sla_report_and_handoff() -> None:
    """Verify V3 Features #2, #3, #4, #8, #9 and FEATURES_HANDOFF.md accuracy."""
    client.post("/api/reset")
    base = client.get("/api/dashboard?role=ceo").json()

    # Feature #2: 30-day Cashflow Runway shows planted danger days & sim levers
    assert base["cashflow_runway"]["danger_days_count"] >= 1
    assert base["cashflow_runway"]["min_projected_balance"] < 0
    assert len(base["cashflow_runway"]["sim_levers"]) >= 3

    # Feature #3: Omnichannel invoice entry updates channel_radar
    dk_before = next(c for c in base["channel_radar"]["channels"] if c["channel"] == "دیجی‌کالا")
    r_inv = client.post(
        "/api/entries/invoice",
        json={
            "customer_id": "C-08",
            "product_id": "P-101",
            "qty": 2,
            "unit_price": 1800000,
            "status": "paid",
            "channel": "دیجی‌کالا",
        },
    )
    assert r_inv.status_code == 200, r_inv.text
    dk_after = next(
        c for c in r_inv.json()["dashboard"]["channel_radar"]["channels"] if c["channel"] == "دیجی‌کالا"
    )
    assert dk_after["gross_sales"] == dk_before["gross_sales"] + 3_600_000
    assert dk_after["orders_count"] == dk_before["orders_count"] + 1

    # Feature #4: VoC feedback entry (low rating pushes proactive new_messages)
    r_fb = client.post(
        "/api/entries/feedback",
        json={
            "channel": "دیجی‌کالا",
            "product_name": "هدفون بلوتوثی مدل X-Pro",
            "province": "خوزستان",
            "rating": 1,
            "category": "خرابی کابل و کیفیت محصول",
            "comment": "بسته‌بندی آسیب دیده و کابل شارژ داخل جعبه کار نمی‌کند.",
        },
    )
    assert r_fb.status_code == 200, r_fb.text
    p_fb = r_fb.json()
    MutationResponse.model_validate(p_fb)
    assert len(p_fb["new_messages"]) >= 1
    assert p_fb["dashboard"]["voc_radar"]["total_feedback"] == base["voc_radar"]["total_feedback"] + 1
    assert client.post(
        "/api/entries/feedback",
        json={"rating": 6, "comment": "bad rating"},
    ).status_code == 400
    assert client.post(
        "/api/entries/feedback",
        json={"rating": 2, "comment": "   "},
    ).status_code == 400

    # Feature #8: Team SLA nudge, reassign, complete (+ 404/400 validation)
    task = next(t for t in p_fb["dashboard"]["team_sla"]["tasks"] if t["status"] == "open")
    tid = task["task_id"]
    r_nudge = client.post(f"/api/team/tasks/{tid}/nudge")
    assert r_nudge.status_code == 200, r_nudge.text
    MutationResponse.model_validate(r_nudge.json())
    assert next(t for t in r_nudge.json()["dashboard"]["team_sla"]["tasks"] if t["task_id"] == tid)["status"] == "nudged"

    target_unit = next(u["unit"] for u in base["team_sla"]["units"] if u["unit"] != task["unit"])
    r_reassign = client.post(f"/api/team/tasks/{tid}/reassign", json={"unit": target_unit})
    assert r_reassign.status_code == 200, r_reassign.text
    assert next(t for t in r_reassign.json()["dashboard"]["team_sla"]["tasks"] if t["task_id"] == tid)["unit"] == target_unit
    assert client.post(f"/api/team/tasks/{tid}/reassign", json={"unit": "واحد نامعتبر"}).status_code == 400

    r_complete = client.post(f"/api/team/tasks/{tid}/complete")
    assert r_complete.status_code == 200, r_complete.text
    assert next(t for t in r_complete.json()["dashboard"]["team_sla"]["tasks"] if t["task_id"] == tid)["status"] == "done"
    assert client.post("/api/team/tasks/TASK-UNKNOWN/nudge").status_code == 404
    assert client.post("/api/team/tasks/TASK-UNKNOWN/complete").status_code == 404

    # Feature #9: 1-Page Executive Board Report (markdown & html, JSON & download)
    for fmt in ("markdown", "html"):
        r_rep = client.get(f"/api/report/executive?format={fmt}")
        assert r_rep.status_code == 200, r_rep.text
        rep_json = r_rep.json()
        ExecutiveReportResponse.model_validate(rep_json)
        assert len(rep_json["content"]) > 200
        if fmt == "html":
            assert 'dir="rtl"' in rep_json["content"]
            assert "http://" not in rep_json["content"] and "https://" not in rep_json["content"]

        r_dl = client.get(f"/api/report/executive?format={fmt}&download=1")
        assert r_dl.status_code == 200
        assert "attachment" in r_dl.headers.get("content-disposition", "")
        assert len(r_dl.text) > 200

    assert client.get("/api/report/executive?format=pdf_invalid").status_code == 400

    # Handoff Guide accuracy check
    handoff_path = MODIRYAR_DIR / "FEATURES_HANDOFF.md"
    assert handoff_path.is_file(), "Missing modiryar/FEATURES_HANDOFF.md"
    handoff_text = handoff_path.read_text(encoding="utf-8")
    for expected_ref in (
        "backend/main.py",
        "backend/engine.py",
        "backend/models.py",
        "data/iran_map_svg.json",
        "data/customer_feedback.csv",
        "Vazirmatn-VF.woff2",
        "/api/report/executive",
        "/api/entries/feedback",
        "/api/team/tasks/",
        "cashflow_runway",
        "channel_radar",
        "voc_radar",
        "team_sla",
    ):
        assert expected_ref in handoff_text, f"FEATURES_HANDOFF.md missing reference: {expected_ref}"

    client.post("/api/reset")


def run_all() -> None:
    tests = [
        test_1_csv_data_integrity_including_shipments,
        test_2_frontend_v2_font_sidebar_svg_and_dom_contract,
        test_3_static_font_and_health_routes,
        test_4_dashboard_all_four_roles_and_validation,
        test_5_execute_action_and_not_found,
        test_6_simulate_all_three_events_with_proactive_messages,
        test_7_sample_csv_and_upload_multipart_and_json,
        test_8_v2_interactive_entries_and_proactive_problem_messages,
        test_8b_v25_all_31_provinces_fine_grained_cargo_and_patch,
        test_9_ask_assistant_including_logistics,
        test_10_reset_restores_initial_v2_state,
        test_11_no_telegram_or_external_requests_and_workspace_scope,
        test_12_live_uvicorn_http_smoke,
        test_13_v3_features_runway_channels_voc_sla_report_and_handoff,
    ]
    for fn in tests:
        fn()
        print(f"PASS: {fn.__name__}")
    print(f"\nALL {len(tests)} V2 VERIFICATION TESTS PASSED!")


if __name__ == "__main__":
    run_all()
