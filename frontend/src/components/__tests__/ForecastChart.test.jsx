import { describe, it, expect } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import ForecastChart from '../ForecastChart'

// Build a minimal forecast dataset for 5 regions, 15 points each
function makeForecast(regionId, nameRu, d_zap0) {
  const points = Array.from({ length: 15 }, (_, t) => ({
    date: `2026-05-${String(16 + t).padStart(2, '0')}`,
    t,
    D_zap: Math.max(0, d_zap0 - t),
    V_projected: Math.max(0, d_zap0 * 1000 - t * 1000),
    V_puti_arrived: t === 0 ? 3000 : 0,
    status: d_zap0 - t < 7 ? 'critical' : d_zap0 - t < 14 ? 'warning' : 'stable',
  }))
  return { region_id: regionId, name_ru: nameRu, points }
}

const mockForecasts = [
  makeForecast('south',   'Юг',     6),
  makeForecast('west',    'Запад',  11),
  makeForecast('north',   'Север',  18),
  makeForecast('central', 'Центр',  18),
  makeForecast('east',    'Восток', 36),
]

describe('ForecastChart', () => {
  it('renders without crashing', () => {
    render(<ForecastChart forecasts={mockForecasts} />)
    expect(screen.getByTestId('forecast-chart')).toBeInTheDocument()
  })

  it('renders with empty forecasts prop', () => {
    render(<ForecastChart forecasts={[]} />)
    expect(screen.getByTestId('forecast-chart')).toBeInTheDocument()
  })

  it('renders with no props', () => {
    render(<ForecastChart />)
    expect(screen.getByTestId('forecast-chart')).toBeInTheDocument()
  })

  it('shows chart title in Russian', () => {
    render(<ForecastChart forecasts={mockForecasts} />)
    expect(screen.getByText(/Прогноз запасов/)).toBeInTheDocument()
  })
})

describe('ForecastChart — reference lines', () => {
  it('shows critical threshold indicator (y=7)', () => {
    render(<ForecastChart forecasts={mockForecasts} />)
    const el = screen.getByTestId('ref-line-critical')
    expect(el).toBeInTheDocument()
    expect(el.textContent).toContain('7')
  })

  it('shows warning threshold indicator (y=14)', () => {
    render(<ForecastChart forecasts={mockForecasts} />)
    const el = screen.getByTestId('ref-line-warning')
    expect(el).toBeInTheDocument()
    expect(el.textContent).toContain('14')
  })

  it('labels critical threshold as КРИТИЧНО', () => {
    render(<ForecastChart forecasts={mockForecasts} />)
    expect(screen.getByTestId('ref-line-critical').textContent).toContain('КРИТИЧНО')
  })

  it('labels warning threshold as УГРОЗА', () => {
    render(<ForecastChart forecasts={mockForecasts} />)
    expect(screen.getByTestId('ref-line-warning').textContent).toContain('УГРОЗА')
  })
})

describe('ForecastChart — region toggles', () => {
  it('renders a toggle button for each region', () => {
    render(<ForecastChart forecasts={mockForecasts} />)
    expect(screen.getByTestId('toggle-south')).toBeInTheDocument()
    expect(screen.getByTestId('toggle-west')).toBeInTheDocument()
    expect(screen.getByTestId('toggle-north')).toBeInTheDocument()
    expect(screen.getByTestId('toggle-central')).toBeInTheDocument()
    expect(screen.getByTestId('toggle-east')).toBeInTheDocument()
  })

  it('toggle buttons show Russian region names', () => {
    render(<ForecastChart forecasts={mockForecasts} />)
    expect(screen.getByTestId('toggle-south').textContent).toBe('Юг')
    expect(screen.getByTestId('toggle-east').textContent).toBe('Восток')
    expect(screen.getByTestId('toggle-north').textContent).toBe('Север')
  })

  it('all toggles start as pressed (aria-pressed=true)', () => {
    render(<ForecastChart forecasts={mockForecasts} />)
    mockForecasts.forEach(f => {
      expect(screen.getByTestId(`toggle-${f.region_id}`)).toHaveAttribute('aria-pressed', 'true')
    })
  })

  it('clicking a toggle deactivates it (aria-pressed becomes false)', () => {
    render(<ForecastChart forecasts={mockForecasts} />)
    const btn = screen.getByTestId('toggle-south')
    fireEvent.click(btn)
    expect(btn).toHaveAttribute('aria-pressed', 'false')
  })

  it('clicking a deactivated toggle re-activates it', () => {
    render(<ForecastChart forecasts={mockForecasts} />)
    const btn = screen.getByTestId('toggle-south')
    fireEvent.click(btn)
    expect(btn).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(btn)
    expect(btn).toHaveAttribute('aria-pressed', 'true')
  })

  it('toggling one region does not affect others', () => {
    render(<ForecastChart forecasts={mockForecasts} />)
    fireEvent.click(screen.getByTestId('toggle-south'))
    expect(screen.getByTestId('toggle-east')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByTestId('toggle-north')).toHaveAttribute('aria-pressed', 'true')
  })
})

describe('ForecastChart — custom tooltip', () => {
  it('CustomTooltip renders nothing when inactive', () => {
    // Import and test the tooltip in isolation via the rendered chart
    render(<ForecastChart forecasts={mockForecasts} />)
    // Tooltip is only shown on hover — verify it's not present by default
    expect(screen.queryByTestId('chart-tooltip')).not.toBeInTheDocument()
  })
})
