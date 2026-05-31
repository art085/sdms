// AiRecommendation.jsx — AI-powered scenario recommendation card
// Calls local Ollama via backend POST /api/v1/ai/recommend
import { useState } from 'react'
import { fetchAiRecommendation } from '../api/client'

const AVAILABLE_MODELS = [
  { id: 'llama3.2',  label: 'Llama 3.2' },
  { id: 'llama3.1',  label: 'Llama 3.1' },
  { id: 'mistral',   label: 'Mistral' },
  { id: 'gemma2:2b', label: 'Gemma 2 (2B)' },
  { id: 'phi3',      label: 'Phi-3' },
]

export default function AiRecommendation({ regionId, fuelType = 'ai92' }) {
  const [model, setModel]               = useState('llama3.2')
  const [loading, setLoading]           = useState(false)
  const [result, setResult]             = useState(null)   // { recommendation, model, region_id }
  const [error, setError]               = useState(null)
  const [expanded, setExpanded]         = useState(true)

  async function handleAsk() {
    setLoading(true)
    setError(null)
    setResult(null)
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
                onChange={e => { setModel(e.target.value); setResult(null); setError(null) }}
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
              <p className="font-semibold">Ошибка подключения к Ollama</p>
              <p className="text-xs text-red-400">{error}</p>
              <p className="text-xs text-gray-500 mt-1">
                Убедитесь, что Ollama запущен: <code className="bg-gray-800 px-1 rounded">ollama serve</code>
                {' '}и модель скачана: <code className="bg-gray-800 px-1 rounded">ollama pull {model}</code>
              </p>
            </div>
          )}

          {/* Result card */}
          {result && !loading && (
            <div
              className="rounded-lg bg-indigo-900/30 border border-indigo-600 px-4 py-3 space-y-2"
              data-testid="ai-result"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-indigo-400 uppercase tracking-wide">
                  Рекомендация ИИ
                </span>
                <span className="text-xs text-indigo-600 font-mono">{result.model}</span>
              </div>
              <p className="text-sm text-gray-200 leading-relaxed whitespace-pre-wrap">
                {result.recommendation}
              </p>
              <p className="text-xs text-indigo-700 italic">
                * Рекомендация сформирована автоматически на основе синтетических данных.
                Окончательное решение принимает диспетчер.
              </p>
            </div>
          )}

          {/* Empty idle state */}
          {!loading && !error && !result && (
            <p className="text-xs text-indigo-700 italic">
              ИИ проанализирует текущие KPI региона и предложенные сценарии, затем даст краткую рекомендацию.
            </p>
          )}
        </div>
      )}
    </div>
  )
}
