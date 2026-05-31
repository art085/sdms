import { useState } from 'react'
import { getStatusLabel, formatTonnes } from '../utils/statusHelpers'

function AlertCard({ alert, onClick }) {
  const isC = alert.status === 'critical'
  return (
    <div
      className={`rounded-lg border-l-4 p-4 cursor-pointer hover:bg-opacity-80 transition-colors ${isC ? 'border-red-500 bg-red-900/30' : 'border-orange-500 bg-orange-900/30'}`}
      data-testid={`alert-card-${alert.region_id}`}
      onClick={() => onClick?.(alert.region_id)}
    >
      <div className="flex items-center justify-between">
        <span className="font-semibold text-white">{alert.name_ru}</span>
        <span className={`rounded px-2 py-0.5 text-xs font-bold ${isC ? 'bg-red-500' : 'bg-orange-500'} text-white`}>
          {getStatusLabel(alert.status)}
        </span>
      </div>
      <p className="mt-1 text-sm text-gray-300">
        Осталось: <strong>{alert.D_zap?.toFixed(1)} сут.</strong>
      </p>
      <p className="text-sm text-gray-300">
        Дефицит: <strong>{formatTonnes(alert.V_def)}</strong>
      </p>
    </div>
  )
}

function EmptyState() {
  return (
    <div className="rounded-lg bg-green-900/30 p-4 text-center text-green-400" data-testid="no-alerts">
      ✓ Дефицита нет — все регионы в норме
    </div>
  )
}

export default function AlertPanel({ alerts = [], onApproveRoute, onRegionClick }) {
  const [statusMsg, setStatusMsg]     = useState(null)
  const [approving, setApproving]     = useState(false)

  function handleSimulate() {
    onApproveRoute?.('simulate')
    setStatusMsg({ type: 'info', text: 'Сброс маршрутов — прогноз без вмешательства' })
    setTimeout(() => setStatusMsg(null), 4000)
  }

  async function handleApprove() {
    setApproving(true)
    setStatusMsg(null)
    try {
      await onApproveRoute?.('approve')
      setStatusMsg({ type: 'success', text: 'Оптимальный маршрут утверждён — карта обновлена' })
    } catch {
      setStatusMsg({ type: 'error', text: 'Не удалось утвердить маршрут' })
    } finally {
      setApproving(false)
      setTimeout(() => setStatusMsg(null), 4000)
    }
  }

  return (
    <div className="space-y-3" data-testid="alert-panel">
      <h3 className="text-sm font-semibold uppercase tracking-wide text-gray-400">
        Активные Предупреждения
      </h3>

      {alerts.length === 0 ? (
        <EmptyState />
      ) : (
        alerts.map(a => <AlertCard key={a.region_id} alert={a} onClick={onRegionClick} />)
      )}

      {statusMsg && (
        <div
          className={`rounded-lg px-3 py-2 text-xs font-medium transition-all ${
            statusMsg.type === 'success' ? 'bg-green-900/50 text-green-300 border border-green-700' :
            statusMsg.type === 'error'   ? 'bg-red-900/50 text-red-300 border border-red-700' :
                                          'bg-blue-900/50 text-blue-300 border border-blue-700'
          }`}
          data-testid="alert-status-msg"
        >
          {statusMsg.type === 'success' ? '✅ ' : statusMsg.type === 'error' ? '⚠️ ' : 'ℹ️ '}
          {statusMsg.text}
        </div>
      )}

      {alerts.length > 0 && (
        <div className="mt-4 flex gap-2">
          <button
            className="flex-1 rounded-lg bg-gray-700 px-4 py-2 text-sm text-white hover:bg-gray-600 transition-colors"
            onClick={handleSimulate}
            data-testid="btn-simulate"
          >
            Simulate: Do Nothing
          </button>
          <button
            className={`flex-1 rounded-lg px-4 py-2 text-sm font-semibold text-white transition-colors ${
              approving ? 'bg-green-800 cursor-not-allowed' : 'bg-green-600 hover:bg-green-500'
            }`}
            onClick={handleApprove}
            disabled={approving}
            data-testid="btn-approve"
          >
            {approving ? '⏳ Загрузка...' : 'Утвердить Маршрут'}
          </button>
        </div>
      )}
    </div>
  )
}
