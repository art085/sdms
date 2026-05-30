import { THRESHOLDS, STATUS_COLORS, STATUS_LABELS, STATUS_BG_CLASSES } from './constants'

export function getStatus(d_zap) {
  if (d_zap < THRESHOLDS.CRITICAL) return 'critical'
  if (d_zap < THRESHOLDS.WARNING)  return 'warning'
  if (d_zap < THRESHOLDS.SURPLUS)  return 'stable'
  return 'surplus'
}

export function getStatusColor(status) {
  return STATUS_COLORS[status] ?? STATUS_COLORS.stable
}

export function getStatusLabel(status) {
  return STATUS_LABELS[status] ?? status
}

export function getStatusBgClass(status) {
  return STATUS_BG_CLASSES[status] ?? 'bg-green-500'
}

export function formatDate(isoStr) {
  if (!isoStr) return ''
  const [year, month, day] = isoStr.split('-')
  return `${day}.${month}.${year}`
}

export function formatTonnes(value) {
  if (value == null) return '—'
  return `${Math.round(value).toLocaleString('ru-RU')} т`
}

export function formatCost(value) {
  if (value == null) return '—'
  return `${Math.round(value).toLocaleString('ru-RU')} ₸`
}
