import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import SummaryCards from '../SummaryCards'

const mockSummary = {
  total_stock: 116000,
  total_v_puti: 19800,
  total_v_max: 320000,
  free_capacity_total: 204000,
  deficit_regions_count: 1,
  warning_regions_count: 1,
  updated_at: '2026-05-16',
}

describe('SummaryCards', () => {
  it('renders without crashing', () => {
    render(<SummaryCards summary={mockSummary} regions={[]} />)
    expect(screen.getByTestId('summary-cards')).toBeInTheDocument()
  })

  it('shows Всего Запасов card', () => {
    render(<SummaryCards summary={mockSummary} regions={[]} />)
    expect(screen.getByText('Всего Запасов')).toBeInTheDocument()
  })

  it('shows Прогноз Дефицита card', () => {
    render(<SummaryCards summary={mockSummary} regions={[]} />)
    expect(screen.getByText(/Прогноз Дефицита/)).toBeInTheDocument()
  })

  it('shows Свободные Мощности card', () => {
    render(<SummaryCards summary={mockSummary} regions={[]} />)
    expect(screen.getByText('Свободные Мощности')).toBeInTheDocument()
  })

  it('shows alert count when regions are in deficit', () => {
    render(<SummaryCards summary={mockSummary} regions={[]} />)
    expect(screen.getByText(/2 регион/)).toBeInTheDocument()
  })

  it('shows нет when no deficit', () => {
    const noDeficit = { ...mockSummary, deficit_regions_count: 0, warning_regions_count: 0 }
    render(<SummaryCards summary={noDeficit} regions={[]} />)
    expect(screen.getByText('Нет')).toBeInTheDocument()
  })

  it('renders with null summary gracefully', () => {
    render(<SummaryCards summary={null} regions={[]} />)
    expect(screen.getByTestId('summary-cards')).toBeInTheDocument()
  })
})
