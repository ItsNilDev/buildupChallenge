"""Comprehensive regression suite covering every critical/high fix from the project audit report."""

from __future__ import annotations

import atexit
import os
import shutil
import sys
import tempfile
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

tmp_dir = Path(tempfile.mkdtemp(prefix="modiryar_audit_test_"))
atexit.register(lambda: shutil.rmtree(tmp_dir, ignore_errors=True))
os.environ["DB_PATH"] = str(tmp_dir / "audit_test.db")
os.environ["MOCK_MODE"] = "true"

from fastapi.testclient import TestClient

from app.ai.privacy_shield import PrivacySession, mask_text, unmask_obj
from app.analytics.data_hygiene import _clean_number_cell, process_uploaded_business_file
from app.analytics.engine import _extract_root_cause_driver, run_what_if_simulation
from app.config import sanitize_env_value, validate_ai_base_url
from app.main import app
from app.ops_engine import _extract_logistics_causes
from app.persian import parse_flexible_date


def test_security_and_privacy_unit() -> None:
    # 1. SSRF & .env injection guards
    assert sanitize_env_value("abc\r\nMOCK_MODE=false") == "abcMOCK_MODE=false"
    for bad_url in (
        "http://api.avalai.ir/v1",
        "https://169.254.169.254/latest",
        "https://127.0.0.1:8000/v1",
        "https://evil-attacker.example.com/v1",
        "https://user:pass@api.avalai.ir/v1",
    ):
        try:
            validate_ai_base_url(bad_url)
            raise AssertionError(f"Expected ValueError for SSRF URL: {bad_url}")
        except ValueError:
            pass
    assert validate_ai_base_url("https://api.avalai.ir/v1") == "https://api.avalai.ir/v1"

    # 2. Privacy Shield: Persian digits, duplicates, landline, NID, postal code, honorific person
    raw = (
        "آقای رضا محمدی با موبایل ۰۹۱۲۳۴۵۶۷۸۹ (تکرار: ۰۹۱۲۳۴۵۶۷۸۹)، "
        "تلفن ثابت ۰۲۱-۸۸۷۷۶۶۵۵، کد ملی 0079028748، کدپستی ۱۴۱۹۹-۵۳۸۶۱ "
        "و ایمیل test@shop.ir و تکرار ایمیل test@shop.ir تماس گرفت."
    )
    masked, rmap, _ = mask_text(raw)
    for secret in ("۰۹۱۲۳۴۵۶۷۸۹", "۰۲۱-۸۸۷۷۶۶۵۵", "0079028748", "۱۴۱۹۹-۵۳۸۶۱", "test@shop.ir", "رضا محمدی"):
        assert secret not in masked, f"PII leaked in masked output: {secret} -> {masked}"
    assert unmask_obj(masked, rmap) == raw

    # 3. PrivacySession prevents token collision across history & prompt
    sess = PrivacySession()
    m1 = sess.mask("شماره قبلی ۰۹۱۲۱۱۱۱۱۱۱ بود")
    m2 = sess.mask("شماره جدید ۰۹۱۲۲۲۲۲۲۲۲ است")
    assert "[PHONE_1]" in m1 and "[PHONE_2]" in m2
    assert sess.unmask(f"{m1} | {m2}") == "شماره قبلی ۰۹۱۲۱۱۱۱۱۱۱ بود | شماره جدید ۰۹۱۲۲۲۲۲۲۲۲ است"
    print("[PASS] Security SSRF/.env + Privacy Shield (Persian digits, duplicates, session isolation)")


