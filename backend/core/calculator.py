"""
Core KPI formulas for the Fuel Deficit DSS.
All variable names follow the canonical domain model from CLAUDE.md §3.
"""
from typing import Literal

from core.constants import (
    CRITICAL_THRESHOLD_DAYS,
    WARNING_THRESHOLD_DAYS,
    SURPLUS_THRESHOLD_DAYS,
    FORECAST_HORIZON_DAYS,
)

StatusType = Literal["critical", "warning", "stable", "surplus"]


def calc_d_zap(V_tek: float, V_puti: float, C_potr: float) -> float:
    """Days of supply remaining: (V_tek + V_puti) / C_potr."""
    if C_potr <= 0:
        raise ValueError("C_potr must be positive")
    return (V_tek + V_puti) / C_potr


def calc_v_def(D_zap: float, C_potr: float, horizon: int = FORECAST_HORIZON_DAYS) -> float:
    """
    Forecast deficit in tonnes over the planning horizon (default 14 days).
    Returns 0 when D_zap >= horizon (no deficit expected).
    """
    if D_zap >= horizon:
        return 0.0
    return (horizon - D_zap) * C_potr


def calc_v_svob(V_max: float, V_tek: float) -> float:
    """Free storage capacity in tonnes."""
    return max(0.0, V_max - V_tek)


def get_status(D_zap: float) -> StatusType:
    """Traffic-light status derived from days of supply remaining."""
    if D_zap < CRITICAL_THRESHOLD_DAYS:
        return "critical"
    if D_zap < WARNING_THRESHOLD_DAYS:
        return "warning"
    if D_zap < SURPLUS_THRESHOLD_DAYS:
        return "stable"
    return "surplus"


def calc_percent_full(V_tek: float, V_max: float) -> float:
    """Storage fill level as a percentage (0–100)."""
    if V_max <= 0:
        raise ValueError("V_max must be positive")
    return round(V_tek / V_max * 100, 1)


def calc_region_kpis(V_tek: float, V_puti: float, C_potr: float, V_max: float) -> dict:
    """Compute all KPIs for a region snapshot in one call."""
    D_zap = calc_d_zap(V_tek, V_puti, C_potr)
    return {
        "D_zap": round(D_zap, 2),
        "V_def": round(calc_v_def(D_zap, C_potr), 1),
        "V_svob": round(calc_v_svob(V_max, V_tek), 1),
        "percent_full": calc_percent_full(V_tek, V_max),
        "status": get_status(D_zap),
    }
