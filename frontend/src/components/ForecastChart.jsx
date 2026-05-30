import { useState, useMemo, useEffect } from 'react'
import {
  ComposedChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  ResponsiveContainer,
} from 'recharts'
import { THRESHOLDS, STATUS_LABELS, STATUS_COLORS } from '../utils/constants'
import { getStatus, formatDate } from '../utils/statusHelpers'

const REGION_NAMES = {
  north:   'Север',
  south:   'Юг',
  east:    'Восток',
  west:    'Запад',
  central: 'Центр',
}

const LINE_COLORS = {
  north:   '#60A5FA',
  south:   '#F87171',
  east:    '#34D399',
  west:    '#FBBF24',
  central: '#C084FC',
}

function CustomTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-lg border border-gray-600 bg-gray-800 p-3 shadow-xl" data-testid="chart-tooltip">
      <p className="mb-2 text-xs font-semibold text-gray-400">{formatDate(label)}</p>
      {payload.map(item => {
        if (item.value == null) return null
        const status = getStatus(item.value)
        return (
          <div key={item.dataKey} className="flex items-center gap-3 text-sm">
            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
            <span className="text-gray-300 w-16">{REGION_NAMES[item.dataKey] ?? item.dataKey}</span>
            <span className="font-bold text-white">{item.value.toFixed(1)} сут.</span>
            <span className="text-xs" style={{ color: STATUS_COLORS[status] }}>
              {STATUS_LABELS[status]}
            </span>
          </div>
        )
      })}
    </div>
  )
}

function ThresholdLegend() {
  return (
    <div className="mt-3 flex flex-wrap gap-4 text-xs text-gray-400">
      <span className="flex items-center gap-1.5" data-testid="ref-line-critical">
        <span className="inline-block h-0.5 w-5 bg-red-500" />
        КРИТИЧНО ({THRESHOLDS.CRITICAL} сут.)
      </span>
      <span className="flex items-center gap-1.5" data-testid="ref-line-warning">
        <span className="inline-block h-0.5 w-5 border-t-2 border-dashed border-orange-500" />
        УГРОЗА ({THRESHOLDS.WARNING} сут.)
      </span>
    </div>
  )
}

export default function ForecastChart({ forecasts = [], focusRegion = null }) {
  const initialSelected = useMemo(
    () => new Set(forecasts.map(f => f.region_id)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  )
  const [selectedRegions, setSelectedRegions] = useState(initialSelected)

  // When focusRegion changes (e.g. clicking an alert), select only that region
  useEffect(() => {
    if (focusRegion) {
      setSelectedRegions(new Set([focusRegion]))
    }
  }, [focusRegion])

  const chartData = useMemo(() => {
    if (!forecasts.length || !forecasts[0]?.points?.length) return []
    return forecasts[0].points.map((pt, i) => {
      const entry = {
        date: pt.date,
        // DD.MM label for x-axis tick
        label: pt.date.slice(5).split('-').reverse().join('.'),
      }
      forecasts.forEach(f => {
        entry[f.region_id] = f.points[i]?.D_zap ?? null
      })
      return entry
    })
  }, [forecasts])

  const toggleRegion = (id) => {
    setSelectedRegions(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  return (
    <div className="rounded-xl bg-gray-900 p-4 shadow-lg" data-testid="forecast-chart">
      <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-400">
        Прогноз запасов — 14 дней (D_zap, сут.)
      </h3>

      {/* Per-region toggle buttons */}
      <div className="mb-4 flex flex-wrap gap-2" data-testid="region-toggles">
        {forecasts.map(f => (
          <button
            key={f.region_id}
            onClick={() => toggleRegion(f.region_id)}
            className="rounded px-3 py-1 text-xs font-semibold text-white transition-opacity"
            style={{
              backgroundColor: LINE_COLORS[f.region_id] ?? '#6B7280',
              opacity: selectedRegions.has(f.region_id) ? 1 : 0.35,
            }}
            data-testid={`toggle-${f.region_id}`}
            aria-pressed={selectedRegions.has(f.region_id)}
          >
            {REGION_NAMES[f.region_id] ?? f.name_ru}
          </button>
        ))}
      </div>

      <ResponsiveContainer width="100%" height={280}>
        <ComposedChart data={chartData} margin={{ top: 8, right: 20, left: 0, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#374151" />

          <XAxis
            dataKey="label"
            tick={{ fill: '#9CA3AF', fontSize: 11 }}
            interval={1}
          />
          <YAxis
            tick={{ fill: '#9CA3AF', fontSize: 11 }}
            domain={[0, 'auto']}
            unit=" с."
            width={42}
          />

          <Tooltip content={<CustomTooltip />} />

          {/* Critical threshold — solid red */}
          <ReferenceLine
            y={THRESHOLDS.CRITICAL}
            stroke="#EF4444"
            strokeWidth={2}
          />
          {/* Warning threshold — dashed orange */}
          <ReferenceLine
            y={THRESHOLDS.WARNING}
            stroke="#F97316"
            strokeWidth={1.5}
            strokeDasharray="6 3"
          />

          {forecasts.map(f =>
            selectedRegions.has(f.region_id) ? (
              <Line
                key={f.region_id}
                type="monotone"
                dataKey={f.region_id}
                stroke={LINE_COLORS[f.region_id] ?? '#6B7280'}
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 5 }}
                connectNulls={false}
              />
            ) : null
          )}
        </ComposedChart>
      </ResponsiveContainer>

      <ThresholdLegend />
    </div>
  )
}
