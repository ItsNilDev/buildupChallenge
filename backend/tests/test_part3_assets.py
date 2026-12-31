"""Validation tests for Part 3 assets: seed datasets, sample files, and pitch deck."""

from __future__ import annotations

import csv
import math
import sys
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "backend"))

from app.seed_data import SCENARIO_SLUGS, list_sample_files, load_all_scenarios, load_scenario


def _iran_z_score(points: list[dict], weekend_aware: bool = True) -> float:
    latest = points[-1]
    history = points[:-1]
    cohort = (
        [p["value"] for p in history if p["is_weekend"] == latest["is_weekend"]]
        if weekend_aware
        else [p["value"] for p in history]
    )
    mean = sum(cohort) / len(cohort)
    var = sum((x - mean) ** 2 for x in cohort) / max(len(cohort) - 1, 1)
    std = math.sqrt(var)
    assert std > 0, "Zero std dev detected in seed series"
    return (latest["value"] - mean) / std


def test_seed_scenarios_structure_and_math() -> None:
    scenarios = load_all_scenarios()
    assert len(scenarios) == 3
    assert [s["slug"] for s in scenarios] == list(SCENARIO_SLUGS)

    for sc in scenarios:
        assert sc["today_jalali"] == "۱۰ دی ۱۴۰۵"
        assert len(sc["kpis"]) == 6
        assert len(sc["team_members"]) >= 3
        assert len(sc["team_notes"]) >= 2
        assert len(sc["initial_actions"]) >= 2
        assert sc["initial_brief"]["headline"]
        assert sc["sample_privacy_text"]

        for kpi in sc["kpis"]:
            pts = kpi["points"]
            assert len(pts) == 30, f"{sc['slug']}.{kpi['key']} must have 30 points"
            prev_d = None
            for p in pts:
                d = date.fromisoformat(p["date"])
                assert p["is_weekend"] == (d.weekday() in (3, 4))
                if prev_d is not None:
                    assert (d - prev_d).days == 1
                prev_d = d
                assert p["jalali"]
                assert isinstance(p["breakdown"], dict) and len(p["breakdown"]) >= 2

        for act in sc["initial_actions"]:
            dm = act["draft_messages"]
            assert set(dm.keys()) == {"formal", "friendly", "firm"}
            assert all(len(v) > 20 for v in dm.values())

    # Kalamarket planted crises: revenue & conversion CRITICAL, repeat POSITIVE
    km = load_scenario("kalamarket")
    km_kpis = {k["key"]: k for k in km["kpis"]}
    assert _iran_z_score(km_kpis["revenue"]["points"]) <= -2.3
    assert _iran_z_score(km_kpis["conversion_rate"]["points"]) <= -2.3
    assert _iran_z_score(km_kpis["low_stock_skus"]["points"]) >= 1.8
    assert _iran_z_score(km_kpis["support_response_min"]["points"]) >= 1.8
    assert _iran_z_score(km_kpis["repeat_customer_rate"]["points"]) >= 2.0

    # CafeDidar showcase: Iran Weekend-Aware catches Thu drop that naive Z-score misses!
    cd = load_scenario("cafedidar")
    cd_rev = {k["key"]: k for k in cd["kpis"]}["branch_revenue"]["points"]
    assert _iran_z_score(cd_rev, weekend_aware=True) <= -2.3
    assert abs(_iran_z_score(cd_rev, weekend_aware=False)) < 1.0


def test_sample_files_dirty_iran_and_messages() -> None:
    samples = list_sample_files()
    names = {s["filename"] for s in samples}
    assert names == {"sample-sales-dirty-iran.csv", "sample-team-messages.txt"}

    csv_path = ROOT / "backend" / "sample_files" / "sample-sales-dirty-iran.csv"
    raw_csv = csv_path.read_text(encoding="utf-8")
    # Must contain Persian digits, Arabic ي/ك, Rial & Toman, duplicates, and missing cells
    assert any(ch in raw_csv for ch in "۰۱۲۳۴۵۶۷۸۹")
    assert "ي" in raw_csv and "ك" in raw_csv
    assert ("ریال" in raw_csv or "ريال" in raw_csv) and "تومان" in raw_csv

    rows = list(csv.reader(raw_csv.splitlines()))
    header, body = rows[0], rows[1:]
    assert len(header) >= 5
    assert len(body) >= 30
    # Verify exact duplicate rows exist (>= 2 duplicates)
    unique_rows = {tuple(r) for r in body}
    assert len(body) - len(unique_rows) >= 2
    # Verify missing cells exist (>= 2 blank cells)
    blank_cells = sum(1 for r in body for cell in r if cell.strip() == "")
    assert blank_cells >= 2

    msg_path = ROOT / "backend" / "sample_files" / "sample-team-messages.txt"
    raw_msg = msg_path.read_text(encoding="utf-8")
    assert "درگاه پرداخت" in raw_msg
    assert "انبار" in raw_msg
    assert "پشتیبانی" in raw_msg
    assert "۰۹۱۹۸۷۶۵۴۳۲" in raw_msg


def test_pitch_deck_has_seven_slides() -> None:
    html = (ROOT / "pitch-deck" / "slides.html").read_text(encoding="utf-8")
    assert html.count("<section class=\"slide") == 7
    assert "نَبضِ مدیر" in html
    assert "sample-sales-dirty-iran.csv" in html


if __name__ == "__main__":
    test_seed_scenarios_structure_and_math()
    test_sample_files_dirty_iran_and_messages()
    test_pitch_deck_has_seven_slides()
    print("ALL PART 3 ASSET VALIDATION TESTS PASSED!")
