// KazakhstanMap.jsx — choropleth map of Kazakhstan (5 macro-regions)
// Pure JS Mercator projection — no external map library, fully deterministic.
import { useEffect, useState } from 'react'
import { STATUS_COLORS, STATUS_LABELS } from '../utils/constants'

// ─── Viewport ────────────────────────────────────────────────────────────────
const W   = 760   // SVG width
const H   = 480   // SVG height
const PAD = 22    // padding around Kazakhstan bbox

// ─── Kazakhstan bounding box ─────────────────────────────────────────────────
const LON_MIN = 46.5
const LON_MAX = 87.4
const LAT_MIN = 40.5
const LAT_MAX = 55.5

// ─── Mercator projection ─────────────────────────────────────────────────────
// Standard Web Mercator formula: y = ln(tan(π/4 + lat/2))
function mercLat(lat) {
  return Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360))
}
const MERC_Y_MIN = mercLat(LAT_MIN)   // ≈ 0.764  (south)
const MERC_Y_MAX = mercLat(LAT_MAX)   // ≈ 1.109  (north)
const MERC_Y_RNG = MERC_Y_MAX - MERC_Y_MIN   // ≈ 0.344

/**
 * Projects geographic coordinates [lon, lat] → SVG pixel [x, y].
 * Fits Kazakhstan bbox exactly inside the padded viewport.
 */
function project(lon, lat) {
  const x = PAD + ((lon - LON_MIN) / (LON_MAX - LON_MIN)) * (W - 2 * PAD)
  const y = PAD + ((MERC_Y_MAX - mercLat(lat)) / MERC_Y_RNG) * (H - 2 * PAD)
  return [x, y]
}

