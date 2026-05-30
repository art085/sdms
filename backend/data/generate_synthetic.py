#!/usr/bin/env python3
# SYNTHETIC DATA — NOT REAL
"""
Generates all synthetic seed data for the Fuel Deficit DSS MVP.
Run: python data/generate_synthetic.py
All output is deterministic: random.seed(42)
"""

import json
import csv
import os
import random
from datetime import date, timedelta

random.seed(42)

DATA_DIR = os.path.dirname(os.path.abspath(__file__))
REFERENCE_DATE = date(2026, 5, 16)  # fixed for reproducibility

# ---------------------------------------------------------------------------
# Static config
# ---------------------------------------------------------------------------

REGIONS_CONFIG = [
    {
        "id": "north",
        "name_ru": "Север",
        "name_en": "North",
        "V_max": 60000,
        "oblasts": ["Северо-Казахстанская область", "Акмолинская область"],
        "coordinates": {"lat": 54.87, "lng": 69.14},
        "baseline_consumption": {"ai92": 1800, "ai95": 500, "diesel": 850},
        "seasonal_group": "continental",
    },
    {
        "id": "south",
        "name_ru": "Юг",
        "name_en": "South",
        "V_max": 85000,
        "oblasts": ["Алматинская область", "Туркестанская область", "Жамбылская область"],
        "coordinates": {"lat": 43.25, "lng": 76.95},
        "baseline_consumption": {"ai92": 2500, "ai95": 800, "diesel": 1100},
        "seasonal_group": "southern",
    },
    {
        "id": "east",
        "name_ru": "Восток",
        "name_en": "East",
        "V_max": 50000,
        "oblasts": ["Восточно-Казахстанская область"],
        "coordinates": {"lat": 49.95, "lng": 82.61},
        "baseline_consumption": {"ai92": 1200, "ai95": 350, "diesel": 700},
        "seasonal_group": "continental",
    },
    {
        "id": "west",
        "name_ru": "Запад",
        "name_en": "West",
        "V_max": 70000,
        "oblasts": ["Мангистауская область", "Атырауская область"],
        "coordinates": {"lat": 47.10, "lng": 51.92},
        "baseline_consumption": {"ai92": 1600, "ai95": 450, "diesel": 950},
        "seasonal_group": "western",
    },
    {
        "id": "central",
        "name_ru": "Центр",
        "name_en": "Central",
        "V_max": 55000,
        "oblasts": ["Карагандинская область", "Улытауская область"],
        "coordinates": {"lat": 49.80, "lng": 73.10},
        "baseline_consumption": {"ai92": 1400, "ai95": 400, "diesel": 800},
        "seasonal_group": "continental",
    },
]

TRANSIT_ROUTES_CONFIG = [
    # east → south
    {"from": "east", "to": "south", "transport_type": "auto", "duration_days": 5, "capacity_per_unit": 100, "cost_per_tonne": 1200},
    {"from": "east", "to": "south", "transport_type": "rail", "duration_days": 3, "capacity_per_unit": 2000, "cost_per_tonne": 900},
    # north → south
    {"from": "north", "to": "south", "transport_type": "rail", "duration_days": 3, "capacity_per_unit": 2000, "cost_per_tonne": 800},
    {"from": "north", "to": "south", "transport_type": "auto", "duration_days": 6, "capacity_per_unit": 100, "cost_per_tonne": 1300},
    # central → south
    {"from": "central", "to": "south", "transport_type": "auto", "duration_days": 3, "capacity_per_unit": 100, "cost_per_tonne": 900},
    {"from": "central", "to": "south", "transport_type": "rail", "duration_days": 2, "capacity_per_unit": 2000, "cost_per_tonne": 700},
    # west → south
    {"from": "west", "to": "south", "transport_type": "auto", "duration_days": 7, "capacity_per_unit": 100, "cost_per_tonne": 1500},
    {"from": "west", "to": "south", "transport_type": "rail", "duration_days": 4, "capacity_per_unit": 2000, "cost_per_tonne": 950},
    # north ↔ central
    {"from": "north", "to": "central", "transport_type": "rail", "duration_days": 2, "capacity_per_unit": 2000, "cost_per_tonne": 600},
    {"from": "central", "to": "north", "transport_type": "auto", "duration_days": 4, "capacity_per_unit": 100, "cost_per_tonne": 900},
    # east ↔ central
    {"from": "east", "to": "central", "transport_type": "auto", "duration_days": 3, "capacity_per_unit": 100, "cost_per_tonne": 800},
    {"from": "central", "to": "east", "transport_type": "rail", "duration_days": 2, "capacity_per_unit": 2000, "cost_per_tonne": 650},
    # west ↔ central
    {"from": "west", "to": "central", "transport_type": "auto", "duration_days": 5, "capacity_per_unit": 100, "cost_per_tonne": 1100},
    {"from": "central", "to": "west", "transport_type": "rail", "duration_days": 3, "capacity_per_unit": 2000, "cost_per_tonne": 700},
    # east → north
    {"from": "east", "to": "north", "transport_type": "auto", "duration_days": 5, "capacity_per_unit": 100, "cost_per_tonne": 1100},
]

