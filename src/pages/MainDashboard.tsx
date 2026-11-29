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
import { ArrowRight, RefreshCw } from 'lucide-react';
import { CoastalAndhraMap } from '../components/CoastalAndhraMap';
import {
  DSSAP_COLORS,
  ErrorState,
  LoadingState,
  MetricCard,
  RiskText,
  SectionCard,
} from '../components/dssap/DesignSystem';
import { aegisApi } from '../services/api';
import type {
  MonitoringResponse,
  NavPageId,
  OverviewResponse,
  ScenarioSummary,
} from '../types/aegis';

interface MainDashboardProps {
  scenarioId: string;
  scenarios: ScenarioSummary[];
  onSelectScenario: (scenarioId: string) => void;
  onNavigate: (page: NavPageId) => void;
}

const QUICK_ACCESS_ITEMS: { title: string; detail: string; target: NavPageId }[] = [
  {
    title: 'Disaster Intelligence',
    detail: 'ML risk predictions & mandal exposure',
    target: 'intelligence',
  },
  {
    title: 'Quantum Optimization',
    detail: 'QUBO/QAOA circuit & classical baseline',
    target: 'quantum',
  },
  {
    title: 'Evacuation Planning',
    detail: 'OpenStreetMap flood & safe corridors',
    target: 'evacuation',
  },
  {
    title: 'Shelter Management',
    detail: 'Capacity, safety & occupancy directory',
    target: 'shelters',
  },
  {
    title: 'Resource Management',
    detail: 'Warehouse stock & shortage dispatch',
    target: 'resources',
  },
];

