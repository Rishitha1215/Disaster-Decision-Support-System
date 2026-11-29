import { ArrowRight } from 'lucide-react';
import { DssapLogo } from '../components/dssap/DssapLogo';
import { SectionCard } from '../components/dssap/DesignSystem';
import type { NavPageId } from '../types/aegis';

interface AboutDssapProps {
  onNavigate: (page: NavPageId) => void;
}

const ARCHITECTURE_LAYERS = [
  {
    step: '01',
    title: 'Data Pipeline & Synthetic Regional Modelling',
    detail:
      'Seven structured CSV datasets model Coastal Andhra Pradesh disaster scenarios (cyclones, riverine floods, depressions), 8 coastal districts, emergency shelters, 6 regional relief warehouses, meteorological observations, and an interconnected road network graph with deterministic missing-value imputation.',
  },
  {
    step: '02',
    title: 'Machine Learning Intelligence Layer (Scikit-learn)',
    detail:
      'A cross-validated RandomForestClassifier predicts district severity tiers (Low, Moderate, High, Critical) while RandomForestRegressor and GradientBoostingRegressor estimate evacuee shelter demand and emergency response times from rainfall, sustained wind speed, flood depth, storm surge, and population exposure.',
  },
  {
    step: '03',
    title: 'QUBO Formulation & Quantum Optimization (Qiskit QAOA)',
    detail:
      'Resource dispatch, shelter assignment, and evacuation corridor selection are formulated as Quadratic Unconstrained Binary Optimization (QUBO) problems with explicit penalty terms for capacity violations, resource shortages, and blocked road exposure. QUBO matrices map to Ising Hamiltonians solved via parameterized Qiskit QAOA circuits with COBYLA optimization.',
  },
  {
    step: '04',
    title: 'Geospatial Decision Visualization (Leaflet + OpenStreetMap)',
    detail:
      'Interactive Andhra Pradesh cartography built on Leaflet and standard OpenStreetMap tiles renders affected districts, shelters, road network segments (Operational, Waterlogged, Damaged, Blocked), and QAOA-recommended safe evacuation corridors computed over a NetworkX road graph.',
  },
];

const TECH_STACK = [
  {
    layer: 'Backend & API',
    tools: 'Python 3.11, FastAPI, Uvicorn, Pydantic, Pandas, NumPy, SciPy',
    role: 'REST endpoints, deterministic data cleaning, scenario orchestration, CSV streaming',
  },
  {
    layer: 'Machine Learning',
    tools: 'Scikit-learn (RandomForestClassifier, RandomForestRegressor, GradientBoostingRegressor)',
    role: 'Out-of-fold risk prediction, shelter demand forecasting, live evaluation metrics',
  },
  {
    layer: 'Quantum Optimization',
    tools: 'Qiskit (QuantumCircuit, Statevector), SciPy COBYLA, QUBO-to-Ising Mapper',
    role: 'Parameterized QAOA circuit construction, local statevector simulation, classical comparison',
  },
  {
    layer: 'Graph & Geospatial',
    tools: 'NetworkX, Leaflet, OpenStreetMap Raster Tiles',
    role: 'Shortest/safest evacuation corridor analysis, interactive multi-layer Andhra Pradesh mapping',
  },
  {
    layer: 'Frontend Application',
    tools: 'React 19, TypeScript, Tailwind CSS, Recharts, Vite',
    role: 'Modular institutional command interface, interactive charts, responsive layout',
  },
];

