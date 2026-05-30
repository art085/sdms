export const THRESHOLDS = {
  CRITICAL: 7,
  WARNING: 14,
  SURPLUS: 21,
}

export const STATUS_COLORS = {
  critical: '#EF4444',
  warning:  '#F97316',
  stable:   '#22C55E',
  surplus:  '#16A34A',
}

export const STATUS_LABELS = {
  critical: 'КРИТИЧНО',
  warning:  'УГРОЗА',
  stable:   'СТАБИЛЬНО',
  surplus:  'СУРПЛЮТ',
}

export const STATUS_BG_CLASSES = {
  critical: 'bg-red-500',
  warning:  'bg-orange-500',
  stable:   'bg-green-500',
  surplus:  'bg-green-700',
}

export const API_BASE = '/api/v1'
export const FORECAST_HORIZON = 14
