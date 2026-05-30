import { formatTonnes } from '../utils/statusHelpers'

function Card({ title, value, subtitle, colorClass, icon }) {
  return (
    <div className={`rounded-xl p-5 text-white shadow-lg ${colorClass}`}>
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm font-medium opacity-80">{title}</p>
          <p className="mt-1 text-3xl font-bold">{value}</p>
          {subtitle && <p className="mt-1 text-sm opacity-70">{subtitle}</p>}
        </div>
        <span className="text-4xl opacity-60">{icon}</span>
      </div>
    </div>
  )
}

export default function SummaryCards({ summary }) {
  const totalStock = summary?.total_stock ?? 0
  const totalVmax  = summary?.total_v_max ?? 1
  const freeCapacity = summary?.free_capacity_total ?? 0
  const deficitCount = summary?.deficit_regions_count ?? 0
  const warningCount = summary?.warning_regions_count ?? 0
  const alertCount = deficitCount + warningCount

  const freeTankers = Math.floor(freeCapacity / 100)

  return (
    <div className="grid grid-cols-3 gap-4" data-testid="summary-cards">
      <Card
        title="Всего Запасов"
        value={formatTonnes(totalStock)}
        subtitle={`${((totalStock / totalVmax) * 100).toFixed(1)}% от макс. вместимости`}
        colorClass="bg-green-600"
        icon="📦"
      />
      <Card
        title={`Прогноз Дефицита (14 дней)`}
        value={alertCount > 0 ? `${alertCount} регион${alertCount === 1 ? '' : 'а'}` : 'Нет'}
        subtitle={alertCount > 0 ? `${deficitCount} крит., ${warningCount} угроза` : 'Все регионы в норме'}
        colorClass={alertCount > 0 ? 'bg-red-600' : 'bg-green-600'}
        icon="⚠️"
      />
      <Card
        title="Свободные Мощности"
        value={`${freeTankers.toLocaleString('ru-RU')} цистерн`}
        subtitle={formatTonnes(freeCapacity) + ' свободно'}
        colorClass="bg-blue-600"
        icon="🚛"
      />
    </div>
  )
}
