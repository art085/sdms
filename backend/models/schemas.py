from typing import List, Optional
from pydantic import BaseModel


class RegionKPI(BaseModel):
    id: str
    name_ru: str
    name_en: str
    status: str
    D_zap: float
    V_tek: float
    V_puti: float
    V_max: float
    V_def: float
    V_svob: float
    C_potr: float
    percent_full: float


class ForecastPoint(BaseModel):
    date: str
    t: int
    D_zap: float
    V_projected: float
    V_puti_arrived: float
    status: str


class RegionForecast(BaseModel):
    region_id: str
    name_ru: str
    points: List[ForecastPoint]


class ScenarioRequest(BaseModel):
    from_region: str
    to_region: str
    volume: float


class ScenarioRoute(BaseModel):
    transport_type: str
    duration_days: int
    units_required: int
    total_cost: float
    arrives_before_deficit: bool
    D_zap_recipient_after: float


class ScenarioResponse(BaseModel):
    feasible: bool
    from_region: str
    to_region: str
    volume: float
    routes: List[ScenarioRoute]
    message: Optional[str] = None


class Alert(BaseModel):
    region_id: str
    name_ru: str
    status: str
    D_zap: float
    V_def: float
    message: str


class DashboardSummary(BaseModel):
    total_stock: float
    total_v_puti: float
    total_v_max: float
    deficit_regions_count: int
    warning_regions_count: int
    free_capacity_total: float
    updated_at: str


class AiRecommendRequest(BaseModel):
    region_id: str
    fuel_type: str = "ai92"
    model: str = "llama3.2"


class AiRecommendResponse(BaseModel):
    recommendation: str
    model: str
    region_id: str


class SaveRecommendationRequest(BaseModel):
    region_id: str
    recommendation: str
    model: str


class SavedRecommendation(BaseModel):
    id: str
    region_id: str
    recommendation: str
    model: str
    status: str                      # "saved" | "approved"
    saved_at: str                    # ISO 8601
    approved_at: Optional[str] = None
