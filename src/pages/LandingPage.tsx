import { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { DssapLogo } from '../components/dssap/DssapLogo';
import { aegisApi } from '../services/api';
import type { NavPageId, ScenarioSummary } from '../types/aegis';

interface LandingPageProps {
  onNavigate: (page: NavPageId) => void;
  onSelectScenario: (scenarioId: string) => void;
}

const CAPABILITIES: {
  index: string;
  title: string;
  target: NavPageId;
  summary: string;
  outcome: string;
  span?: 'wide' | 'normal';
}[] = [
  {
    index: '01',
    title: 'Disaster Risk Intelligence',
    target: 'intelligence',
    summary:
      'District and coastal mandal-level assessment tracking rainfall (mm), sustained wind speed (km/h), flood inundation depth, storm surge, and road infrastructure vulnerability across Andhra Pradesh.',
    outcome: 'Granular exposure rankings across 8 coastal districts',
    span: 'wide',
  },
  {
    index: '02',
    title: 'Machine Learning Predictions',
    target: 'evaluation',
    summary:
      'Cross-validated Scikit-learn Random Forest and Gradient Boosting pipelines predicting severity classifications, shelter demand, and emergency response times with transparent validation metrics.',
    outcome: 'Out-of-fold Accuracy, F1-score, MAE, RMSE, and R² tracking',
    span: 'normal',
  },
  {
    index: '03',
    title: 'Quantum Resource Optimization',
    target: 'quantum',
    summary:
      'Mathematical QUBO formulations solved via Qiskit QAOA circuits on a local quantum statevector simulator, balancing depot capacities, transport distances, and priority demand against classical baselines.',
    outcome: 'QUBO-to-Ising Hamiltonian execution with classical comparison',
    span: 'normal',
  },
  {
    index: '04',
    title: 'Smart Evacuation Planning',
    target: 'evacuation',
    summary:
      'NetworkX road-network modelling paired with OpenStreetMap geospatial layers to identify blocked highways, flooded bridges, and de-conflicted QAOA safe evacuation corridors to inland hubs.',
    outcome: 'Interactive corridor mapping and route risk scoring',
    span: 'wide',
  },
  {
    index: '05',
    title: 'Emergency Shelter Management',
    target: 'shelters',
    summary:
      'Real-time monitoring of 24 cyclone shelters and relief centres with capacity headroom, structural safety ratings, power backup, medical readiness, and overcrowding prevention.',
    outcome: 'Capacity-constrained zone-to-shelter assignment',
    span: 'normal',
  },
  {
    index: '06',
    title: 'Relief Resource Allocation',
    target: 'resources',
    summary:
      'Coordinated distribution of food packets, drinking water, medical kits, rescue teams, ambulances, and dewatering pumps from 6 regional staging warehouses.',
    outcome: 'Shortage visibility and multi-depot dispatch plans',
    span: 'wide',
  },
];

const WORKFLOW_STEPS: { step: string; title: string; detail: string; target: NavPageId }[] = [
  {
    step: '01',
    title: 'Data Collection',
    detail: 'Structured synthetic datasets covering weather, population, depots, shelters, and highways.',
    target: 'datasets',
  },
  {
    step: '02',
    title: 'Risk Prediction',
    detail: 'Scikit-learn classification and regression models estimate district risk and shelter demand.',
    target: 'intelligence',
  },
  {
    step: '03',
    title: 'Quantum Optimization',
    detail: 'QUBO cost functions with penalty constraints solved via Qiskit QAOA circuits.',
    target: 'quantum',
  },
  {
    step: '04',
    title: 'Resource Allocation',
    detail: 'Multi-depot relief supplies and emergency fleets dispatched to minimise shortages.',
    target: 'resources',
  },
  {
    step: '05',
    title: 'Evacuation Planning',
    detail: 'Flood-aware OpenStreetMap corridors guide evacuees safely toward inland hubs.',
    target: 'evacuation',
  },
];

const TECH_STACK = [
  {
    name: 'Python & FastAPI',
    role: 'Analytical & REST Backend',
    detail:
      'High-performance typed API layer orchestrating data validation, missing-value imputation, ML inference, and quantum optimisation runs.',
  },
  {
    name: 'Machine Learning',
    role: 'Scikit-learn Pipelines',
    detail:
      'Random Forest and Gradient Boosting models evaluated via K-Fold cross-validation for severity classification, shelter demand, and response timing.',
  },
  {
    name: 'Qiskit & QAOA',
    role: 'Quantum Circuit Simulation',
    detail:
      'Constructs parameterized RZ, RZZ, and RX QAOA circuits executed locally on classical hardware via Qiskit Statevector simulation with COBYLA tuning.',
  },
  {
    name: 'QUBO Optimization',
    role: 'Mathematical Formulation',
    detail:
      'Encodes multi-objective logistics, capacity limits, overcrowding penalties, and corridor congestion into exact Ising Hamiltonians.',
  },
  {
    name: 'NetworkX',
    role: 'Road Graph Modelling',
    detail:
      'Models Coastal Andhra Pradesh highway connectivity, flood inundation weights, bridge damage, and candidate multi-hop evacuation paths.',
  },
  {
    name: 'Geospatial Visualization',
    role: 'Leaflet & OpenStreetMap',
    detail:
      'Interactive multi-layer cartography displaying coastal districts, relief warehouses, emergency shelters, flooded roads, and safe corridors.',
  },
];

const HERO_MAP_NODES: { name: string; x: number; y: number; kind: 'coastal' | 'inland' }[] = [
  { name: 'Srikakulam', x: 356, y: 58, kind: 'coastal' },
  { name: 'Visakhapatnam', x: 318, y: 108, kind: 'coastal' },
  { name: 'Kakinada', x: 266, y: 162, kind: 'coastal' },
  { name: 'Rajahmundry', x: 236, y: 152, kind: 'inland' },
  { name: 'Amalapuram', x: 248, y: 196, kind: 'coastal' },
  { name: 'Eluru', x: 196, y: 184, kind: 'inland' },
  { name: 'Vijayawada', x: 164, y: 204, kind: 'inland' },
  { name: 'Machilipatnam', x: 198, y: 232, kind: 'coastal' },
  { name: 'Guntur', x: 150, y: 224, kind: 'inland' },
  { name: 'Bapatla', x: 156, y: 258, kind: 'coastal' },
  { name: 'Ongole', x: 132, y: 294, kind: 'coastal' },
  { name: 'Nellore', x: 126, y: 368, kind: 'coastal' },
];

export function LandingPage({ onNavigate, onSelectScenario }: LandingPageProps) {
  const [scenarios, setScenarios] = useState<ScenarioSummary[]>([]);

  useEffect(() => {
    aegisApi
      .getScenarios()
      .then((res) => setScenarios(res.scenarios))
      .catch(() => {
        // Non-blocking on landing page
      });
  }, []);

  const primaryScenario = scenarios[0];

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="min-h-screen bg-[#F7F7F2] text-[#202A28]">
      {/* Strict 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-40 border-b border-[#D9DFD8] bg-[#F7F7F2]/95 backdrop-blur-xs">
        <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-8 px-6">
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="whitespace-nowrap shrink-0 focus:outline-none"
          >
            <DssapLogo variant="dark" compact />
          </button>

          <nav
            className="hidden items-center gap-7 text-sm font-medium text-[#465450] md:flex"
            aria-label="Primary Website Navigation"
          >
            <button
              type="button"
              onClick={() => scrollToSection('capabilities')}
              className="hover:text-[#173D35] transition-colors whitespace-nowrap shrink-0"
            >
              Capabilities
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('workflow')}
              className="hover:text-[#173D35] transition-colors whitespace-nowrap shrink-0"
            >
              How It Works
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('technology')}
              className="hover:text-[#173D35] transition-colors whitespace-nowrap shrink-0"
            >
              Technology
            </button>
            <button
              type="button"
              onClick={() => onNavigate('about')}
              className="hover:text-[#173D35] transition-colors whitespace-nowrap shrink-0"
            >
              About DSSAP
            </button>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="rounded-md bg-[#173D35] px-4 py-2 text-xs font-semibold text-[#F7F7F2] hover:bg-[#112F29] transition-colors whitespace-nowrap shrink-0"
            >
              Explore Dashboard
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="border-b border-[#D9DFD8]">
        <div className="mx-auto grid max-w-[1280px] grid-cols-1 items-stretch gap-10 px-6 py-14 lg:grid-cols-12 lg:py-20">
          {/* Editorial Value Proposition */}
          <div className="flex flex-col justify-center lg:col-span-7">
            <p className="text-xs font-semibold tracking-wide text-[#31877D]">
              DSSAP · Andhra Pradesh Disaster Decision Support Platform
            </p>
            <h1 className="font-display mt-4 max-w-2xl text-4xl font-bold leading-[1.12] tracking-tight text-[#202A28] sm:text-5xl">
              Intelligent Disaster Preparedness. Smarter Emergency Response.
            </h1>
            <p className="mt-5 max-w-2xl text-base leading-relaxed text-[#4E5C58]">
              An integrated decision-support platform combining Machine Learning, Quantum
              Optimization and Geospatial Intelligence to strengthen disaster preparedness and
              emergency response across Andhra Pradesh.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <button
                type="button"
                onClick={() => onNavigate('dashboard')}
                className="inline-flex items-center gap-2 rounded-md bg-[#173D35] px-5 py-3 text-sm font-semibold text-[#F7F7F2] hover:bg-[#112F29] transition-colors whitespace-nowrap"
              >
                Explore Dashboard
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('capabilities')}
                className="inline-flex items-center gap-2 rounded-md border border-[#173D35]/30 bg-white px-5 py-3 text-sm font-semibold text-[#173D35] hover:bg-[#ECEEE9] transition-colors whitespace-nowrap"
              >
                Explore Capabilities
              </button>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-[#D9DFD8] pt-5 text-xs text-[#64716D]">
              <span>8 Coastal Districts Modelled</span>
              <span aria-hidden="true">·</span>
              <span>24 Emergency Shelters</span>
              <span aria-hidden="true">·</span>
              <span>6 Regional Supply Depots</span>
              <span aria-hidden="true">·</span>
              <span>Synthetic Demonstration Scenarios</span>
            </div>
          </div>

          {/* Andhra Pradesh Geographical & Corridor Visual Composition */}
          <div className="flex flex-col justify-between rounded-md border border-[#D9DFD8] bg-[#173D35] p-6 text-[#F7F7F2] lg:col-span-5">
            <div className="flex items-center justify-between border-b border-[#255449] pb-3 text-xs">
              <span className="font-medium text-[#ECEEE9]">
                Andhra Pradesh Coastal Corridor Topology
              </span>
              <span className="font-mono-tabular text-[#8BC9C0]">14.1°N – 18.6°N</span>
            </div>

            <div className="my-3 flex items-center justify-center">
              <svg
                viewBox="0 0 420 410"
                className="h-[310px] w-full"
                role="img"
                aria-label="Schematic coastal corridor visualization of Andhra Pradesh districts and inland evacuation hubs"
              >
                {/* Subtle graticule grid */}
                <g stroke="#255449" strokeWidth="1" strokeDasharray="3 4">
                  <line x1="40" y1="70" x2="390" y2="70" />
                  <line x1="40" y1="150" x2="390" y2="150" />
                  <line x1="40" y1="230" x2="390" y2="230" />
                  <line x1="40" y1="310" x2="390" y2="310" />
                  <line x1="120" y1="25" x2="120" y2="390" />
                  <line x1="220" y1="25" x2="220" y2="390" />
                  <line x1="320" y1="25" x2="320" y2="390" />
                </g>

                {/* Stylized Andhra Pradesh landmass silhouette */}
                <path
                  d="M 65 290 L 92 215 L 142 162 L 210 120 L 292 72 L 368 42 L 376 64 L 336 116 L 282 172 L 260 206 L 212 240 L 166 268 L 146 312 L 138 386 L 84 378 Z"
                  fill="#1F4D43"
                  stroke="#31877D"
                  strokeWidth="1.5"
                />

                {/* Evacuation corridor vectors */}
                <g stroke="#31877D" strokeWidth="2.2" fill="none" strokeLinecap="round">
                  <path d="M 356 58 L 318 108" />
                  <path d="M 318 108 L 266 162 L 236 152" />
                  <path d="M 248 196 L 236 152 L 196 184 L 164 204" />
                  <path d="M 198 232 L 164 204 L 150 224" />
                  <path d="M 156 258 L 150 224" />
                  <path d="M 126 368 L 132 294 L 150 224" />
                </g>

                {/* Simulated coastal hazard segments */}
                <g stroke="#C58A37" strokeWidth="1.8" strokeDasharray="5 4" fill="none">
                  <path d="M 266 162 L 248 196 L 198 232" />
                  <path d="M 198 232 L 156 258" />
                </g>

                {/* Bay of Bengal label */}
                <text
                  x="275"
                  y="300"
                  fill="#6E9990"
                  fontSize="11"
                  fontFamily="IBM Plex Mono, monospace"
                >
                  BAY OF BENGAL
                </text>

                {/* District & Hub Nodes */}
                {HERO_MAP_NODES.map((node) => (
                  <g key={node.name}>
                    <circle
                      cx={node.x}
                      cy={node.y}
                      r={node.kind === 'coastal' ? 5.2 : 4.2}
                      fill={node.kind === 'coastal' ? '#C58A37' : '#F7F7F2'}
                      stroke="#173D35"
                      strokeWidth="1.5"
                    />
                    <text
                      x={node.kind === 'coastal' ? node.x + 8 : node.x - 8}
                      y={node.y + 3}
                      textAnchor={node.kind === 'coastal' ? 'start' : 'end'}
                      fill="#ECEEE9"
                      fontSize="10"
                      fontFamily="Public Sans, sans-serif"
                    >
                      {node.name}
                    </text>
                  </g>
                ))}
              </svg>
            </div>

            {/* Live Scenario Readout Strip */}
            <div className="grid grid-cols-3 gap-3 border-t border-[#255449] pt-3.5 text-xs">
              <div>
                <p className="text-[#95B2A9]">Scenarios</p>
                <p className="font-mono-tabular mt-0.5 text-sm font-semibold text-white">
                  {scenarios.length || 4} Active Models
                </p>
              </div>
              <div>
                <p className="text-[#95B2A9]">Simulated Exposure</p>
                <p className="font-mono-tabular mt-0.5 text-sm font-semibold text-white">
                  {primaryScenario
                    ? primaryScenario.total_affected_population.toLocaleString()
                    : '179,460'}
                </p>
              </div>
              <div className="flex items-end justify-end">
                <button
                  type="button"
                  onClick={() => {
                    if (primaryScenario) onSelectScenario(primaryScenario.scenario_id);
                    onNavigate('evacuation');
                  }}
                  className="text-xs font-medium text-[#8BC9C0] hover:text-white hover:underline whitespace-nowrap"
                >
                  Open Live Map &rarr;
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Capabilities Section (6 Visually Distinct Modules in Asymmetric Grid) */}
      <section id="capabilities" className="border-b border-[#D9DFD8] py-16">
        <div className="mx-auto max-w-[1280px] px-6">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold text-[#31877D]">Core Platform Capabilities</p>
            <h2 className="font-display mt-2 text-3xl font-bold tracking-tight text-[#202A28]">
              Six Integrated Modules for End-to-End Disaster Response
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#64716D]">
              Every module operates directly against the Python FastAPI backend, Scikit-learn
              prediction models, NetworkX road graphs, and Qiskit QAOA optimisation engine.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-6">
            {CAPABILITIES.map((cap) => (
              <div
                key={cap.index}
                className={`flex flex-col justify-between rounded-md border border-[#D9DFD8] bg-white p-6 transition-colors hover:border-[#31877D] ${
                  cap.span === 'wide' ? 'md:col-span-4' : 'md:col-span-2'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono-tabular font-semibold text-[#31877D]">
                      {cap.index}
                    </span>
                    <span className="text-[#64716D]">{cap.outcome}</span>
                  </div>
                  <h3 className="font-display mt-3 text-xl font-bold text-[#202A28]">
                    {cap.title}
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-[#4E5C58]">{cap.summary}</p>
                </div>

                <div className="mt-6 border-t border-[#ECEEE9] pt-4">
                  <button
                    type="button"
                    onClick={() => onNavigate(cap.target)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#173D35] hover:text-[#31877D] transition-colors whitespace-nowrap"
                  >
                    Open {cap.title}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How It Works Workflow Section */}
      <section id="workflow" className="border-b border-[#D9DFD8] bg-[#ECEEE9]/55 py-16">
        <div className="mx-auto max-w-[1280px] px-6">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold text-[#31877D]">Operational Workflow</p>
            <h2 className="font-display mt-2 text-3xl font-bold tracking-tight text-[#202A28]">
              From Hazard Telemetry to Safe Evacuation Corridors
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-5">
            {WORKFLOW_STEPS.map((step, idx) => (
              <button
                key={step.step}
                type="button"
                onClick={() => onNavigate(step.target)}
                className="flex flex-col justify-between rounded-md border border-[#D9DFD8] bg-white p-5 text-left transition-colors hover:border-[#173D35]"
              >
                <div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono-tabular font-semibold text-[#173D35]">
                      Step {step.step}
                    </span>
                    {idx < WORKFLOW_STEPS.length - 1 && (
                      <span className="hidden text-[#64716D] md:inline" aria-hidden="true">
                        &rarr;
                      </span>
                    )}
                  </div>
                  <h3 className="font-display mt-3 text-base font-bold text-[#202A28]">
                    {step.title}
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-[#64716D]">{step.detail}</p>
                </div>
                <span className="mt-4 text-xs font-medium text-[#31877D]">Inspect Stage &rarr;</span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Technology Stack Section */}
      <section id="technology" className="border-b border-[#D9DFD8] py-16">
        <div className="mx-auto max-w-[1280px] px-6">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold text-[#31877D]">Computational Architecture</p>
              <h2 className="font-display mt-2 text-3xl font-bold tracking-tight text-[#202A28]">
                Engineered for Transparent Analytical &amp; Quantum Simulation
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('about')}
              className="text-sm font-semibold text-[#173D35] hover:text-[#31877D] whitespace-nowrap"
            >
              Read Full System Architecture &rarr;
            </button>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {TECH_STACK.map((tech) => (
              <div
                key={tech.name}
                className="rounded-md border border-[#D9DFD8] bg-white p-6"
              >
                <p className="text-xs font-medium text-[#31877D]">{tech.role}</p>
                <h3 className="font-display mt-1.5 text-lg font-bold text-[#202A28]">
                  {tech.name}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#4E5C58]">{tech.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Quiet Institutional Footer */}
      <footer className="bg-[#173D35] text-[#D7E2DE]">
        <div className="mx-auto grid max-w-[1280px] grid-cols-1 gap-8 px-6 py-12 md:grid-cols-12">
          <div className="md:col-span-5">
            <DssapLogo variant="light" showSubtitle />
            <p className="mt-4 max-w-md text-xs leading-relaxed text-[#A8C1B9]">
              DSSAP (Disaster Decision Support System) is a research and engineering platform
              demonstrating Machine Learning risk assessment, QUBO/QAOA quantum circuit simulation
              on classical hardware, and OpenStreetMap geospatial routing for Andhra Pradesh. All
              scenario records are synthetic demonstration datasets and do not represent official
              government endorsements or live agency advisories.
            </p>
          </div>

          <div className="md:col-span-3">
            <h4 className="text-xs font-semibold text-white">Operations Modules</h4>
            <ul className="mt-3 space-y-2 text-xs">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('dashboard')}
                  className="hover:text-white"
                >
                  Main Dashboard
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('intelligence')}
                  className="hover:text-white"
                >
                  Disaster Intelligence
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('quantum')}
                  className="hover:text-white"
                >
                  Quantum Optimization
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('evacuation')}
                  className="hover:text-white"
                >
                  Evacuation Planning Map
                </button>
              </li>
            </ul>
          </div>

          <div className="md:col-span-4">
            <h4 className="text-xs font-semibold text-white">Preparedness, Data &amp; Research</h4>
            <ul className="mt-3 space-y-2 text-xs">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('shelters')}
                  className="hover:text-white"
                >
                  Shelter Management
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('resources')}
                  className="hover:text-white"
                >
                  Relief Resource Management
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('datasets')}
                  className="hover:text-white"
                >
                  Dataset Explorer (CSV)
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('evaluation')}
                  className="hover:text-white"
                >
                  ML Model Evaluation
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('about')}
                  className="hover:text-white"
                >
                  About DSSAP Architecture
                </button>
              </li>
            </ul>
          </div>
        </div>
        <div className="border-t border-[#255449]">
          <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-4 px-6 py-4 text-xs text-[#95B2A9]">
            <span>DSSAP — Disaster Decision Support System · Andhra Pradesh Simulation</span>
            <span>Synthetic Demonstration Data · OpenStreetMap Basemap</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
