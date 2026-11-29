import { useEffect, useState } from 'react';
import { Play } from 'lucide-react';
import { CoastalAndhraMap } from '../components/CoastalAndhraMap';
import {
  ErrorState,
  LoadingState,
  MetricCard,
  RiskText,
  SectionCard,
  StatusLabel,
} from '../components/dssap/DesignSystem';
import { aegisApi } from '../services/api';
import type {
  DistrictOverview,
  EvacuationOptimizationResponse,
  OverviewResponse,
  ScenarioSummary,
} from '../types/aegis';

interface EvacuationPlanningProps {
  scenarioId: string;
  scenarios: ScenarioSummary[];
  onSelectScenario: (scenarioId: string) => void;
}

const CONDITION_FILTERS = ['All', 'Blocked', 'Damaged', 'Waterlogged', 'Operational'] as const;

export function EvacuationPlanning({
  scenarioId,
  scenarios,
  onSelectScenario,
}: EvacuationPlanningProps) {
  const [pLayers, setPLayers] = useState(2);
  const [shots, setShots] = useState(1024);
  const [result, setResult] = useState<EvacuationOptimizationResponse | null>(null);
  const [districts, setDistricts] = useState<DistrictOverview[]>([]);
  const [depots, setDepots] = useState<OverviewResponse['map_data']['depots']>([]);
  const [shelters, setShelters] = useState<OverviewResponse['map_data']['shelters']>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [focusDistrict, setFocusDistrict] = useState<string>('All');
  const [conditionFilter, setConditionFilter] = useState<string>('All');
  const [highlightedRouteId, setHighlightedRouteId] = useState<string | null>(null);

  const runEvacuationOptimization = async (p = pLayers, s = shots) => {
    setLoading(true);
    setError(null);
    try {
      const [evcRes, ovRes] = await Promise.all([
        aegisApi.optimizeEvacuation({ scenario_id: scenarioId, p_layers: p, shots: s }),
        aegisApi.getOverview(scenarioId),
      ]);
      setResult(evcRes);
      setDistricts(ovRes.districts);
      setDepots(ovRes.map_data.depots);
      setShelters(ovRes.map_data.shelters);
      setHighlightedRouteId(null);
      setFocusDistrict('All');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Evacuation route optimisation failed');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void runEvacuationOptimization(pLayers, shots);
  }, [scenarioId]);

  const filteredRoutes = result
    ? focusDistrict === 'All'
      ? result.recommended_routes
      : result.recommended_routes.filter((r) => r.district === focusDistrict)
    : [];

  const filteredRoads = result
    ? result.road_segments.filter((r) => {
        if (conditionFilter !== 'All' && r.road_condition !== conditionFilter) return false;
        if (
          focusDistrict !== 'All' &&
          r.start_location !== focusDistrict &&
          r.end_location !== focusDistrict
        ) {
          return false;
        }
        return true;
      })
    : [];

  return (
    <div className="space-y-5">
      {/* Compact Top Control Bar */}
      <div className="rounded-md border border-[#D9DFD8] bg-white px-5 py-4">
        <div className="flex flex-col justify-between gap-4 xl:flex-row xl:items-end">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#64716D]">
              <span className="font-semibold text-[#173D35]">
                OpenStreetMap + NetworkX + Qiskit QAOA
              </span>
              <span aria-hidden="true">&middot;</span>
              <span>Andhra Pradesh Evacuation Corridors</span>
            </div>
            <h2 className="mt-0.5 text-lg font-bold text-[#202A28]">
              Evacuation Planning &amp; Flood-Aware Road Network Map
            </h2>
          </div>

          <div className="flex flex-wrap items-end gap-2.5">
            <div>
              <label className="block text-[11px] font-medium text-[#64716D]">Scenario</label>
              <select
                value={scenarioId}
                onChange={(e) => onSelectScenario(e.target.value)}
                className="mt-1 rounded border border-[#D9DFD8] bg-[#F7F7F2] px-2.5 py-1.5 text-xs font-medium text-[#202A28]"
              >
                {scenarios.map((s) => (
                  <option key={s.scenario_id} value={s.scenario_id}>
                    {s.scenario_id} · {s.disaster_type}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#64716D]">Focus District</label>
              <select
                value={focusDistrict}
                onChange={(e) => setFocusDistrict(e.target.value)}
                className="mt-1 rounded border border-[#D9DFD8] bg-white px-2.5 py-1.5 text-xs font-medium text-[#202A28]"
              >
                <option value="All">All Andhra Pradesh</option>
                {districts.map((d) => (
                  <option key={d.district} value={d.district}>
                    {d.district} ({d.severity_level})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#64716D]">QAOA Depth</label>
              <select
                value={pLayers}
                onChange={(e) => setPLayers(Number(e.target.value))}
                className="mt-1 rounded border border-[#D9DFD8] bg-white px-2.5 py-1.5 text-xs font-mono-tabular text-[#202A28]"
              >
                <option value={1}>p = 1</option>
                <option value={2}>p = 2</option>
                <option value={3}>p = 3</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#64716D]">Shots</label>
              <select
                value={shots}
                onChange={(e) => setShots(Number(e.target.value))}
                className="mt-1 rounded border border-[#D9DFD8] bg-white px-2.5 py-1.5 text-xs font-mono-tabular text-[#202A28]"
              >
                <option value={512}>512</option>
                <option value={1024}>1,024</option>
                <option value={2048}>2,048</option>
              </select>
            </div>

            <button
              type="button"
              onClick={() => runEvacuationOptimization(pLayers, shots)}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded bg-[#173D35] px-4 py-1.5 text-xs font-semibold text-[#F7F7F2] hover:bg-[#112F29] disabled:opacity-60 whitespace-nowrap"
            >
              <Play className="h-3.5 w-3.5" />
              {loading ? 'Optimising...' : 'Re-Run QAOA Routes'}
            </button>
          </div>
        </div>
      </div>

      {error && <ErrorState message={error} onRetry={() => runEvacuationOptimization()} />}
      {loading && !result && (
        <LoadingState label="Building NetworkX highway graph and computing QAOA safe evacuation corridors..." />
      )}

      {result && (
        <>
          {/* Large Primary Geographical Map Focal Anchor */}
          <div>
            {highlightedRouteId && (
              <div className="mb-2 flex items-center justify-end">
                <button
                  type="button"
                  onClick={() => setHighlightedRouteId(null)}
                  className="text-xs font-semibold text-[#173D35] hover:text-[#31877D] hover:underline"
                >
                  Clear Highlighted Corridor ({highlightedRouteId})
                </button>
              </div>
            )}
            <CoastalAndhraMap
              districts={districts}
              depots={depots}
              shelters={shelters}
              roads={result.road_segments}
              recommendedRoutes={result.recommended_routes}
              highlightedRouteId={highlightedRouteId}
              focusDistrict={focusDistrict}
              heightClass="h-[540px]"
            />
          </div>

          {/* Compact Route Performance KPIs */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <MetricCard
              label="QAOA Mean Corridor Risk"
              value={`${result.summary_metrics.qaoa_avg_risk_score} / 100`}
              tone="teal"
              subtext={`Classical Dijkstra: ${result.summary_metrics.classical_avg_risk_score} / 100`}
            />
            <MetricCard
              label="Blocked Road Exposures"
              value={`${result.summary_metrics.qaoa_blocked_exposures} Routes`}
              tone={result.summary_metrics.qaoa_blocked_exposures > 0 ? 'critical' : 'forest'}
              subtext={`Classical shortest-path: ${result.summary_metrics.classical_blocked_exposures} exposed`}
            />
            <MetricCard
              label="Estimated Evacuation Travel Time"
              value={`${result.summary_metrics.qaoa_avg_travel_time_min} min`}
              subtext={`Classical avg: ${result.summary_metrics.classical_avg_travel_time_min} min`}
            />
            <MetricCard
              label="Flooded / Blocked Segments"
              value={`${result.summary_metrics.blocked_roads_count} Blocked · ${result.summary_metrics.damaged_or_waterlogged_count} Flooded`}
              tone="critical"
              subtext={`Across ${result.summary_metrics.total_road_segments} modelled segments`}
            />
          </div>

          {/* Recommended Evacuation Corridors Table */}
          <SectionCard
            title="QAOA Recommended Safe Evacuation Corridors"
            subtitle="Click any corridor row to highlight its route on the OpenStreetMap map above"
            noPadding
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#D9DFD8] bg-[#ECEEE9] font-semibold text-[#202A28]">
                  <tr>
                    <th className="px-4 py-3">Origin District</th>
                    <th className="px-4 py-3">Safe Inland Hub</th>
                    <th className="px-4 py-3">Corridor Path</th>
                    <th className="px-4 py-3 text-right">Distance</th>
                    <th className="px-4 py-3 text-right">Est. Travel</th>
                    <th className="px-4 py-3 text-right">Max Flood</th>
                    <th className="px-4 py-3 text-right">Risk Score</th>
                    <th className="px-4 py-3">Safety Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEEE9]">
                  {filteredRoutes.map((rt) => {
                    const selected = highlightedRouteId === rt.route_id;
                    return (
                      <tr
                        key={rt.route_id}
                        onClick={() => setHighlightedRouteId(selected ? null : rt.route_id)}
                        className={`cursor-pointer transition-colors ${
                          selected ? 'bg-[#E9F4F2]' : 'hover:bg-[#F7F7F2]'
                        }`}
                      >
                        <td className="px-4 py-2.5">
                          <div className="font-semibold text-[#202A28]">{rt.district}</div>
                          <div className="text-[11px]">
                            <RiskText level={rt.severity_level} />
                          </div>
                        </td>
                        <td className="px-4 py-2.5 font-semibold text-[#173D35]">
                          {rt.destination_hub}
                        </td>
                        <td className="px-4 py-2.5 text-[#4E5C58]">{rt.via_nodes}</td>
                        <td className="font-mono-tabular px-4 py-2.5 text-right">
                          {rt.total_distance_km} km
                        </td>
                        <td className="font-mono-tabular px-4 py-2.5 text-right font-medium">
                          {rt.estimated_travel_time_min} min
                        </td>
                        <td className="font-mono-tabular px-4 py-2.5 text-right">
                          {rt.max_flood_depth_m} m
                        </td>
                        <td
                          className={`font-mono-tabular px-4 py-2.5 text-right font-semibold ${
                            rt.route_risk_score >= 60
                              ? 'text-[#B84A42]'
                              : rt.route_risk_score >= 35
                                ? 'text-[#A66F20]'
                                : 'text-[#2D6A4F]'
                          }`}
                        >
                          {rt.route_risk_score}
                        </td>
                        <td className="px-4 py-2.5">
                          <StatusLabel status={rt.safety_status} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </SectionCard>

          {/* Road Network Flood & Accessibility Audit */}
          <SectionCard
            title={`Road Network Condition Audit (${filteredRoads.length} Segments)`}
            action={
              <div className="flex items-center gap-1 rounded bg-[#ECEEE9] p-1">
                {CONDITION_FILTERS.map((cond) => (
                  <button
                    key={cond}
                    type="button"
                    onClick={() => setConditionFilter(cond)}
                    className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                      conditionFilter === cond
                        ? 'bg-white text-[#173D35] shadow-xs'
                        : 'text-[#64716D] hover:text-[#202A28]'
                    }`}
                  >
                    {cond}
                  </button>
                ))}
              </div>
            }
            noPadding
          >
            <div className="max-h-[340px] overflow-auto">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 border-b border-[#D9DFD8] bg-[#ECEEE9] font-semibold text-[#202A28]">
                  <tr>
                    <th className="px-4 py-2.5">Road ID &amp; Corridor</th>
                    <th className="px-4 py-2.5">Segment</th>
                    <th className="px-4 py-2.5">Condition</th>
                    <th className="px-4 py-2.5 text-right">Flood Depth</th>
                    <th className="px-4 py-2.5 text-right">Distance</th>
                    <th className="px-4 py-2.5 text-right">Travel Time</th>
                    <th className="px-4 py-2.5">Vehicle Access</th>
                    <th className="px-4 py-2.5">Bridge</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEEE9]">
                  {filteredRoads.map((r) => (
                    <tr key={r.road_id} className="hover:bg-[#F7F7F2]">
                      <td className="px-4 py-2.5">
                        <div className="font-mono-tabular font-semibold text-[#173D35]">
                          {r.road_id}
                        </div>
                        <div className="text-[11px] text-[#64716D]">{r.corridor_name}</div>
                      </td>
                      <td className="px-4 py-2.5 font-medium text-[#202A28]">
                        {r.start_location} &rarr; {r.end_location}
                      </td>
                      <td className="px-4 py-2.5">
                        <StatusLabel status={r.road_condition} />
                      </td>
                      <td className="font-mono-tabular px-4 py-2.5 text-right font-medium">
                        {r.flood_depth_m} m
                      </td>
                      <td className="font-mono-tabular px-4 py-2.5 text-right">
                        {r.distance_km} km
                      </td>
                      <td className="font-mono-tabular px-4 py-2.5 text-right">
                        {r.estimated_travel_time_min} min
                      </td>
                      <td className="px-4 py-2.5 text-[#4E5C58]">{r.vehicle_accessibility}</td>
                      <td className="px-4 py-2.5">
                        <StatusLabel status={r.bridge_status ?? 'Operational'} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionCard>
        </>
      )}
    </div>
  );
}
