import { getStatusLabel, getStatusBgClass } from '../utils/statusHelpers'

const REGION_NAMES = {
  north:   'Север',
  south:   'Юг',
  east:    'Восток',
  west:    'Запад',
  central: 'Центр',
}

function RegionRow({ region, onClick }) {
  const bgClass = getStatusBgClass(region.status)
  const label   = getStatusLabel(region.status)

  return (
    <button
      className="flex w-full items-center justify-between rounded-lg bg-gray-800 px-4 py-3 hover:bg-gray-700 transition-colors"
      onClick={() => onClick?.(region)}
      data-testid={`region-row-${region.id}`}
    >
      <div className="flex items-center gap-3">
        <span className={`inline-block h-3 w-3 rounded-full ${bgClass}`} />
        <span className="font-medium text-white">
          {REGION_NAMES[region.id] ?? region.name_ru}
        </span>
      </div>
      <div className="flex items-center gap-4 text-sm">
        <span className="text-gray-400">
          {region.D_zap?.toFixed(1)} сут.
        </span>
        <span className={`rounded px-2 py-0.5 text-xs font-bold text-white ${bgClass}`}>
          {label}
        </span>
      </div>
    </button>
  )
}

export default function RegionStatusPanel({ regions = [], onRegionClick }) {
  const sorted = [...regions].sort((a, b) => a.D_zap - b.D_zap)

  return (
    <div className="space-y-2" data-testid="region-status-panel">
      <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-400">
        Статус регионов
      </h3>
      {sorted.map(r => (
        <RegionRow key={r.id} region={r} onClick={onRegionClick} />
      ))}
    </div>
  )
}
