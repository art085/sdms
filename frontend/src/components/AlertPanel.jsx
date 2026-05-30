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

      {alerts.length > 0 && (
        <div className="mt-4 flex gap-2">
          <button
            className="flex-1 rounded-lg bg-gray-700 px-4 py-2 text-sm text-white hover:bg-gray-600 transition-colors"
            onClick={() => onApproveRoute?.('simulate')}
            data-testid="btn-simulate"
          >
            Simulate: Do Nothing
          </button>
          <button
            className="flex-1 rounded-lg bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-500 transition-colors"
            onClick={() => onApproveRoute?.('approve')}
            data-testid="btn-approve"
          >
            Утвердить Маршрут
          </button>
        </div>
      )}
    </div>
  )
}
