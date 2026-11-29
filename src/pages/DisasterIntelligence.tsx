import { useEffect, useMemo, useState } from 'react';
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
import {
  DSSAP_COLORS,
  EmptyState,
  ErrorState,
  LoadingState,
  MetricCard,
  RiskText,
  SectionCard,
} from '../components/dssap/DesignSystem';
import { aegisApi } from '../services/api';
import type { DisasterIntelligenceResponse, ScenarioSummary } from '../types/aegis';

interface DisasterIntelligenceProps {
  scenarioId: string;
  scenarios: ScenarioSummary[];
  onSelectScenario: (scenarioId: string) => void;
}

export function DisasterIntelligence({
  scenarioId,
  scenarios,
  onSelectScenario,
}: DisasterIntelligenceProps) {
  const [data, setData] = useState<DisasterIntelligenceResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedDistrict, setSelectedDistrict] = useState<string>('All');
  const [selectedMandal, setSelectedMandal] = useState<string>('All');
  const [riskBandFilter, setRiskBandFilter] = useState<string>('All');

  const fetchIntelligence = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await aegisApi.getMlIntelligence(scenarioId);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Disaster Intelligence data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setSelectedDistrict('All');
    setSelectedMandal('All');
    setRiskBandFilter('All');
    void fetchIntelligence();
  }, [scenarioId]);

  const districts = useMemo(
    () => (data ? ['All', ...data.records.map((r) => r.district)] : ['All']),
    [data],
  );

  const mandals = useMemo(() => {
    if (!data) return ['All'];
    const base =
      selectedDistrict === 'All'
        ? data.records
        : data.records.filter((r) => r.district === selectedDistrict);
    return ['All', ...base.map((r) => r.mandal_zone)];
  }, [data, selectedDistrict]);

  const filteredRecords = useMemo(() => {
    if (!data) return [];
    return data.records.filter((r) => {
      if (selectedDistrict !== 'All' && r.district !== selectedDistrict) return false;
      if (selectedMandal !== 'All' && r.mandal_zone !== selectedMandal) return false;
      if (riskBandFilter !== 'All' && r.ml_predicted_severity !== riskBandFilter) return false;
      return true;
    });
  }, [data, selectedDistrict, selectedMandal, riskBandFilter]);

  if (loading && !data) {
    return (
      <LoadingState label="Running Scikit-learn Disaster Risk Intelligence models across Andhra Pradesh..." />
    );
  }
  if (error && !data) {
    return <ErrorState message={error} onRetry={fetchIntelligence} />;
  }
  if (!data) return null;

  const avgRisk =
    filteredRecords.length > 0
      ? (
          filteredRecords.reduce((acc, r) => acc + r.risk_score, 0) / filteredRecords.length
        ).toFixed(1)
      : '0.0';
  const maxRain =
    filteredRecords.length > 0
      ? Math.max(...filteredRecords.map((r) => r.rainfall_mm)).toFixed(1)
      : '0.0';
  const maxWind =
    filteredRecords.length > 0
      ? Math.max(...filteredRecords.map((r) => r.wind_speed_kmph)).toFixed(1)
      : '0.0';
  const maxWater =
    filteredRecords.length > 0
      ? Math.max(...filteredRecords.map((r) => r.river_water_level_m)).toFixed(2)
      : '0.00';
  const totalPredShelter = filteredRecords.reduce(
    (acc, r) => acc + r.ml_predicted_shelter_demand,
    0,
  );
  const avgInfraVuln =
    filteredRecords.length > 0
      ? (
          filteredRecords.reduce((acc, r) => acc + r.infrastructure_vulnerability, 0) /
          filteredRecords.length
        ).toFixed(1)
      : '0.0';

  const districtChartData = filteredRecords.map((r) => ({
    district: r.district.slice(0, 8),
    riskScore: r.risk_score,
    rainfall: r.rainfall_mm,
    wind: r.wind_speed_kmph,
    waterLevelCm: Math.round(r.river_water_level_m * 100),
    affected: r.affected_population,
    predictedShelter: r.ml_predicted_shelter_demand,
    infraVuln: r.infrastructure_vulnerability,
  }));

  return (
    <div className="space-y-6">
      {/* Filter Control Panel */}
      <div className="rounded-md border border-[#D9DFD8] bg-white p-5">
        <div className="flex flex-col justify-between gap-4 xl:flex-row xl:items-end">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#64716D]">
              <span className="font-semibold text-[#173D35]">Scikit-learn Risk Intelligence</span>
              <span aria-hidden="true">&middot;</span>
              <span>{data.scenario_id}</span>
              <span aria-hidden="true">&middot;</span>
              <span className="text-[#A66F20]">Synthetic Demonstration Data</span>
            </div>
            <h2 className="mt-1 text-xl font-bold text-[#202A28]">
              Andhra Pradesh Disaster Risk &amp; ML Prediction Analysis
            </h2>
            <p className="mt-1 text-xs text-[#64716D]">
              Filter by disaster scenario type, Andhra Pradesh district, coastal mandal/zone, or ML-predicted risk class.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="block text-[11px] font-medium text-[#64716D]">
                Disaster Type / Scenario
              </label>
              <select
                value={scenarioId}
                onChange={(e) => onSelectScenario(e.target.value)}
                className="mt-1 w-full rounded border border-[#D9DFD8] bg-[#F7F7F2] px-2.5 py-2 text-xs font-medium text-[#202A28]"
              >
                {scenarios.map((s) => (
                  <option key={s.scenario_id} value={s.scenario_id}>
                    {s.disaster_type} ({s.scenario_id})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#64716D]">District</label>
              <select
                value={selectedDistrict}
                onChange={(e) => {
                  setSelectedDistrict(e.target.value);
                  setSelectedMandal('All');
                }}
                className="mt-1 w-full rounded border border-[#D9DFD8] bg-white px-2.5 py-2 text-xs font-medium text-[#202A28]"
              >
                {districts.map((d) => (
                  <option key={d} value={d}>
                    {d === 'All' ? 'All Coastal Districts' : d}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#64716D]">
                Mandal / Coastal Zone
              </label>
              <select
                value={selectedMandal}
                onChange={(e) => setSelectedMandal(e.target.value)}
                className="mt-1 w-full rounded border border-[#D9DFD8] bg-white px-2.5 py-2 text-xs font-medium text-[#202A28]"
              >
                {mandals.map((m) => (
                  <option key={m} value={m}>
                    {m === 'All' ? 'All Mandals / Zones' : m}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#64716D]">
                ML Predicted Risk Band
              </label>
              <select
                value={riskBandFilter}
                onChange={(e) => setRiskBandFilter(e.target.value)}
                className="mt-1 w-full rounded border border-[#D9DFD8] bg-white px-2.5 py-2 text-xs font-medium text-[#202A28]"
              >
                {['All', 'Critical', 'High', 'Moderate', 'Low'].map((band) => (
                  <option key={band} value={band}>
                    {band === 'All' ? 'All Risk Bands' : band}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* 6 Core Physical & ML Metrics */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
        <MetricCard label="Mean Risk Score" value={`${avgRisk} / 100`} tone="forest" />
        <MetricCard label="Peak Rainfall" value={`${maxRain} mm`} tone="teal" />
        <MetricCard label="Peak Wind Speed" value={`${maxWind} km/h`} tone="amber" />
        <MetricCard label="Peak River / Flood Level" value={`${maxWater} m`} tone="critical" />
        <MetricCard
          label="ML Predicted Shelter Demand"
          value={totalPredShelter.toLocaleString()}
          tone="forest"
          subtext="Out-of-fold regression"
        />
        <MetricCard
          label="Infrastructure Vulnerability"
          value={`${avgInfraVuln} / 100`}
          tone="amber"
          subtext="Road & bridge exposure"
        />
      </div>

      {/* Charts Grid (5 Analytical Charts) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <SectionCard
          title="District Risk Score &amp; Infrastructure Vulnerability"
          subtitle="Composite risk score vs adjacent road network vulnerability (0–100)"
        >
          <div className="h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={districtChartData} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#ECEEE9" />
                <XAxis dataKey="district" tick={{ fontSize: 11, fill: '#64716D' }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64716D' }} />
                <Tooltip contentStyle={{ borderRadius: 6, borderColor: '#D9DFD8', fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="riskScore" name="Disaster Risk Score" fill={DSSAP_COLORS.forest} radius={[3, 3, 0, 0]} />
                <Bar dataKey="infraVuln" name="Infrastructure Vulnerability" fill={DSSAP_COLORS.amber} radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>

        <SectionCard
          title="Rainfall (mm) &amp; Wind Speed (km/h) Analysis"
          subtitle="District meteorological exposure across selected filters"
        >
          <div className="h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={districtChartData} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#ECEEE9" />
                <XAxis dataKey="district" tick={{ fontSize: 11, fill: '#64716D' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64716D' }} />
                <Tooltip contentStyle={{ borderRadius: 6, borderColor: '#D9DFD8', fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Line type="monotone" dataKey="rainfall" name="Rainfall (mm)" stroke={DSSAP_COLORS.teal} strokeWidth={2.2} />
                <Line type="monotone" dataKey="wind" name="Wind Speed (km/h)" stroke={DSSAP_COLORS.critical} strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>

        <SectionCard
          title="Population Exposure vs ML Predicted Shelter Demand"
          subtitle="Observed affected population compared with ML-predicted emergency shelter demand"
        >
          <div className="h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={districtChartData} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#ECEEE9" />
                <XAxis dataKey="district" tick={{ fontSize: 11, fill: '#64716D' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64716D' }} />
                <Tooltip contentStyle={{ borderRadius: 6, borderColor: '#D9DFD8', fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="affected" name="Affected Population" fill={DSSAP_COLORS.forest} radius={[3, 3, 0, 0]} />
                <Bar dataKey="predictedShelter" name="ML Predicted Shelter Demand" fill={DSSAP_COLORS.teal} radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>

        <SectionCard
          title="Disaster Type Distribution &amp; Multi-Event Trend"
          subtitle="Cross-scenario average risk score and peak flood levels across Andhra Pradesh events"
        >
          <div className="h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data.historical_scenario_trends.map((t) => ({
                  scenario: t.scenario_id,
                  avgRisk: t.avg_risk_score,
                  avgRain: t.avg_rainfall_mm,
                }))}
                margin={{ top: 8, right: 12, left: 0, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#ECEEE9" />
                <XAxis dataKey="scenario" tick={{ fontSize: 11, fill: '#64716D' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64716D' }} />
                <Tooltip contentStyle={{ borderRadius: 6, borderColor: '#D9DFD8', fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="avgRain" name="Mean Rainfall (mm)" fill={DSSAP_COLORS.teal} radius={[3, 3, 0, 0]} />
                <Bar dataKey="avgRisk" name="Mean Risk Score" fill={DSSAP_COLORS.amber} radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>
      </div>

      {/* Detailed District & Mandal Risk-Analysis Table */}
      <SectionCard
        title="District &amp; Mandal Risk Analysis Table (Observed vs ML Predicted)"
        subtitle="Distinguishes observed synthetic baseline inputs from out-of-fold Scikit-learn ML predictions"
        noPadding
      >
        {filteredRecords.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No matching district or mandal records"
              description="Reset the district, mandal, or predicted risk filter to inspect all Andhra Pradesh records."
              actionLabel="Reset Filters"
              onAction={() => {
                setSelectedDistrict('All');
                setSelectedMandal('All');
                setRiskBandFilter('All');
              }}
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#D9DFD8] bg-[#ECEEE9] font-semibold text-[#202A28]">
                <tr>
                  <th className="px-4 py-3">District / Mandal</th>
                  <th className="px-4 py-3">Disaster Type</th>
                  <th className="px-4 py-3">Observed Risk</th>
                  <th className="px-4 py-3">ML Predicted Risk</th>
                  <th className="px-4 py-3 text-right">Risk Score</th>
                  <th className="px-4 py-3 text-right">Rain / Wind / Water</th>
                  <th className="px-4 py-3 text-right">Hist. High-Risk</th>
                  <th className="px-4 py-3 text-right">Affected Pop.</th>
                  <th className="px-4 py-3 text-right">ML Pred. Shelter Demand</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEEE9]">
                {filteredRecords.map((r) => (
                  <tr key={r.zone_id} className="hover:bg-[#F7F7F2]">
                    <td className="px-4 py-2.5">
                      <div className="font-semibold text-[#202A28]">{r.district}</div>
                      <div className="text-[11px] text-[#64716D]">{r.mandal_zone}</div>
                    </td>
                    <td className="px-4 py-2.5 text-[#4E5C58]">{r.disaster_type}</td>
                    <td className="px-4 py-2.5">
                      <RiskText level={r.observed_severity} />
                    </td>
                    <td className="px-4 py-2.5">
                      <RiskText level={r.ml_predicted_severity} />
                      <span className="font-mono-tabular ml-1.5 text-[11px] text-[#64716D]">
                        ({r.ml_confidence_pct}%)
                      </span>
                    </td>
                    <td className="font-mono-tabular px-4 py-2.5 text-right font-semibold text-[#202A28]">
                      {r.risk_score.toFixed(1)}
                    </td>
                    <td className="font-mono-tabular px-4 py-2.5 text-right text-[#4E5C58]">
                      {r.rainfall_mm}mm · {r.wind_speed_kmph}km/h · {r.river_water_level_m}m
                    </td>
                    <td className="font-mono-tabular px-4 py-2.5 text-right">
                      {r.historical_high_risk_events} / 4 events
                    </td>
                    <td className="font-mono-tabular px-4 py-2.5 text-right">
                      {r.affected_population.toLocaleString()}
                    </td>
                    <td className="font-mono-tabular px-4 py-2.5 text-right font-semibold text-[#173D35]">
                      {r.ml_predicted_shelter_demand.toLocaleString()}
                      <span className="block text-[10px] font-normal text-[#64716D]">
                        obs: {r.observed_shelter_demand.toLocaleString()}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      {/* Methodology Explanation */}
      <SectionCard
        title="How DSSAP Generates Machine Learning Risk Predictions"
        subtitle="Transparent distinction between observed scenario features and Scikit-learn model outputs"
      >
        <div className="grid grid-cols-1 gap-5 text-xs leading-relaxed text-[#4E5C58] md:grid-cols-3">
          <div>
            <p className="font-semibold text-[#173D35]">1. Classification Model</p>
            <p className="mt-1">{data.ml_methodology.classifier}</p>
            <p className="mt-1.5 text-[#64716D]">
              Predicts district risk band (Low / Moderate / High / Critical) using out-of-fold
              stratified cross-validation so no record is evaluated on itself.
            </p>
          </div>
          <div>
            <p className="font-semibold text-[#173D35]">2. Regression Models</p>
            <p className="mt-1">{data.ml_methodology.regressor}</p>
            <p className="mt-1.5 text-[#64716D]">
              Estimates required shelter capacity (persons) and response latency (minutes) from
              meteorological, inundation, and demographic exposure features.
            </p>
          </div>
          <div>
            <p className="font-semibold text-[#173D35]">3. Feature Set &amp; Data Scope</p>
            <p className="mt-1 font-mono-tabular text-[11px] text-[#202A28]">
              {data.ml_methodology.features_used.join(', ')}
            </p>
            <p className="mt-1.5 text-[#64716D]">{data.ml_methodology.note}</p>
          </div>
        </div>
      </SectionCard>
    </div>
  );
}
