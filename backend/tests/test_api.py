"""
Milestone 4 — FastAPI endpoint tests.
Run: pytest tests/test_api.py -v
"""
import sys
import os
import pytest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from fastapi.testclient import TestClient
from main import app

client = TestClient(app)

REGION_IDS = ("north", "south", "east", "west", "central")
FUEL_TYPES = ("ai92", "ai95", "diesel")


# ---------------------------------------------------------------------------
# GET /api/v1/regions
# ---------------------------------------------------------------------------

class TestRegionsEndpoint:
    def test_returns_200(self):
        r = client.get("/api/v1/regions")
        assert r.status_code == 200

    def test_returns_five_regions(self):
        data = client.get("/api/v1/regions").json()
        assert len(data) == 5

    def test_region_ids_correct(self):
        data = client.get("/api/v1/regions").json()
        ids = {r["id"] for r in data}
        assert ids == set(REGION_IDS)

    def test_required_fields_present(self):
        data = client.get("/api/v1/regions").json()
        required = {"id", "name_ru", "name_en", "status", "D_zap",
                    "V_tek", "V_puti", "V_max", "V_def", "V_svob", "C_potr", "percent_full"}
        for region in data:
            missing = required - region.keys()
            assert not missing, f"Region {region['id']} missing: {missing}"

    def test_status_values_valid(self):
        data = client.get("/api/v1/regions").json()
        valid = {"critical", "warning", "stable", "surplus"}
        for r in data:
            assert r["status"] in valid

    def test_south_is_critical(self):
        data = client.get("/api/v1/regions").json()
        south = next(r for r in data if r["id"] == "south")
        assert south["status"] == "critical"
        assert south["D_zap"] < 7

    def test_east_is_surplus(self):
        data = client.get("/api/v1/regions").json()
        east = next(r for r in data if r["id"] == "east")
        assert east["status"] == "surplus"
        assert east["D_zap"] >= 21

    def test_west_is_warning(self):
        data = client.get("/api/v1/regions").json()
        west = next(r for r in data if r["id"] == "west")
        assert west["status"] == "warning"

    def test_fuel_type_query_param_ai95(self):
        r = client.get("/api/v1/regions?fuel_type=ai95")
        assert r.status_code == 200
        assert len(r.json()) == 5

    def test_d_zap_positive(self):
        data = client.get("/api/v1/regions").json()
        for r in data:
            assert r["D_zap"] >= 0

    def test_percent_full_range(self):
        data = client.get("/api/v1/regions").json()
        for r in data:
            assert 0 <= r["percent_full"] <= 100


# ---------------------------------------------------------------------------
# GET /api/v1/regions/{region_id}
# ---------------------------------------------------------------------------

class TestRegionDetailEndpoint:
    def test_south_returns_200(self):
        assert client.get("/api/v1/regions/south").status_code == 200

    def test_unknown_region_returns_404(self):
        assert client.get("/api/v1/regions/atlantis").status_code == 404

    def test_south_detail_matches_list(self):
        detail = client.get("/api/v1/regions/south").json()
        list_data = client.get("/api/v1/regions").json()
        south_list = next(r for r in list_data if r["id"] == "south")
        assert detail["D_zap"] == south_list["D_zap"]
        assert detail["status"] == south_list["status"]

    @pytest.mark.parametrize("region_id", REGION_IDS)
    def test_all_regions_individually(self, region_id):
        r = client.get(f"/api/v1/regions/{region_id}")
        assert r.status_code == 200
        assert r.json()["id"] == region_id


# ---------------------------------------------------------------------------
# GET /api/v1/forecast/regions
# ---------------------------------------------------------------------------

class TestForecastAllEndpoint:
    def test_returns_200(self):
        assert client.get("/api/v1/forecast/regions").status_code == 200

    def test_returns_five_regions(self):
        data = client.get("/api/v1/forecast/regions").json()
        assert len(data) == 5

    def test_each_region_has_points(self):
        data = client.get("/api/v1/forecast/regions").json()
        for region in data:
            assert len(region["points"]) == 15  # days 0..14

    def test_points_have_required_fields(self):
        data = client.get("/api/v1/forecast/regions").json()
        required = {"date", "t", "D_zap", "V_projected", "status"}
        for region in data:
            for pt in region["points"]:
                assert required <= pt.keys()

    def test_region_id_and_name_present(self):
        data = client.get("/api/v1/forecast/regions").json()
        for r in data:
            assert "region_id" in r
            assert "name_ru" in r


# ---------------------------------------------------------------------------
# GET /api/v1/forecast/{region_id}
# ---------------------------------------------------------------------------

class TestForecastRegionEndpoint:
    def test_south_returns_200(self):
        assert client.get("/api/v1/forecast/south").status_code == 200

    def test_unknown_region_returns_404(self):
        assert client.get("/api/v1/forecast/nowhere").status_code == 404

    def test_south_forecast_starts_critical(self):
        data = client.get("/api/v1/forecast/south").json()
        assert data["points"][0]["status"] == "critical"
        assert data["points"][0]["D_zap"] < 7

    def test_east_forecast_starts_surplus(self):
        data = client.get("/api/v1/forecast/east").json()
        assert data["points"][0]["status"] == "surplus"

    def test_forecast_points_count(self):
        data = client.get("/api/v1/forecast/north").json()
        assert len(data["points"]) == 15

    def test_t_values_sequential(self):
        data = client.get("/api/v1/forecast/west").json()
        for i, pt in enumerate(data["points"]):
            assert pt["t"] == i


