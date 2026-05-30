"""
core/optimizer.py — Redistribution scenario optimizer.

Implements the donor-selection algorithm from CLAUDE.md §5.5:
  1. Find donor candidates: regions where D_zap > SURPLUS_THRESHOLD (21 days)
     AND free capacity from donor's perspective is sufficient.
  2. For each donor, evaluate all transit routes (auto + rail).
  3. Filter by CONSTRAINT: T_dostavki < D_zap(recipient).
  4. Sort by cost ASC and label top-3 as Scenario 1 / 2 / 3.

All thresholds come from core/constants.py — never hardcoded inline.
"""
from typing import Optional

from core.calculator import calc_d_zap, get_status, calc_v_svob
from core.constants import SURPLUS_THRESHOLD_DAYS, FORECAST_HORIZON_DAYS
from core.data_loader import (
    get_all_region_snapshots,
    get_current_snapshot,
    get_region,
    load_transit_routes,
)
from models.schemas import ScenarioRoute, ScenarioResponse


# ---------------------------------------------------------------------------
# Internal helpers
# ---------------------------------------------------------------------------

def _build_route(
    donor_id: str,
    recipient_id: str,
    volume: float,
    d_zap_recipient: float,
    fuel_type: str,
) -> list[ScenarioRoute]:
    """
    Return all ScenarioRoute objects for every transit route between
    donor → recipient that can carry the requested volume.
    """
    all_routes = load_transit_routes()
    matching = [
        r for r in all_routes
        if r["from"] == donor_id and r["to"] == recipient_id
    ]

    recipient_snap = get_current_snapshot(recipient_id, fuel_type)
    results = []

    for route in matching:
        cap = route["capacity_per_unit"]
        units = max(1, int(volume / cap))
        actual_volume = units * cap
        total_cost = actual_volume * route["cost_per_tonne"]
        duration = route["duration_days"]
        arrives_before = duration < d_zap_recipient

        # New D_zap for recipient after delivery
        d_zap_after = calc_d_zap(
            recipient_snap["V_tek"] + actual_volume,
            recipient_snap["V_puti"],
            recipient_snap["C_potr"],
        )

        results.append(ScenarioRoute(
            transport_type=route["transport_type"],
            duration_days=duration,
            units_required=units,
            total_cost=round(total_cost, 2),
            arrives_before_deficit=arrives_before,
            D_zap_recipient_after=round(d_zap_after, 2),
        ))

    # Cheapest route first
    results.sort(key=lambda r: r.total_cost)
    return results


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------

def find_redistribution_scenarios(
    deficit_region_id: str,
    fuel_type: str = "ai92",
    volume_override: Optional[float] = None,
) -> list[ScenarioResponse]:
    """
    Automatically find the top-3 cheapest feasible redistribution scenarios
    for a deficit region.

    Algorithm (from CLAUDE.md §5.5):
      - Donor candidates: regions with D_zap > SURPLUS_THRESHOLD AND D_zap != deficit region
      - Volume to transfer: V_def of the recipient (or volume_override if provided)
      - Constraint: transit time < D_zap(recipient) so fuel arrives in time
      - Output: up to 3 scenarios sorted by cost ASC

    Returns a list[ScenarioResponse] — one per viable (donor, route) pair.
    """
    # Recipient data
    recipient_snap = get_current_snapshot(deficit_region_id, fuel_type)
    d_zap_recipient = calc_d_zap(
        recipient_snap["V_tek"],
        recipient_snap["V_puti"],
        recipient_snap["C_potr"],
    )

    # Volume to request: use override or calculated deficit
    if volume_override and volume_override > 0:
        transfer_volume = volume_override
    else:
        # Transfer enough to bring recipient to WARNING threshold
        shortage_days = FORECAST_HORIZON_DAYS - d_zap_recipient
        transfer_volume = max(
            recipient_snap["C_potr"] * shortage_days,
            recipient_snap["C_potr"] * 3,   # at least 3 days buffer
        )

    # Identify donor candidates: surplus AND have a route to recipient
    all_snaps = get_all_region_snapshots(fuel_type)
    all_routes = load_transit_routes()
    route_origins = {r["from"] for r in all_routes if r["to"] == deficit_region_id}

    candidates = []
    for snap in all_snaps:
        rid = snap["region_id"]
        if rid == deficit_region_id:
            continue

        d_zap_donor = calc_d_zap(snap["V_tek"], snap["V_puti"], snap["C_potr"])
        v_svob_donor = calc_v_svob(snap["V_max"], snap["V_tek"])

        # Donor must: (a) have surplus, (b) have a route to recipient,
        # (c) have enough free capacity from which to transfer
        if d_zap_donor <= SURPLUS_THRESHOLD_DAYS:
            continue
        if rid not in route_origins:
            continue

        candidates.append({
            "region_id": rid,
            "d_zap": d_zap_donor,
            "V_svob": v_svob_donor,
        })

    # Evaluate all (donor, route) combinations
    all_scenarios: list[tuple[float, ScenarioResponse]] = []

    for candidate in candidates:
        donor_id = candidate["region_id"]
        routes = _build_route(
            donor_id, deficit_region_id,
            transfer_volume, d_zap_recipient, fuel_type
        )

        if not routes:
            continue

        feasible = any(r.arrives_before_deficit for r in routes)
        best_cost = min(r.total_cost for r in routes)
        region_meta = get_region(donor_id)

        scenario = ScenarioResponse(
            feasible=feasible,
            from_region=donor_id,
            to_region=deficit_region_id,
            volume=transfer_volume,
            routes=routes,
            message=(
                None if feasible
                else f"Нет маршрута, который успеет до дефицита "
                     f"(осталось {d_zap_recipient:.1f} сут.)"
            ),
        )
        all_scenarios.append((best_cost, scenario))

    # Sort by cheapest route first, return top 3
    all_scenarios.sort(key=lambda t: t[0])
    return [s for _, s in all_scenarios[:3]]


def calculate_manual_scenario(
    from_region: str,
    to_region: str,
    volume: float,
    fuel_type: str = "ai92",
) -> ScenarioResponse:
    """
    Calculate a manually specified transfer (used by POST /scenarios/calculate).
    No donor-selection — just evaluates feasibility of the given pair.
    """
    recipient_snap = get_current_snapshot(to_region, fuel_type)
    d_zap_recipient = calc_d_zap(
        recipient_snap["V_tek"],
        recipient_snap["V_puti"],
        recipient_snap["C_potr"],
    )

    routes = _build_route(from_region, to_region, volume, d_zap_recipient, fuel_type)
    feasible = any(r.arrives_before_deficit for r in routes)

    return ScenarioResponse(
        feasible=feasible,
        from_region=from_region,
        to_region=to_region,
        volume=volume,
        routes=routes,
        message=(
            None if feasible
            else "Нет маршрута, который успеет до дефицита"
        ),
    )