# UAT demo: today's injected values per (region_id, fuel_type)
# D_zap = (V_tek + V_puti) / C_potr
DEFICIT_OVERRIDES = {
    ("south", "ai92"): {"V_tek": 12000, "V_puti": 3000, "C_potr": 2500},   # D_zap = 6.0  → CRITICAL
    ("west",  "ai92"): {"V_tek": 16000, "V_puti": 3800, "C_potr": 1800},   # D_zap = 10.99 → WARNING
    ("east",  "ai92"): {"V_tek": 38000, "V_puti": 5000, "C_potr": 1200},   # D_zap = 35.8  → SURPLUS
    ("north", "ai92"): {"V_tek": 28000, "V_puti": 4000, "C_potr": 1800},   # D_zap = 17.8  → STABLE
    ("central","ai92"):{"V_tek": 22000, "V_puti": 3000, "C_potr": 1400},   # D_zap = 17.9  → STABLE
}

# Second deficit event injected ~22 days ago (for demo history realism)
HISTORICAL_DEFICIT_OVERRIDES = {
    ("south", "ai92"): {"day_offset_from_today": -22, "V_tek": 8000, "V_puti": 2000, "C_potr": 2500},  # D_zap=4 → CRITICAL
}


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def seasonal_factor(d: date, group: str) -> float:
    """Returns consumption multiplier based on month and regional climate group."""
    m = d.month
    if group == "continental":
        if m in (1, 2):
            return 1.25
        if m in (12,):
            return 1.20
        if m in (3, 11):
            return 1.10
        if m in (7, 8):
            return 0.85
        return 1.0
    elif group == "southern":
        if m in (1, 2):
            return 1.10
        if m in (7, 8):
            return 0.85
        return 1.0
    elif group == "western":
        if m in (1, 2):
            return 1.15
        if m in (7, 8):
            return 0.88
        return 1.0
    return 1.0


def weekend_factor(d: date) -> float:
    return 0.90 if d.weekday() >= 5 else 1.0


def is_holiday(d: date) -> int:
    """Simplified: mark Jan 1-2 and March 8 as holidays."""
    if (d.month == 1 and d.day in (1, 2)) or (d.month == 3 and d.day == 8):
        return 1
    return 0


def clamp(val: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, val))


# ---------------------------------------------------------------------------
# generators
# ---------------------------------------------------------------------------

def build_regions_json() -> list:
    regions = []
    for r in REGIONS_CONFIG:
        regions.append({
            "id": r["id"],
            "name_ru": r["name_ru"],
            "name_en": r["name_en"],
            "V_max": r["V_max"],
            "oblasts": r["oblasts"],
            "coordinates": r["coordinates"],
        })
    return regions


def build_transit_routes_json() -> list:
    return TRANSIT_ROUTES_CONFIG


