import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import Dashboard from '../Dashboard'

vi.mock('../../api/client', () => ({
  fetchRegions: vi.fn().mockResolvedValue([]),
  fetchAlerts: vi.fn().mockResolvedValue([]),
  fetchDashboardSummary: vi.fn().mockResolvedValue({}),
  default: {},
}))

const mockRegions = [
  { id: 'south',   name_ru: 'Юг',    status: 'critical', D_zap: 6.0,  V_tek: 12000, V_puti: 3000,  V_max: 85000, V_def: 20000, V_svob: 73000, C_potr: 2500, percent_full: 14.1 },
  { id: 'west',    name_ru: 'Запад', status: 'warning',  D_zap: 10.99,V_tek: 16000, V_puti: 3800,  V_max: 70000, V_def: 5400,  V_svob: 54000, C_potr: 1800, percent_full: 22.9 },
  { id: 'north',   name_ru: 'Север', status: 'stable',   D_zap: 17.8, V_tek: 28000, V_puti: 4000,  V_max: 60000, V_def: 0,     V_svob: 32000, C_potr: 1800, percent_full: 46.7 },
  { id: 'central', name_ru: 'Центр', status: 'stable',   D_zap: 17.9, V_tek: 22000, V_puti: 3000,  V_max: 55000, V_def: 0,     V_svob: 33000, C_potr: 1400, percent_full: 40.0 },
  { id: 'east',    name_ru: 'Восток',status: 'surplus',  D_zap: 35.8, V_tek: 38000, V_puti: 5000,  V_max: 50000, V_def: 0,     V_svob: 12000, C_potr: 1200, percent_full: 76.0 },
]

const mockSummary = {
  total_stock: 116000,
  total_v_puti: 19800,
  total_v_max: 320000,
  free_capacity_total: 204000,
  deficit_regions_count: 1,
  warning_regions_count: 1,
  updated_at: '2026-05-16',
}

const mockAlerts = [
  { region_id: 'south', name_ru: 'Юг', status: 'critical', D_zap: 6.0, V_def: 20000, message: 'Юг: КРИТИЧНО' },
  { region_id: 'west',  name_ru: 'Запад', status: 'warning', D_zap: 10.99, V_def: 5400, message: 'Запад: УГРОЗА' },
]

describe('Dashboard', () => {
  it('renders loading state when loading=true', () => {
    render(<Dashboard regions={[]} alerts={[]} summary={null} loading={true} />)
    expect(screen.getByTestId('loading-state')).toBeInTheDocument()
  })

  it('renders dashboard when loading=false', () => {
    render(<Dashboard regions={mockRegions} alerts={mockAlerts} summary={mockSummary} loading={false} />)
    expect(screen.getByTestId('dashboard')).toBeInTheDocument()
  })

  it('renders header', () => {
    render(<Dashboard regions={mockRegions} alerts={mockAlerts} summary={mockSummary} loading={false} />)
    expect(screen.getByTestId('dashboard-header')).toBeInTheDocument()
    expect(screen.getByText(/СППР/)).toBeInTheDocument()
  })

  it('renders footer', () => {
    render(<Dashboard regions={mockRegions} alerts={mockAlerts} summary={mockSummary} loading={false} />)
    expect(screen.getByTestId('dashboard-footer')).toBeInTheDocument()
    expect(screen.getByText(/v1.1 MVP/)).toBeInTheDocument()
  })

  it('renders summary cards', () => {
    render(<Dashboard regions={mockRegions} alerts={mockAlerts} summary={mockSummary} loading={false} />)
    expect(screen.getByTestId('summary-cards')).toBeInTheDocument()
  })

  it('renders region status panel with all 5 regions', () => {
    render(<Dashboard regions={mockRegions} alerts={mockAlerts} summary={mockSummary} loading={false} />)
    expect(screen.getByTestId('region-status-panel')).toBeInTheDocument()
    expect(screen.getByTestId('region-row-south')).toBeInTheDocument()
    expect(screen.getByTestId('region-row-east')).toBeInTheDocument()
  })

  it('renders alert panel', () => {
    render(<Dashboard regions={mockRegions} alerts={mockAlerts} summary={mockSummary} loading={false} />)
    expect(screen.getByTestId('alert-panel')).toBeInTheDocument()
  })

  it('shows south alert card', () => {
    render(<Dashboard regions={mockRegions} alerts={mockAlerts} summary={mockSummary} loading={false} />)
    expect(screen.getByTestId('alert-card-south')).toBeInTheDocument()
  })

  it('shows no-alerts message when alerts empty', () => {
    render(<Dashboard regions={mockRegions} alerts={[]} summary={mockSummary} loading={false} />)
    expect(screen.getByTestId('no-alerts')).toBeInTheDocument()
  })

  it('shows user name in header', () => {
    render(<Dashboard regions={mockRegions} alerts={mockAlerts} summary={mockSummary} loading={false} />)
    expect(screen.getByText(/Иванов/)).toBeInTheDocument()
  })

  it('shows КРИТИЧНО label for critical region', () => {
    render(<Dashboard regions={mockRegions} alerts={mockAlerts} summary={mockSummary} loading={false} />)
    expect(screen.getAllByText('КРИТИЧНО').length).toBeGreaterThan(0)
  })
})
