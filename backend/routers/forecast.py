from fastapi import APIRouter, HTTPException
from typing import List, Optional
from pydantic import BaseModel

from core.forecaster import forecast_days_of_supply, forecast_all_regions
from core.data_loader import get_region, load_regions
from models.schemas import ForecastPoint, RegionForecast

router = APIRouter(prefix="/api/v1/forecast", tags=["forecast"])


class SimulateRequest(BaseModel):
    fuel_type: str = "ai92"
    active_routes: Optional[List[dict]] = None
    simulate_nkz_shutdown: bool = False


def _points(region_id: str, fuel_type: str) -> List[ForecastPoint]:
    return [ForecastPoint(**p) for p in forecast_days_of_supply(region_id, fuel_type)]


@router.get("/regions", response_model=List[RegionForecast])
def get_forecast_all_regions(fuel_type: str = "ai92"):
    """14-day forecast for all 5 regions."""
    regions = load_regions()
    return [
        RegionForecast(
            region_id=r["id"],
            name_ru=r["name_ru"],
            points=_points(r["id"], fuel_type),
        )
        for r in regions
    ]


@router.post("/regions/simulate", response_model=List[RegionForecast])
def simulate_forecast_all_regions(req: SimulateRequest):
    """14-day forecast for all 5 regions, applying active routes and NKZ shutdown simulation."""
    forecasts = forecast_all_regions(
        fuel_type=req.fuel_type,
        active_routes=req.active_routes,
        simulate_nkz_shutdown=req.simulate_nkz_shutdown
    )
    regions = load_regions()
    return [
        RegionForecast(
            region_id=r["id"],
            name_ru=r["name_ru"],
            points=[ForecastPoint(**p) for p in forecasts[r["id"]]],
        )
        for r in regions
    ]


@router.get("/{region_id}", response_model=RegionForecast)
def get_forecast_region(region_id: str, fuel_type: str = "ai92"):
    """Time-series D_zap forecast for a single region."""
    try:
        region = get_region(region_id)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))
    return RegionForecast(
        region_id=region_id,
        name_ru=region["name_ru"],
        points=_points(region_id, fuel_type),
    )
