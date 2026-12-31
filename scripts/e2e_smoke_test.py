#!/usr/bin/env python3
"""End-to-End API smoke test for NabzModir AI against API_CONTRACT.md.

Usage (after merging backend + frontend and starting uvicorn on port 8000):
    python3 scripts/e2e_smoke_test.py [http://127.0.0.1:8000]
"""

from __future__ import annotations

import json
import sys
import urllib.error
import urllib.request
from pathlib import Path

BASE_URL = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8000").rstrip("/")
ROOT = Path(__file__).resolve().parents[1]


def req_json(method: str, path: str, body: dict | None = None) -> dict:
    data = json.dumps(body).encode("utf-8") if body is not None else None
    headers = {"Content-Type": "application/json"} if data is not None else {}
    req = urllib.request.Request(f"{BASE_URL}{path}", data=data, headers=headers, method=method)
    with urllib.request.urlopen(req, timeout=20) as resp:
        assert 200 <= resp.status < 300, f"{method} {path} returned {resp.status}"
        return json.loads(resp.read().decode("utf-8"))


def main() -> int:
    checks: list[tuple[str, bool, str]] = []

    def check(name: str, fn) -> None:
        try:
            detail = fn()
            checks.append((name, True, str(detail or "ok")))
            print(f"[PASS] {name}: {detail}")
        except Exception as exc:
            checks.append((name, False, str(exc)))
            print(f"[FAIL] {name}: {exc}")

    # 1. Workspaces & Overview
    check("GET /api/workspaces", lambda: f"{len(req_json('GET', '/api/workspaces').get('workspaces', []))} workspaces")
    check("GET /api/overview", lambda: f"health={req_json('GET', '/api/overview').get('health', {}).get('score')}")
    check("POST /api/workspaces/switch (cafedidar)", lambda: req_json("POST", "/api/workspaces/switch", {"workspace_id": "cafedidar"}).get("ok"))
    check("POST /api/workspaces/switch (kalamarket)", lambda: req_json("POST", "/api/workspaces/switch", {"workspace_id": "kalamarket"}).get("ok"))

    # 2. Metrics, Simulate Anomaly & Reset
    check("GET /api/metrics", lambda: f"{len(req_json('GET', '/api/metrics').get('metrics', []))} metrics")
    check("POST /api/metrics/simulate-anomaly", lambda: req_json("POST", "/api/metrics/simulate-anomaly", {"metric_key": "revenue", "drop_percent": 30}).get("ok"))
    check("POST /api/metrics/reset-scenario", lambda: req_json("POST", "/api/metrics/reset-scenario", {}).get("ok"))

    # 3. Actions
    check("GET /api/actions", lambda: f"{len(req_json('GET', '/api/actions').get('actions', []))} actions")

    # 4. Context Correlation (Team Messages)
    sample_msg = (ROOT / "backend" / "sample_files" / "sample-team-messages.txt").read_text(encoding="utf-8")
    check(
        "POST /api/context/correlate",
        lambda: f"{len(req_json('POST', '/api/context/correlate', {'raw_messages': sample_msg}).get('correlations', []))} correlations",
    )

    # 5. What-If Simulator
    check(
        "POST /api/simulator/run",
        lambda: req_json(
            "POST",
            "/api/simulator/run",
            {"cost_shock_pct": 15, "discount_pct": 5, "ad_budget_change_pct": 10, "conversion_boost_pct": 10},
        ).get("risk_level"),
    )

    # 6. Contextual Analyst ("Why?")
    check(
        "POST /api/analyst/chat",
        lambda: req_json("POST", "/api/analyst/chat", {"message": "چرا فروش امروز افت کرد؟", "kpi_key": "revenue"}).get("mode"),
    )

    # 7. Reports (DAILY)
    check(
        "POST /api/reports (DAILY)",
        lambda: req_json("POST", "/api/reports", {"period_type": "DAILY"}).get("title"),
    )
    check("GET /api/reports", lambda: f"{len(req_json('GET', '/api/reports').get('reports', []))} reports")

    # 8. Settings & Privacy Shield Preview
    check(
        "GET /api/settings",
        lambda: (lambda s: s["privacy_masking"] if "privacy_masking" in s else s.get("workspace", {}).get("privacy_masking"))(
            req_json("GET", "/api/settings")
        ),
    )
    check("GET /api/settings/privacy-preview", lambda: f"{len(req_json('GET', '/api/settings/privacy-preview').get('entities_masked', []))} masked entities")

    # 9. Sample Files Download
    check("GET /api/data/samples", lambda: req_json("GET", "/api/data/samples"))

    failed = [c for c in checks if not c[1]]
    print(f"\nSummary: {len(checks) - len(failed)}/{len(checks)} checks passed.")
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
