import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import KazakhstanMap from '../KazakhstanMap'
import { STATUS_COLORS } from '../../utils/constants'

const REGION_IDS = ['north', 'south', 'east', 'west', 'central']

const mockRegions = [
  { id: 'south',   name_ru: 'Юг',     status: 'critical', D_zap: 6.0  },
  { id: 'west',    name_ru: 'Запад',  status: 'warning',  D_zap: 10.99 },
  { id: 'north',   name_ru: 'Север',  status: 'stable',   D_zap: 17.8 },
  { id: 'central', name_ru: 'Центр',  status: 'stable',   D_zap: 17.9 },
  { id: 'east',    name_ru: 'Восток', status: 'surplus',  D_zap: 35.8 },
]

describe('KazakhstanMap', () => {
  it('renders without crashing', () => {
    render(<KazakhstanMap regions={mockRegions} />)
    expect(screen.getByTestId('kazakhstan-map')).toBeInTheDocument()
  })

  it('renders the SVG element', () => {
    render(<KazakhstanMap regions={mockRegions} />)
    expect(screen.getByTestId('map-svg')).toBeInTheDocument()
  })

  it('renders exactly 5 region path elements', () => {
    render(<KazakhstanMap regions={mockRegions} />)
    REGION_IDS.forEach(id => {
      expect(screen.getByTestId(`map-region-${id}`)).toBeInTheDocument()
    })
  })

  it('applies critical fill color to south region', () => {
    render(<KazakhstanMap regions={mockRegions} />)
    const path = screen.getByTestId('map-region-south')
    expect(path.getAttribute('fill')).toBe(STATUS_COLORS.critical)
  })

  it('applies warning fill color to west region', () => {
    render(<KazakhstanMap regions={mockRegions} />)
    const path = screen.getByTestId('map-region-west')
    expect(path.getAttribute('fill')).toBe(STATUS_COLORS.warning)
  })

  it('applies surplus fill color to east region', () => {
    render(<KazakhstanMap regions={mockRegions} />)
    const path = screen.getByTestId('map-region-east')
    expect(path.getAttribute('fill')).toBe(STATUS_COLORS.surplus)
  })

  it('sets data-status attribute on each region', () => {
    render(<KazakhstanMap regions={mockRegions} />)
    expect(screen.getByTestId('map-region-south')).toHaveAttribute('data-status', 'critical')
    expect(screen.getByTestId('map-region-east')).toHaveAttribute('data-status', 'surplus')
    expect(screen.getByTestId('map-region-west')).toHaveAttribute('data-status', 'warning')
  })

  it('renders D_zap badge for each region', () => {
    render(<KazakhstanMap regions={mockRegions} />)
    REGION_IDS.forEach(id => {
      expect(screen.getByTestId(`dzap-badge-${id}`)).toBeInTheDocument()
    })
  })

  it('displays correct D_zap value in south badge', () => {
    render(<KazakhstanMap regions={mockRegions} />)
    const badge = screen.getByTestId('dzap-badge-south')
    expect(badge.textContent).toContain('6.0')
  })

  it('displays correct D_zap value in east badge', () => {
    render(<KazakhstanMap regions={mockRegions} />)
    const badge = screen.getByTestId('dzap-badge-east')
    expect(badge.textContent).toContain('35.8')
  })

  it('calls onRegionClick with region id when region is clicked', () => {
    const onClick = vi.fn()
    render(<KazakhstanMap regions={mockRegions} onRegionClick={onClick} />)
    fireEvent.click(screen.getByTestId('map-region-south'))
    expect(onClick).toHaveBeenCalledWith('south')
  })

  it('calls onRegionClick for each region', () => {
    const onClick = vi.fn()
    render(<KazakhstanMap regions={mockRegions} onRegionClick={onClick} />)
    REGION_IDS.forEach(id => {
      fireEvent.click(screen.getByTestId(`map-region-${id}`))
    })
    expect(onClick).toHaveBeenCalledTimes(REGION_IDS.length)
  })

  it('renders without regions prop (empty fallback)', () => {
    render(<KazakhstanMap />)
    REGION_IDS.forEach(id => {
      expect(screen.getByTestId(`map-region-${id}`)).toBeInTheDocument()
    })
  })

  it('shows legend with all status labels', () => {
    render(<KazakhstanMap regions={mockRegions} />)
    // Labels appear in both the region status text and the legend, so use getAllByText
    expect(screen.getAllByText('КРИТИЧНО').length).toBeGreaterThanOrEqual(1)
    expect(screen.getAllByText('УГРОЗА').length).toBeGreaterThanOrEqual(1)
    expect(screen.getAllByText('СТАБИЛЬНО').length).toBeGreaterThanOrEqual(1)
    expect(screen.getAllByText('СУРПЛЮТ').length).toBeGreaterThanOrEqual(1)
  })
})

describe('KazakhstanMap — active route arrows', () => {
  const activeRoutes = [{ from: 'east', to: 'south' }]

  it('renders route arrow when activeRoutes provided', () => {
    render(<KazakhstanMap regions={mockRegions} activeRoutes={activeRoutes} />)
    expect(screen.getByTestId('route-arrow-east-south')).toBeInTheDocument()
  })

  it('renders no arrows when activeRoutes is empty', () => {
    render(<KazakhstanMap regions={mockRegions} activeRoutes={[]} />)
    expect(screen.queryByTestId('route-arrow-east-south')).not.toBeInTheDocument()
  })

  it('renders multiple arrows', () => {
    const routes = [{ from: 'east', to: 'south' }, { from: 'north', to: 'west' }]
    render(<KazakhstanMap regions={mockRegions} activeRoutes={routes} />)
    expect(screen.getByTestId('route-arrow-east-south')).toBeInTheDocument()
    expect(screen.getByTestId('route-arrow-north-west')).toBeInTheDocument()
  })

  it('silently ignores arrows with unknown region ids', () => {
    const routes = [{ from: 'atlantis', to: 'south' }]
    render(<KazakhstanMap regions={mockRegions} activeRoutes={routes} />)
    expect(screen.queryByTestId('route-arrow-atlantis-south')).not.toBeInTheDocument()
  })
})
