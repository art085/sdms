import SummaryCards from './SummaryCards'
import RegionStatusPanel from './RegionStatusPanel'
import AlertPanel from './AlertPanel'
import KazakhstanMap from './KazakhstanMap'
import ForecastChart from './ForecastChart'
import ScenarioSimulator from './ScenarioSimulator'
import SavedRecommendations from './SavedRecommendations'
import { formatDate } from '../utils/statusHelpers'

function Header() {
  const now = new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })
  return (
    <header className="flex items-center justify-between bg-gray-900 px-6 py-4 shadow-md" data-testid="dashboard-header">
      <div className="flex items-center gap-3">
        <span className="text-2xl">⛽</span>
        <div>
          <h1 className="text-lg font-bold text-white">СППР — Дефицит Топлива</h1>
          <p className="text-xs text-gray-400">Министерство энергетики РК</p>
        </div>
      </div>
      <div className="flex items-center gap-6">
        <span className="text-sm text-gray-300">👤 Диспетчер А. Иванов</span>
        <span className="text-sm text-gray-400">{now}</span>
      </div>
    </header>
  )
}

function Footer({ updatedAt, simulateNkz, onToggleNkz }) {
  return (
    <footer className="flex items-center justify-between bg-gray-900 px-6 py-3 text-xs text-gray-500" data-testid="dashboard-footer">
      <span>
        Данные обновлены: {updatedAt ? formatDate(updatedAt) : '—'}
      </span>
      <div className="flex items-center gap-4">
        <label className="flex items-center gap-2 cursor-pointer text-orange-400">
          <input
            type="checkbox"
            checked={simulateNkz}
            onChange={onToggleNkz}
            className="accent-orange-500"
            data-testid="toggle-nkz"
          />
          [Demo] Остановка ПНХЗ (Север)
        </label>
        <span>v1.1 MVP • Только синтетические данные</span>
      </div>
    </footer>
  )
}

export default function Dashboard({
  regions,
  summary,
  alerts,
  forecasts,
  loading,
  activeRoutes,
  simulateNkz,
  focusRegion,
  onToggleNkz,
  onRegionClick,
  onApproveRoute
}) {
  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-gray-950 text-white" data-testid="loading-state">
        <div className="text-center">
          <div className="mb-4 text-4xl">⛽</div>
          <p className="text-gray-400">Загрузка данных...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="flex min-h-screen flex-col bg-gray-950" data-testid="dashboard">
      <Header />

      <main className="flex flex-1 flex-col gap-4 p-4">
        {/* Summary cards row */}
        <SummaryCards summary={summary} />

        {/* Map + Alert split */}
        <div className="flex flex-1 gap-4">
          {/* Left: map + region list */}
          <div className="flex flex-1 flex-col gap-4">
            <KazakhstanMap regions={regions} activeRoutes={activeRoutes ?? []} onRegionClick={onRegionClick} />
            <RegionStatusPanel regions={regions} onRegionClick={onRegionClick} />
          </div>

          {/* Right: alerts */}
          <div className="w-80 shrink-0">
            <AlertPanel alerts={alerts} onApproveRoute={onApproveRoute} onRegionClick={onRegionClick} />
          </div>
        </div>

        {/* Burn-rate forecast chart — full width */}
        <ForecastChart forecasts={forecasts ?? []} focusRegion={focusRegion} />

        {/* Scenario simulator — what-if panel */}
        <ScenarioSimulator
          defaultRecipient={regions.find(r => r.status === 'critical')?.id ?? 'south'}
          onApprove={onApproveRoute}
        />

        {/* Saved AI recommendations — appears once at least one rec is saved */}
        <SavedRecommendations onApprove={onApproveRoute} />
      </main>

      <Footer updatedAt={summary?.updated_at} simulateNkz={simulateNkz} onToggleNkz={onToggleNkz} />
    </div>
  )
}
