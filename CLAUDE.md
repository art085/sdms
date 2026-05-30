# CLAUDE.md — Fuel Deficit Decision Support System (СППР)
## Система поддержки принятия решений по дефициту топлива (Казахстан)

---

## 1. Project Overview

**Full name:** Decision Support System for Predicting and Preventing Socially Significant Fuel Deficits in Kazakhstan (СППР по дефициту топлива)

**Stakeholder:** Ministry of Energy of Kazakhstan (Министерство энергетики РК)

**Primary users:** Chief Dispatchers (Главные диспетчеры) and logistics operators

**Core purpose:** Replace reactive, Excel-based deficit management with a predictive system that forecasts fuel shortages 14 days ahead and automatically generates redistribution scenarios.

**KPI:** Minimize the number of deficit regions at any given moment in time.

**SMART goal:** Build and test a DSS that predicts fuel shortage risks 14 days ahead with ≥80% accuracy and automatically proposes volume redistribution scenarios.

**Dataset:** 100% synthetic (generated programmatically — no real ERP/sensor data for MVP).

---

## 2. Architecture Overview

```
┌──────────────────────┐     ┌───────────────────┐     ┌────────────────────┐
│   Data Layer         │────▶│   Analytics Core  │────▶│   Presentation     │
│  (Synthetic ERP/IoT) │     │  (Forecast + Opt) │     │   (Dashboard UI)   │
└──────────────────────┘     └───────────────────┘     └────────────────────┘
         │                           │                           │
  fuel_stocks.csv            forecast_engine.py          React + Recharts
  consumption_history.csv    optimization.py             Kazakhstan SVG Map
  transit_routes.json        scenario_builder.py         Alert Cards
  regions.json               api/                        Scenario Panel
```

### Layers

| Layer | Responsibility | Technology |
|-------|----------------|------------|
| Data (synthetic) | Static + time-series seed data | Python scripts, JSON/CSV |
| API | RESTful endpoints, business logic | FastAPI (Python) |
| Analytics Core | KPI calculation, forecasting, optimization | NumPy, pandas, SciPy |
| Frontend | Interactive dashboard, map, alerts | React, Recharts, Tailwind CSS |

---

## 3. Domain Model & Formulas

### 3.1 Regions (Kazakhstan macro-regions for MVP)

| ID | Name (RU) | Name (EN) | Key cities | Oblast coverage |
|----|-----------|-----------|------------|-----------------|
| `north` | Север | North | Астана, Петропавловск | СКО, Акмолинская |
| `south` | Юг | South | Алматы, Туркестан, Шымкент | Алматинская, Туркестанская, Жамбылская |
| `east` | Восток | East | Усть-Каменогорск, Семей | ВКО |
| `west` | Запад | West | Актау, Атырау | Мангистауская, Атырауская |
| `central` | Центр | Central | Караганда, Жезказган | Карагандинская, Улытауская |

### 3.2 Fuel Types (for MVP — use AI-92 as primary)

- `ai92` — АИ-92 (main social fuel, regulated price)
- `ai95` — АИ-95
- `diesel` — Дизельное топливо (ДТ)

### 3.3 Base Indicators (Input Variables)

| Variable | Russian name | Unit | Source |
|----------|-------------|------|--------|
| `V_tek` | Текущий запас | tonnes | Synthetic ERP (нефтебазы + АЗС) |
| `V_puti` | Объем в пути | tonnes | Confirmed shipments from refineries (≤14 days) |
| `V_max` | Максимальная вместимость | tonnes | Static reservoir capacity |
| `C_potr` | Среднесуточное потребление | tonnes/day | Historical avg + seasonality factor |

### 3.4 Predictive Metrics (Calculated KPIs — Core of Dashboard)

```
D_zap  = (V_tek + V_puti) / C_potr          # Days of supply remaining (KEY KPI)

V_def  = (14 - D_zap) * C_potr   if D_zap < 14 else 0    # Forecast deficit (tonnes)

V_svob = V_max - V_tek                        # Free storage capacity (tonnes)
```

### 3.5 Decision Metrics (For Redistribution Scenarios)

```
V_tranz      # Proposed transfer volume (tonnes) from donor region
T_dostavki   # Transit time (days) by transport type

CONSTRAINT: T_dostavki < D_zap(recipient)    # Must arrive before recipient runs dry
```

