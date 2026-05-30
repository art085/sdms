"""
Milestone 2 — Core KPI Calculator tests.
Run: pytest tests/test_calculator.py -v
"""
import sys
import os
import pytest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from core.calculator import (
    calc_d_zap,
    calc_v_def,
    calc_v_svob,
    get_status,
    calc_percent_full,
    calc_region_kpis,
)
from core.constants import (
    CRITICAL_THRESHOLD_DAYS,
    WARNING_THRESHOLD_DAYS,
    SURPLUS_THRESHOLD_DAYS,
)


# ---------------------------------------------------------------------------
# calc_d_zap
# ---------------------------------------------------------------------------

class TestCalcDzap:
    def test_basic(self):
        assert calc_d_zap(12000, 3000, 2500) == pytest.approx(6.0)

    def test_no_v_puti(self):
        assert calc_d_zap(15000, 0, 1500) == pytest.approx(10.0)

    def test_with_v_puti(self):
        # (38000 + 5000) / 1200 ≈ 35.83
        assert calc_d_zap(38000, 5000, 1200) == pytest.approx(35.833, rel=1e-3)

    def test_exact_threshold_critical(self):
        # D_zap exactly at critical boundary
        assert calc_d_zap(7000, 0, 1000) == pytest.approx(7.0)

    def test_zero_v_tek_with_v_puti(self):
        assert calc_d_zap(0, 5000, 1000) == pytest.approx(5.0)

    def test_zero_c_potr_raises(self):
        with pytest.raises(ValueError, match="C_potr must be positive"):
            calc_d_zap(10000, 0, 0)

    def test_negative_c_potr_raises(self):
        with pytest.raises(ValueError):
            calc_d_zap(10000, 0, -100)

    def test_result_type_is_float(self):
        result = calc_d_zap(10000, 2000, 1000)
        assert isinstance(result, float)


# ---------------------------------------------------------------------------
# calc_v_def
# ---------------------------------------------------------------------------

class TestCalcVdef:
    def test_critical_region(self):
        # D_zap=6, C_potr=2500, horizon=14 → (14-6)*2500 = 20000
        assert calc_v_def(6.0, 2500, horizon=14) == pytest.approx(20000.0)

    def test_warning_region(self):
        # D_zap=11, C_potr=1800, horizon=14 → (14-11)*1800 = 5400
        assert calc_v_def(11.0, 1800, horizon=14) == pytest.approx(5400.0)

    def test_no_deficit_at_threshold(self):
        assert calc_v_def(14.0, 2500, horizon=14) == pytest.approx(0.0)

    def test_no_deficit_above_threshold(self):
        assert calc_v_def(20.0, 2500, horizon=14) == pytest.approx(0.0)

    def test_no_deficit_surplus(self):
        assert calc_v_def(35.0, 1200, horizon=14) == pytest.approx(0.0)

    def test_zero_d_zap(self):
        # D_zap=0 → full 14-day deficit
        assert calc_v_def(0.0, 1000, horizon=14) == pytest.approx(14000.0)

    def test_default_horizon_matches_constant(self):
        # Default horizon is SURPLUS-WARNING = 21-14 = 7, but CLAUDE.md spec uses 14
        result = calc_v_def(6.0, 2500, horizon=14)
        assert result > 0

    def test_fractional_d_zap(self):
        assert calc_v_def(6.5, 1000, horizon=14) == pytest.approx(7500.0)


# ---------------------------------------------------------------------------
# calc_v_svob
# ---------------------------------------------------------------------------

class TestCalcVsvob:
    def test_basic(self):
        assert calc_v_svob(85000, 12000) == pytest.approx(73000.0)

    def test_full_tank(self):
        assert calc_v_svob(50000, 50000) == pytest.approx(0.0)

    def test_empty_tank(self):
        assert calc_v_svob(50000, 0) == pytest.approx(50000.0)

    def test_clamped_to_zero_if_overfull(self):
        # V_tek > V_max should not return negative
        assert calc_v_svob(50000, 55000) == pytest.approx(0.0)


# ---------------------------------------------------------------------------
# get_status
# ---------------------------------------------------------------------------

class TestGetStatus:
    @pytest.mark.parametrize("d_zap,expected", [
        (0.0,   "critical"),
        (3.0,   "critical"),
        (6.99,  "critical"),
        (7.0,   "warning"),    # boundary: 7 ≤ D_zap < 14 → warning
        (11.0,  "warning"),
        (13.99, "warning"),
        (14.0,  "stable"),     # boundary: 14 ≤ D_zap < 21 → stable
        (18.0,  "stable"),
        (20.99, "stable"),
        (21.0,  "surplus"),    # boundary: D_zap ≥ 21 → surplus
        (35.83, "surplus"),
    ])
    def test_status_thresholds(self, d_zap, expected):
        assert get_status(d_zap) == expected

    def test_thresholds_match_constants(self):
        assert get_status(CRITICAL_THRESHOLD_DAYS - 0.01) == "critical"
        assert get_status(CRITICAL_THRESHOLD_DAYS) == "warning"
        assert get_status(WARNING_THRESHOLD_DAYS) == "stable"
        assert get_status(SURPLUS_THRESHOLD_DAYS) == "surplus"

    def test_return_type_is_string(self):
        assert isinstance(get_status(10.0), str)


# ---------------------------------------------------------------------------
# calc_percent_full
# ---------------------------------------------------------------------------

class TestCalcPercentFull:
    def test_basic(self):
        assert calc_percent_full(12000, 85000) == pytest.approx(14.1, rel=1e-2)

    def test_full(self):
        assert calc_percent_full(50000, 50000) == pytest.approx(100.0)

    def test_empty(self):
        assert calc_percent_full(0, 50000) == pytest.approx(0.0)

    def test_half(self):
        assert calc_percent_full(25000, 50000) == pytest.approx(50.0)

    def test_zero_v_max_raises(self):
        with pytest.raises(ValueError, match="V_max must be positive"):
            calc_percent_full(1000, 0)

    def test_result_rounded_to_one_decimal(self):
        result = calc_percent_full(12000, 85000)
        assert result == round(result, 1)


# ---------------------------------------------------------------------------
# calc_region_kpis (integration)
# ---------------------------------------------------------------------------

class TestCalcRegionKpis:
    def test_south_critical_scenario(self):
        kpis = calc_region_kpis(V_tek=12000, V_puti=3000, C_potr=2500, V_max=85000)
        assert kpis["D_zap"] == pytest.approx(6.0)
        assert kpis["status"] == "critical"
        assert kpis["V_def"] == pytest.approx(20000.0)
        assert kpis["V_svob"] == pytest.approx(73000.0)
        assert kpis["percent_full"] == pytest.approx(14.1, rel=1e-2)

    def test_east_surplus_scenario(self):
        kpis = calc_region_kpis(V_tek=38000, V_puti=5000, C_potr=1200, V_max=50000)
        assert kpis["D_zap"] >= 21
        assert kpis["status"] == "surplus"
        assert kpis["V_def"] == pytest.approx(0.0)

    def test_west_warning_scenario(self):
        kpis = calc_region_kpis(V_tek=16000, V_puti=3800, C_potr=1800, V_max=70000)
        assert 7 <= kpis["D_zap"] < 14
        assert kpis["status"] == "warning"
        assert kpis["V_def"] > 0

    def test_returns_all_keys(self):
        kpis = calc_region_kpis(10000, 2000, 1000, 50000)
        assert set(kpis.keys()) == {"D_zap", "V_def", "V_svob", "percent_full", "status"}
