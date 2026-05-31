import { describe, it, expect } from 'vitest'
import {
  getStatus,
  getStatusColor,
  getStatusLabel,
  getStatusBgClass,
  formatDate,
  formatTonnes,
  formatCost,
} from '../statusHelpers'

describe('getStatus', () => {
  it('returns critical below 7', () => {
    expect(getStatus(0)).toBe('critical')
    expect(getStatus(6)).toBe('critical')
    expect(getStatus(6.99)).toBe('critical')
  })

  it('returns warning between 7 and 14', () => {
    expect(getStatus(7)).toBe('warning')
    expect(getStatus(11)).toBe('warning')
    expect(getStatus(13.99)).toBe('warning')
  })

  it('returns stable between 14 and 21', () => {
    expect(getStatus(14)).toBe('stable')
    expect(getStatus(18)).toBe('stable')
    expect(getStatus(20.99)).toBe('stable')
  })

  it('returns surplus at 21 and above', () => {
    expect(getStatus(21)).toBe('surplus')
    expect(getStatus(35)).toBe('surplus')
  })

  it('matches UAT scenario values', () => {
    expect(getStatus(6.0)).toBe('critical')   // South
    expect(getStatus(10.99)).toBe('warning')  // West
    expect(getStatus(35.83)).toBe('surplus')  // East
    expect(getStatus(17.8)).toBe('stable')    // North
  })
})

describe('getStatusColor', () => {
  it('returns hex colors for known statuses', () => {
    expect(getStatusColor('critical')).toBe('#EF4444')
    expect(getStatusColor('warning')).toBe('#F97316')
    expect(getStatusColor('stable')).toBe('#22C55E')
    expect(getStatusColor('surplus')).toBe('#16A34A')
  })

  it('falls back to stable color for unknown status', () => {
    expect(getStatusColor('unknown')).toBe('#22C55E')
  })
})

describe('getStatusLabel', () => {
  it('returns Russian labels', () => {
    expect(getStatusLabel('critical')).toBe('КРИТИЧНО')
    expect(getStatusLabel('warning')).toBe('УГРОЗА')
    expect(getStatusLabel('stable')).toBe('СТАБИЛЬНО')
    expect(getStatusLabel('surplus')).toBe('ИЗЛИШЕК')
  })
})

describe('getStatusBgClass', () => {
  it('returns tailwind bg classes', () => {
    expect(getStatusBgClass('critical')).toBe('bg-red-500')
    expect(getStatusBgClass('warning')).toBe('bg-orange-500')
    expect(getStatusBgClass('stable')).toBe('bg-green-500')
    expect(getStatusBgClass('surplus')).toBe('bg-green-700')
  })
})

describe('formatDate', () => {
  it('converts ISO to DD.MM.YYYY', () => {
    expect(formatDate('2026-05-16')).toBe('16.05.2026')
    expect(formatDate('2024-01-09')).toBe('09.01.2024')
  })

  it('returns empty string for falsy input', () => {
    expect(formatDate('')).toBe('')
    expect(formatDate(null)).toBe('')
    expect(formatDate(undefined)).toBe('')
  })
})

describe('formatTonnes', () => {
  it('formats numbers with Russian locale and т suffix', () => {
    const result = formatTonnes(12000)
    expect(result).toContain('т')
    expect(result).toContain('12')
  })

  it('returns — for null/undefined', () => {
    expect(formatTonnes(null)).toBe('—')
    expect(formatTonnes(undefined)).toBe('—')
  })
})

describe('formatCost', () => {
  it('formats numbers with ₸ suffix', () => {
    const result = formatCost(6000000)
    expect(result).toContain('₸')
    expect(result).toContain('6')
  })

  it('returns — for null/undefined', () => {
    expect(formatCost(null)).toBe('—')
    expect(formatCost(undefined)).toBe('—')
  })
})