export function AboutDssap({ onNavigate }: AboutDssapProps) {
  return (
    <div className="space-y-6">
      {/* Institutional Header */}
      <div className="rounded-md border border-[#D9DFD8] bg-[#173D35] p-6 text-white lg:p-8">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div className="max-w-3xl">
            <DssapLogo variant="light" />
            <h2 className="font-display mt-5 text-2xl font-bold tracking-tight text-white">
              About DSSAP — Disaster Decision Support System
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#D7E3DF]">
              An integrated decision-support architecture uniting Machine Learning risk intelligence, QUBO/QAOA quantum optimization simulation, and geospatial evacuation planning for cyclone and flood preparedness across Coastal Andhra Pradesh.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="inline-flex items-center gap-2 rounded bg-white px-4 py-2 text-xs font-semibold text-[#173D35] hover:bg-[#ECEEE9]"
            >
              Open Dashboard
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('quantum')}
              className="inline-flex items-center gap-2 rounded border border-white/30 bg-white/10 px-4 py-2 text-xs font-semibold text-white hover:bg-white/20"
            >
              Inspect Quantum Engine
            </button>
          </div>
        </div>
      </div>

      {/* Objective & Problem Statement */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <SectionCard
          title="Project Objective"
          subtitle="Unified preparedness and emergency resource coordination"
        >
          <p className="text-sm leading-relaxed text-[#202A28]">
            DSSAP is designed to assist emergency planners, disaster response coordinators, and technical analysts in translating meteorological hazards into actionable logistics plans. Rather than treating risk forecasting, shelter capacity tracking, relief stock dispatch, and road routing as isolated spreadsheets, DSSAP couples predictive modeling with combinatorial optimization and cartographic visualization inside one cohesive platform.
          </p>
          <ul className="mt-4 space-y-2 border-t border-[#ECEEE9] pt-4 text-xs text-[#64716D]">
            <li>• Minimize emergency response delivery times and transport bottlenecks.</li>
            <li>• Prevent shelter overcrowding while prioritizing high-safety-rating facilities.</li>
            <li>• Route evacuees away from flooded, damaged, and blocked road corridors.</li>
            <li>• Benchmark quantum-inspired QAOA optimization transparently against classical heuristics.</li>
          </ul>
        </SectionCard>

        <SectionCard
          title="Regional Problem Statement"
          subtitle="Coastal Andhra Pradesh cyclone and flood corridor dynamics"
        >
          <p className="text-sm leading-relaxed text-[#202A28]">
            Coastal Andhra Pradesh faces recurrent Bay of Bengal cyclonic storms, storm-surge inundation, and Godavari–Krishna delta riverine flooding across Srikakulam, Vizianagaram, Visakhapatnam, East Godavari, West Godavari, Krishna, Guntur, Prakasam, and Nellore. Rapid onset events simultaneously degrade highway connectivity, spike shelter occupancy, and strain pre-positioned warehouse stocks of food, potable water, medical kits, ambulances, rescue teams, and dewatering pumps.
          </p>
          <p className="mt-3 text-xs leading-relaxed text-[#64716D]">
            Coordinating multi-depot dispatches, multi-zone shelter assignments, and risk-aware evacuation corridors under conflicting capacity and safety constraints forms a coupled combinatorial optimization challenge well suited to QUBO modeling.
          </p>
        </SectionCard>
      </div>

      {/* End-to-End System Architecture */}
      <SectionCard
        title="System Architecture & Technical Methodology"
        subtitle="Four coupled engineering layers from synthetic data ingestion to interactive cartography"
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {ARCHITECTURE_LAYERS.map((layer) => (
            <div key={layer.step} className="rounded-md border border-[#ECEEE9] bg-[#F7F7F2] p-5">
              <span className="font-mono-tabular text-xs font-semibold text-[#31877D]">
                LAYER {layer.step}
              </span>
              <h4 className="mt-1.5 text-sm font-bold text-[#202A28]">{layer.title}</h4>
              <p className="mt-2 text-xs leading-relaxed text-[#64716D]">{layer.detail}</p>
            </div>
          ))}
        </div>
      </SectionCard>

      {/* QAOA & QUBO Mathematical Methodology */}
      <SectionCard
        title="QUBO & QAOA Mathematical Methodology"
        subtitle="Transparent quantum simulation design and classical baseline benchmarking"
      >
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-3 text-xs leading-relaxed text-[#202A28] lg:col-span-7">
            <p>
              Each operational module constructs a symmetric QUBO matrix <code className="font-mono-tabular rounded bg-[#ECEEE9] px-1.5 py-0.5">Q</code> over binary decision variables <code className="font-mono-tabular rounded bg-[#ECEEE9] px-1.5 py-0.5">x ∈ &#123;0, 1&#125;^n</code> minimizing the objective:
            </p>
            <div className="font-mono-tabular rounded border border-[#D9DFD8] bg-[#F7F7F2] px-4 py-3 text-xs text-[#173D35]">
              min E(x) = xᵀ Q x = Cost_Operational(x) + λ₁ · Penalty_Capacity(x) + λ₂ · Penalty_Shortage(x) + λ₃ · Penalty_Risk(x)
            </div>
            <p className="text-[#64716D]">
              Using the spin substitution <code className="font-mono-tabular text-[#202A28]">xᵢ = (1 − Zᵢ) / 2</code>, the QUBO maps directly onto an Ising cost Hamiltonian <code className="font-mono-tabular text-[#202A28]">H_C</code>. Qiskit builds a p-layer QAOA circuit alternating problem-unitary phase separators <code className="font-mono-tabular text-[#202A28]">exp(-i γ H_C)</code> and transverse-field X-mixer layers <code className="font-mono-tabular text-[#202A28]">exp(-i β Σ Xᵢ)</code>. SciPy COBYLA tunes <code className="font-mono-tabular text-[#202A28]">(γ, β)</code> to minimize expected energy, followed by measurement sampling across configurable shots.
            </p>
          </div>

          <div className="rounded-md border border-[#D9DFD8] bg-[#F7F7F2] p-4 text-xs lg:col-span-5">
            <p className="font-semibold text-[#173D35]">Technical Scope &amp; Honesty Disclosure</p>
            <ul className="mt-2.5 space-y-2 leading-relaxed text-[#64716D]">
              <li>
                <strong className="text-[#202A28]">Local Quantum Simulation:</strong> All Qiskit QAOA circuits execute on a local classical statevector quantum simulator rather than physical QPU hardware, and DSSAP does not claim quantum advantage over classical solvers.
              </li>
              <li>
                <strong className="text-[#202A28]">Synthetic Datasets:</strong> Geographic coordinates represent real Andhra Pradesh regions, while disaster figures, shelter capacities, and depot inventories are structured synthetic demonstration datasets.
              </li>
              <li>
                <strong className="text-[#202A28]">Classical Comparison:</strong> Every QAOA run is evaluated side-by-side against a classical greedy/heuristic baseline using identical QUBO objective energies and constraint checks.
              </li>
            </ul>
          </div>
        </div>
      </SectionCard>

      {/* Technology Stack Table */}
      <SectionCard
        title="Platform Technology Stack"
        subtitle="Full-stack engineering components verified across backend and frontend builds"
        noPadding
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#ECEEE9] bg-[#F7F7F2] font-semibold text-[#64716D]">
              <tr>
                <th className="px-4 py-3">Architecture Layer</th>
                <th className="px-4 py-3">Core Technologies</th>
                <th className="px-4 py-3">Platform Responsibility</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEEE9]">
              {TECH_STACK.map((row) => (
                <tr key={row.layer} className="hover:bg-[#F7F7F2]">
                  <td className="px-4 py-3 font-semibold text-[#173D35] whitespace-nowrap">
                    {row.layer}
                  </td>
                  <td className="font-mono-tabular px-4 py-3 text-[#202A28]">{row.tools}</td>
                  <td className="px-4 py-3 text-[#64716D]">{row.role}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      {/* Quick Navigation Links */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {(
          [
            { id: 'intelligence', label: 'Disaster Intelligence', sub: 'ML risk scores & mandal analysis' },
            { id: 'quantum', label: 'Quantum Optimization', sub: 'Live Qiskit QAOA execution' },
            { id: 'evacuation', label: 'Evacuation Planning Map', sub: 'OpenStreetMap corridor layers' },
            { id: 'evaluation', label: 'Model Evaluation', sub: 'Scikit-learn CV metrics' },
          ] as { id: NavPageId; label: string; sub: string }[]
        ).map((link) => (
          <button
            key={link.id}
            type="button"
            onClick={() => onNavigate(link.id)}
            className="flex items-center justify-between rounded-md border border-[#D9DFD8] bg-white p-4 text-left transition-colors hover:border-[#173D35]"
          >
            <div>
              <p className="text-sm font-semibold text-[#202A28]">{link.label}</p>
              <p className="mt-0.5 text-xs text-[#64716D]">{link.sub}</p>
            </div>
            <ArrowRight className="h-4 w-4 shrink-0 text-[#173D35]" />
          </button>
        ))}
      </div>
    </div>
  );
}
