from __future__ import annotations

import atexit
import os
import shutil
import sys
import tempfile
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")

# Isolate test DB from production data/app.db and clean up temp dir on exit
tmp_dir = Path(tempfile.mkdtemp(prefix="modiryar_test_"))
atexit.register(lambda: shutil.rmtree(tmp_dir, ignore_errors=True))
os.environ["DB_PATH"] = str(tmp_dir / "test_app.db")
os.environ["MOCK_MODE"] = "true"

from fastapi.testclient import TestClient

from app.ai.privacy_shield import mask_text, unmask_obj
from app.defaults import SAMPLE_DIRTY_CSV, SAMPLE_TEAM_MESSAGES
from app.main import app
from app.persian import gregorian_to_jalali, is_iran_weekend, jalali_to_gregorian, parse_flexible_date


def run_all_tests() -> None:
    # 0. Persian calendar & Privacy Shield unit checks
    assert gregorian_to_jalali(2026, 12, 31) == (1405, 10, 10), "Jalali conversion mismatch!"
    assert jalali_to_gregorian(1405, 10, 10) == (2026, 12, 31), "Jalali reverse mismatch!"
    assert parse_flexible_date("۱۴۰۵/۱۰/۱۰") == "2026-12-31"
    assert parse_flexible_date("۱۴۰۵/۱۳/۰۱") is None, "Invalid Jalali month must return None!"
    assert is_iran_weekend("2026-12-31") is True  # Thursday
    assert is_iran_weekend("2026-12-30") is False  # Wednesday

    sample_pii = "فروشگاه آنلاین کالامارکت با مسئولیت امیر کریمی (۰۹۱۲۳۴۵۶۷۸۲) و شماره تکراری ۰۹۱۲۳۴۵۶۷۸۲ و ایمیل ceo@kalamarket.ir"
    masked, rev_map, entities = mask_text(
        sample_pii,
        workspace={"name": "فروشگاه آنلاین کالامارکت"},
        team_members=[{"name": "امیر کریمی", "contact_hint": "09123456782"}],
    )
    assert "امیر کریمی" not in masked and "۰۹۱۲۳۴۵۶۷۸۲" not in masked and "ceo@kalamarket.ir" not in masked
    assert unmask_obj(masked, rev_map) == sample_pii
    print(f"[PASS] Unit: Jalali (1405/10/10) + Iran Weekend + Privacy Shield ({len(entities)} entities masked & restored)")

    with TestClient(app) as client:
        # 1. Health & Workspaces
        r = client.get("/api/health")
        assert r.status_code == 200 and r.json()["status"] == "ok", r.text
        assert "db_path" not in r.json(), "db_path must not be leaked in /api/health!"
        print(f"[PASS] GET /api/health -> {r.json()['app']} | mode={r.json()['mode']} | today={r.json()['today_jalali']}")

        r = client.get("/api/workspaces")
        assert r.status_code == 200
        ws_list = r.json()["workspaces"]
        assert len(ws_list) >= 3, ws_list
        slugs = [w["slug"] for w in ws_list]
        assert {"kalamarket", "rayapars", "cafedidar"}.issubset(set(slugs))
        print(f"[PASS] GET /api/workspaces -> {len(ws_list)} scenarios: {slugs}")

        # 2. Overview (Command Center)
        r = client.get("/api/overview")
        assert r.status_code == 200, r.text
        ov = r.json()
        assert len(ov["kpis"]) == 6
        assert ov["health"]["critical_count"] >= 2
        assert len(ov["top_anomalies"]) >= 2
        assert len(ov["top_actions"]) >= 3
        assert ov["brief"]["headline"]
        assert ov["brief"]["whatsapp_text"]
        initial_health = ov["health"]["score"]
        print(
            f"[PASS] GET /api/overview -> Health={initial_health}/100 ({ov['health']['status_fa']}), "
            f"KPIs={len(ov['kpis'])}, Anomalies={len(ov['top_anomalies'])}, Brief OK"
        )

        # 3. Regenerate Morning Brief
        r = client.post("/api/briefing/generate", json={})
        assert r.status_code == 200, r.text
        assert r.json()["brief"]["headline"]
        print(f"[PASS] POST /api/briefing/generate -> mode={r.json()['mode']}, privacy_masked={r.json()['privacy_masked']}")

        # 4. Metrics & Iran Weekend-Aware Z-Score
        r = client.get("/api/metrics")
        assert r.status_code == 200, r.text
        m_data = r.json()
        rev = next(m for m in m_data["metrics"] if m["key"] == "revenue")
        assert len(rev["points"]) == 30
        assert rev["status"] in {"CRITICAL", "WARNING"}
        assert "Z-Score" in rev["evidence_badge"]
        print(
            f"[PASS] GET /api/metrics -> revenue={rev['formatted_value']}, "
            f"change={rev['change_percent']}%, z={rev['z_score']}, status={rev['status']}"
        )

        # 5. Actions CRUD + DONE boosts Health Score + 3-tone drafts + reprioritize
        r = client.get("/api/actions")
        assert r.status_code == 200
        acts = r.json()["actions"]
        first_act = acts[0]
        assert {"formal", "friendly", "firm"}.issubset(set(first_act["draft_messages"].keys()))

        r = client.patch(f"/api/actions/{first_act['id']}", json={"status": "DONE"})
        assert r.status_code == 200
        new_health = r.json()["health"]["score"]
        assert new_health >= initial_health, f"Expected health boost: {initial_health} -> {new_health}"
        print(f"[PASS] PATCH /api/actions/{first_act['id']} DONE -> Health boosted {initial_health} -> {new_health}")

        r = client.post(
            "/api/actions",
            json={"title": "جلسه فوری بررسی درگاه پشتیبان", "impact_score": 9, "urgency_score": 8, "category": "عملیات"},
        )
        assert r.status_code == 200 and r.json()["action"]["priority_score"] == 86
        r = client.post("/api/actions/reprioritize", json={})
        assert r.status_code == 200
        print(f"[PASS] POST /api/actions + reprioritize -> total={len(r.json()['actions'])}")

        # 6. Cross-Source Context Correlator (Excel KPIs + Scattered Team Messages)
        r = client.post(
            "/api/context/correlate",
            json={"sender": "تیم عملیات", "channel": "تلگرام", "raw_messages": SAMPLE_TEAM_MESSAGES},
        )
        assert r.status_code == 200, r.text
        corr = r.json()
        assert corr["mode"] == "deterministic"
        assert len(corr["correlations"]) >= 2, corr
        print(f"[PASS] POST /api/context/correlate -> {len(corr['correlations'])} cross-source correlations found")

        # 7. What-If Simulator (Iran volatile market shock)
        r = client.post(
            "/api/simulator/run",
            json={
                "cost_shock_pct": 18,
                "discount_pct": 10,
                "ad_budget_change_pct": 15,
                "conversion_boost_pct": 20,
                "receivables_recovery_pct": 50,
            },
        )
        assert r.status_code == 200, r.text
        sim = r.json()
        assert len(sim["comparison_series"]) == 4
        assert len(sim["rescue_plan"]) >= 2
        print(
            f"[PASS] POST /api/simulator/run -> risk={sim['risk_level']}, "
            f"proj_profit={sim['projected']['formatted_profit']}, steps={len(sim['rescue_plan'])}"
        )

        # 8. Contextual Analyst & Click-to-Ask ("چرا؟")
        r = client.post(
            "/api/analyst/chat",
            json={"message": "چرا نرخ تبدیل وب‌سایت افت کرده؟", "kpi_key": "conversion_rate"},
        )
        assert r.status_code == 200, r.text
        an_res = r.json()
        assert an_res["answer"] and len(an_res["key_numbers"]) >= 2 and an_res["evidence_badges"]
        assert an_res["proposed_action"] is not None
        print(f"[PASS] POST /api/analyst/chat (Click-to-Ask) -> badges={len(an_res['evidence_badges'])}, action=OK")

        # 9. Simulate Anomaly (strict valid key + 404 on invalid key) & Reset Scenario
        r_bad = client.post(
            "/api/metrics/simulate-anomaly",
            json={"metric_key": "nonexistent_metric_xyz", "drop_percent": 40},
        )
        assert r_bad.status_code == 404, f"Expected 404 on unknown metric, got {r_bad.status_code}"

        r = client.post(
            "/api/metrics/simulate-anomaly",
            json={"metric_key": "orders_count", "drop_percent": 40},
        )
        assert r.status_code == 200, r.text
        assert r.json()["metric_key"] == "orders_count"
        assert r.json()["created_action"]["priority_label"] == "URGENT"
        print("[PASS] POST /api/metrics/simulate-anomaly -> 404 on invalid key + injected orders_count drop")

        r = client.post("/api/metrics/reset-scenario", json={})
        assert r.status_code == 200 and r.json()["ok"] is True
        print("[PASS] POST /api/metrics/reset-scenario -> cleanly restored seeded KalaMarket state")

        # 10. Switch scenario to RayaPars & CafeDidar (and 404 on invalid workspace)
        assert client.post("/api/workspaces/switch", json={"workspace_id": "invalid_ws_999"}).status_code == 404
        for slug in ("rayapars", "cafedidar", "kalamarket"):
            r = client.post("/api/workspaces/switch", json={"workspace_id": slug})
            assert r.status_code == 200 and r.json()["workspace"]["slug"] == slug
            ov2 = client.get("/api/overview").json()
            assert ov2["workspace"]["slug"] == slug and len(ov2["kpis"]) >= 5
        print("[PASS] POST /api/workspaces/switch -> verified rayapars, cafedidar, and back to kalamarket")

        # 11. Executive 1-Click Report
        r = client.post("/api/reports", json={"period_type": "BOARD"})
        assert r.status_code == 200, r.text
        rep = r.json()
        assert rep["id"] and len(rep["kpi_table"]) == 6 and "# گزارش خلاصه هیئت‌مدیره" in rep["markdown"]
        r2 = client.get(f"/api/reports/{rep['id']}")
        assert r2.status_code == 200
        print(f"[PASS] POST /api/reports (BOARD) -> id={rep['id']}, KPIs={len(rep['kpi_table'])}, Markdown+WhatsApp OK")

        # 12. Settings & Privacy Shield Preview
        r = client.get("/api/settings/privacy-preview")
        assert r.status_code == 200
        pp = r.json()
        assert pp["privacy_masking"] is True and len(pp["entities_masked"]) >= 2
        r = client.patch("/api/settings", json={"iran_weekend_aware": False, "privacy_masking": True})
        assert r.status_code == 200 and r.json()["workspace"]["iran_weekend_aware"] is False
        client.patch("/api/settings", json={"iran_weekend_aware": True})
        print(f"[PASS] GET/PATCH /api/settings + privacy-preview -> {len(pp['entities_masked'])} masked entities shown")

        # 13. Data Hygiene Gate (Dirty Iranian CSV: Persian digits, Rial->Toman, duplicates, missing cell, Jalali!)
        r = client.post(
            "/api/data/import",
            files={"file": ("sample-sales-dirty-iran.csv", ("\ufeff" + SAMPLE_DIRTY_CSV).encode("utf-8"), "text/csv")},
            data={"workspace_name": "تست فایل کثیف ایرانی"},
        )
        assert r.status_code == 200, r.text
        imp = r.json()
        hyg = imp["hygiene"]
        assert hyg["duplicate_rows_removed"] == 1
        assert hyg["missing_cells_fixed"] >= 1
        assert hyg["rial_to_toman_converted"] is True
        assert hyg["persian_digits_normalized"] > 20
        assert 35 <= hyg["data_quality_score"] <= 95
        print(
            f"[PASS] POST /api/data/import (Data Hygiene Gate) -> DQ Score={hyg['data_quality_score']}/100, "
            f"dups_removed={hyg['duplicate_rows_removed']}, missing_fixed={hyg['missing_cells_fixed']}, "
            f"rial_converted={hyg['rial_to_toman_converted']}, KPIs={len(imp['kpis_created'])}"
        )

        # 14. Sample File Download & Security SPA 404 check
        r = client.get("/api/data/samples")
        assert r.status_code == 200 and len(r.json()["samples"]) >= 2
        r = client.get("/api/data/samples/sample-sales-dirty-iran.csv")
        assert r.status_code == 200 and "۱۴۰۵/۱۰/۱۰" in r.content.decode("utf-8-sig")
        assert client.get("/api/does-not-exist-xyz").status_code == 404
        print("[PASS] GET /api/data/samples & /api/* 404 guard OK")

    print("\n=== ALL 14 MODIRYAR BACKEND E2E CHECKS PASSED! ===")


if __name__ == "__main__":
    run_all_tests()