def test_hygiene_persian_and_math_unit() -> None:
    # 1. Scale multipliers (میلیون/میلیارد/هزار), Persian comma U+060C, negatives
    assert _clean_number_cell("۸۵ میلیون تومان")[0] == 85_000_000.0
    assert _clean_number_cell("۱.۵ میلیارد ریال")[0] == 1_500_000_000.0
    assert _clean_number_cell("۴۵۰ هزار تومان")[0] == 450_000.0
    assert _clean_number_cell("۸۱،۲۰۰،۰۰۰ تومان")[0] == 81_200_000.0
    assert _clean_number_cell("−۱۵,۰۰۰")[0] == -15_000.0
    assert _clean_number_cell("(15,000)")[0] == -15_000.0
    assert _clean_number_cell("۱۵۰-")[0] == -150.0

    # 2. Invalid Jalali dates must return None
    assert parse_flexible_date("1405/13/01") is None
    assert parse_flexible_date("1404/12/30") is None  # 1404 is NOT a leap year
    assert parse_flexible_date("1403/12/30") == "2025-03-20"  # 1403 IS a leap year

    # 3. Auto-Mapper: فروش روزانه before تاریخ, open_tickets != aov, Toman header NOT divided by 10, dedup after normalization
    csv_text = (
        "فروش روزانه (تومان);تاریخ;open_tickets;تعداد سفارش\n"
        "۶۰۰،۰۰۰،۰۰۰;۱۴۰۵/۱۰/۰۸;۱۲;۴۰\n"
        "600,000,000;1405/10/08;12;40\n"
        "۶۲۰،۰۰۰،۰۰۰;۱۴۰۵/۱۰/۰۹;۱۵;۴۲\n"
        "۶۱۰،۰۰۰،۰۰۰;۱۴۰۵/۱۰/۱۰;۱۴;۴۱\n"
    )
    processed = process_uploaded_business_file("persian_semi.csv", csv_text.encode("utf-8-sig"))
    hyg = processed["hygiene"]
    assert hyg["duplicate_rows_removed"] == 1, f"Expected 1 normalized dup removed, got {hyg}"
    assert hyg["rial_to_toman_converted"] is False, "Explicit Toman header must NOT be divided by 10!"
    keys = {m["key"] for m in processed["metrics"]}
    assert "revenue" in keys and "support_response_min" in keys and "aov" not in keys
    rev_m = next(m for m in processed["metrics"] if m["key"] == "revenue")
    assert rev_m["points"][0]["value"] == 600_000_000.0

    # 4. Root cause driver ranking must NOT mix % and Toman
    pts = [
        {"date": "2026-12-29", "value": 30_000_000, "breakdown": {"وب‌سایت": 10_000_000, "اینستاگرام": 20_000_000}},
        {"date": "2026-12-30", "value": 25_000_000, "breakdown": {"وب‌سایت": 5_000_000, "اینستاگرام": 20_000_000}},
    ]
    _, drivers = _extract_root_cause_driver({"unit": "تومان"}, pts, -16.7, "WARNING")
    assert drivers[0]["segment"] == "وب‌سایت", f"Expected -50% segment first, got {drivers}"

    # 5. What-If weekly reconciliation & operator precedence fix in ops_engine
    sim = run_what_if_simulation(
        [{"key": "revenue", "unit": "تومان", "baseline_mean": 80_000_000, "weekday_mean": 100_000_000, "weekend_mean": 50_000_000}],
        cost_shock_pct=15,
        discount_pct=5,
    )
    sum_base_w = sum(w["baseline_revenue"] for w in sim["comparison_series"])
    sum_proj_w = sum(w["projected_revenue"] for w in sim["comparison_series"])
    assert abs(sum_base_w - sim["baseline"]["monthly_revenue"]) <= 10
    assert abs(sum_proj_w - sim["projected"]["monthly_revenue"]) <= 10

    causes = _extract_logistics_causes(["بسته شماره ۷۲ در مشهد تحویل شد"], ["پست پیشتاز"], 0)
    assert all("هاب جنوب" not in c for c in causes), f"Operator precedence bug still present: {causes}"
    print("[PASS] Data Hygiene + Jalali Validation + Driver Ranking + What-If Reconciliation + Operator Precedence")


