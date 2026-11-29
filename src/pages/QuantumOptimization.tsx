import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Check, Cpu, Play } from 'lucide-react';
import {
  DSSAP_COLORS,
  ErrorState,
  LoadingState,
  MetricCard,
  RiskText,
  SectionCard,
  StatusLabel,
} from '../components/dssap/DesignSystem';
import { aegisApi } from '../services/api';
import type {
  AnalyticsResponse,
  CircuitTelemetry,
  EvacuationOptimizationResponse,
  OverviewResponse,
  ResourceOptimizationResponse,
  ShelterOptimizationResponse,
} from '../types/aegis';

interface QuantumOptimizationProps {
  scenarioId: string;
}

const EXECUTION_STAGES = [
  'Optimization initialization',
  'QUBO formulation',
  'Quantum circuit execution',
  'Measurement processing',
  'Candidate solution evaluation',
  'Final allocation results',
] as const;

type CircuitInspectorKey = 'resources' | 'shelters' | 'evacuation';

export function QuantumOptimization({ scenarioId }: QuantumOptimizationProps) {
  const [pLayers, setPLayers] = useState(2);
  const [shots, setShots] = useState(1024);
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [analytics, setAnalytics] = useState<AnalyticsResponse | null>(null);
  const [resResult, setResResult] = useState<ResourceOptimizationResponse | null>(null);
  const [shlResult, setShlResult] = useState<ShelterOptimizationResponse | null>(null);
  const [evcResult, setEvcResult] = useState<EvacuationOptimizationResponse | null>(null);

  const [loadingInitial, setLoadingInitial] = useState(true);
  const [executing, setExecuting] = useState(false);
  const [activeStageIdx, setActiveStageIdx] = useState<number>(-1);
  const [activeCircuitTab, setActiveCircuitTab] = useState<CircuitInspectorKey>('resources');
  const [error, setError] = useState<string | null>(null);

  const runFullQuantumPipeline = async (p = pLayers, s = shots, isInitial = false) => {
    if (isInitial) setLoadingInitial(true);
    setExecuting(true);
    setError(null);
    setActiveStageIdx(0);

    try {
      // Stage 0 -> 1: Fetch problem inputs (overview context)
      const ov = await aegisApi.getOverview(scenarioId);
      setOverview(ov);
      setActiveStageIdx(1);

      // Stage 1 -> 2: Resource QUBO/QAOA
      const rOut = await aegisApi.optimizeResources({
        scenario_id: scenarioId,
        resource_type: null,
        p_layers: p,
        shots: s,
      });
      setResResult(rOut);
      setActiveStageIdx(2);

      // Stage 2 -> 3: Shelter QUBO/QAOA
      const sOut = await aegisApi.optimizeShelters({
        scenario_id: scenarioId,
        p_layers: p,
        shots: s,
      });
      setShlResult(sOut);
      setActiveStageIdx(3);

      // Stage 3 -> 4: Evacuation Corridor NetworkX + QUBO/QAOA
      const eOut = await aegisApi.optimizeEvacuation({
        scenario_id: scenarioId,
        p_layers: p,
        shots: s,
      });
      setEvcResult(eOut);
      setActiveStageIdx(4);

      // Stage 4 -> 5: Classical Comparison & Consolidated Telemetry
      const an = await aegisApi.getAnalytics(scenarioId);
      setAnalytics(an);
      setActiveStageIdx(5);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Quantum QAOA execution failed');
    } finally {
      setExecuting(false);
      setLoadingInitial(false);
    }
  };

  useEffect(() => {
    void runFullQuantumPipeline(pLayers, shots, true);
  }, [scenarioId]);

  if (loadingInitial && !analytics) {
    return (
      <LoadingState label="Initializing QUBO matrices and running Qiskit QAOA statevector simulation..." />
    );
  }
  if (error && !analytics) {
    return <ErrorState message={error} onRetry={() => runFullQuantumPipeline(pLayers, shots, true)} />;
  }
  if (!analytics || !overview) return null;

  const activeCircuit: CircuitTelemetry | undefined = analytics.circuits[activeCircuitTab];
  const highPriorityDistricts = overview.districts.filter(
    (d) => d.severity_level === 'Critical' || d.severity_level === 'High',
  );
  const overallFeasible = analytics.aggregates.total_qaoa_violations <= analytics.aggregates.total_classical_violations;

  return (
    <div className="space-y-6">
      {/* Execution Control Header */}
      <div className="rounded-md border border-[#D9DFD8] bg-white p-5">
        <div className="flex flex-col justify-between gap-4 xl:flex-row xl:items-end">
          <div className="max-w-3xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#64716D]">
              <span className="font-mono-tabular font-semibold text-[#173D35]">
                Qiskit {analytics.qiskit_version}
              </span>
              <span aria-hidden="true">&middot;</span>
              <span>QUBO + QAOA Engine</span>
              <span aria-hidden="true">&middot;</span>
              <span>Scenario {scenarioId}</span>
            </div>
            <h2 className="mt-1 text-xl font-bold text-[#202A28]">
              DSSAP Quantum Optimization &amp; Classical Baseline Comparison
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#64716D]">
              Formulates multi-depot resource dispatch, shelter capacity assignment, and flood-aware
              evacuation corridor selection as Quadratic Unconstrained Binary Optimization (QUBO)
              problems mapped to Ising Hamiltonians and executed via Qiskit QAOA.
            </p>
          </div>

          <div className="flex flex-wrap items-end gap-3 shrink-0">
            <div>
              <label className="block text-[11px] font-medium text-[#64716D]">QAOA Depth (p)</label>
              <select
                value={pLayers}
                onChange={(e) => setPLayers(Number(e.target.value))}
                disabled={executing}
                className="mt-1 rounded border border-[#D9DFD8] bg-[#F7F7F2] px-3 py-2 text-xs font-mono-tabular text-[#202A28]"
              >
                <option value={1}>p = 1 layer</option>
                <option value={2}>p = 2 layers</option>
                <option value={3}>p = 3 layers</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#64716D]">Measurement Shots</label>
              <select
                value={shots}
                onChange={(e) => setShots(Number(e.target.value))}
                disabled={executing}
                className="mt-1 rounded border border-[#D9DFD8] bg-[#F7F7F2] px-3 py-2 text-xs font-mono-tabular text-[#202A28]"
              >
                <option value={512}>512 shots</option>
                <option value={1024}>1,024 shots</option>
                <option value={2048}>2,048 shots</option>
              </select>
            </div>
            <button
              type="button"
              onClick={() => runFullQuantumPipeline(pLayers, shots, false)}
              disabled={executing}
              className="inline-flex items-center gap-2 rounded bg-[#173D35] px-4 py-2 text-xs font-semibold text-[#F7F7F2] hover:bg-[#112F29] disabled:opacity-60 whitespace-nowrap"
            >
              <Play className="h-3.5 w-3.5" />
              {executing ? 'Executing Qiskit QAOA...' : 'Run Quantum Optimization'}
            </button>
          </div>
        </div>

        {/* 6-Stage Execution Progress Pipeline */}
        <div className="mt-5 grid grid-cols-2 gap-2 border-t border-[#ECEEE9] pt-4 md:grid-cols-3 xl:grid-cols-6">
          {EXECUTION_STAGES.map((stage, idx) => {
            const done = activeStageIdx >= idx && !executing;
            const current = executing && activeStageIdx === idx;
            const passed = executing && activeStageIdx > idx;
            return (
              <div
                key={stage}
                className={`flex items-center gap-2 rounded border px-2.5 py-2 text-[11px] ${
                  current
                    ? 'border-[#31877D] bg-[#F0F7F6] font-semibold text-[#173D35]'
                    : done || passed
                      ? 'border-[#D9DFD8] bg-[#F7F7F2] text-[#202A28]'
                      : 'border-[#ECEEE9] bg-white text-[#64716D]'
                }`}
              >
                {done || passed ? (
                  <Check className="h-3.5 w-3.5 shrink-0 text-[#31877D]" />
                ) : (
                  <span className="font-mono-tabular text-[10px] font-semibold text-[#64716D]">
                    0{idx + 1}
                  </span>
                )}
                <span className="truncate">{stage}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Scientific Integrity Disclaimer */}
      <div className="flex items-start gap-3 rounded-md border border-[#D9DFD8] bg-[#ECEEE9]/70 px-4 py-3 text-xs text-[#202A28]">
        <Cpu className="mt-0.5 h-4 w-4 shrink-0 text-[#173D35]" aria-hidden="true" />
        <p className="leading-relaxed">
          <strong>Simulation Transparency Notice:</strong> DSSAP executes genuine Qiskit QAOA
          quantum circuits (Aer/Statevector-class local simulation) on{' '}
          <strong>classical computing hardware</strong>. Results reflect exact statevector
          expectation values and finite-shot bitstring sampling against our synthetic Andhra Pradesh
          QUBO models, without claiming quantum hardware advantage.
        </p>
      </div>

      {error && <ErrorState message={error} onRetry={() => runFullQuantumPipeline()} />}

      {/* Problem Inputs & QUBO Mathematical Formulation Summary */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <SectionCard
            title="Optimization Problem Context &amp; Constraints"
            subtitle={`Scenario ${overview.scenario.scenario_id} · ${overview.scenario.scenario_name}`}
          >
            <div className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-2">
              <div className="rounded bg-[#F7F7F2] p-3.5">
                <p className="font-semibold text-[#173D35]">High-Priority Locations</p>
                <p className="mt-1 text-[#4E5C58]">
                  {highPriorityDistricts.length > 0
                    ? highPriorityDistricts.map((d) => `${d.district} (${d.severity_level})`).join(', ')
                    : 'All 8 coastal districts prioritized by composite score'}
                </p>
              </div>
              <div className="rounded bg-[#F7F7F2] p-3.5">
                <p className="font-semibold text-[#173D35]">Available Relief Resources</p>
                <p className="mt-1 text-[#4E5C58]">
                  {overview.kpis.total_resource_depots} regional warehouses supplying{' '}
                  {overview.resource_totals.length} emergency stock categories (Food, Water,
                  Medicine, Ambulances, Rescue Teams, Water Pumps).
                </p>
              </div>
              <div className="rounded bg-[#F7F7F2] p-3.5">
                <p className="font-semibold text-[#173D35]">Shelter Capacity Constraints</p>
                <p className="mt-1 text-[#4E5C58]">
                  {overview.kpis.available_shelter_capacity.toLocaleString()} available beds across{' '}
                  {overview.kpis.active_shelters_count} operational shelters with quadratic
                  overcrowding penalties.
                </p>
              </div>
              <div className="rounded bg-[#F7F7F2] p-3.5">
                <p className="font-semibold text-[#173D35]">Transportation &amp; Flood Constraints</p>
                <p className="mt-1 text-[#4E5C58]">
                  {overview.kpis.blocked_roads_count} blocked road segments and{' '}
                  {overview.kpis.damaged_roads_count} damaged/waterlogged links penalized in
                  NetworkX corridor selection.
                </p>
              </div>
            </div>
          </SectionCard>
        </div>

        <div className="lg:col-span-5">
          <SectionCard
            title="QUBO &amp; Ising Hamiltonian Formulation"
            subtitle="Exact binary-to-spin mapping executed by Qiskit"
          >
            <div className="space-y-3 text-xs text-[#4E5C58]">
              <div className="rounded bg-[#173D35] px-3.5 py-2.5 font-mono-tabular text-[11px] text-[#F7F7F2]">
                min E(x) = x<sup>T</sup>Qx + c &nbsp;&harr;&nbsp; H<sub>C</sub> = &Sigma; h
                <sub>i</sub>Z<sub>i</sub> + &Sigma; J<sub>ij</sub>Z<sub>i</sub>Z<sub>j</sub> + C
              </div>
              <ul className="space-y-1.5 list-disc pl-4">
                <li>
                  <strong>Resource QUBO:</strong> Minimises transport distance, replenishment delay,
                  and depot stock contention with demand-coverage equality penalties.
                </li>
                <li>
                  <strong>Shelter QUBO:</strong> Balances zone-to-shelter distance, safety rating,
                  exact-one assignment, and quadratic overcrowding penalties.
                </li>
                <li>
                  <strong>Evacuation QUBO:</strong> Penalizes blocked/flooded edges and shared
                  highway bottleneck congestion across districts.
                </li>
              </ul>
            </div>
          </SectionCard>
        </div>
      </div>

      {/* KPI Results Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Mean QAOA Approximation Ratio"
          value={`${(analytics.aggregates.avg_approximation_ratio * 100).toFixed(2)}%`}
          tone="teal"
          subtext="Verified against exact QUBO ground states"
        />
        <MetricCard
          label="Constraint Violations (QAOA vs Classical)"
          value={`${analytics.aggregates.total_qaoa_violations} vs ${analytics.aggregates.total_classical_violations}`}
          tone={
            analytics.aggregates.total_qaoa_violations <=
            analytics.aggregates.total_classical_violations
              ? 'forest'
              : 'amber'
          }
          subtext="Shortage, overcrowding & blocked-edge penalties"
        />
        <MetricCard
          label="QAOA Simulation Runtime"
          value={`${analytics.aggregates.total_qaoa_execution_ms.toFixed(0)} ms`}
          subtext={`Classical heuristic: ${analytics.aggregates.total_classical_execution_ms.toFixed(1)} ms`}
        />
        <MetricCard
          label="Solution Feasibility Status"
          value={overallFeasible ? 'Feasible' : 'Constraint Alert'}
          tone={overallFeasible ? 'forest' : 'amber'}
          subtext={`Evacuation risk delta: ${analytics.aggregates.evacuation_risk_reduction_pts >= 0 ? '-' : '+'}${Math.abs(analytics.aggregates.evacuation_risk_reduction_pts)} pts`}
        />
      </div>

      {/* Classical vs QAOA Comparison Table */}
      <SectionCard
        title="QAOA vs Classical Baseline Comparison Matrix"
        subtitle="Direct apples-to-apples evaluation on identical QUBO objectives and constraints"
        noPadding
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#D9DFD8] bg-[#ECEEE9] font-semibold text-[#202A28]">
              <tr>
                <th className="px-4 py-3">Optimization Module</th>
                <th className="px-4 py-3 text-right">Qubits</th>
                <th className="px-4 py-3 text-right">QAOA Objective</th>
                <th className="px-4 py-3 text-right">Classical Objective</th>
                <th className="px-4 py-3 text-right">Exact Ground</th>
                <th className="px-4 py-3 text-right">Utilization (Q / C)</th>
                <th className="px-4 py-3 text-right">Violations (Q / C)</th>
                <th className="px-4 py-3 text-right">Time (Q / C)</th>
                <th className="px-4 py-3">Feasibility</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEEE9]">
              {analytics.comparison.map((row) => {
                const feasible = row.qaoa_violations <= row.classical_violations;
                return (
                  <tr key={row.module} className="hover:bg-[#F7F7F2]">
                    <td className="px-4 py-3 font-semibold text-[#202A28]">{row.module}</td>
                    <td className="font-mono-tabular px-4 py-3 text-right">
                      {row.qubits_per_circuit}q
                    </td>
                    <td className="font-mono-tabular px-4 py-3 text-right font-semibold text-[#173D35]">
                      {row.qaoa_objective_energy}
                    </td>
                    <td className="font-mono-tabular px-4 py-3 text-right text-[#A66F20]">
                      {row.classical_objective_energy}
                    </td>
                    <td className="font-mono-tabular px-4 py-3 text-right text-[#64716D]">
                      {row.exact_ground_energy}
                    </td>
                    <td className="font-mono-tabular px-4 py-3 text-right">
                      {row.qaoa_utilization_pct}% / {row.classical_utilization_pct}%
                    </td>
                    <td className="font-mono-tabular px-4 py-3 text-right">
                      <span className="font-semibold text-[#173D35]">{row.qaoa_violations}</span> /{' '}
                      <span className="text-[#B84A42]">{row.classical_violations}</span>
                    </td>
                    <td className="font-mono-tabular px-4 py-3 text-right">
                      {row.qaoa_execution_ms}ms / {row.classical_execution_ms}ms
                    </td>
                    <td className="px-4 py-3">
                      <StatusLabel status={feasible ? 'Feasible' : 'Constraint Alert'} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </SectionCard>

      {/* Comparison Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <SectionCard
          title="Resource Utilization &amp; Safety Index: QAOA vs Classical (%)"
          subtitle="Higher values reflect stronger demand coverage, safe sheltering, and safer evacuation routes"
        >
          <div className="h-[245px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={analytics.comparison.map((r) => ({
                  module: r.module.replace(' Allocation', '').replace(' Routing', ''),
                  QAOA: r.qaoa_utilization_pct,
                  Classical: r.classical_utilization_pct,
                }))}
                margin={{ top: 8, right: 12, left: 0, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#ECEEE9" />
                <XAxis dataKey="module" tick={{ fontSize: 11, fill: '#64716D' }} />
                <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 11, fill: '#64716D' }} />
                <Tooltip contentStyle={{ borderRadius: 6, borderColor: '#D9DFD8', fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="QAOA" name="QAOA (%)" fill={DSSAP_COLORS.forest} radius={[3, 3, 0, 0]} />
                <Bar dataKey="Classical" name="Classical Baseline (%)" fill={DSSAP_COLORS.slate} radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>

        <SectionCard
          title="Constraint Violations Comparison"
          subtitle="Lower count indicates fewer unmet demands, shelter overflows, or blocked corridors"
        >
          <div className="h-[245px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={analytics.comparison.map((r) => ({
                  module: r.module.replace(' Allocation', '').replace(' Routing', ''),
                  QAOA: r.qaoa_violations,
                  Classical: r.classical_violations,
                }))}
                margin={{ top: 8, right: 12, left: 0, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#ECEEE9" />
                <XAxis dataKey="module" tick={{ fontSize: 11, fill: '#64716D' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64716D' }} />
                <Tooltip contentStyle={{ borderRadius: 6, borderColor: '#D9DFD8', fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="QAOA" name="QAOA Violations" fill={DSSAP_COLORS.teal} radius={[3, 3, 0, 0]} />
                <Bar dataKey="Classical" name="Classical Violations" fill={DSSAP_COLORS.critical} radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>
      </div>

      {/* Quantum Circuit Inspector */}
      {activeCircuit && (
        <SectionCard
          title="Quantum Circuit Information &amp; Variational Telemetry"
          subtitle="Live gate counts, variational angles, COBYLA descent, and bitstring sampling from Qiskit"
          action={
            <div className="flex items-center gap-1 rounded bg-[#ECEEE9] p-1">
              {(
                [
                  ['resources', 'Resource QUBO'],
                  ['shelters', 'Shelter QUBO'],
                  ['evacuation', 'Evacuation QUBO'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setActiveCircuitTab(key)}
                  className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    activeCircuitTab === key
                      ? 'bg-white text-[#173D35] shadow-xs'
                      : 'text-[#64716D] hover:text-[#202A28]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          }
        >
          <div className="grid grid-cols-2 gap-4 border-b border-[#ECEEE9] pb-4 text-xs md:grid-cols-5">
            <div>
              <span className="text-[#64716D]">Qubits &amp; Circuit Depth</span>
              <p className="font-mono-tabular mt-1 text-sm font-semibold text-[#202A28]">
                {activeCircuit.num_qubits} qubits · depth {activeCircuit.circuit_depth}
              </p>
            </div>
            <div>
              <span className="text-[#64716D]">Qiskit Gate Counts</span>
              <p className="font-mono-tabular mt-1 text-sm font-medium text-[#202A28]">
                {Object.entries(activeCircuit.gate_counts)
                  .map(([g, c]) => `${g.toUpperCase()}:${c}`)
                  .join(' · ')}
              </p>
            </div>
            <div>
              <span className="text-[#64716D]">Optimal Angles (&gamma;)</span>
              <p className="font-mono-tabular mt-1 text-sm font-medium text-[#173D35]">
                [{activeCircuit.optimal_gammas.join(', ')}]
              </p>
            </div>
            <div>
              <span className="text-[#64716D]">Optimal Angles (&beta;)</span>
              <p className="font-mono-tabular mt-1 text-sm font-medium text-[#31877D]">
                [{activeCircuit.optimal_betas.join(', ')}]
              </p>
            </div>
            <div>
              <span className="text-[#64716D]">Optimal Bitstring</span>
              <p className="font-mono-tabular mt-1 text-sm font-semibold text-[#202A28]">
                |{activeCircuit.best_bitstring}&rang;
              </p>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div>
              <h4 className="text-xs font-semibold text-[#202A28]">
                COBYLA Energy Convergence (&langle;&psi;(&gamma;,&beta;)|H<sub>C</sub>|&psi;&rangle;)
              </h4>
              <div className="mt-3 h-[230px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={activeCircuit.convergence_trace}
                    margin={{ top: 8, right: 12, left: 0, bottom: 8 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#ECEEE9" />
                    <XAxis dataKey="iteration" tick={{ fontSize: 11, fill: '#64716D' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#64716D' }} />
                    <Tooltip contentStyle={{ borderRadius: 6, borderColor: '#D9DFD8', fontSize: 12 }} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Line
                      type="monotone"
                      dataKey="expected_energy"
                      name="QAOA Expected Energy"
                      stroke={DSSAP_COLORS.forest}
                      strokeWidth={2}
                      dot={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="ground_energy"
                      name="Exact Ground Energy"
                      stroke={DSSAP_COLORS.amber}
                      strokeDasharray="5 5"
                      strokeWidth={1.6}
                      dot={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div>
              <h4 className="text-xs font-semibold text-[#202A28]">
                Top Sampled Measurement States (%)
              </h4>
              <div className="mt-3 h-[230px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={activeCircuit.top_sampled_states.map((s) => ({
                      state: s.bitstring,
                      probPct: Number((s.probability * 100).toFixed(2)),
                    }))}
                    margin={{ top: 8, right: 12, left: 0, bottom: 8 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#ECEEE9" />
                    <XAxis dataKey="state" tick={{ fontSize: 10, fill: '#64716D' }} />
                    <YAxis unit="%" tick={{ fontSize: 11, fill: '#64716D' }} />
                    <Tooltip contentStyle={{ borderRadius: 6, borderColor: '#D9DFD8', fontSize: 12 }} />
                    <Bar
                      dataKey="probPct"
                      name="Probability (%)"
                      fill={DSSAP_COLORS.teal}
                      radius={[3, 3, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </SectionCard>
      )}

      {/* Concrete Optimization Results: Allocations & Shelter Assignments */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {resResult && (
          <SectionCard
            title="Selected Resource Dispatch Allocations (QAOA)"
            subtitle={`Showing top priority depot dispatches across ${resResult.allocations.length} links`}
            noPadding
          >
            <div className="max-h-[320px] overflow-auto">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 border-b border-[#D9DFD8] bg-[#ECEEE9] font-semibold text-[#202A28]">
                  <tr>
                    <th className="px-4 py-2.5">District</th>
                    <th className="px-4 py-2.5">Resource</th>
                    <th className="px-4 py-2.5">Depot</th>
                    <th className="px-4 py-2.5 text-right">Allocated</th>
                    <th className="px-4 py-2.5 text-right">ETA</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEEE9]">
                  {resResult.allocations.slice(0, 14).map((a, idx) => (
                    <tr key={`${a.district}-${a.resource_id}-${idx}`} className="hover:bg-[#F7F7F2]">
                      <td className="px-4 py-2 font-medium text-[#202A28]">
                        {a.district}{' '}
                        <span className="ml-1">
                          <RiskText level={a.severity_level} />
                        </span>
                      </td>
                      <td className="px-4 py-2 text-[#4E5C58]">{a.resource_type}</td>
                      <td className="px-4 py-2 text-[#64716D]">{a.depot_city}</td>
                      <td className="font-mono-tabular px-4 py-2 text-right font-semibold text-[#173D35]">
                        {a.allocated_quantity.toLocaleString()} {a.unit}
                      </td>
                      <td className="font-mono-tabular px-4 py-2 text-right">
                        {a.estimated_delivery_min} min
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionCard>
        )}

        {shlResult && (
          <SectionCard
            title="Selected Shelter Assignments (QAOA)"
            subtitle={`${shlResult.summary_metrics.qaoa_sheltered_safely.toLocaleString()} evacuees placed within capacity · Overflow: ${shlResult.summary_metrics.qaoa_overflow_population.toLocaleString()}`}
            noPadding
          >
            <div className="max-h-[320px] overflow-auto">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 border-b border-[#D9DFD8] bg-[#ECEEE9] font-semibold text-[#202A28]">
                  <tr>
                    <th className="px-4 py-2.5">District Zone</th>
                    <th className="px-4 py-2.5">Assigned Shelter</th>
                    <th className="px-4 py-2.5 text-right">Evacuees</th>
                    <th className="px-4 py-2.5 text-right">Safety</th>
                    <th className="px-4 py-2.5 text-right">Overflow</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEEE9]">
                  {shlResult.assignments.map((a) => (
                    <tr key={a.zone_id} className="hover:bg-[#F7F7F2]">
                      <td className="px-4 py-2 font-medium text-[#202A28]">{a.district}</td>
                      <td className="px-4 py-2 text-[#4E5C58]">{a.assigned_shelter_name}</td>
                      <td className="font-mono-tabular px-4 py-2 text-right">
                        {a.evacuees_needed.toLocaleString()}
                      </td>
                      <td className="font-mono-tabular px-4 py-2 text-right text-[#31877D] font-medium">
                        {a.safety_rating}/10
                      </td>
                      <td
                        className={`font-mono-tabular px-4 py-2 text-right font-semibold ${
                          a.overflow_population > 0 ? 'text-[#B84A42]' : 'text-[#2D6A4F]'
                        }`}
                      >
                        {a.overflow_population.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionCard>
        )}
      </div>

      {/* Selected Evacuation Corridors Snapshot */}
      {evcResult && (
        <SectionCard
          title="Selected Evacuation Corridors (NetworkX + QAOA)"
          subtitle={`Mean route risk ${evcResult.summary_metrics.qaoa_avg_risk_score}/100 vs Classical Dijkstra ${evcResult.summary_metrics.classical_avg_risk_score}/100`}
          noPadding
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#D9DFD8] bg-[#ECEEE9] font-semibold text-[#202A28]">
                <tr>
                  <th className="px-4 py-2.5">Origin District</th>
                  <th className="px-4 py-2.5">Inland Hub</th>
                  <th className="px-4 py-2.5">Corridor Path</th>
                  <th className="px-4 py-2.5 text-right">Distance</th>
                  <th className="px-4 py-2.5 text-right">Travel Time</th>
                  <th className="px-4 py-2.5 text-right">Risk Score</th>
                  <th className="px-4 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEEE9]">
                {evcResult.recommended_routes.map((rt) => (
                  <tr key={rt.route_id} className="hover:bg-[#F7F7F2]">
                    <td className="px-4 py-2 font-medium text-[#202A28]">{rt.district}</td>
                    <td className="px-4 py-2 font-medium text-[#173D35]">{rt.destination_hub}</td>
                    <td className="px-4 py-2 text-[#4E5C58]">{rt.via_nodes}</td>
                    <td className="font-mono-tabular px-4 py-2 text-right">
                      {rt.total_distance_km} km
                    </td>
                    <td className="font-mono-tabular px-4 py-2 text-right">
                      {rt.estimated_travel_time_min} min
                    </td>
                    <td className="font-mono-tabular px-4 py-2 text-right font-semibold">
                      {rt.route_risk_score}
                    </td>
                    <td className="px-4 py-2">
                      <StatusLabel status={rt.safety_status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
      )}
    </div>
  );
}
