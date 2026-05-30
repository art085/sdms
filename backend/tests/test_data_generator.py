"""
Milestone 1 — Synthetic Data Generator tests.
Run: pytest tests/test_data_generator.py -v
"""
import csv
import json
import hashlib
import os
import subprocess
import sys
import pytest

DATA_DIR = os.path.join(os.path.dirname(__file__), "..", "data")
GENERATOR = os.path.join(DATA_DIR, "generate_synthetic.py")
PYTHON = sys.executable

REGIONS_FILE = os.path.join(DATA_DIR, "regions.json")
ROUTES_FILE = os.path.join(DATA_DIR, "transit_routes.json")
STOCKS_FILE = os.path.join(DATA_DIR, "fuel_stocks.csv")
HISTORY_FILE = os.path.join(DATA_DIR, "consumption_history.csv")

REQUIRED_STOCK_COLS = {"date", "region_id", "fuel_type", "V_tek", "V_puti", "C_potr", "V_max"}
REQUIRED_HISTORY_COLS = {"date", "region_id", "fuel_type", "actual_consumption", "day_of_week", "month", "is_holiday"}
EXPECTED_REGIONS = {"north", "south", "east", "west", "central"}
EXPECTED_FUEL_TYPES = {"ai92", "ai95", "diesel"}


# ---------------------------------------------------------------------------
# Fixtures
# ---------------------------------------------------------------------------

@pytest.fixture(scope="module")
def regions():
    with open(REGIONS_FILE, encoding="utf-8") as f:
        return json.load(f)


@pytest.fixture(scope="module")
def routes():
    with open(ROUTES_FILE, encoding="utf-8") as f:
        return json.load(f)


@pytest.fixture(scope="module")
def stocks():
    with open(STOCKS_FILE, encoding="utf-8") as f:
        return list(csv.DictReader(f))


@pytest.fixture(scope="module")
def history():
    with open(HISTORY_FILE, encoding="utf-8") as f:
        return list(csv.DictReader(f))


# ---------------------------------------------------------------------------
# File existence
# ---------------------------------------------------------------------------

def test_all_files_exist():
    for path in [REGIONS_FILE, ROUTES_FILE, STOCKS_FILE, HISTORY_FILE]:
        assert os.path.exists(path), f"Missing: {path}"


# ---------------------------------------------------------------------------
# regions.json
# ---------------------------------------------------------------------------

def test_regions_count(regions):
    assert len(regions) == 5

def test_regions_ids(regions):
    ids = {r["id"] for r in regions}
    assert ids == EXPECTED_REGIONS

def test_regions_required_fields(regions):
    required = {"id", "name_ru", "name_en", "V_max", "oblasts", "coordinates"}
    for r in regions:
        missing = required - r.keys()
        assert not missing, f"Region {r.get('id')} missing fields: {missing}"

def test_regions_v_max_positive(regions):
    for r in regions:
        assert r["V_max"] > 0, f"Region {r['id']} has non-positive V_max"

def test_regions_coordinates_valid(regions):
    for r in regions:
        lat = r["coordinates"]["lat"]
        lng = r["coordinates"]["lng"]
        assert 40 <= lat <= 56, f"Region {r['id']} lat out of Kazakhstan bounds"
        assert 49 <= lng <= 88, f"Region {r['id']} lng out of Kazakhstan bounds"


# ---------------------------------------------------------------------------
# transit_routes.json
# ---------------------------------------------------------------------------

def test_routes_not_empty(routes):
    assert len(routes) >= 10, "Expected at least 10 transit routes"

def test_routes_required_fields(routes):
    required = {"from", "to", "transport_type", "duration_days", "capacity_per_unit", "cost_per_tonne"}
    for r in routes:
        missing = required - r.keys()
        assert not missing, f"Route {r} missing fields: {missing}"

def test_routes_transport_types(routes):
    types = {r["transport_type"] for r in routes}
    assert "auto" in types
    assert "rail" in types

def test_routes_positive_values(routes):
    for r in routes:
        assert r["duration_days"] > 0
        assert r["capacity_per_unit"] > 0
        assert r["cost_per_tonne"] > 0

def test_east_to_south_route_exists(routes):
    found = [r for r in routes if r["from"] == "east" and r["to"] == "south"]
    assert len(found) >= 1, "No east→south route found"

def test_east_to_south_auto_duration(routes):
    auto_routes = [r for r in routes if r["from"] == "east" and r["to"] == "south" and r["transport_type"] == "auto"]
    assert any(r["duration_days"] == 5 for r in auto_routes), "east→south auto should take 5 days"


# ---------------------------------------------------------------------------
# fuel_stocks.csv
# ---------------------------------------------------------------------------

def test_stocks_row_count(stocks):
    # 5 regions × 3 fuel types × 90 days
    assert len(stocks) == 1350

def test_stocks_columns(stocks):
    actual = set(stocks[0].keys())
    assert REQUIRED_STOCK_COLS <= actual

def test_stocks_regions_coverage(stocks):
    ids = {r["region_id"] for r in stocks}
    assert ids == EXPECTED_REGIONS

def test_stocks_fuel_types_coverage(stocks):
    types = {r["fuel_type"] for r in stocks}
    assert types == EXPECTED_FUEL_TYPES