// ─── GeoJSON → SVG path ──────────────────────────────────────────────────────
function coordsToPathCmd(ring) {
  return ring
    .map(([lon, lat], i) => {
      const [x, y] = project(lon, lat)
      return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`
    })
    .join('') + 'Z'
}

function featureToSvgD(feature) {
  const { type, coordinates } = feature.geometry
  if (type === 'Polygon') return coordinates.map(coordsToPathCmd).join(' ')
  if (type === 'MultiPolygon')
    return coordinates.flatMap(poly => poly.map(coordsToPathCmd)).join(' ')
  return ''
}

// ─── Domain constants ─────────────────────────────────────────────────────────
const KZ_GEOJSON_URL = '/kz-oblasts.geojson'   // served from public/ — no CDN

const OBLAST_TO_REGION = {
  'Akmola Region':           'north',
  'North Kazakhstan Region': 'north',
  'Kostanay Region':         'north',
  'Astana':                  'north',

  'Atyrau Region':           'west',
  'Mangystau Region':        'west',
  'West Kazakhstan Region':  'west',
  'Aktobe Region':           'west',

  'Karaganda Region':        'central',
  'Ulytau Region':           'central',

  'East Kazakhstan Region':  'east',
  'Pavlodar Region':         'east',
  'Abai Region':             'east',

  'South Kazakhstan Region': 'south',
  'Almaty Region':           'south',
  'Almaty':                  'south',
  'Jambyl Region':           'south',
  'Kyzylorda Region':        'south',
  'Turkestan Region':        'south',
  'Zhetysu Region':          'south',
}

// Geographic centroids [lon, lat] for region label badges
const REGION_CENTROIDS = {
  north:   [67,   52.5],
  west:    [54,   47.5],
  central: [70,   47  ],
  east:    [80,   49  ],
  south:   [68,   43.5],
}

const REGION_LABEL_RU = {
  north:   'Север',
  west:    'Запад',
  central: 'Центр',
  east:    'Восток',
  south:   'Юг',
}

const FALLBACK_COLOR = '#374151'   // dark gray for regions without data

// ─── Component ───────────────────────────────────────────────────────────────
export default function KazakhstanMap({ regions = [], activeRoutes = [], onRegionClick }) {
  const [features, setFeatures] = useState([])

  useEffect(() => {
    fetch(KZ_GEOJSON_URL)
      .then(r => {
        if (!r.ok) throw new Error(`GeoJSON ${r.status}`)
        return r.json()
      })
      .then(data => setFeatures(data.features || []))
      .catch(err => console.error('[KazakhstanMap] GeoJSON load error:', err))
  }, [])

  const regionMap = Object.fromEntries(regions.map(r => [r.id, r]))

  return (
    <div
      className="w-full overflow-hidden rounded-xl bg-gray-900 shadow-lg"
      data-testid="kazakhstan-map"
    >
      <div className="px-4 pt-3 pb-1 text-xs font-semibold uppercase tracking-wide text-gray-400">
        Карта регионов — запасы топлива
      </div>

      <svg
        data-testid="map-svg"
        viewBox={`0 0 ${W} ${H}`}
        style={{ width: '100%', height: 'auto', display: 'block' }}
      >
        {/* Ocean background */}
        <rect width={W} height={H} fill="#1e3a5f" />

        {/* Oblast polygons — colored by macro-region status */}
        {features.map((feature, i) => {
          const name     = feature.properties?.shapeName ?? ''
          const regionId = OBLAST_TO_REGION[name] ?? 'central'
          const region   = regionMap[regionId]
          const status   = region?.status
          const fill     = status ? (STATUS_COLORS[status] ?? FALLBACK_COLOR) : FALLBACK_COLOR
          const d        = featureToSvgD(feature)
          if (!d) return null
          return (
            <path
              key={i}
              data-testid={`oblast-${name}`}
              d={d}
              fill={fill}
              fillOpacity={0.82}
              stroke="#0f172a"
              strokeWidth={0.7}
              style={{ cursor: 'pointer', transition: 'fill-opacity 0.15s' }}
              onClick={() => onRegionClick?.(regionId)}
              onMouseEnter={e => (e.currentTarget.style.fillOpacity = '1')}
              onMouseLeave={e => (e.currentTarget.style.fillOpacity = '0.82')}
            />
          )
        })}

        {/* Active redistribution route arrows */}
        {activeRoutes.map((route, i) => {
          const from = REGION_CENTROIDS[route.from]
          const to   = REGION_CENTROIDS[route.to]
          if (!from || !to) return null
          const [x1, y1] = project(...from)
          const [x2, y2] = project(...to)
          const mx = (x1 + x2) / 2
          const my = Math.min(y1, y2) - 40
          return (
            <g key={i} data-testid={`route-arrow-${route.from}-${route.to}`}>
              <path
                d={`M ${x1},${y1} Q ${mx},${my} ${x2},${y2}`}
                fill="none" stroke="#FACC15" strokeWidth={3} strokeDasharray="10 5"
              >
                <animate attributeName="stroke-dashoffset"
                  from="15" to="0" dur="1s" repeatCount="indefinite" />
              </path>
              <circle cx={x2} cy={y2} r={5} fill="#FACC15" />
            </g>
          )
        })}

        {/* Region D_zap badge labels */}
        {Object.entries(REGION_CENTROIDS).map(([id, [lon, lat]]) => {
          const [bx, by] = project(lon, lat)
          const region   = regionMap[id]
          const status   = region?.status
          const color    = status ? (STATUS_COLORS[status] ?? FALLBACK_COLOR) : FALLBACK_COLOR
          const d_zap    = region?.D_zap != null ? region.D_zap.toFixed(1) : '—'
          const label    = STATUS_LABELS[status] ?? ''

          return (
            <g
              key={id}
              data-testid={`map-region-${id}`}
              data-status={status ?? 'no-data'}
              data-region-id={id}
              fill={color}
              transform={`translate(${bx.toFixed(1)}, ${by.toFixed(1)})`}
              onClick={() => onRegionClick?.(id)}
              style={{ cursor: 'pointer' }}
              role="button"
              aria-label={`${REGION_LABEL_RU[id]}: ${d_zap} сут.`}
            >
              {/* Pill badge background */}
              <rect
                x={-38} y={-30} width={76} height={58} rx={9}
                fill={color} fillOpacity={0.93}
                stroke="rgba(255,255,255,0.7)" strokeWidth={1.5}
              />
              {/* Transparent wider hit area */}
              <rect x={-44} y={-36} width={88} height={70} rx={9}
                fill="transparent" stroke="none" />

              <text textAnchor="middle" dy="-11" fill="white"
                fontSize="11" fontWeight="700"
                style={{ pointerEvents: 'none', userSelect: 'none' }}>
                {REGION_LABEL_RU[id]}
              </text>

              <text
                textAnchor="middle" dy="5" fill="white"
                fontSize="14" fontWeight="bold"
                data-testid={`dzap-badge-${id}`}
                style={{ pointerEvents: 'none', userSelect: 'none' }}
              >
                {d_zap} сут.
              </text>

              <text textAnchor="middle" dy="21" fill="white"
                fontSize="9" fillOpacity={0.85}
                style={{ pointerEvents: 'none', userSelect: 'none' }}>
                {label}
              </text>
            </g>
          )
        })}
      </svg>

      {/* Legend */}
      <div className="flex flex-wrap gap-4 px-4 py-2 text-xs text-gray-400">
        {Object.entries(STATUS_COLORS).map(([status, color]) => (
          <span key={status} className="flex items-center gap-1">
            <span className="inline-block h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: color }} />
            {STATUS_LABELS[status]}
          </span>
        ))}
      </div>
    </div>
  )
}