### 3.6 Risk Thresholds (Traffic Light Logic)

| Status | Color | Condition | Label |
|--------|-------|-----------|-------|
| Critical | 🔴 Red | `D_zap < 7` | КРИТИЧНО |
| Warning | 🟠 Orange | `7 ≤ D_zap < 14` | УГРОЗА |
| Stable | 🟢 Green | `D_zap ≥ 14` | СТАБИЛЬНО |
| Surplus | 🟢 Dark Green | `D_zap ≥ 21` | СУРПЛЮТ |

---

## 4. Synthetic Data Generation

### 4.1 File: `data/generate_synthetic.py`

Generate all seed data deterministically (use `random.seed(42)` for reproducibility).

#### `data/regions.json` — Static region config
```json
[
  {
    "id": "south",
    "name_ru": "Юг",
    "name_en": "South",
    "V_max": 85000,
    "oblasts": ["Алматинская область", "Туркестанская область"],
    "coordinates": {"lat": 43.25, "lng": 76.95}
  }
]
```

#### `data/fuel_stocks.csv` — Daily snapshot (last 90 days)
Columns: `date, region_id, fuel_type, V_tek, V_puti, C_potr, V_max`

Generation rules:
- `V_tek`: varies between 20%–80% of `V_max`, with seasonal drift
- `C_potr`: baseline per region + ±15% seasonal factor (winter higher for north/central)
- `V_puti`: 0–30% of `V_max`, arrives in 3–10 day batches
- Inject at least 2 deficit scenarios in the last 30 days (for demo realism)

#### `data/transit_routes.json` — Transport routes between regions
```json
[
  {
    "from": "east",
    "to": "south",
    "transport_type": "auto",
    "duration_days": 5,
    "capacity_per_unit": 100,
    "cost_per_tonne": 1200
  },
  {
    "from": "north",
    "to": "south",
    "transport_type": "rail",
    "duration_days": 3,
    "capacity_per_unit": 2000,
    "cost_per_tonne": 800
  }
]
```

#### `data/consumption_history.csv` — 2-year history for ML training
Columns: `date, region_id, fuel_type, actual_consumption, day_of_week, month, is_holiday`

Seasonality multipliers (relative to annual mean):
- January–February: ×1.25 (north/central/east), ×1.10 (south/west)
- July–August: ×0.85 (all regions)
- Weekends: ×0.90

---

## 5. Backend (FastAPI)

### 5.1 Project structure

```
backend/
├── main.py                  # FastAPI app entry point
├── routers/
│   ├── forecast.py          # Forecast endpoints
│   ├── scenarios.py         # Redistribution scenario endpoints
│   └── regions.py           # Region data endpoints
├── core/
│   ├── calculator.py        # KPI formulas (D_zap, V_def, V_svob)
│   ├── forecaster.py        # 14-day rolling forecast
│   ├── optimizer.py         # Redistribution scenario builder
│   └── data_loader.py       # Load synthetic CSV/JSON
├── models/
│   └── schemas.py           # Pydantic models
└── data/                    # Synthetic data files
```

### 5.2 Required API endpoints

```
GET  /api/v1/regions                       # All regions with current KPIs
GET  /api/v1/regions/{region_id}           # Single region detail
GET  /api/v1/forecast/regions              # 14-day forecast for all regions
GET  /api/v1/forecast/{region_id}          # Time-series forecast for region
POST /api/v1/scenarios/calculate           # Calculate redistribution options
GET  /api/v1/alerts                        # Active deficit alerts
GET  /api/v1/dashboard/summary             # Top-level dashboard cards
```

### 5.3 Response schema examples

#### `GET /api/v1/regions`
```json
[
  {
    "id": "south",
    "name_ru": "Юг",
    "status": "critical",
    "D_zap": 6.0,
    "V_tek": 12000,
    "V_puti": 3000,
    "V_max": 85000,
    "V_def": 36000,
    "V_svob": 73000,
    "C_potr": 2500,
    "percent_full": 14.1
  }
]
```

