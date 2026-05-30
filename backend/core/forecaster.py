"""
14-day rolling day-by-day D_zap forecast per region/fuel type.

Formula (from CLAUDE.md §5.4):
    V_projected[t] = V_tek - C_potr * t + V_puti_arriving[t]
    D_zap[t]       = V_projected[t] / C_potr
"""
from datetime import date, timedelta
from typing import Dict, List, Optional

from core.calculator import calc_d_zap, get_status
from core.constants import FORECAST_HORIZON_DAYS
from core.data_loader import get_current_snapshot, get_rolling_c_potr


def forecast_days_of_supply(
    region_id: str,
    fuel_type: str = "ai92",
    horizon: int = FORECAST_HORIZON_DAYS,
    extra_deliveries: Optional[Dict[int, float]] = None,
    simulate_nkz_shutdown: bool = False,
) -> List[dict]:
    """
    Return a list of `horizon + 1` dicts representing t=0 (today) through t=horizon.
    """
    snap = get_current_snapshot(region_id, fuel_type)
    V_tek = snap["V_tek"]
    V_puti = snap["V_puti"]
    
    # UAT Step 7: Simulate NKZ refinery shutdown -> V_puti = 0 for North
    if simulate_nkz_shutdown and region_id == "north":
        V_puti = 0.0

    C_potr = get_rolling_c_potr(region_id, fuel_type, days=7)
    today_str = snap["date"]
    today = date.fromisoformat(today_str)

    deliveries = extra_deliveries or {}
    
    # Baseline inventory includes V_puti which is already in transit
    baseline = V_tek + V_puti

    results = []
    cumulative_extra = 0.0
    for t in range(horizon + 1):
        cumulative_extra += deliveries.get(t, 0.0)
        
        # Subtractions for donors: negative values in extra_deliveries apply immediately
        # (meaning the fuel left the tank). So cumulative_extra can be negative.
        
        V_projected = max(0.0, baseline + cumulative_extra - C_potr * t)
        D_zap = V_projected / C_potr if C_potr > 0 else 0.0

        results.append({
            "date": (today + timedelta(days=t)).isoformat(),
            "t": t,
            "D_zap": round(D_zap, 2),
            "V_projected": round(V_projected, 1),
            "V_puti_arrived": round(V_puti + cumulative_extra, 1),
            "status": get_status(D_zap),
        })

    return results


def forecast_all_regions(
    fuel_type: str = "ai92",
    horizon: int = FORECAST_HORIZON_DAYS,
    active_routes: Optional[List[dict]] = None,
    simulate_nkz_shutdown: bool = False,
) -> Dict[str, List[dict]]:
    """Forecast for all 5 regions with optional scenario simulation."""
    from core.constants import REGION_IDS
    
    # Build extra deliveries map: {region_id: {day: volume}}
    # For donor: subtract volume at t=0
    # For recipient: add volume at t=duration_days
    region_deliveries = {rid: {} for rid in REGION_IDS}
    
    if active_routes:
        for route in active_routes:
            frm = route.get("from")
            to = route.get("to")
            vol = route.get("volume", 0)
            days = route.get("duration_days", 0)
            
            if frm in region_deliveries:
                region_deliveries[frm][0] = region_deliveries[frm].get(0, 0) - vol
            if to in region_deliveries:
                region_deliveries[to][days] = region_deliveries[to].get(days, 0) + vol

    return {
        rid: forecast_days_of_supply(
            rid, 
            fuel_type, 
            horizon, 
            region_deliveries[rid],
            simulate_nkz_shutdown
        ) 
        for rid in REGION_IDS
    }


def days_until_critical(region_id: str, fuel_type: str = "ai92") -> Optional[int]:
    from core.constants import CRITICAL_THRESHOLD_DAYS
    forecast = forecast_days_of_supply(region_id, fuel_type)
    for point in forecast:
        if point["D_zap"] < CRITICAL_THRESHOLD_DAYS:
            return point["t"]
    return None
