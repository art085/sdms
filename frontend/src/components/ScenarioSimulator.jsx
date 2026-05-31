// ScenarioSimulator.jsx — What-if redistribution scenario panel (Milestone 9)
// Allows dispatcher to: (a) auto-suggest top-3 scenarios for a deficit region,
//                       (b) manually specify donor/recipient/volume and calculate.
import { useState } from 'react'
import { calculateScenario, suggestScenarios } from '../api/client'
import { STATUS_COLORS, STATUS_LABELS } from '../utils/constants'
import AiRecommendation from './AiRecommendation'

const REGIONS = [
  { id: 'north',   label: 'Север' },
  { id: 'south',   label: 'Юг' },
  { id: 'east',    label: 'Восток' },
  { id: 'west',    label: 'Запад' },
  { id: 'central', label: 'Центр' },
]

const TRANSPORT_LABELS = { auto: '🚛 Авто', rail: '🚂 ЖД' }

// ─── Formatters ──────────────────────────────────────────────────────────────
const fmtTonne  = v => `${(v / 1000).toFixed(1)} тыс.т`
const fmtCost   = v => `${(v / 1_000_000).toFixed(2)} млн ₸`
const fmtDays   = v => `${v} сут.`

// ─── Sub-components ──────────────────────────────────────────────────────────

function RouteCard({ route, index }) {
  const feasible = route.arrives_before_deficit
  return (
    <div
      className={`rounded-lg border p-3 text-sm ${
        feasible
          ? 'border-green-700 bg-green-900/30'
          : 'border-red-800 bg-red-900/20'
      }`}
    >
      <div className="mb-1 flex items-center justify-between font-semibold text-white">
        <span>{TRANSPORT_LABELS[route.transport_type] ?? route.transport_type}</span>
        <span className={feasible ? 'text-green-400' : 'text-red-400'}>
          {feasible ? '✅ Успеет' : '❌ Не успеет'}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 text-gray-300">
        <span className="text-gray-500">Транзит:</span>
        <span>{fmtDays(route.duration_days)}</span>
        <span className="text-gray-500">Ед. техники:</span>
        <span>{route.units_required} шт.</span>
        <span className="text-gray-500">Стоимость:</span>
        <span className="font-medium text-yellow-400">{fmtCost(route.total_cost)}</span>
        <span className="text-gray-500">D_zap после:</span>
        <span className={route.D_zap_recipient_after < 7 ? 'text-red-400' : 'text-green-400'}>
          {fmtDays(route.D_zap_recipient_after)}
        </span>
      </div>
    </div>
  )
}

