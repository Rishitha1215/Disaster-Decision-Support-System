import { useEffect, useState } from 'react';
import { Home, Menu } from 'lucide-react';
import { Sidebar } from './components/Sidebar';
import { AboutDssap } from './pages/AboutDssap';
import { DatasetExplorer } from './pages/DatasetExplorer';
import { DisasterIntelligence } from './pages/DisasterIntelligence';
import { EvacuationPlanning } from './pages/EvacuationPlanning';
import { LandingPage } from './pages/LandingPage';
import { MainDashboard } from './pages/MainDashboard';
import { ModelEvaluation } from './pages/ModelEvaluation';
import { QuantumOptimization } from './pages/QuantumOptimization';
import { ReliefResources } from './pages/ReliefResources';
import { ShelterManagement } from './pages/ShelterManagement';
import { aegisApi } from './services/api';
import type { NavPageId, ScenarioSummary } from './types/aegis';

const PAGE_TITLES: Record<NavPageId, string> = {
  landing: 'DSSAP Home',
  dashboard: 'Main Dashboard',
  intelligence: 'Disaster Intelligence',
  quantum: 'Quantum Optimization',
  evacuation: 'Evacuation Planning Map',
  shelters: 'Shelter Management',
  resources: 'Relief Resource Management',
  datasets: 'Dataset Explorer',
  evaluation: 'Model Evaluation',
  about: 'About DSSAP',
};

const SCENARIO_DRIVEN_PAGES = new Set<NavPageId>([
  'dashboard',
  'intelligence',
  'quantum',
  'evacuation',
  'shelters',
  'resources',
]);

export default function App() {
  const [activePage, setActivePage] = useState<NavPageId>('landing');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scenarios, setScenarios] = useState<ScenarioSummary[]>([]);
  const [selectedScenarioId, setSelectedScenarioId] = useState<string>('SCN-CYC-01');

  useEffect(() => {
    aegisApi
      .getScenarios()
      .then((res) => {
        setScenarios(res.scenarios);
        if (res.scenarios.length > 0) {
          setSelectedScenarioId((prev) =>
            res.scenarios.some((s) => s.scenario_id === prev)
              ? prev
              : res.scenarios[0].scenario_id,
          );
        }
      })
      .catch(() => {
        // Individual operational pages surface actionable API errors with retry controls
      });
  }, []);

  const handleNavigate = (page: NavPageId) => {
    setActivePage(page);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  if (activePage === 'landing') {
    return (
      <LandingPage
        onNavigate={handleNavigate}
        onSelectScenario={setSelectedScenarioId}
      />
    );
  }

  return (
    <div className="flex min-h-screen bg-[#F7F7F2] text-[#202A28]">
      <Sidebar
        activePage={activePage}
        onNavigate={handleNavigate}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Institutional DSSAP Top Header */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-[#D9DFD8] bg-white px-4 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded p-2 text-[#202A28] hover:bg-[#ECEEE9] lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <button
                type="button"
                onClick={() => handleNavigate('landing')}
                className="hidden items-center gap-1.5 text-xs font-medium text-[#64716D] hover:text-[#173D35] sm:inline-flex whitespace-nowrap"
              >
                <Home className="h-3.5 w-3.5" />
                DSSAP
              </button>
              <span className="hidden text-[#D9DFD8] sm:inline" aria-hidden="true">
                /
              </span>
              <h1 className="font-display truncate text-base font-bold text-[#202A28]">
                {PAGE_TITLES[activePage]}
              </h1>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-3">
            {SCENARIO_DRIVEN_PAGES.has(activePage) && (
              <div className="flex items-center gap-2">
                <label
                  htmlFor="global-scenario-select"
                  className="hidden text-xs font-medium text-[#64716D] md:inline whitespace-nowrap"
                >
                  Scenario:
                </label>
                <select
                  id="global-scenario-select"
                  value={selectedScenarioId}
                  onChange={(e) => setSelectedScenarioId(e.target.value)}
                  className="max-w-[235px] truncate rounded border border-[#D9DFD8] bg-[#F7F7F2] px-3 py-1.5 text-xs font-medium text-[#202A28] focus:border-[#173D35] focus:outline-none"
                >
                  {scenarios.length === 0 ? (
                    <option value="SCN-CYC-01">SCN-CYC-01 · Sim-Vayu</option>
                  ) : (
                    scenarios.map((s) => (
                      <option key={s.scenario_id} value={s.scenario_id}>
                        {s.scenario_id} · {s.scenario_name}
                      </option>
                    ))
                  )}
                </select>
              </div>
            )}
          </div>
        </header>

        {/* Main Workspace Canvas */}
        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 lg:px-8">
          {activePage === 'dashboard' && (
            <MainDashboard
              scenarioId={selectedScenarioId}
              scenarios={scenarios}
              onSelectScenario={setSelectedScenarioId}
              onNavigate={handleNavigate}
            />
          )}
          {activePage === 'intelligence' && (
            <DisasterIntelligence
              scenarioId={selectedScenarioId}
              scenarios={scenarios}
              onSelectScenario={setSelectedScenarioId}
            />
          )}
          {activePage === 'quantum' && <QuantumOptimization scenarioId={selectedScenarioId} />}
          {activePage === 'evacuation' && (
            <EvacuationPlanning
              scenarioId={selectedScenarioId}
              scenarios={scenarios}
              onSelectScenario={setSelectedScenarioId}
            />
          )}
          {activePage === 'shelters' && <ShelterManagement scenarioId={selectedScenarioId} />}
          {activePage === 'resources' && <ReliefResources scenarioId={selectedScenarioId} />}
          {activePage === 'datasets' && <DatasetExplorer />}
          {activePage === 'evaluation' && <ModelEvaluation />}
          {activePage === 'about' && <AboutDssap onNavigate={handleNavigate} />}
        </main>
      </div>
    </div>
  );
}
