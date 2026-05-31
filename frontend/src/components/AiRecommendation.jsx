// AiRecommendation.jsx — AI-powered scenario recommendation card
// Calls local Ollama via backend POST /api/v1/ai/recommend
// Supports saving + approving recommendations via the backend store.
import { useState } from 'react'
import { fetchAiRecommendation, saveRecommendation, approveRecommendation, suggestScenarios } from '../api/client'

const AVAILABLE_MODELS = [
  { id: 'llama3.2',  label: 'Llama 3.2' },
  { id: 'llama3.1',  label: 'Llama 3.1' },
  { id: 'mistral',   label: 'Mistral' },
  { id: 'gemma2:2b', label: 'Gemma 2 (2B)' },
  { id: 'phi3',      label: 'Phi-3' },
]

export default function AiRecommendation({ regionId, fuelType = 'ai92', onApprove }) {
  const [model, setModel]         = useState('llama3.2')
  const [loading, setLoading]     = useState(false)
  const [result, setResult]       = useState(null)   // { recommendation, model, region_id }
  const [error, setError]         = useState(null)
  const [expanded, setExpanded]   = useState(true)

  // Save / approve state
  const [savedId, setSavedId]     = useState(null)   // backend UUID after save
  const [saving, setSaving]       = useState(false)
  const [saved, setSaved]         = useState(false)
  const [approving, setApproving] = useState(false)
  const [approved, setApproved]   = useState(false)

  function resetActionState() {
    setSavedId(null)
    setSaved(false)
    setApproved(false)
  }

  async function handleAsk() {
    setLoading(true)
    setError(null)
    setResult(null)
    resetActionState()
    try {
      const data = await fetchAiRecommendation(regionId, model, fuelType)
      setResult(data)
    } catch (err) {
      const detail = err?.response?.data?.detail ?? err.message ?? 'Неизвестная ошибка'
      setError(detail)
    } finally {
      setLoading(false)
    }
  }

  async function handleSave() {
    if (!result || saving || saved) return
    setSaving(true)
    try {
      const rec = await saveRecommendation(regionId, result.recommendation, result.model)
      setSavedId(rec.id)
      setSaved(true)
    } catch (err) {
      setError('Не удалось сохранить: ' + (err?.response?.data?.detail ?? err.message))
    } finally {
      setSaving(false)
    }
  }

  async function handleApprove() {
    if (!result || approving || approved) return
    setApproving(true)
    try {
      // Ensure the recommendation is saved first to get a backend ID
      let recId = savedId
      if (!recId) {
        const rec = await saveRecommendation(regionId, result.recommendation, result.model)
        recId = rec.id
        setSavedId(recId)
        setSaved(true)
      }

      // Mark as approved in the backend store
      await approveRecommendation(recId)
      setApproved(true)

      // Activate the top optimizer scenario on the map
      const scenarios = await suggestScenarios(regionId, fuelType)
      const top = scenarios.find(s => s.feasible)
      if (top) {
        onApprove?.(top)
      }
    } catch (err) {
      const detail = err?.response?.data?.detail ?? err.message
      setError('Ошибка утверждения: ' + detail)
    } finally {
      setApproving(false)
    }
  }

  return (
    <div
      className="rounded-xl border border-indigo-800 bg-indigo-950/60 overflow-hidden"
      data-testid="ai-recommendation"
    >
      {/* Header */}
      <button
        className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-indigo-900/30 transition-colors"
        onClick={() => setExpanded(e => !e)}
      >
        <div className="flex items-center gap-2">
          <span className="text-base">🤖</span>
          <span className="text-sm font-semibold text-indigo-300">AI-рекомендация (Ollama)</span>
        </div>
        <span className="text-indigo-500 text-xs">{expanded ? '▲' : '▼'}</span>
      </button>

      {expanded && (
        <div className="px-4 pb-4 space-y-3">
          {/* Controls row */}
          <div className="flex gap-2 items-end">
            <div className="flex flex-col gap-1 flex-1">
              <label className="text-xs text-indigo-400">Модель Ollama</label>
              <select
                className="rounded-lg bg-gray-800 border border-indigo-700 px-3 py-1.5 text-sm text-white
                           focus:outline-none focus:ring-2 focus:ring-indigo-500"
                value={model}
                onChange={e => { setModel(e.target.value); setResult(null); setError(null); resetActionState() }}
                data-testid="ai-model-select"
              >
                {AVAILABLE_MODELS.map(m => (
                  <option key={m.id} value={m.id}>{m.label}</option>
                ))}
              </select>
            </div>

            <button
              className={`rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
                loading
                  ? 'bg-indigo-900 text-indigo-400 cursor-not-allowed'
                  : 'bg-indigo-600 text-white hover:bg-indigo-500 active:bg-indigo-700'
              }`}
              onClick={handleAsk}
              disabled={loading}
              data-testid="btn-ask-ai"
            >
              {loading ? '⏳ ИИ думает...' : '✨ Спросить ИИ'}
            </button>
          </div>

          {/* Loading state */}
          {loading && (
            <div className="rounded-lg bg-indigo-900/30 border border-indigo-700 px-4 py-3 text-sm text-indigo-300 animate-pulse">
              Анализирую данные региона и сценарии...
            </div>
          )}

          {/* Error state */}
          {error && !loading && (
            <div
              className="rounded-lg bg-red-900/40 border border-red-700 px-4 py-3 text-sm text-red-300 space-y-1"
              data-testid="ai-error"
            >
              <p className="font-semibold">Ошибка</p>
              <p className="text-xs text-red-400">{error}</p>
              {error.includes('Ollama') && (
                <p className="text-xs text-gray-500 mt-1">
                  Убедитесь, что Ollama запущен:{' '}
                  <code className="bg-gray-800 px-1 rounded">ollama serve</code>
                  {' '}и модель скачана:{' '}
                  <code className="bg-gray-800 px-1 rounded">ollama pull {model}</code>
                </p>
              )}
            </div>
          )}

          {/* Result card */}
          {result && !loading && (
            <div
              className="rounded-lg bg-indigo-900/30 border border-indigo-600 px-4 py-3 space-y-3"
              data-testid="ai-result"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-indigo-400 uppercase tracking-wide">
                  Рекомендация ИИ
                </span>
                <div className="flex items-center gap-2">
                  {approved && (
                    <span className="rounded-full bg-green-800 px-2 py-0.5 text-xs text-green-300 font-medium">
                      ✅ Утверждено
                    </span>
                  )}
                  {saved && !approved && (
                    <span className="rounded-full bg-indigo-800 px-2 py-0.5 text-xs text-indigo-300 font-medium">
                      Сохранено
                    </span>
                  )}
                  <span className="text-xs text-indigo-600 font-mono">{result.model}</span>
                </div>
              </div>

              <p className="text-sm text-gray-200 leading-relaxed whitespace-pre-wrap">
                {result.recommendation}
              </p>

              <p className="text-xs text-indigo-700 italic">
                * Рекомендация сформирована автоматически. Окончательное решение принимает диспетчер.
              </p>

              {/* Action buttons */}
              {!approved && (
                <div className="flex gap-2 pt-1">
                  <button
                    className={`flex-1 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                      saved
                        ? 'border-indigo-700 bg-indigo-900/30 text-indigo-500 cursor-default'
                        : saving
                        ? 'border-indigo-800 bg-indigo-950 text-indigo-600 cursor-not-allowed'
                        : 'border-indigo-600 text-indigo-300 hover:bg-indigo-900/50'
                    }`}
                    onClick={handleSave}
                    disabled={saving || saved}
                    data-testid="btn-save-rec"
                  >
                    {saving ? '⏳ Сохраняю...' : saved ? '✓ Сохранено' : '💾 Сохранить'}
                  </button>

                  <button
                    className={`flex-1 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                      approving
                        ? 'bg-green-900 text-green-500 cursor-not-allowed'
                        : 'bg-green-700 text-white hover:bg-green-600 active:bg-green-800'
                    }`}
                    onClick={handleApprove}
                    disabled={approving}
                    data-testid="btn-approve-rec"
                  >
                    {approving ? '⏳ Утверждаю...' : '✅ Утвердить маршрут'}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Empty idle state */}
          {!loading && !error && !result && (
            <p className="text-xs text-indigo-700 italic">
              ИИ проанализирует текущие KPI региона и предложенные сценарии, затем даст собственную рекомендацию.
            </p>
          )}
        </div>
      )}
    </div>
  )
}