# ---------------------------------------------------------------------------
# POST /api/v1/scenarios/calculate
# ---------------------------------------------------------------------------

class TestScenariosEndpoint:
    def test_east_to_south_returns_200(self):
        r = client.post("/api/v1/scenarios/calculate",
                        json={"from_region": "east", "to_region": "south", "volume": 5000})
        assert r.status_code == 200

    def test_feasible_field_present(self):
        r = client.post("/api/v1/scenarios/calculate",
                        json={"from_region": "east", "to_region": "south", "volume": 5000})
        assert "feasible" in r.json()

    def test_east_to_south_is_feasible(self):
        data = client.post("/api/v1/scenarios/calculate",
                           json={"from_region": "east", "to_region": "south", "volume": 5000}).json()
        assert data["feasible"] is True

    def test_routes_list_not_empty(self):
        data = client.post("/api/v1/scenarios/calculate",
                           json={"from_region": "east", "to_region": "south", "volume": 5000}).json()
        assert len(data["routes"]) >= 1

    def test_route_has_required_fields(self):
        data = client.post("/api/v1/scenarios/calculate",
                           json={"from_region": "east", "to_region": "south", "volume": 5000}).json()
        required = {"transport_type", "duration_days", "units_required",
                    "total_cost", "arrives_before_deficit", "D_zap_recipient_after"}
        for route in data["routes"]:
            assert required <= route.keys()

    def test_auto_route_duration_5_days(self):
        data = client.post("/api/v1/scenarios/calculate",
                           json={"from_region": "east", "to_region": "south", "volume": 5000}).json()
        auto = next(r for r in data["routes"] if r["transport_type"] == "auto")
        assert auto["duration_days"] == 5

    def test_units_required_matches_volume(self):
        data = client.post("/api/v1/scenarios/calculate",
                           json={"from_region": "east", "to_region": "south", "volume": 5000}).json()
        auto = next(r for r in data["routes"] if r["transport_type"] == "auto")
        assert auto["units_required"] == 50  # 5000t / 100t per tanker

    def test_unknown_from_region_returns_404(self):
        r = client.post("/api/v1/scenarios/calculate",
                        json={"from_region": "atlantis", "to_region": "south", "volume": 5000})
        assert r.status_code == 404

    def test_unknown_to_region_returns_404(self):
        r = client.post("/api/v1/scenarios/calculate",
                        json={"from_region": "east", "to_region": "nowhere", "volume": 5000})
        assert r.status_code == 404

    def test_zero_volume_returns_422(self):
        r = client.post("/api/v1/scenarios/calculate",
                        json={"from_region": "east", "to_region": "south", "volume": 0})
        assert r.status_code == 422

    def test_d_zap_after_improves_for_recipient(self):
        snap_before = client.get("/api/v1/regions/south").json()["D_zap"]
        data = client.post("/api/v1/scenarios/calculate",
                           json={"from_region": "east", "to_region": "south", "volume": 5000}).json()
        for route in data["routes"]:
            assert route["D_zap_recipient_after"] > snap_before


# ---------------------------------------------------------------------------
# GET /api/v1/alerts
# ---------------------------------------------------------------------------

class TestAlertsEndpoint:
    def test_returns_200(self):
        assert client.get("/api/v1/alerts").status_code == 200

    def test_returns_list(self):
        assert isinstance(client.get("/api/v1/alerts").json(), list)

    def test_south_in_alerts(self):
        data = client.get("/api/v1/alerts").json()
        ids = [a["region_id"] for a in data]
        assert "south" in ids

    def test_alert_has_required_fields(self):
        data = client.get("/api/v1/alerts").json()
        required = {"region_id", "name_ru", "status", "D_zap", "V_def", "message"}
        for alert in data:
            assert required <= alert.keys()

    def test_all_alerts_below_warning_threshold(self):
        data = client.get("/api/v1/alerts").json()
        for alert in data:
            assert alert["D_zap"] < 14

    def test_alerts_sorted_by_d_zap_ascending(self):
        data = client.get("/api/v1/alerts").json()
        d_zaps = [a["D_zap"] for a in data]
        assert d_zaps == sorted(d_zaps)

    def test_message_not_empty(self):
        data = client.get("/api/v1/alerts").json()
        for alert in data:
            assert len(alert["message"]) > 0


# ---------------------------------------------------------------------------
# GET /api/v1/dashboard/summary
# ---------------------------------------------------------------------------

class TestDashboardSummaryEndpoint:
    def test_returns_200(self):
        assert client.get("/api/v1/dashboard/summary").status_code == 200

    def test_required_fields(self):
        data = client.get("/api/v1/dashboard/summary").json()
        required = {"total_stock", "total_v_puti", "total_v_max",
                    "deficit_regions_count", "warning_regions_count",
                    "free_capacity_total", "updated_at"}
        assert required <= data.keys()

    def test_deficit_count_at_least_one(self):
        data = client.get("/api/v1/dashboard/summary").json()
        assert data["deficit_regions_count"] >= 1  # South is critical

    def test_total_stock_positive(self):
        data = client.get("/api/v1/dashboard/summary").json()
        assert data["total_stock"] > 0

    def test_free_capacity_positive(self):
        data = client.get("/api/v1/dashboard/summary").json()
        assert data["free_capacity_total"] > 0

    def test_updated_at_is_iso_date(self):
        data = client.get("/api/v1/dashboard/summary").json()
        from datetime import date
        date.fromisoformat(data["updated_at"])  # raises if invalid