def build_fuel_stocks_csv() -> list:
    """90-day daily snapshot for 5 regions × 3 fuel types = 1350 rows."""
    rows = []
    days = 90
    today = REFERENCE_DATE

    for region in REGIONS_CONFIG:
        rid = region["id"]
        V_max = region["V_max"]
        group = region["seasonal_group"]

        for fuel_type, base_c in region["baseline_consumption"].items():
            # Start stock at a random % of V_max (different per region/fuel)
            V_tek = random.uniform(0.40, 0.70) * V_max

            for i in range(days):
                d = today - timedelta(days=days - 1 - i)

                sfactor = seasonal_factor(d, group)
                wfactor = weekend_factor(d)
                c_noise = random.gauss(1.0, 0.03)
                C_potr = round(base_c * sfactor * wfactor * c_noise, 1)

                # Random V_puti: periodic delivery batches (every 5-12 days)
                V_puti = 0.0
                if random.random() < 0.25:
                    V_puti = random.uniform(0.05, 0.20) * V_max

                # Mean-reverting V_tek walk toward 50% of V_max
                target = 0.50 * V_max
                revert = 0.08 * (target - V_tek)
                drift = random.gauss(0, 0.025) * V_max
                V_tek += revert + drift
                V_tek = clamp(V_tek, 0.18 * V_max, 0.82 * V_max)

                rows.append({
                    "date": d.isoformat(),
                    "region_id": rid,
                    "fuel_type": fuel_type,
                    "V_tek": round(V_tek),
                    "V_puti": round(V_puti),
                    "C_potr": C_potr,
                    "V_max": V_max,
                })

    # Apply today's UAT deficit overrides (last row for each region/fuel)
    for row in rows:
        key = (row["region_id"], row["fuel_type"])
        if row["date"] == REFERENCE_DATE.isoformat() and key in DEFICIT_OVERRIDES:
            ov = DEFICIT_OVERRIDES[key]
            row["V_tek"] = ov["V_tek"]
            row["V_puti"] = ov["V_puti"]
            row["C_potr"] = ov["C_potr"]

    # Apply historical deficit overrides (2nd deficit scenario for demo realism)
    for row in rows:
        key = (row["region_id"], row["fuel_type"])
        if key in HISTORICAL_DEFICIT_OVERRIDES:
            ov = HISTORICAL_DEFICIT_OVERRIDES[key]
            target_date = (REFERENCE_DATE + timedelta(days=ov["day_offset_from_today"])).isoformat()
            if row["date"] == target_date:
                row["V_tek"] = ov["V_tek"]
                row["V_puti"] = ov["V_puti"]
                row["C_potr"] = ov["C_potr"]

    return rows


def build_consumption_history_csv() -> list:
    """2-year daily history for 5 regions × 3 fuel types ≈ 10950 rows."""
    rows = []
    days = 730
    today = REFERENCE_DATE

    for region in REGIONS_CONFIG:
        rid = region["id"]
        group = region["seasonal_group"]

        for fuel_type, base_c in region["baseline_consumption"].items():
            for i in range(days):
                d = today - timedelta(days=days - 1 - i)
                sfactor = seasonal_factor(d, group)
                wfactor = weekend_factor(d)
                noise = random.gauss(1.0, 0.05)
                actual = round(base_c * sfactor * wfactor * noise, 1)

                rows.append({
                    "date": d.isoformat(),
                    "region_id": rid,
                    "fuel_type": fuel_type,
                    "actual_consumption": actual,
                    "day_of_week": d.weekday(),
                    "month": d.month,
                    "is_holiday": is_holiday(d),
                })

    return rows


# ---------------------------------------------------------------------------
# Writers
# ---------------------------------------------------------------------------

def write_json(path: str, data) -> None:
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
    print(f"  wrote {os.path.basename(path)} ({len(data)} records)")


def write_csv(path: str, rows: list) -> None:
    if not rows:
        return
    with open(path, "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        writer.writeheader()
        writer.writerows(rows)
    print(f"  wrote {os.path.basename(path)} ({len(rows)} rows)")


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------

def main():
    print("Generating synthetic data (seed=42)...")

    write_json(os.path.join(DATA_DIR, "regions.json"), build_regions_json())
    write_json(os.path.join(DATA_DIR, "transit_routes.json"), build_transit_routes_json())
    write_csv(os.path.join(DATA_DIR, "fuel_stocks.csv"), build_fuel_stocks_csv())
    write_csv(os.path.join(DATA_DIR, "consumption_history.csv"), build_consumption_history_csv())

    print("Done.")


if __name__ == "__main__":
    main()
