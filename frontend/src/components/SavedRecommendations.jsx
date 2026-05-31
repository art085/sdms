// SavedRecommendations.jsx — collapsible list of saved AI recommendations
// Fetches from GET /api/v1/ai/recommendations and allows approving each entry.
import { useState, useEffect, useCallback } from 'react'
import { fetchSavedRecommendations, approveRecommendation, suggestScenarios } from '../api/client'

const REGION_NAMES = {
  north:   'Север',
  south:   'Юг',
  east:    'Восток',
  west:    'Запад',
  central: 'Центр',
}

function formatDatetime(iso) {
  if (!iso) return '—'
  const d = new Date(iso)
  return d.toLocaleString('ru-RU', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  })
}

function RecCard({ rec, onApproveSuccess }) {
  const [expanded, setExpanded]   = useState(false)
  const [approving, setApproving] = useState(false)
  const [localStatus, setLocalStatus] = useState(rec.status)
  const [error, setError]         = useState(null)

  async function handleApprove() {
    if (approving || localStatus === 'approved') return
    setApproving(true)
    setError(null)
    try {
      await approveRecommendation(rec.id)
      setLocalStatus('approved')

      // Activate the top optimizer scenario on the map
      const scenarios = await suggestScenarios(rec.region_id)
      const top = scenarios.find(s => s.feasible)
      if (top) {
        onApproveSuccess?.(top)
      }
    } catch (err) {
      setError(err?.response?.data?.detail ?? err.message)
    } finally {
      setApproving(false)
    }
  }

  const isApproved = localStatus === 'approved'

  return (
    <div className={`rounded-lg border overflow-hidden transition-colors ${
      isApproved ? 'border-green-800 bg-green-950/30' : 'border-gray-700 bg-gray-800/60'
    }`}>
      {/* Card header */}
      <button
        className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-white/5 transition-colors"
        onClick={() => setExpanded(e => !e)}
      >
        <div className="flex items-center gap-3 min-w-0">
          <span className="text-base shrink-0">🤖</span>
          <div className="min-w-0">
            <span className="text-sm font-semibold text-white">
              {REGION_NAMES[rec.region_id] ?? rec.region_id}
            </span>
            <span className="ml-2 text-xs text-gray-500 font-mono">{rec.model}</span>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {isApproved ? (
            <span className="rounded-full bg-green-800 px-2 py-0.5 text-xs text-green-300 font-medium">
              ✅ Утверждено
            </span>
          ) : (
            <span className="rounded-full bg-indigo-900 px-2 py-0.5 text-xs text-indigo-300 font-medium">
              Сохранено
            </span>
          )}
          <span className="text-gray-500 text-xs">{expanded ? '▲' : '▼'}</span>
        </div>
      </button>

      {/* Expanded body */}
      {expanded && (
        <div className="px-4 pb-4 space-y-3 border-t border-gray-700/50 pt-3">
          <p className="text-sm text-gray-200 leading-relaxed whitespace-pre-wrap">
            {rec.recommendation}
          </p>

          <div className="flex gap-4 text-xs text-gray-500">
            <span>Сохранено: {formatDatetime(rec.saved_at)}</span>
            {rec.approved_at && (
              <span>Утверждено: {formatDatetime(rec.approved_at)}</span>
            )}
          </div>

          {error && (
            <p className="text-xs text-red-400">⚠️ {error}</p>
          )}

          {!isApproved && (
            <button
              className={`w-full rounded-lg py-2 text-xs font-semibold transition-colors ${
                approving
                  ? 'bg-green-900 text-green-500 cursor-not-allowed'
                  : 'bg-green-700 text-white hover:bg-green-600 active:bg-green-800'
              }`}
              onClick={handleApprove}
              disabled={approving}
            >
              {approving ? '⏳ Утверждаю...' : '✅ Утвердить маршрут'}
            </button>
          )}
        </div>
      )}
    </div>
  )
}

export default function SavedRecommendations({ onApprove }) {
  const [recs, setRecs]         = useState([])
  const [loading, setLoading]   = useState(false)
  const [panelOpen, setPanelOpen] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const data = await fetchSavedRecommendations()
      setRecs(data)
    } catch {
      // silently ignore — panel just stays empty
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  // Refresh list after an approval so status badges update
  function handleApproveSuccess(scenario) {
    onApprove?.(scenario)
    load()
  }

  if (recs.length === 0 && !loading) return null

  return (
    <div className="rounded-xl border border-gray-700 bg-gray-900 overflow-hidden">
      {/* Panel header */}
      <button
        className="w-full flex items-center justify-between px-4 py-3 hover:bg-gray-800/50 transition-colors"
        onClick={() => setPanelOpen(o => !o)}
      >
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-gray-300">
            💾 Сохранённые рекомендации
          </span>
          <span className="rounded-full bg-gray-700 px-2 py-0.5 text-xs text-gray-400">
            {recs.length}
          </span>
        </div>
        <span className="text-gray-500 text-xs">{panelOpen ? '▲' : '▼'}</span>
      </button>

      {panelOpen && (
        <div className="px-4 pb-4 space-y-2 border-t border-gray-700/50 pt-3">
          {loading ? (
            <p className="text-xs text-gray-500 animate-pulse py-2">Загрузка...</p>
          ) : (
            recs.map(r => (
              <RecCard key={r.id} rec={r} onApproveSuccess={handleApproveSuccess} />
            ))
          )}
        </div>
      )}
    </div>
  )
}