#### `POST /api/v1/scenarios/calculate`
Request:
```json
{ "from_region": "east", "to_region": "south", "volume": 5000 }
```
Response:
```json
{
  "feasible": true,
  "routes": [
    {
      "transport_type": "auto",
      "duration_days": 5,
      "units_required": 50,
      "total_cost": 6000000,
      "arrives_before_deficit": true,
      "D_zap_recipient_after": 8.0
    }
  ]
}
```

### 5.4 Forecaster logic (`core/forecaster.py`)

For MVP: use a simple linear extrapolation on `V_tek` with rolling 7-day `C_potr`.

```python
def forecast_days_of_supply(region_id: str, horizon_days: int = 14) -> list[dict]:
    """
    Returns day-by-day projected D_zap over horizon.
    Formula: V_projected[t] = V_tek - C_potr * t + V_puti_arriving[t]
    D_zap[t] = V_projected[t] / C_potr
    """
```

V_puti is allocated day-by-day using the transit schedule from `transit_routes.json`.

### 5.5 Optimizer logic (`core/optimizer.py`)

```python
def find_redistribution_scenarios(deficit_region_id: str) -> list[dict]:
    """
    1. Find donor candidates: regions where D_zap > 21 (surplus) AND V_svob donor < V_tranz
    2. For each candidate, evaluate all routes (auto + rail)
    3. Filter by CONSTRAINT: T_dostavki < D_zap(recipient)
    4. Sort by cost ASC, label top-3 as Scenario 1/2/3
    """
```

---

## 6. Frontend (React)

### 6.1 Project structure

```
frontend/
├── src/
│   ├── components/
│   │   ├── Dashboard.jsx          # Main layout
│   │   ├── KazakhstanMap.jsx      # SVG choropleth map
│   │   ├── SummaryCards.jsx       # Top 3 metric cards
│   │   ├── RegionStatusPanel.jsx  # Region list with traffic lights
│   │   ├── AlertPanel.jsx         # Alert + scenario cards
│   │   ├── ForecastChart.jsx      # Burn-rate line chart (Recharts)
│   │   └── ScenarioSimulator.jsx  # What-if scenario panel
│   ├── api/
│   │   └── client.js              # Axios API calls
│   ├── utils/
│   │   └── statusHelpers.js       # Color/label logic
│   └── App.jsx
```

### 6.2 Dashboard layout (matches mockup)

```
┌──────────────────────────────────────────────────────────────────┐
│ Header: Logo | Title | User (Диспетчер А. Иванов) | DateTime     │
├──────────────┬──────────────────────┬───────────────────────────┤
│ Total Stock  │  Deficit Forecast    │  Free Capacity             │
│ (green card) │  (red card, N reg)   │  (blue card, N tankers)   │
├──────────────┴──────────────────────┴───────────────────────────┤
│  Kazakhstan Map (SVG choropleth)    │  Alert + Scenario Panel    │
│  - Regions colored by status        │  ┌─ Alert card (red)      │
│  - Animated arrows for routes       │  │  Region X → 6 days    │
│  - Click region → detail modal      │  └─────────────────────── │
│  - Overlay: Days to deficit badge   │  ┌─ Solution card (green) │
│                                     │  │  Optimal Scenario 2:   │
│                                     │  │  Move 5000t East→South │
│                                     │  │  Route / Volume / Mode │
│                                     │  └─────────────────────── │
│                                     │  [Simulate: Do Nothing]   │
│                                     │  [Approve & Send Route]   │
├─────────────────────────────────────┴───────────────────────────┤
│ Footer: "Data updated: 1 min ago"                     v1.1 MVP  │
└──────────────────────────────────────────────────────────────────┘
```

### 6.3 Kazakhstan Map (`KazakhstanMap.jsx`)

Use a simplified inline SVG path for Kazakhstan's macro-regions (not a full GeoJSON renderer for MVP). Define 5 region paths as SVG `<path>` elements, colored by status.

Color scheme:
```js
const STATUS_COLORS = {
  critical: '#EF4444',   // Red
  warning:  '#F97316',   // Orange
  stable:   '#22C55E',   // Green
  surplus:  '#16A34A',   // Dark green
};
```

Region labels: display `D_zap` value in days as a badge inside the region polygon.

Animated arrows: use SVG `<path>` with `stroke-dasharray` animation to show active redistribution routes.

### 6.4 Summary Cards (top row — matches mockup)