def test_http_security_db_and_ops_accounting() -> None:
    with TestClient(app) as client:
        # 1. Path traversal & /api/* 404
        for bad_path in ("/..%2fbackend/.env", "/../../backend/.env", "/api/nonexistent", "/assets/nonexistent.js"):
            r = client.get(bad_path)
            assert r.status_code == 404, f"Expected 404 for {bad_path}, got {r.status_code}"

        # 2. SSRF & API key protection on test-ai (default activate=False)
        r = client.post(
            "/api/settings/test-ai",
            json={"base_url": "https://evil-attacker.example.com/v1", "model": "gpt-6.1-terra"},
        )
        assert r.status_code == 200 and r.json()["ok"] is False and r.json()["activated"] is False

        # 3. IDOR guard on PATCH /api/actions/{id} & GET /api/reports/{id}
        acts = client.get("/api/actions?workspace_id=kalamarket").json()["actions"]
        act_id = acts[0]["id"]
        r_idor = client.patch(f"/api/actions/{act_id}?workspace_id=rayapars", json={"status": "DONE"})
        assert r_idor.status_code == 404, f"Expected 404 IDOR block, got {r_idor.status_code}"

        rep = client.post("/api/reports", json={"workspace_id": "kalamarket", "period_type": "DAILY"}).json()
        r_rep_idor = client.get(f"/api/reports/{rep['id']}?workspace_id=cafedidar")
        assert r_rep_idor.status_code == 404, f"Expected 404 report IDOR block, got {r_rep_idor.status_code}"

        # 4. Non-destructive import + 404 on invalid apply_to_workspace_id
        sample_csv = "تاریخ,فروش روزانه (تومان)\n۱۴۰۵/۱۰/۰۹,۹۰٬۰۰۰٬۰۰۰\n۱۴۰۵/۱۰/۱۰,۸۵٬۰۰۰٬۰۰۰\n"
        r_bad_apply = client.post(
            "/api/data/import",
            files={"file": ("t.csv", sample_csv.encode("utf-8"), "text/csv")},
            data={"apply_to_workspace_id": "does_not_exist_ws"},
        )
        assert r_bad_apply.status_code == 404

        notes_before = client.get("/api/context/notes?workspace_id=cafedidar").json()["notes"]
        r_apply = client.post(
            "/api/data/import",
            files={"file": ("t.csv", sample_csv.encode("utf-8"), "text/csv")},
            data={"apply_to_workspace_id": "cafedidar"},
        )
        assert r_apply.status_code == 200
        notes_after = client.get("/api/context/notes?workspace_id=cafedidar").json()["notes"]
        assert len(notes_after) == len(notes_before), "apply_to_workspace_id must NOT delete team_notes!"

        # 5. ModirYar Ops Accounting & Validation Tests (ops_routes.py)
        dash0 = client.post("/api/reset").json()
        bank0 = dash0["kpis"]["bank_balance"]
        p101_stock0 = next(i["stock_qty"] for i in dash0["records"]["inventory"] if i["product_id"] == "P-101")

        # 5a. Paid invoice credits bank & deducts stock
        r_paid = client.post(
            "/api/entries/invoice",
            json={"customer_id": "C-01", "product_id": "P-101", "qty": 2, "unit_price": 2_000_000, "status": "paid"},
        )
        assert r_paid.status_code == 200, r_paid.text
        dash1 = r_paid.json()["dashboard"]
        assert dash1["kpis"]["bank_balance"] == bank0 + 4_000_000
        p101_stock1 = next(i["stock_qty"] for i in dash1["records"]["inventory"] if i["product_id"] == "P-101")
        assert p101_stock1 == p101_stock0 - 2

        # 5b. Returned invoice restores stock, deducts cash, and CANNOT be paid later!
        r_ret = client.post(
            "/api/entries/invoice",
            json={
                "customer_id": "C-01",
                "product_id": "P-101",
                "qty": 1,
                "unit_price": 2_000_000,
                "status": "returned",
                "return_reason": "تست مرجوعی",
            },
        )
        assert r_ret.status_code == 200
        dash2 = r_ret.json()["dashboard"]
        assert dash2["kpis"]["bank_balance"] == bank0 + 2_000_000
        p101_stock2 = next(i["stock_qty"] for i in dash2["records"]["inventory"] if i["product_id"] == "P-101")
        assert p101_stock2 == p101_stock1 + 1

        # Attempt to pay the returned invoice -> must return 400!
        r_pay_ret = client.patch("/api/invoices/INV-LIVE-002/pay")
        assert r_pay_ret.status_code == 400, f"Paying returned invoice must fail 400, got {r_pay_ret.status_code}"

        # 5c. Overdue pending payable check included in upcoming_checks_7d & overdraft NOT clamped to 0!
        checks_before = dash2["kpis"]["upcoming_checks_7d"]
        r_overdue_chk = client.post(
            "/api/entries/check",
            json={"type": "payable_check", "amount": 500_000_000, "due_in_days": -2, "counterparty": "چک معوق تست"},
        )
        assert r_overdue_chk.status_code == 200
        dash3 = r_overdue_chk.json()["dashboard"]
        assert dash3["kpis"]["upcoming_checks_7d"] == checks_before + 500_000_000

        new_chk = next(c for c in dash3["records"]["checks"] if c["counterparty"] == "چک معوق تست")
        r_settle = client.patch(f"/api/checks/{new_chk['id']}/settle")
        assert r_settle.status_code == 200
        assert r_settle.json()["dashboard"]["kpis"]["bank_balance"] < 0, "Overdraft must NOT be clamped to 0!"

        # 5d. Duplicate CSV upload rejected with 400; invalid JSON/encoding returns 400; extreme values return 422
        csv_body = (
            "invoice_id,date,customer_id,product_id,qty,unit_price,cost_price,status,due_date,return_reason\n"
            "INV-TEST-DUP,2026-12-30,C-01,P-101,1,1500000,1000000,paid,2026-12-30,\n"
        )
        assert client.post("/api/upload-csv-text", json={"csv_text": csv_body}).status_code == 200
        assert client.post("/api/upload-csv-text", json={"csv_text": csv_body}).status_code == 400
        assert client.post("/api/upload-csv", content=b"{invalid json", headers={"Content-Type": "application/json"}).status_code == 400
        assert client.post(
            "/api/entries/invoice",
            json={"customer_id": "C-01", "product_id": "P-101", "qty": 10**18, "unit_price": 1000},
        ).status_code == 422
        assert client.post(
            "/api/entries/shipment",
            json={"province": "تهران", "carrier": "تیپاکس", "customer_name": "تست", "product_name": "کالا", "weight_kg": -5},
        ).status_code == 422

        # Reset ops demo cleanly at end
        assert client.post("/api/reset").status_code == 200
    print("[PASS] HTTP Security (Path Traversal, SSRF, IDOR) + Non-Destructive Import + Ops Accounting & Pydantic Validation")


if __name__ == "__main__":
    test_security_and_privacy_unit()
    test_hygiene_persian_and_math_unit()
    test_http_security_db_and_ops_accounting()
    print("\n=== ALL AUDIT REGRESSION TESTS PASSED! ===")