def test_stocks_v_tek_positive(stocks):
    for row in stocks:
        assert float(row["V_tek"]) >= 0, f"Negative V_tek on {row['date']} {row['region_id']}"

def test_stocks_v_puti_non_negative(stocks):
    for row in stocks:
        assert float(row["V_puti"]) >= 0

def test_stocks_c_potr_positive(stocks):
    for row in stocks:
        assert float(row["C_potr"]) > 0

def test_stocks_v_tek_within_v_max(stocks):
    for row in stocks:
        v_tek = float(row["V_tek"])
        v_max = float(row["V_max"])
        assert v_tek <= v_max * 1.01, f"V_tek exceeds V_max on {row['date']} {row['region_id']}"


# ---------------------------------------------------------------------------
# UAT deficit scenario checks (today's injected values)
# ---------------------------------------------------------------------------

def _get_today_row(stocks, region_id, fuel_type="ai92"):
    today = "2026-05-16"
    for row in stocks:
        if row["date"] == today and row["region_id"] == region_id and row["fuel_type"] == fuel_type:
            return row
    return None

def _d_zap(row) -> float:
    v_tek = float(row["V_tek"])
    v_puti = float(row["V_puti"])
    c_potr = float(row["C_potr"])
    return (v_tek + v_puti) / c_potr

def test_south_is_critical_today(stocks):
    row = _get_today_row(stocks, "south")
    assert row is not None, "No south/ai92 row for today"
    d = _d_zap(row)
    assert d < 7, f"South D_zap={d:.1f} should be < 7 (CRITICAL)"

def test_west_is_warning_today(stocks):
    row = _get_today_row(stocks, "west")
    assert row is not None
    d = _d_zap(row)
    assert 7 <= d < 14, f"West D_zap={d:.1f} should be 7–14 (WARNING)"

def test_east_is_surplus_today(stocks):
    row = _get_today_row(stocks, "east")
    assert row is not None
    d = _d_zap(row)
    assert d >= 21, f"East D_zap={d:.1f} should be ≥ 21 (SURPLUS)"

def test_at_least_two_deficit_events_in_last_30_days(stocks):
    """At least 2 rows in last 30 days where D_zap < 7 (any region, ai92)."""
    from datetime import date, timedelta
    today = date(2026, 5, 16)
    cutoff = (today - timedelta(days=30)).isoformat()
    critical_days = set()
    for row in stocks:
        if row["fuel_type"] == "ai92" and row["date"] >= cutoff:
            if _d_zap(row) < 7:
                critical_days.add((row["date"], row["region_id"]))
    assert len(critical_days) >= 2, f"Expected ≥2 deficit events, found {len(critical_days)}: {critical_days}"


# ---------------------------------------------------------------------------
# consumption_history.csv
# ---------------------------------------------------------------------------

def test_history_row_count(history):
    # 5 regions × 3 fuel types × 730 days
    assert len(history) == 10950

def test_history_columns(history):
    actual = set(history[0].keys())
    assert REQUIRED_HISTORY_COLS <= actual

def test_history_actual_consumption_positive(history):
    for row in history:
        assert float(row["actual_consumption"]) > 0

def test_history_is_holiday_binary(history):
    for row in history:
        assert row["is_holiday"] in ("0", "1"), f"is_holiday should be 0 or 1, got {row['is_holiday']}"

def test_history_day_of_week_range(history):
    for row in history:
        dow = int(row["day_of_week"])
        assert 0 <= dow <= 6

def test_history_month_range(history):
    for row in history:
        m = int(row["month"])
        assert 1 <= m <= 12

def test_history_winter_higher_consumption_north(history):
    """Jan–Feb consumption for north/ai92 should be > July–Aug average."""
    winter = [float(r["actual_consumption"]) for r in history
              if r["region_id"] == "north" and r["fuel_type"] == "ai92" and int(r["month"]) in (1, 2)]
    summer = [float(r["actual_consumption"]) for r in history
              if r["region_id"] == "north" and r["fuel_type"] == "ai92" and int(r["month"]) in (7, 8)]
    assert winter and summer
    assert sum(winter) / len(winter) > sum(summer) / len(summer)


# ---------------------------------------------------------------------------
# Determinism
# ---------------------------------------------------------------------------

def _file_md5(path: str) -> str:
    h = hashlib.md5()
    with open(path, "rb") as f:
        h.update(f.read())
    return h.hexdigest()

def test_generator_is_deterministic(tmp_path):
    """Running the generator twice produces identical files."""
    # First run (files already exist from fixture setup)
    hash1_stocks = _file_md5(STOCKS_FILE)
    hash1_history = _file_md5(HISTORY_FILE)

    # Second run
    result = subprocess.run(
        [PYTHON, GENERATOR],
        capture_output=True, text=True, cwd=DATA_DIR
    )
    assert result.returncode == 0, f"Generator failed: {result.stderr}"

    hash2_stocks = _file_md5(STOCKS_FILE)
    hash2_history = _file_md5(HISTORY_FILE)

    assert hash1_stocks == hash2_stocks, "fuel_stocks.csv not deterministic"
    assert hash1_history == hash2_history, "consumption_history.csv not deterministic"
