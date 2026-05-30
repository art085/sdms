from fastapi import APIRouter, HTTPException
from typing import List

from core.calculator import calc_region_kpis
from core.data_loader import get_current_snapshot, get_region, load_regions
from core.constants import FUEL_TYPES
from models.schemas import RegionKPI

router = APIRouter(prefix="/api/v1/regions", tags=["regions"])


def _build_region_kpi(region_id: str, fuel_type: str = "ai92") -> RegionKPI:
    region = get_region(region_id)
    snap = get_current_snapshot(region_id, fuel_type)
    kpis = calc_region_kpis(snap["V_tek"], snap["V_puti"], snap["C_potr"], snap["V_max"])
    return RegionKPI(
        id=region_id,
        name_ru=region["name_ru"],
        name_en=region["name_en"],
        V_tek=snap["V_tek"],
        V_puti=snap["V_puti"],
        V_max=snap["V_max"],
        C_potr=snap["C_potr"],
        **kpis,
    )


@router.get("", response_model=List[RegionKPI])
def get_all_regions(fuel_type: str = "ai92"):
    """All regions with current KPIs for the given fuel type."""
    regions = load_regions()
    return [_build_region_kpi(r["id"], fuel_type) for r in regions]


@router.get("/{region_id}", response_model=RegionKPI)
def get_region_detail(region_id: str, fuel_type: str = "ai92"):
    """Single region detail."""
    try:
        return _build_region_kpi(region_id, fuel_type)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))