| Card | Value | Color | Icon |
|------|-------|-------|------|
| Всего Запасов | Σ V_tek all regions (tonnes) + Δ% vs yesterday | Green | 📦 |
| Прогноз Дефицита (14 дней) | Count of regions where D_zap < 14 | Red + ⚠️ | Alert |
| Свободные Мощности | Total free tankers / rail cars available | Blue | 🚛 |

### 6.5 Burn-Rate Chart (`ForecastChart.jsx`)

- Recharts `LineChart` with `ComposedChart`
- X-axis: next 14 days
- Y-axis: `D_zap` in days
- Reference line at `D_zap = 14` (red dashed — danger threshold)
- Reference line at `D_zap = 7` (red solid — critical threshold)
- Per-region toggle: show multiple regions on same chart
- Tooltip: date + D_zap + status label

### 6.6 Scenario Simulator (`ScenarioSimulator.jsx`)

- Dropdowns: FROM region, TO region, Volume (tonnes), Transport type
- Button: "Рассчитать / Calculate"
- Output: feasibility, duration, cost, new D_zap after transfer
- Compare: "With transfer" vs "Without transfer" forecast lines

---

## 7. Tech Stack

| Layer | Technology | Version |
|-------|------------|---------|
| Backend | Python + FastAPI | Python 3.11+, FastAPI 0.110+ |
| Data processing | pandas, NumPy | latest stable |
| Optimization | SciPy (linprog) or PuLP | latest stable |
| Frontend | React | 18+ |
| Charts | Recharts | 2.x |
| Styling | Tailwind CSS | 3.x |
| Map | Custom SVG (inline) | — |
| API client | Axios | 1.x |
| Dev server | Uvicorn | 0.29+ |

---

## 8. Coding Conventions

- **Language:** All user-facing text (labels, alerts, tooltips) in **Russian**. Code, variables, comments, and API routes in **English**.
- **Formulas:** Always reference domain variables (`D_zap`, `V_tek`, etc.) by their canonical names from Section 3 — never rename them.
- **Synthetic data:** All generation scripts must use `random.seed(42)` for reproducibility. Mark generated files with a header comment: `# SYNTHETIC DATA — NOT REAL`.
- **Units:** Always store and display tonnage in tonnes (`т`), time in days (`сут`), cost in KZT (тенге).
- **Dates:** Use ISO 8601 (`YYYY-MM-DD`) internally. Display in `DD.MM.YYYY` format to users.
- **Status thresholds:** Never hardcode threshold values inline — define them in a single constants file:

```python
# backend/core/constants.py
CRITICAL_THRESHOLD_DAYS = 7
WARNING_THRESHOLD_DAYS = 14
SURPLUS_THRESHOLD_DAYS = 21
FORECAST_HORIZON_DAYS = 14
FORECAST_ACCURACY_TARGET = 0.80
```

```js
// frontend/src/utils/constants.js
export const THRESHOLDS = { CRITICAL: 7, WARNING: 14, SURPLUS: 21 };
```

---

## 9. AS-IS → TO-BE Process (BPMN Reference)

**AS-IS (current, broken process):**
1. Dispatcher manually exports report from ERP each morning
2. Consolidates data in Excel spreadsheet
3. Spots shortage by visual inspection
4. Calls fuel depot by phone
5. Manually searches for available tankers

**TO-BE (what the system does):**
1. ERP data feeds automatically into DSS
2. Model forecasts a shortage 8+ days ahead
3. System generates alert + 3 redistribution options
4. Dispatcher clicks "Approve Route 1"
5. Order automatically dispatched to transport department

---

## 10. Key User Journey (CJM)

**Actor:** Chief Dispatcher (Главный диспетчер)

1. **Login** → Lands on Dashboard
2. **Morning Review** → Checks region traffic lights (top cards + map)
3. **Incident Detection** → Sees red alert: "South region — 6 days remaining, 4500t shortage"
4. **Analysis** → Clicks region → sees burn-rate chart + cause breakdown
5. **Scenario Selection** → Reviews 3 auto-generated redistribution options
6. **Decision** → Approves Scenario 2: "Move 5000t from East via 50 tankers"
7. **Confirmation** → Route sent; map shows animated arrow + status updates
8. **Monitoring** → Checks next morning — South region now shows 11 days

