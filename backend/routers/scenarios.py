"""
Scenarios router — redistribution scenario endpoints.
Milestone 4 (manual calculate) + Milestone 8 (auto-optimizer).
"""
from fastapi import APIRouter, HTTPException, Query
from typing import List

from core.optimizer import calculate_manual_scenario, find_redistribution_scenarios
from core.data_loader import get_region
from models.schemas import ScenarioRequest, ScenarioResponse

router = APIRouter(prefix="/api/v1/scenarios", tags=["scenarios"])


@router.post("/calculate", response_model=ScenarioResponse)
def calculate_scenario(req: ScenarioRequest):
    """
    Calculate redistribution options for a manually specified donor → recipient pair.

    POST body: { "from_region": "east", "to_region": "south", "volume": 5000 }
    """
    try:
        get_region(req.from_region)
        get_region(req.to_region)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))

    if req.volume <= 0:
        raise HTTPException(status_code=422, detail="volume must be positive")

    return calculate_manual_scenario(
        from_region=req.from_region,
        to_region=req.to_region,
        volume=req.volume,
    )


@router.get("/suggest/{region_id}", response_model=List[ScenarioResponse])
def suggest_scenarios(
    region_id: str,
    fuel_type: str = Query("ai92", description="Fuel type filter"),
    volume: float = Query(None, description="Override transfer volume (tonnes)"),
):
    """
    Auto-generate top-3 redistribution scenarios for a deficit region.

    Donor-selection algorithm (CLAUDE.md §5.5):
      - Only regions with D_zap > 21 days (SURPLUS) are considered donors.
      - Only routes where T_dostavki < D_zap(recipient) are returned (feasibility constraint).
      - Results sorted by total cost ASC.
    """
    try:
        get_region(region_id)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))

    scenarios = find_redistribution_scenarios(
        deficit_region_id=region_id,
        fuel_type=fuel_type,
        volume_override=volume,
    )

    if not scenarios:
        raise HTTPException(
            status_code=404,
            detail=f"No surplus donor regions found for {region_id}. "
                   "All other regions may also be in deficit or warning state.",
        )

    return scenarios
