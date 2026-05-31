"""
AI recommendation router — calls a local Ollama model to analyse current region
KPIs and suggest which redistribution scenario the dispatcher should approve.

Endpoints:
    POST   /api/v1/ai/recommend                        — generate recommendation
    POST   /api/v1/ai/recommendations                  — save a recommendation
    GET    /api/v1/ai/recommendations                  — list all saved
    PATCH  /api/v1/ai/recommendations/{id}/approve     — mark as approved

Config (via environment variables — never hardcoded):
    OLLAMA_URL   default http://localhost:11434
    OLLAMA_MODEL default llama3.2
"""
import os
import uuid
from datetime import datetime, timezone
from typing import List, Optional

import httpx
from fastapi import APIRouter, HTTPException

from core.calculator import calc_region_kpis
from core.constants import WARNING_THRESHOLD_DAYS
from core.data_loader import get_current_snapshot, get_region, load_regions
from core.optimizer import find_redistribution_scenarios
from models.schemas import (
    AiRecommendRequest,
    AiRecommendResponse,
    SaveRecommendationRequest,
    SavedRecommendation,
)

router = APIRouter(prefix="/api/v1/ai", tags=["ai"])

OLLAMA_URL   = os.getenv("OLLAMA_URL",   "http://localhost:11434")
OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "llama3.2")

# ---------------------------------------------------------------------------
# In-memory recommendation store (lives with the process)
# ---------------------------------------------------------------------------
_recommendations: list[dict] = []

_TRANSPORT_RU = {"auto": "Авто", "rail": "ЖД"}
_STATUS_RU    = {
    "critical": "КРИТИЧНО",
    "warning":  "УГРОЗА",
    "stable":   "СТАБИЛЬНО",
    "surplus":  "ИЗЛИШЕК",
}


def _build_prompt(
    region_meta: dict,
    kpis: dict,
    scenarios: list,
    fuel_type: str,
    all_regions_kpis: list[dict],
) -> str:
    name_ru = region_meta["name_ru"]
    status  = _STATUS_RU.get(kpis["status"], kpis["status"].upper())

    lines = [
        "Ты — старший аналитик-эксперт Министерства энергетики Казахстана.",
        "Твоя задача: дать СОБСТВЕННУЮ профессиональную рекомендацию диспетчеру.",
        "Ты НЕ ограничен заранее рассчитанными вариантами — предлагай любые меры,",
        "которые считаешь нужными: перераспределение из любого региона, временное",
        "нормирование, экстренные закупки у НПЗ, комбинированные решения и т.д.",
        "",
        "═══ ТЕКУЩАЯ СИТУАЦИЯ ПО ВСЕМ РЕГИОНАМ ═══",
    ]

    # Full system snapshot
    for r in all_regions_kpis:
        r_status = _STATUS_RU.get(r["status"], r["status"].upper())
        lines.append(
            f"  {r['name_ru']:10s} | {r_status:10s} | "
            f"D_zap={r['D_zap']:.1f} сут. | "
            f"Запас={r['V_tek']/1000:.0f} тыс.т | "
            f"Свободно={r['V_svob']/1000:.0f} тыс.т"
        )

    lines += [
        "",
        f"═══ ПРОБЛЕМНЫЙ РЕГИОН: {name_ru} ═══",
        f"  Статус: {status}",
        f"  Осталось топлива: {kpis['D_zap']:.1f} сут.",
        f"  Расчётный дефицит (14 сут.): {kpis['V_def']:.0f} т",
        f"  Текущий запас: {kpis['V_tek']/1000:.1f} тыс.т  |  "
        f"Ёмкость: {kpis['V_max']/1000:.1f} тыс.т  |  "
        f"Заполнено: {kpis['percent_full']:.0f}%",
        f"  Вид топлива: {fuel_type.upper()}",
        "",
        "═══ ВАРИАНТЫ, РАССЧИТАННЫЕ СИСТЕМОЙ (только для справки) ═══",
    ]

    if not scenarios:
        lines.append("  Система не нашла подходящих доноров по стандартным маршрутам.")
    else:
        for i, sc in enumerate(scenarios, 1):
            best = sc.routes[0] if sc.routes else None
            if best is None:
                continue
            transport = _TRANSPORT_RU.get(best.transport_type, best.transport_type)
            cost_mln  = best.total_cost / 1_000_000
            feasible  = "✓ успеет" if best.arrives_before_deficit else "✗ не успеет"
            lines.append(
                f"  Вариант {i}: {sc.from_region} → {sc.to_region}, "
                f"{sc.volume:.0f} т, {transport}, "
                f"{best.duration_days} сут. в пути, "
                f"{cost_mln:.2f} млн ₸, "
                f"D_zap после = {best.D_zap_recipient_after:.1f} сут. [{feasible}]"
            )

    lines += [
        "",
        "═══ ТВОЯ ЗАДАЧА ═══",
        "Дай СОБСТВЕННУЮ рекомендацию — не просто выбор из списка выше.",
        "Можешь предложить иной объём, иной донор, иной вид транспорта,",
        "комбинацию мер или нестандартное решение.",
        "Обоснуй выбор 2–4 предложениями. Без вступлений, без повтора данных.",
        "Профессиональный деловой стиль. Конкретные цифры приветствуются.",
    ]

    return "\n".join(lines)


