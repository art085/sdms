"""
AI recommendation router — calls a local Ollama model to analyse current region
KPIs and suggest which redistribution scenario the dispatcher should approve.

Endpoint: POST /api/v1/ai/recommend

Config (via environment variables — never hardcoded):
    OLLAMA_URL   default http://localhost:11434
    OLLAMA_MODEL default llama3.2
"""
import os
from typing import Optional

import httpx
from fastapi import APIRouter, HTTPException

from core.calculator import calc_region_kpis
from core.constants import WARNING_THRESHOLD_DAYS
from core.data_loader import get_current_snapshot, get_region
from core.optimizer import find_redistribution_scenarios
from models.schemas import AiRecommendRequest, AiRecommendResponse

router = APIRouter(prefix="/api/v1/ai", tags=["ai"])

OLLAMA_URL   = os.getenv("OLLAMA_URL",   "http://localhost:11434")
OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "llama3.2")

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
) -> str:
    name_ru = region_meta["name_ru"]
    status  = _STATUS_RU.get(kpis["status"], kpis["status"].upper())

    lines = [
        "Ты — аналитик-эксперт Министерства энергетики Казахстана.",
        f"Регион: {name_ru} | Статус: {status} | "
        f"Запас: {kpis['D_zap']:.1f} сут. | Дефицит: {kpis['V_def']:.0f} т | "
        f"Вид топлива: {fuel_type.upper()}",
        "",
        "Предложенные сценарии перераспределения:",
    ]

    if not scenarios:
        lines.append("  (донорных регионов не найдено)")
    else:
        for i, sc in enumerate(scenarios, 1):
            best = sc.routes[0] if sc.routes else None
            if best is None:
                continue
            transport = _TRANSPORT_RU.get(best.transport_type, best.transport_type)
            cost_mln  = best.total_cost / 1_000_000
            lines.append(
                f"  Сценарий {i}: {sc.from_region} → {sc.to_region}, "
                f"{sc.volume:.0f} т, {transport}, "
                f"{best.duration_days} сут. в пути, "
                f"{cost_mln:.2f} млн ₸, "
                f"D_zap после = {best.D_zap_recipient_after:.1f} сут., "
                f"{'✓ успеет' if best.arrives_before_deficit else '✗ не успеет'}"
            )

    lines += [
        "",
        "Проанализируй ситуацию и рекомендуй один сценарий (или сообщи об отсутствии",
        "жизнеспособных вариантов). Ответь строго 2–3 предложениями, без вступлений",
        "и без повтора исходных данных. Используй профессиональный деловой стиль.",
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

    # Collect KPIs
    snap = get_current_snapshot(req.region_id, req.fuel_type)
    kpis = calc_region_kpis(snap["V_tek"], snap["V_puti"], snap["C_potr"], snap["V_max"])

    # Only fetch scenarios if region actually has a deficit
    scenarios: list = []
    if kpis["D_zap"] < WARNING_THRESHOLD_DAYS:
        try:
            scenarios = find_redistribution_scenarios(
                deficit_region_id=req.region_id,
                fuel_type=req.fuel_type,
            )
        except Exception:
            scenarios = []

    prompt = _build_prompt(region_meta, kpis, scenarios, req.fuel_type)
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