function ScenarioCard({ scenario, index, onApprove }) {
  const [expanded, setExpanded] = useState(index === 0)
  const fromLabel = REGIONS.find(r => r.id === scenario.from_region)?.label ?? scenario.from_region
  const toLabel   = REGIONS.find(r => r.id === scenario.to_region)?.label ?? scenario.to_region

  return (
    <div className="rounded-xl border border-gray-700 bg-gray-800 overflow-hidden">
      {/* Header */}
      <button
        className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-gray-750"
        onClick={() => setExpanded(e => !e)}
      >
        <div>
          <span className="text-xs font-semibold uppercase tracking-wide text-gray-400">
            Сценарий {index + 1}
          </span>
          <div className="font-semibold text-white">
            {fromLabel} → {toLabel}
            <span className="ml-2 text-sm font-normal text-gray-300">
              {fmtTonne(scenario.volume)}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {scenario.feasible
            ? <span className="rounded-full bg-green-900 px-2 py-0.5 text-xs text-green-300">Выполнимо</span>
            : <span className="rounded-full bg-red-900 px-2 py-0.5 text-xs text-red-300">Риск</span>
          }
          <span className="text-gray-400">{expanded ? '▲' : '▼'}</span>
        </div>
      </button>

      {/* Expanded routes */}
      {expanded && (
        <div className="px-4 pb-4 space-y-2">
          {scenario.routes.map((route, i) => (
            <RouteCard key={i} route={route} index={i} />
          ))}
          {scenario.message && (
            <p className="text-xs text-red-400 mt-1">{scenario.message}</p>
          )}
          {scenario.feasible && (
            <button
              className="mt-2 w-full rounded-lg bg-green-700 py-2 text-sm font-semibold text-white
                         hover:bg-green-600 active:bg-green-800 transition-colors"
              onClick={() => onApprove?.(scenario)}
            >
              ✅ Утвердить и отправить маршрут
            </button>
          )}
        </div>
      )}
    </div>
  )
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function ScenarioSimulator({ defaultRecipient = null, onApprove }) {
  // Mode: 'auto' = optimizer suggests donors; 'manual' = user picks donor
  const [mode, setMode]                 = useState('auto')
  const [recipientId, setRecipientId]   = useState(defaultRecipient ?? 'south')
  const [donorId, setDonorId]           = useState('east')
  const [volume, setVolume]             = useState(5000)
  const [scenarios, setScenarios]       = useState([])
  const [loading, setLoading]           = useState(false)
  const [error, setError]               = useState(null)
  const [hasCalculated, setHasCalculated] = useState(false)

  async function handleCalculate() {
    setError(null)
    setScenarios([])
    setHasCalculated(true)
    setLoading(true)
    try {
      if (mode === 'auto') {
        const data = await suggestScenarios(recipientId)
        setScenarios(data)
      } else {
        const data = await calculateScenario(donorId, recipientId, volume)
        setScenarios([data])
      }
    } catch (err) {
      const detail = err?.response?.data?.detail ?? err.message
      setError(detail)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div
      className="flex flex-col gap-4 rounded-xl bg-gray-900 p-4"
      data-testid="scenario-simulator"
    >
      {/* Title */}
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-400">
          ⚙️ Симулятор сценариев
        </h2>
        {/* Mode toggle */}
        <div className="flex rounded-lg overflow-hidden border border-gray-700 text-xs">
          {['auto', 'manual'].map(m => (
            <button
              key={m}
              className={`px-3 py-1 font-medium transition-colors ${
                mode === m ? 'bg-indigo-700 text-white' : 'text-gray-400 hover:text-white'
              }`}
              onClick={() => { setMode(m); setScenarios([]); setError(null) }}
            >
              {m === 'auto' ? '🤖 Авто' : '🖊 Ручной'}
            </button>
          ))}
        </div>
      </div>

      {/* Controls */}
      <div className="grid grid-cols-2 gap-3 text-sm">
        {/* Recipient (always shown) */}
        <div className="flex flex-col gap-1">
          <label className="text-xs text-gray-500">Регион-получатель</label>
          <select
            className="rounded-lg bg-gray-800 border border-gray-700 px-3 py-1.5 text-white
                       focus:outline-none focus:ring-2 focus:ring-indigo-500"
            value={recipientId}
            onChange={e => { setRecipientId(e.target.value); setScenarios([]); setError(null); setHasCalculated(false) }}
            data-testid="select-recipient"
          >
            {REGIONS.map(r => (
              <option key={r.id} value={r.id}>{r.label}</option>
            ))}
          </select>
        </div>

        {/* Manual mode: donor + volume */}
        {mode === 'manual' ? (
          <>
            <div className="flex flex-col gap-1">
              <label className="text-xs text-gray-500">Регион-донор</label>
              <select
                className="rounded-lg bg-gray-800 border border-gray-700 px-3 py-1.5 text-white
                           focus:outline-none focus:ring-2 focus:ring-indigo-500"
                value={donorId}
                onChange={e => setDonorId(e.target.value)}
                data-testid="select-donor"
              >
                {REGIONS.filter(r => r.id !== recipientId).map(r => (
                  <option key={r.id} value={r.id}>{r.label}</option>
                ))}
              </select>
            </div>
            <div className="col-span-2 flex flex-col gap-1">
              <label className="text-xs text-gray-500">
                Объём перевалки (тонн): <span className="text-white font-medium">{volume.toLocaleString('ru-RU')}</span>
              </label>
              <input
                type="range"
                min={500} max={50000} step={500}
                value={volume}
                onChange={e => setVolume(Number(e.target.value))}
                className="accent-indigo-500 w-full"
                data-testid="volume-slider"
              />
              <div className="flex justify-between text-xs text-gray-600">
                <span>500 т</span><span>50 000 т</span>
              </div>
            </div>
          </>
        ) : (
          /* Auto mode: just show hint */
          <div className="flex items-center text-xs text-gray-500 italic">
            Алгоритм выберет лучших доноров автоматически
          </div>
        )}
      </div>

      {/* Calculate button */}
      <button
        className={`rounded-lg py-2.5 text-sm font-semibold transition-colors ${
          loading
            ? 'bg-indigo-900 text-indigo-400 cursor-not-allowed'
            : 'bg-indigo-600 text-white hover:bg-indigo-500 active:bg-indigo-700'
        }`}
        onClick={handleCalculate}
        disabled={loading}
        data-testid="btn-calculate"
      >
        {loading ? '⏳ Расчёт...' : '🔍 Рассчитать сценарии'}
      </button>

      {/* Error */}
      {error && (
        <div className="rounded-lg bg-red-900/40 border border-red-700 px-3 py-2 text-sm text-red-300">
          ⚠️ {error}
        </div>
      )}

      {/* Results */}
      {scenarios.length > 0 && (
        <div className="space-y-3">
          <p className="text-xs text-gray-500">
            {scenarios.length === 1
              ? 'Результат расчёта:'
              : `Найдено ${scenarios.length} оптимальных сценария (по возрастанию стоимости):`}
          </p>
          {scenarios.map((s, i) => (
            <ScenarioCard
              key={i}
              scenario={s}
              index={i}
              onApprove={onApprove}
            />
          ))}
        </div>
      )}

      {/* Empty state — only before first calculation */}
      {!loading && !hasCalculated && scenarios.length === 0 && (
        <div className="text-center text-sm text-gray-600 py-4">
          Выберите регион и нажмите «Рассчитать сценарии»
        </div>
      )}

      {/* AI recommendation — always shown after any calculation attempt */}
      {hasCalculated && !loading && (
        <AiRecommendation regionId={recipientId} />
      )}
    </div>
  )
}
