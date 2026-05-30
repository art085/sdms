"""
Milestone 3 — Forecast Engine tests.
Run: pytest tests/test_forecaster.py -v
"""
import sys
import os
import pytest
from datetime import date, timedelta

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from core.forecaster import (
    forecast_days_of_supply,
    forecast_all_regions,
    days_until_critical,
)
from core.calculator import calc_d_zap
from core.data_loader import get_current_snapshot, get_rolling_c_potr
from core.constants import (
    FORECAST_HORIZON_DAYS,
    CRITICAL_THRESHOLD_DAYS,
    REGION_IDS,
)


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _south_forecast():
    return forecast_days_of_supply("south", "ai92")


def _east_forecast():
    return forecast_days_of_supply("east", "ai92")


# ---------------------------------------------------------------------------
# Shape and schema
# ---------------------------------------------------------------------------

class TestForecastShape:
    def test_returns_horizon_plus_one_items(self):
        result = _south_forecast()
        assert len(result) == FORECAST_HORIZON_DAYS + 1

    def test_custom_horizon(self):
        result = forecast_days_of_supply("north", "ai92", horizon=7)
        assert len(result) == 8  # days 0..7

    def test_required_keys_present(self):
        result = _south_forecast()
        required = {"date", "t", "D_zap", "V_projected", "V_puti_arrived", "status"}
        for point in result:
            assert required <= set(point.keys()), f"Missing keys in {point}"

    def test_t_values_sequential(self):
        result = _south_forecast()
        for i, point in enumerate(result):
            assert point["t"] == i

    def test_dates_sequential(self):
        result = _south_forecast()
        today = date.fromisoformat(result[0]["date"])
        for i, point in enumerate(result):
            expected = (today + timedelta(days=i)).isoformat()
            assert point["date"] == expected

    def test_status_values_valid(self):
        valid = {"critical", "warning", "stable", "surplus"}
        for point in _south_forecast():
            assert point["status"] in valid


# ---------------------------------------------------------------------------
# Day-0 matches current snapshot
# ---------------------------------------------------------------------------

class TestDayZero:
    def test_south_day0_matches_current_d_zap(self):
        snap = get_current_snapshot("south", "ai92")
        expected_d_zap = calc_d_zap(snap["V_tek"], snap["V_puti"], snap["C_potr"])
        # Forecaster uses rolling C_potr which may differ slightly from snapshot C_potr
        result = _south_forecast()
        assert result[0]["D_zap"] == pytest.approx(expected_d_zap, abs=2.0)

    def test_east_day0_is_surplus(self):
        result = _east_forecast()
        assert result[0]["status"] == "surplus"

    def test_south_day0_is_critical(self):
        result = _south_forecast()
        assert result[0]["status"] == "critical"

    def test_west_day0_is_warning(self):
        result = forecast_days_of_supply("west", "ai92")
        assert result[0]["status"] == "warning"

    def test_day0_v_projected_equals_v_tek_plus_v_puti(self):
        snap = get_current_snapshot("south", "ai92")
        result = _south_forecast()
        expected = snap["V_tek"] + snap["V_puti"]
        assert result[0]["V_projected"] == pytest.approx(expected, rel=0.01)


# ---------------------------------------------------------------------------
# Monotonicity and non-negativity
# ---------------------------------------------------------------------------

class TestProjection:
    def test_v_projected_non_negative(self):
        for region in REGION_IDS:
            for point in forecast_days_of_supply(region, "ai92"):
                assert point["V_projected"] >= 0, (
                    f"{region} day {point['t']}: V_projected={point['V_projected']}"
                )

    def test_d_zap_non_negative(self):
        for region in REGION_IDS:
            for point in forecast_days_of_supply(region, "ai92"):
                assert point["D_zap"] >= 0

    def test_south_d_zap_decreasing_over_horizon(self):
        """South has no upcoming deliveries, so D_zap should decrease each day."""
        result = _south_forecast()
        # After day 0 the stock depletes; allow for tiny float rounding
        for i in range(1, len(result)):
            assert result[i]["D_zap"] <= result[i - 1]["D_zap"] + 0.01, (
                f"D_zap increased day {i-1}→{i}: {result[i-1]['D_zap']}→{result[i]['D_zap']}"
            )

    def test_south_reaches_zero_within_horizon(self):
        """South starts critical (D_zap≈6) so stock should hit 0 well within 14 days."""
        result = _south_forecast()
        zero_days = [p for p in result if p["V_projected"] == 0.0]
        assert len(zero_days) >= 1, "South should deplete within 14-day horizon"


# ---------------------------------------------------------------------------
# UAT scenario: South depletes in ~6 days
# ---------------------------------------------------------------------------

class TestUATScenario:
    def test_south_critical_from_day0(self):
        result = _south_forecast()
        assert result[0]["D_zap"] < CRITICAL_THRESHOLD_DAYS

    def test_south_days_until_critical_is_zero(self):
        n = days_until_critical("south", "ai92")
        assert n == 0  # already critical today

    def test_east_never_critical_in_horizon(self):
        n = days_until_critical("east", "ai92")
        assert n is None  # surplus, never hits critical

    def test_south_projected_deficit_at_day14(self):
        """By day 14 South should have zero stock (deficit confirmed)."""
        result = _south_forecast()
        day14 = result[-1]
        assert day14["V_projected"] == 0.0 or day14["D_zap"] < 1.0


# ---------------------------------------------------------------------------
# What-if: extra delivery scenario
# ---------------------------------------------------------------------------

class TestExtraDeliveries:
    def test_delivery_improves_d_zap(self):
        """Adding 5000t delivery on day 3 should improve D_zap from day 3 onward."""
        baseline = _south_forecast()
        with_delivery = forecast_days_of_supply("south", "ai92", extra_deliveries={3: 5000})
        for i in range(3, len(baseline)):
            assert with_delivery[i]["D_zap"] >= baseline[i]["D_zap"] - 0.01

    def test_delivery_on_day0_is_additive(self):
        snap = get_current_snapshot("south", "ai92")
        baseline = forecast_days_of_supply("south", "ai92")
        boosted = forecast_days_of_supply("south", "ai92", extra_deliveries={0: 10000})
        assert boosted[0]["D_zap"] > baseline[0]["D_zap"]

    def test_delivery_does_not_affect_earlier_days(self):
        """Extra delivery on day 5 should not change days 0-4."""
        baseline = _south_forecast()
        with_delivery = forecast_days_of_supply("south", "ai92", extra_deliveries={5: 5000})
        for i in range(5):
            assert with_delivery[i]["D_zap"] == pytest.approx(baseline[i]["D_zap"])


# ---------------------------------------------------------------------------
# forecast_all_regions
# ---------------------------------------------------------------------------

class TestForecastAllRegions:
    def test_returns_all_five_regions(self):
        result = forecast_all_regions()
        assert set(result.keys()) == set(REGION_IDS)

    def test_each_region_has_correct_length(self):
        result = forecast_all_regions()
        for rid, forecast in result.items():
            assert len(forecast) == FORECAST_HORIZON_DAYS + 1, rid

    def test_south_status_critical_in_all_regions_result(self):
        result = forecast_all_regions()
        assert result["south"][0]["status"] == "critical"

    def test_east_status_surplus_in_all_regions_result(self):
        result = forecast_all_regions()
        assert result["east"][0]["status"] == "surplus"