export function MainDashboard({
  scenarioId,
  scenarios,
  onSelectScenario,
  onNavigate,
}: MainDashboardProps) {
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [monitoring, setMonitoring] = useState<MonitoringResponse | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = async () => {
    setLoading(true);
    setError(null);
    try {
      const [ovRes, monRes] = await Promise.all([
        aegisApi.getOverview(scenarioId),
        aegisApi.getMonitoring(scenarioId),
      ]);
      setOverview(ovRes);
      setMonitoring(monRes);
      setLastUpdated(
        new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load DSSAP dashboard telemetry');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDashboard();
  }, [scenarioId]);

  if (loading && !overview) {
    return <LoadingState label="Loading DSSAP Main Dashboard across Andhra Pradesh..." />;
  }
  if (error && !overview) {
    return <ErrorState message={error} onRetry={loadDashboard} />;
  }
  if (!overview) return null;

  const { kpis, scenario } = overview;
  const highRiskDistricts = overview.districts.filter(
    (d) => d.severity_level === 'Critical' || d.severity_level === 'High',
  ).length;
  const shortageCategories = overview.resource_totals.filter(
    (r) => r.available_quantity < r.estimated_demand,
  ).length;

  // Derived visualization datasets (100% backend-driven)
  const riskAndRainData = overview.districts.map((d) => ({
    district: d.district.slice(0, 7),
    riskScore: d.composite_severity_score,
    rainfall: d.rainfall_mm,
    wind: d.wind_speed_kmph,
    affected: d.affected_population,
  }));

  const populationExposureData = (monitoring?.districts ?? []).map((d) => ({
    district: d.district.slice(0, 7),
    affected: d.affected_population,
    vulnerable: d.vulnerable_population,
  }));

  const shelterOccupancyData = overview.map_data.shelters.slice(0, 10).map((s) => ({
    shelter: s.shelter_id,
    occupied: Math.max(0, s.total_capacity - s.available_capacity),
    available: s.available_capacity,
  }));

  const resourceAvailabilityData = overview.resource_totals.map((r) => ({
    name: r.resource_type.replace(' Packets', '').replace('Drinking ', ''),
    supplyRatioPct: Math.min(200, r.supply_ratio_pct),
  }));

  const scenarioPatternData = scenarios.map((s) => ({
    scenario: s.scenario_id,
    avgRisk: s.avg_severity_score,
    peakRain: s.peak_rainfall_mm,
    exposedK: Number((s.total_affected_population / 1000).toFixed(1)),
  }));

  return (
    <div className="space-y-6">
      {/* Top Executive Briefing Strip */}
      <div className="flex flex-col justify-between gap-4 rounded-md border border-[#D9DFD8] bg-white p-5 lg:flex-row lg:items-center">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#64716D]">
            <span className="font-mono-tabular font-semibold text-[#173D35]">
              {scenario.scenario_id}
            </span>
            <span aria-hidden="true">&middot;</span>
            <span>{scenario.disaster_type}</span>
            <span aria-hidden="true">&middot;</span>
            <span className="font-medium text-[#A66F20]">Simulated Scenario Data</span>
            {lastUpdated && (
              <>
                <span aria-hidden="true">&middot;</span>
                <span className="font-mono-tabular">Last updated {lastUpdated}</span>
              </>
            )}
          </div>
          <h2 className="mt-1 text-xl font-bold text-[#202A28]">{scenario.scenario_name}</h2>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <select
            aria-label="Select Disaster Scenario"
            value={scenarioId}
            onChange={(e) => onSelectScenario(e.target.value)}
            className="rounded border border-[#D9DFD8] bg-[#F7F7F2] px-3 py-2 text-xs font-medium text-[#202A28]"
          >
            {scenarios.map((s) => (
              <option key={s.scenario_id} value={s.scenario_id}>
                {s.scenario_id} · {s.scenario_name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={loadDashboard}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded border border-[#D9DFD8] bg-white px-3.5 py-2 text-xs font-medium text-[#202A28] hover:bg-[#ECEEE9] disabled:opacity-50 whitespace-nowrap"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => onNavigate('quantum')}
            className="inline-flex items-center gap-1.5 rounded bg-[#173D35] px-4 py-2 text-xs font-semibold text-[#F7F7F2] hover:bg-[#112F29] whitespace-nowrap"
          >
            Quantum Optimization
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {error && <ErrorState message={error} onRetry={loadDashboard} />}

      {/* 5 Key Operational Metrics */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <MetricCard
          label="Total Affected Population"
          value={kpis.total_affected_population.toLocaleString()}
          subtext={`Vulnerable: ${kpis.total_vulnerable_population.toLocaleString()}`}
        />
        <MetricCard
          label="High-Risk Districts"
          value={`${highRiskDistricts} / ${kpis.total_districts_monitored}`}
          tone={highRiskDistricts > 0 ? 'critical' : 'forest'}
          subtext={`${kpis.critical_districts_count} Critical · ${kpis.blocked_roads_count} Blocked roads`}
        />
        <MetricCard
          label="Available Shelter Capacity"
          value={kpis.available_shelter_capacity.toLocaleString()}
          tone="teal"
          subtext={`${kpis.active_shelters_count}/${kpis.total_shelters_count} operational shelters`}
        />
        <MetricCard
          label="Resource Shortage Categories"
          value={shortageCategories > 0 ? `${shortageCategories} Alert` : '0 Deficit'}
          tone={shortageCategories > 0 ? 'amber' : 'forest'}
          subtext={`${kpis.total_resource_depots} active supply warehouses`}
        />
        <MetricCard
          label="Active Disaster Scenarios"
          value={scenarios.length || 4}
          tone="forest"
          subtext={`Avg response: ${kpis.avg_response_time_min} min`}
        />
      </div>

      {/* Quick Access Navigation Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {QUICK_ACCESS_ITEMS.map((item) => (
          <button
            key={item.target}
            type="button"
            onClick={() => onNavigate(item.target)}
            className="flex items-center justify-between rounded-md border border-[#D9DFD8] bg-white px-4 py-3 text-left transition-colors hover:border-[#173D35] hover:bg-[#F7F7F2]"
          >
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-[#173D35]">{item.title}</p>
              <p className="mt-0.5 truncate text-[11px] text-[#64716D]">{item.detail}</p>
            </div>
            <ArrowRight className="ml-2 h-3.5 w-3.5 shrink-0 text-[#31877D]" />
          </button>
        ))}
      </div>

      {/* Geographical Section + Recent Simulated Alerts */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="xl:col-span-8">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-base font-semibold text-[#202A28]">
              Andhra Pradesh Operational Risk &amp; Shelter Map
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('evacuation')}
              className="text-xs font-semibold text-[#173D35] hover:text-[#31877D]"
            >
              Open Full Evacuation Map &rarr;
            </button>
          </div>
          <CoastalAndhraMap
            districts={overview.districts}
            depots={overview.map_data.depots}
            shelters={overview.map_data.shelters}
            roads={overview.map_data.roads}
            recommendedRoutes={overview.map_data.recommended_routes}
            heightClass="h-[430px]"
          />
        </div>

        <div className="xl:col-span-4">
          <SectionCard
            title="Recent Simulated Alerts"
            subtitle={`${overview.alerts.length} threshold notices · ${scenario.disaster_type}`}
            noPadding
          >
            <div className="max-h-[438px] divide-y divide-[#ECEEE9] overflow-y-auto px-5">
              {overview.alerts.length === 0 ? (
                <p className="py-8 text-xs text-[#64716D]">
                  No critical threshold alerts recorded for this scenario.
                </p>
              ) : (
                overview.alerts.map((alert) => (
                  <div key={alert.id} className="py-3.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold">
                        <RiskText level={alert.severity === 'Warning' ? 'Moderate' : alert.severity} />
                        <span className="text-[#64716D]"> · {alert.category}</span>
                      </span>
                      <span className="font-mono-tabular text-[11px] text-[#64716D]">
                        {lastUpdated || 'Simulated'}
                      </span>
                    </div>
                    <p className="mt-1 text-xs font-medium text-[#202A28]">
                      {alert.location} · {scenario.disaster_type}
                    </p>
                    <p className="mt-0.5 text-xs leading-relaxed text-[#64716D]">{alert.message}</p>
                  </div>
                ))
              )}
            </div>
          </SectionCard>
        </div>
      </div>

      {/* Data Visualizations Grid (6 Backend-Connected Charts) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <SectionCard
          title="District-Wise Disaster Risk Score"
          subtitle="Composite normalized hazard score (0–100) across Andhra Pradesh districts"
        >
          <div className="h-[245px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={riskAndRainData} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#ECEEE9" />
                <XAxis dataKey="district" tick={{ fontSize: 11, fill: '#64716D' }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64716D' }} />
                <Tooltip contentStyle={{ borderRadius: 6, borderColor: '#D9DFD8', fontSize: 12 }} />
                <Bar
                  dataKey="riskScore"
                  name="Composite Risk Score"
                  fill={DSSAP_COLORS.forest}
                  radius={[3, 3, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>

        <SectionCard
          title="Rainfall (mm) &amp; Wind Intensity (km/h)"
          subtitle="Meteorological exposure by district for selected scenario"
        >
          <div className="h-[245px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={riskAndRainData} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#ECEEE9" />
                <XAxis dataKey="district" tick={{ fontSize: 11, fill: '#64716D' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64716D' }} />
                <Tooltip contentStyle={{ borderRadius: 6, borderColor: '#D9DFD8', fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="rainfall" name="Rainfall (mm)" fill={DSSAP_COLORS.teal} radius={[3, 3, 0, 0]} />
                <Bar dataKey="wind" name="Wind (km/h)" fill={DSSAP_COLORS.amber} radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>

        <SectionCard
          title="Population Exposure (Affected vs Vulnerable)"
          subtitle="Estimated coastal residents and priority evacuation cohorts"
        >
          <div className="h-[245px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={populationExposureData}
                margin={{ top: 8, right: 12, left: 0, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#ECEEE9" />
                <XAxis dataKey="district" tick={{ fontSize: 11, fill: '#64716D' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64716D' }} />
                <Tooltip contentStyle={{ borderRadius: 6, borderColor: '#D9DFD8', fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="affected" name="Total Affected" fill={DSSAP_COLORS.forest} radius={[3, 3, 0, 0]} />
                <Bar dataKey="vulnerable" name="Vulnerable Cohort" fill={DSSAP_COLORS.critical} radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>

        <SectionCard
          title="Shelter Occupancy vs Available Capacity"
          subtitle="Baseline bed utilisation across regional cyclone shelters"
        >
          <div className="h-[245px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={shelterOccupancyData}
                margin={{ top: 8, right: 12, left: 0, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#ECEEE9" />
                <XAxis dataKey="shelter" tick={{ fontSize: 11, fill: '#64716D' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64716D' }} />
                <Tooltip contentStyle={{ borderRadius: 6, borderColor: '#D9DFD8', fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="occupied" stackId="a" name="Occupied" fill={DSSAP_COLORS.amber} />
                <Bar dataKey="available" stackId="a" name="Available" fill={DSSAP_COLORS.teal} radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>

        <SectionCard
          title="Resource Availability vs Scenario Demand (%)"
          subtitle="Pre-positioned supply coverage across all 6 emergency categories"
        >
          <div className="h-[245px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={resourceAvailabilityData}
                margin={{ top: 8, right: 12, left: 0, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#ECEEE9" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64716D' }} />
                <YAxis unit="%" tick={{ fontSize: 11, fill: '#64716D' }} />
                <Tooltip contentStyle={{ borderRadius: 6, borderColor: '#D9DFD8', fontSize: 12 }} />
                <Bar
                  dataKey="supplyRatioPct"
                  name="Supply-to-Demand Ratio (%)"
                  fill={DSSAP_COLORS.teal}
                  radius={[3, 3, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>

        <SectionCard
          title="Multi-Scenario Historical &amp; Simulated Patterns"
          subtitle="Comparative rainfall intensity and exposure across all 4 Andhra Pradesh scenarios"
        >
          <div className="h-[245px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={scenarioPatternData}
                margin={{ top: 8, right: 12, left: 0, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#ECEEE9" />
                <XAxis dataKey="scenario" tick={{ fontSize: 11, fill: '#64716D' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64716D' }} />
                <Tooltip contentStyle={{ borderRadius: 6, borderColor: '#D9DFD8', fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Line
                  type="monotone"
                  dataKey="peakRain"
                  name="Peak Rainfall (mm)"
                  stroke={DSSAP_COLORS.forest}
                  strokeWidth={2}
                />
                <Line
                  type="monotone"
                  dataKey="exposedK"
                  name="Exposed Population (k)"
                  stroke={DSSAP_COLORS.critical}
                  strokeWidth={2}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>
      </div>
    </div>
  );
}
