import { useState, useEffect } from 'react'
import Dashboard from './components/Dashboard'
import { fetchRegions, fetchAlerts, fetchDashboardSummary, fetchForecastAll, simulateForecastAll, suggestScenarios } from './api/client'

export default function App() {
  const [regions, setRegions] = useState([])
  const [alerts, setAlerts] = useState([])
  const [summary, setSummary] = useState(null)
  const [forecasts, setForecasts] = useState([])
  const [loading, setLoading] = useState(true)
  
  // Demo states
  const [activeRoutes, setActiveRoutes] = useState([])
  const [simulateNkz, setSimulateNkz] = useState(false)
  const [focusRegion, setFocusRegion] = useState(null)

  // Initial load
  useEffect(() => {
    async function loadData() {
      try {
        const [regionsData, alertsData, summaryData, forecastsData] = await Promise.all([
          fetchRegions(),
          fetchAlerts(),
          fetchDashboardSummary(),
          fetchForecastAll(),
        ])
        setRegions(regionsData)
        setAlerts(alertsData)
        setSummary(summaryData)
        setForecasts(forecastsData)
      } catch (err) {
        console.error('Failed to load dashboard data:', err)
      } finally {
        setLoading(false)
      }
    }
    loadData()
  }, [])

  // Whenever activeRoutes or simulateNkz changes, update forecasts via the simulate endpoint
  useEffect(() => {
    if (loading) return // Don't override initial load
    async function updateSimulation() {
      try {
        const payload = {
          fuel_type: 'ai92',
          active_routes: activeRoutes,
          simulate_nkz_shutdown: simulateNkz
        }
        const newForecasts = await simulateForecastAll(payload)
        setForecasts(newForecasts)
      } catch (err) {
        console.error('Failed to simulate forecast:', err)
      }
    }
    updateSimulation()
  }, [activeRoutes, simulateNkz, loading])

  // Handle actions from the UI
  const handleApproveRoute = async (action) => {
    if (action === 'simulate') {
      // Simulate: Do Nothing — reset all active routes, show baseline forecast
      setActiveRoutes([])
      setSimulateNkz(false)
    } else if (action === 'approve') {
      // Auto-approve top feasible scenario for the most critical alert
      const criticalAlert = alerts[0]  // sorted D_zap ASC by backend
      if (!criticalAlert) return
      try {
        const scenarios = await suggestScenarios(criticalAlert.region_id)
        const top = scenarios.find(s => s.feasible)
        if (top) {
          setActiveRoutes([{
            from: top.from_region,
            to: top.to_region,
            volume: top.volume,
            ...top.routes[0],
          }])
        }
      } catch (err) {
        console.error('Failed to auto-approve scenario:', err)
      }
    } else if (action && typeof action === 'object') {
      // Approve a specific scenario from ScenarioSimulator
      const route = {
        from: action.from_region,
        to: action.to_region,
        volume: action.volume,
        ...action.routes[0],
      }
      setActiveRoutes([route])
    }
  }

  return (
    <Dashboard
      regions={regions}
      alerts={alerts}
      summary={summary}
      forecasts={forecasts}
      loading={loading}
      activeRoutes={activeRoutes}
      simulateNkz={simulateNkz}
      focusRegion={focusRegion}
      onToggleNkz={() => setSimulateNkz(!simulateNkz)}
      onRegionClick={(regionId) => setFocusRegion(regionId)}
      onApproveRoute={handleApproveRoute}
    />
  )
}