@router.post("/recommend", response_model=AiRecommendResponse)
async def ai_recommend(req: AiRecommendRequest):
    """
    Generate an AI recommendation for the most appropriate redistribution scenario.

    The endpoint:
      1. Loads current KPIs for the requested region.
      2. Fetches top-3 redistribution scenarios via the optimizer.
      3. Builds a structured Russian-language prompt.
      4. Calls the local Ollama instance at OLLAMA_URL.
      5. Returns the model's recommendation text.

    Returns HTTP 503 if Ollama is unreachable so the frontend can degrade gracefully.
    """
    # Validate region
    try:
        region_meta = get_region(req.region_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))

    # Collect KPIs for the target region
    snap = get_current_snapshot(req.region_id, req.fuel_type)
    kpis = calc_region_kpis(snap["V_tek"], snap["V_puti"], snap["C_potr"], snap["V_max"])
    kpis["V_tek"]  = snap["V_tek"]
    kpis["V_max"]  = snap["V_max"]

    # Collect KPIs for ALL regions — gives Ollama full situational awareness
    all_regions = load_regions()
    all_regions_kpis = []
    for r in all_regions:
        s = get_current_snapshot(r["id"], req.fuel_type)
        rk = calc_region_kpis(s["V_tek"], s["V_puti"], s["C_potr"], s["V_max"])
        rk["name_ru"] = r["name_ru"]
        rk["V_tek"]   = s["V_tek"]
        rk["V_max"]   = s["V_max"]
        all_regions_kpis.append(rk)

    # Only fetch pre-calculated scenarios if region is in deficit (reference data only)
    scenarios: list = []
    if kpis["D_zap"] < WARNING_THRESHOLD_DAYS:
        try:
            scenarios = find_redistribution_scenarios(
                deficit_region_id=req.region_id,
                fuel_type=req.fuel_type,
            )
        except Exception:
            scenarios = []

    prompt = _build_prompt(region_meta, kpis, scenarios, req.fuel_type, all_regions_kpis)
    model  = req.model or OLLAMA_MODEL

    try:
        async with httpx.AsyncClient(timeout=90.0) as http:
            response = await http.post(
                f"{OLLAMA_URL}/api/generate",
                json={"model": model, "prompt": prompt, "stream": False},
            )
            response.raise_for_status()
    except httpx.ConnectError:
        raise HTTPException(
            status_code=503,
            detail=f"Ollama недоступен по адресу {OLLAMA_URL}. "
                   "Убедитесь, что сервер запущен: ollama serve",
        )
    except httpx.HTTPStatusError as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Ошибка Ollama: {exc.response.status_code} — {exc.response.text[:200]}",
        )
    except httpx.TimeoutException:
        raise HTTPException(
            status_code=504,
            detail="Ollama не ответил за 90 секунд. Попробуйте более лёгкую модель.",
        )

    data = response.json()
    recommendation = data.get("response", "").strip()
    if not recommendation:
        raise HTTPException(status_code=502, detail="Ollama вернул пустой ответ.")

    return AiRecommendResponse(
        recommendation=recommendation,
        model=model,
        region_id=req.region_id,
    )


# ---------------------------------------------------------------------------
# Saved recommendations CRUD
# ---------------------------------------------------------------------------

@router.post("/recommendations", response_model=SavedRecommendation, tags=["ai"])
def save_recommendation(req: SaveRecommendationRequest):
    """Persist a generated recommendation so the dispatcher can review and approve it later."""
    rec = {
        "id":             str(uuid.uuid4()),
        "region_id":      req.region_id,
        "recommendation": req.recommendation,
        "model":          req.model,
        "status":         "saved",
        "saved_at":       datetime.now(timezone.utc).isoformat(),
        "approved_at":    None,
    }
    _recommendations.insert(0, rec)   # newest first
    return SavedRecommendation(**rec)


@router.get("/recommendations", response_model=List[SavedRecommendation], tags=["ai"])
def list_recommendations():
    """Return all saved recommendations, newest first."""
    return [SavedRecommendation(**r) for r in _recommendations]


@router.patch("/recommendations/{rec_id}/approve", response_model=SavedRecommendation, tags=["ai"])
def approve_recommendation(rec_id: str):
    """Mark a saved recommendation as approved and record the approval timestamp."""
    for rec in _recommendations:
        if rec["id"] == rec_id:
            rec["status"]      = "approved"
            rec["approved_at"] = datetime.now(timezone.utc).isoformat()
            return SavedRecommendation(**rec)
    raise HTTPException(status_code=404, detail=f"Recommendation {rec_id} not found.")
