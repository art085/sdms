from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from typing import List

from routers import regions, forecast, scenarios, ai
from core.calculator import calc_region_kpis
from core.data_loader import get_current_snapshot, load_regions
from core.constants import WARNING_THRESHOLD_DAYS, FORECAST_HORIZON_DAYS
from models.schemas import Alert, DashboardSummary

app = FastAPI(
    title="Fuel Deficit DSS API",
    description="Decision Support System — Ministry of Energy of Kazakhstan",
    version="1.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(regions.router)
app.include_router(forecast.router)
app.include_router(scenarios.router)
app.include_router(ai.router)


# ---------------------------------------------------------------------------
# Inline endpoints: alerts + dashboard summary
# ---------------------------------------------------------------------------

@app.get("/api/v1/alerts", response_model=List[Alert], tags=["alerts"])
def get_alerts(fuel_type: str = "ai92"):
    """Active deficit alerts for regions with D_zap < WARNING_THRESHOLD_DAYS."""
    all_regions = load_regions()
    alerts = []
    for r in all_regions:
        snap = get_current_snapshot(r["id"], fuel_type)
        kpis = calc_region_kpis(snap["V_tek"], snap["V_puti"], snap["C_potr"], snap["V_max"])
        if kpis["D_zap"] < WARNING_THRESHOLD_DAYS:
            status_label = "КРИТИЧНО" if kpis["status"] == "critical" else "УГРОЗА"
            alerts.append(Alert(
                region_id=r["id"],
                name_ru=r["name_ru"],
                status=kpis["status"],
                D_zap=kpis["D_zap"],
                V_def=kpis["V_def"],
                message=(
                    f"{r['name_ru']}: {status_label} — "
                    f"осталось {kpis['D_zap']:.1f} сут., "
                    f"дефицит {kpis['V_def']:.0f} т"
                ),
            ))
    alerts.sort(key=lambda a: a.D_zap)
    return alerts


@app.get("/api/v1/dashboard/summary", response_model=DashboardSummary, tags=["dashboard"])
def get_dashboard_summary(fuel_type: str = "ai92"):
    """Top-level KPI cards for the dashboard header row."""
    all_regions = load_regions()
    total_stock = 0.0
    total_v_puti = 0.0
    total_v_max = 0.0
    total_v_svob = 0.0
    deficit_count = 0
    warning_count = 0
    latest_date = ""

    for r in all_regions:
        snap = get_current_snapshot(r["id"], fuel_type)
        kpis = calc_region_kpis(snap["V_tek"], snap["V_puti"], snap["C_potr"], snap["V_max"])
        total_stock += snap["V_tek"]
        total_v_puti += snap["V_puti"]
        total_v_max += snap["V_max"]
        total_v_svob += kpis["V_svob"]
        if kpis["status"] == "critical":
            deficit_count += 1
        elif kpis["status"] == "warning":
            warning_count += 1
        if snap["date"] > latest_date:
            latest_date = snap["date"]

    return DashboardSummary(
        total_stock=round(total_stock),
        total_v_puti=round(total_v_puti),
        total_v_max=round(total_v_max),
        deficit_regions_count=deficit_count,
        warning_regions_count=warning_count,
        free_capacity_total=round(total_v_svob),
        updated_at=latest_date,
    )
