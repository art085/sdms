"""
Loads synthetic seed files from backend/data/.
All public functions cache their result in memory on first call.
"""
import csv
import json
import os
from functools import lru_cache

_DATA_DIR = os.path.join(os.path.dirname(__file__), "..", "data")


def _data_path(filename: str) -> str:
    return os.path.join(_DATA_DIR, filename)


# ---------------------------------------------------------------------------
# JSON loaders
# ---------------------------------------------------------------------------

@lru_cache(maxsize=1)
def load_regions() -> list:
    with open(_data_path("regions.json"), encoding="utf-8") as f:
        return json.load(f)


@lru_cache(maxsize=1)
def load_transit_routes() -> list:
    with open(_data_path("transit_routes.json"), encoding="utf-8") as f:
        return json.load(f)


def get_region(region_id: str) -> dict:
    matches = [r for r in load_regions() if r["id"] == region_id]
    if not matches:
        raise ValueError(f"Unknown region: {region_id}")
    return matches[0]


# ---------------------------------------------------------------------------
# CSV loaders
# ---------------------------------------------------------------------------

@lru_cache(maxsize=1)
def _load_fuel_stocks_raw() -> tuple:
    """Returns all rows from fuel_stocks.csv as a tuple (immutable, cacheable)."""
    rows = []
    with open(_data_path("fuel_stocks.csv"), encoding="utf-8") as f:
        for row in csv.DictReader(f):
            rows.append({
                "date": row["date"],
                "region_id": row["region_id"],
                "fuel_type": row["fuel_type"],
                "V_tek": float(row["V_tek"]),
                "V_puti": float(row["V_puti"]),
                "C_potr": float(row["C_potr"]),
                "V_max": float(row["V_max"]),
            })
    return tuple(rows)


def get_current_snapshot(region_id: str, fuel_type: str = "ai92") -> dict:
    """Latest daily snapshot for the given region and fuel type."""
    rows = [r for r in _load_fuel_stocks_raw()
            if r["region_id"] == region_id and r["fuel_type"] == fuel_type]
    if not rows:
        raise ValueError(f"No stock data for region={region_id} fuel={fuel_type}")
    return max(rows, key=lambda r: r["date"])


def get_recent_snapshots(region_id: str, fuel_type: str = "ai92", days: int = 7) -> list:
    """Last `days` snapshots sorted oldest-first."""
    rows = [r for r in _load_fuel_stocks_raw()
            if r["region_id"] == region_id and r["fuel_type"] == fuel_type]
    rows_sorted = sorted(rows, key=lambda r: r["date"])
    return rows_sorted[-days:]


def get_rolling_c_potr(region_id: str, fuel_type: str = "ai92", days: int = 7) -> float:
    """Rolling average daily consumption over the last `days` snapshots."""
    snapshots = get_recent_snapshots(region_id, fuel_type, days)
    if not snapshots:
        raise ValueError(f"No data for {region_id}/{fuel_type}")
    return sum(s["C_potr"] for s in snapshots) / len(snapshots)


def get_all_region_snapshots(fuel_type: str = "ai92") -> list:
    """Current snapshot for every region for the given fuel type."""
    return [get_current_snapshot(rid, fuel_type)
            for rid in ("north", "south", "east", "west", "central")]