**Key UX principle:** Every recommendation must show its math transparently. Dispatchers must never be forced to trust a "black box." Show `D_zap` formula values, not just the conclusion.

---

## 11. Demo Scenario (UAT Script)

Use this sequence for the acceptance demonstration:

1. Load dashboard → South region is `КРИТИЧНО` (D_zap = 6), West is `УГРОЗА` (D_zap = 11), East is `СУРПЛЮТ`
2. Click South alert card → burn-rate chart shows depletion in 6 days, projected deficit = 4,500t
3. Click "Рассчитать сценарии" → system returns 3 options
4. Select Scenario 2: Move 5,000t East → South, 50 tankers, 5 days transit
5. Click "Утвердить и Отправить Маршрут" → animated arrow appears on map
6. Toggle "Simulate: Do Nothing" → show what happens without intervention (region hits zero)
7. Simulate NKZ refinery shutdown: inject `V_puti = 0` for North → show system reforecasts in real-time

---

## 12. Milestones (Roadmap)

| # | Deliverable | Description |
|---|-------------|-------------|
| 1 | Synthetic data generator | `data/generate_synthetic.py` producing all seed files |
| 2 | Core KPI calculator | `core/calculator.py` with all formulas unit-tested |
| 3 | Forecast engine | 14-day rolling forecast per region |
| 4 | FastAPI backend | All 6 endpoints returning correct responses |
| 5 | React dashboard shell | Layout + cards + static data |
| 6 | Kazakhstan SVG map | Choropleth coloring by D_zap |
| 7 | Burn-rate charts | Recharts line charts with thresholds |
| 8 | Scenario optimizer | Redistribution calculator with constraint check |
| 9 | Scenario simulator UI | Interactive what-if panel |
| 10 | End-to-end demo | Full UAT script working with synthetic data |

---

## 13. Scaling Considerations (Post-MVP)

- Add diesel and AI-95 fuel types as separate tracks
- Integrate weather API (snowfall slows road tankers by factor of 1.3–1.8×)
- Real-time railway tracking via KTZ (Kazakhstan Temir Zholy) API
- Replace linear forecast with ML time-series model (Prophet or LSTM)
- Add district-level (`район`) granularity inside oblasts
- Role-based access: Dispatcher (read + approve) vs Analyst (read only) vs Admin (configure)

---

## 14. Project File Structure (Target)

```
fuel-dss/
├── CLAUDE.md                    # This file
├── README.md
├── backend/
│   ├── main.py
│   ├── requirements.txt
│   ├── routers/
│   │   ├── forecast.py
│   │   ├── scenarios.py
│   │   └── regions.py
│   ├── core/
│   │   ├── constants.py
│   │   ├── calculator.py
│   │   ├── forecaster.py
│   │   ├── optimizer.py
│   │   └── data_loader.py
│   ├── models/
│   │   └── schemas.py
│   └── data/
│       ├── generate_synthetic.py
│       ├── regions.json
│       ├── transit_routes.json
│       ├── fuel_stocks.csv
│       └── consumption_history.csv
├── frontend/
│   ├── package.json
│   ├── src/
│   │   ├── App.jsx
│   │   ├── components/
│   │   │   ├── Dashboard.jsx
│   │   │   ├── KazakhstanMap.jsx
│   │   │   ├── SummaryCards.jsx
│   │   │   ├── AlertPanel.jsx
│   │   │   ├── ForecastChart.jsx
│   │   │   └── ScenarioSimulator.jsx
│   │   ├── api/
│   │   │   └── client.js
│   │   └── utils/
│   │       ├── constants.js
│   │       └── statusHelpers.js
│   └── public/
└── docs/
    ├── architecture.md
    ├── formulas.md
    └── demo_script.md
```

---

## 15. Quick Start for Agent

```bash
# 1. Generate synthetic data
cd backend
python data/generate_synthetic.py

# 2. Start backend
pip install fastapi uvicorn pandas numpy scipy
uvicorn main:app --reload --port 8000

# 3. Start frontend
cd ../frontend
npm install
npm run dev

# 4. Verify: open http://localhost:5173
# Dashboard should show Kazakhstan map with 5 colored regions
# South region should be RED (D_zap ~ 6 days)
```

---

*Last updated: May 2026 | v1.1 MVP | Synthetic data only*
