import { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowUpDown, Play, Search } from 'lucide-react';
import {
  DSSAP_COLORS,
  EmptyState,
  ErrorState,
  LoadingState,
  MetricCard,
  RiskText,
  SectionCard,
  StatusLabel,
} from '../components/dssap/DesignSystem';
import { aegisApi } from '../services/api';
import type { ShelterOptimizationResponse } from '../types/aegis';

interface ShelterManagementProps {
  scenarioId: string;
}

type SortKey = 'total_capacity' | 'remaining_capacity' | 'safety_rating' | 'utilization_pct' | 'shelter_id';

function deriveWaterReadiness(accessibilityStatus: string, powerBackup: string): string {
  if (accessibilityStatus === 'Blocked') return 'Restricted (Supply Cut)';
  if (accessibilityStatus === 'Operational' && powerBackup === 'Yes') return 'Potable Reserve Active';
  return 'Tanker Support Required';
}

export function ShelterManagement({ scenarioId }: ShelterManagementProps) {
  const [data, setData] = useState<ShelterOptimizationResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pLayers, setPLayers] = useState(2);
  const [shots, setShots] = useState(1024);

  const [searchQuery, setSearchQuery] = useState('');
  const [districtFilter, setDistrictFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [sortBy, setSortBy] = useState<SortKey>('utilization_pct');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [selectedShelterId, setSelectedShelterId] = useState<string | null>(null);

  const runShelterLoad = async (depth = pLayers, numShots = shots) => {
    setLoading(true);
    setError(null);
    try {
      const res = await aegisApi.optimizeShelters({
        scenario_id: scenarioId,
        p_layers: depth,
        shots: numShots,
      });
      setData(res);
      if (res.shelters.length > 0) {
        setSelectedShelterId((prev) =>
          prev && res.shelters.some((s) => s.shelter_id === prev)
            ? prev
            : res.shelters[0].shelter_id,
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load shelter management data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void runShelterLoad(pLayers, shots);
  }, [scenarioId]);

  const districts = useMemo(() => {
    if (!data) return ['All'];
    return ['All', ...Array.from(new Set(data.shelters.map((s) => s.district))).sort()];
  }, [data]);

  const statuses = useMemo(() => {
    if (!data) return ['All'];
    return ['All', ...Array.from(new Set(data.shelters.map((s) => s.accessibility_status)))];
  }, [data]);

  const filteredShelters = useMemo(() => {
    if (!data) return [];
    const q = searchQuery.trim().toLowerCase();
    const list = data.shelters.filter((s) => {
      if (districtFilter !== 'All' && s.district !== districtFilter) return false;
      if (statusFilter !== 'All' && s.accessibility_status !== statusFilter) return false;
      if (q) {
        const hay = `${s.shelter_id} ${s.shelter_name} ${s.district} ${s.accessibility_status}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      let diff = 0;
      if (sortBy === 'shelter_id') {
        diff = a.shelter_id.localeCompare(b.shelter_id);
      } else {
        diff = a[sortBy] - b[sortBy];
      }
      return sortDir === 'asc' ? diff : -diff;
    });
  }, [data, searchQuery, districtFilter, statusFilter, sortBy, sortDir]);

  const selectedShelter = useMemo(() => {
    if (!data || !selectedShelterId) return null;
    return data.shelters.find((s) => s.shelter_id === selectedShelterId) ?? null;
  }, [data, selectedShelterId]);

  const selectedShelterAssignments = useMemo(() => {
    if (!data || !selectedShelterId) return [];
    return data.assignments.filter((a) => a.assigned_shelter_id === selectedShelterId);
  }, [data, selectedShelterId]);

  const toggleSort = (key: SortKey) => {
    if (sortBy === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(key);
      setSortDir(key === 'shelter_id' ? 'asc' : 'desc');
    }
  };

  if (loading && !data) {
    return <LoadingState label="Computing shelter capacity matrix and QAOA shelter allocations..." />;
  }

  if (error && !data) {
    return <ErrorState message={error} onRetry={() => runShelterLoad()} />;
  }

  if (!data) return null;

  const totalCapacity = data.shelters.reduce((acc, s) => acc + s.total_capacity, 0);
  const totalProjectedOccupied = data.shelters.reduce((acc, s) => acc + s.projected_occupied, 0);
  const totalRemaining = data.shelters.reduce((acc, s) => acc + s.remaining_capacity, 0);
  const medicalReadyCount = data.shelters.filter((s) => s.medical_aid_available === 'Yes').length;
  const operationalCount = data.shelters.filter((s) => s.accessibility_status === 'Operational').length;

  const chartData = filteredShelters.slice(0, 12).map((s) => ({
    id: s.shelter_id,
    name: s.shelter_name.length > 22 ? `${s.shelter_name.slice(0, 20)}...` : s.shelter_name,
    occupied: s.projected_occupied,
    available: s.remaining_capacity,
  }));

  return (
    <div className="space-y-6">
      {/* Header & QAOA Control Strip */}
      <div className="flex flex-col justify-between gap-4 rounded-md border border-[#D9DFD8] bg-white p-5 lg:flex-row lg:items-center">
        <div>
          <p className="text-xs font-medium text-[#64716D]">
            Shelter Capacity &amp; Evacuation Readiness · Synthetic Demonstration Registry
          </p>
          <h2 className="font-display mt-1 text-xl font-bold text-[#202A28]">
            Emergency Shelter Management — {data.scenario_name}
          </h2>
          <p className="mt-1 text-xs text-[#64716D]">
            Monitor coastal Andhra Pradesh cyclone shelters, capacity headroom, safety ratings, medical &amp; water readiness, and QAOA evacuee zone assignments.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5">
            <label htmlFor="sh-depth" className="text-xs font-medium text-[#64716D]">
              QAOA p
            </label>
            <select
              id="sh-depth"
              value={pLayers}
              onChange={(e) => setPLayers(Number(e.target.value))}
              className="rounded border border-[#D9DFD8] bg-[#F7F7F2] px-2.5 py-1.5 text-xs font-medium text-[#202A28] focus:border-[#173D35] focus:outline-none"
            >
              <option value={1}>p = 1</option>
              <option value={2}>p = 2</option>
              <option value={3}>p = 3</option>
            </select>
          </div>
          <div className="flex items-center gap-1.5">
            <label htmlFor="sh-shots" className="text-xs font-medium text-[#64716D]">
              Shots
            </label>
            <select
              id="sh-shots"
              value={shots}
              onChange={(e) => setShots(Number(e.target.value))}
              className="rounded border border-[#D9DFD8] bg-[#F7F7F2] px-2.5 py-1.5 text-xs font-medium text-[#202A28] focus:border-[#173D35] focus:outline-none"
            >
              <option value={512}>512</option>
              <option value={1024}>1,024</option>
              <option value={2048}>2,048</option>
            </select>
          </div>
          <button
            type="button"
            onClick={() => runShelterLoad(pLayers, shots)}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded bg-[#173D35] px-4 py-2 text-xs font-semibold text-white hover:bg-[#112F29] disabled:opacity-60"
          >
            <Play className="h-3.5 w-3.5" />
            {loading ? 'Optimizing...' : 'Re-Run Shelter QAOA'}
          </button>
        </div>
      </div>

      {error && <ErrorState message={error} onRetry={() => runShelterLoad()} />}

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <MetricCard
          label="Total Shelter Capacity"
          value={totalCapacity.toLocaleString()}
          subtext={`${operationalCount} of ${data.shelters.length} shelters fully operational`}
          tone="forest"
        />
        <MetricCard
          label="Projected Occupancy"
          value={totalProjectedOccupied.toLocaleString()}
          subtext={`${Math.round((totalProjectedOccupied / Math.max(totalCapacity, 1)) * 100)}% combined utilization`}
          tone="default"
        />
        <MetricCard
          label="Available Capacity"
          value={totalRemaining.toLocaleString()}
          subtext={`Avg safety rating ${data.summary_metrics.qaoa_avg_safety_rating.toFixed(2)} / 5.0`}
          tone="teal"
        />
        <MetricCard
          label="Medical & Power Ready"
          value={`${medicalReadyCount} / ${data.shelters.length}`}
          subtext="Shelters equipped with medical aid posts"
          tone="default"
        />
        <MetricCard
          label="Overflow Alerts"
          value={data.summary_metrics.overcrowding_alerts_count}
          subtext={`QAOA overflow: ${data.summary_metrics.qaoa_overflow_population.toLocaleString()} vs ${data.summary_metrics.classical_overflow_population.toLocaleString()} classical`}
          tone={data.summary_metrics.overcrowding_alerts_count > 0 ? 'critical' : 'teal'}
        />
      </div>

      {/* Occupancy Chart + Detailed Shelter Inspector */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="xl:col-span-8">
          <SectionCard
            title="Shelter Capacity vs. Projected Occupancy"
            subtitle="Stacked distribution across top filtered shelters after QAOA evacuee zone allocation"
          >
            <div className="h-[300px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 16, left: 0, bottom: 28 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#ECEEE9" />
                  <XAxis
                    dataKey="id"
                    tick={{ fontSize: 11, fill: '#64716D' }}
                    angle={-25}
                    textAnchor="end"
                    height={46}
                  />
                  <YAxis tick={{ fontSize: 11, fill: '#64716D' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: '#D9DFD8',
                      borderRadius: '6px',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="occupied" name="Projected Occupied" stackId="cap" fill={DSSAP_COLORS.forest} />
                  <Bar
                    dataKey="available"
                    name="Remaining Capacity"
                    stackId="cap"
                    fill={DSSAP_COLORS.teal}
                    radius={[3, 3, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </SectionCard>
        </div>

        {/* Detailed Shelter View Panel */}
        <div className="xl:col-span-4">
          <SectionCard
            title="Selected Shelter Profile"
            subtitle="Click any shelter row below to inspect facility readiness"
          >
            {selectedShelter ? (
              <div className="space-y-4">
                <div className="border-b border-[#ECEEE9] pb-3">
                  <p className="font-mono-tabular text-xs font-semibold text-[#31877D]">
                    {selectedShelter.shelter_id} · {selectedShelter.district}
                  </p>
                  <h4 className="mt-1 text-base font-bold text-[#202A28]">
                    {selectedShelter.shelter_name}
                  </h4>
                  <p className="font-mono-tabular mt-1 text-xs text-[#64716D]">
                    Lat {selectedShelter.latitude.toFixed(4)}° N, Lon {selectedShelter.longitude.toFixed(4)}° E
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="rounded bg-[#F7F7F2] p-3">
                    <p className="text-[#64716D]">Capacity Utilization</p>
                    <p className="font-mono-tabular mt-1 text-base font-bold text-[#202A28]">
                      {selectedShelter.utilization_pct.toFixed(1)}%
                    </p>
                    <p className="font-mono-tabular text-[11px] text-[#64716D]">
                      {selectedShelter.projected_occupied.toLocaleString()} / {selectedShelter.total_capacity.toLocaleString()}
                    </p>
                  </div>
                  <div className="rounded bg-[#F7F7F2] p-3">
                    <p className="text-[#64716D]">Available Headroom</p>
                    <p className="font-mono-tabular mt-1 text-base font-bold text-[#31877D]">
                      {selectedShelter.remaining_capacity.toLocaleString()}
                    </p>
                    <p className="font-mono-tabular text-[11px] text-[#64716D]">
                      +{selectedShelter.newly_assigned.toLocaleString()} QAOA assigned
                    </p>
                  </div>
                </div>

                <dl className="divide-y divide-[#ECEEE9] text-xs">
                  <div className="flex items-center justify-between py-2">
                    <dt className="text-[#64716D]">Operational Status</dt>
                    <dd><StatusLabel status={selectedShelter.accessibility_status} /></dd>
                  </div>
                  <div className="flex items-center justify-between py-2">
                    <dt className="text-[#64716D]">Safety Rating</dt>
                    <dd className="font-mono-tabular font-semibold text-[#202A28]">
                      {selectedShelter.safety_rating.toFixed(1)} / 5.0
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2">
                    <dt className="text-[#64716D]">Medical Facilities</dt>
                    <dd className="font-medium text-[#202A28]">
                      {selectedShelter.medical_aid_available === 'Yes' ? 'On-site Medical Post' : 'Mobile Aid Referral'}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2">
                    <dt className="text-[#64716D]">Power Backup</dt>
                    <dd className="font-medium text-[#202A28]">
                      {selectedShelter.power_backup === 'Yes' ? 'Generator Available' : 'Grid Only'}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2">
                    <dt className="text-[#64716D]">Water Availability</dt>
                    <dd className="font-medium text-[#202A28]">
                      {deriveWaterReadiness(selectedShelter.accessibility_status, selectedShelter.power_backup)}
                    </dd>
                  </div>
                </dl>

                {selectedShelterAssignments.length > 0 && (
                  <div className="rounded border border-[#D9DFD8] bg-[#F7F7F2] p-3">
                    <p className="text-xs font-semibold text-[#173D35]">
                      QAOA Assigned Zones ({selectedShelterAssignments.length})
                    </p>
                    <ul className="mt-2 space-y-1.5 text-xs text-[#202A28]">
                      {selectedShelterAssignments.map((a) => (
                        <li key={a.zone_id} className="flex items-center justify-between gap-2">
                          <span className="truncate">{a.zone_name}</span>
                          <span className="font-mono-tabular shrink-0 text-[#64716D]">
                            {a.assigned_within_capacity.toLocaleString()} pax ({a.distance_km.toFixed(1)} km)
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ) : (
              <EmptyState
                title="No Shelter Selected"
                description="Choose a shelter from the registry table to inspect its operational details."
              />
            )}
          </SectionCard>
        </div>
      </div>

      {/* Filter Bar & Full Shelter Registry Table */}
      <SectionCard
        title="Emergency Shelter Registry"
        subtitle="Filter by district, operational status, or search by Shelter ID / name. Click column headers to sort."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#64716D]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search shelter or ID..."
                className="w-44 rounded border border-[#D9DFD8] bg-[#F7F7F2] py-1.5 pr-2.5 pl-8 text-xs text-[#202A28] focus:border-[#173D35] focus:outline-none"
              />
            </div>
            <select
              aria-label="Filter by district"
              value={districtFilter}
              onChange={(e) => setDistrictFilter(e.target.value)}
              className="rounded border border-[#D9DFD8] bg-[#F7F7F2] px-2.5 py-1.5 text-xs text-[#202A28] focus:border-[#173D35] focus:outline-none"
            >
              {districts.map((d) => (
                <option key={d} value={d}>
                  {d === 'All' ? 'All Districts' : d}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by operational status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded border border-[#D9DFD8] bg-[#F7F7F2] px-2.5 py-1.5 text-xs text-[#202A28] focus:border-[#173D35] focus:outline-none"
            >
              {statuses.map((st) => (
                <option key={st} value={st}>
                  {st === 'All' ? 'All Statuses' : st}
                </option>
              ))}
            </select>
          </div>
        }
        noPadding
      >
        {filteredShelters.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No matching shelters"
              description="Try clearing the district, status, or search filter."
              actionLabel="Reset Filters"
              onAction={() => {
                setSearchQuery('');
                setDistrictFilter('All');
                setStatusFilter('All');
              }}
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#ECEEE9] bg-[#F7F7F2] font-semibold text-[#64716D]">
                <tr>
                  <th className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => toggleSort('shelter_id')}
                      className="inline-flex items-center gap-1 hover:text-[#202A28]"
                    >
                      Shelter ID <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3">Shelter Name</th>
                  <th className="px-4 py-3">District</th>
                  <th className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort('total_capacity')}
                      className="inline-flex items-center gap-1 hover:text-[#202A28]"
                    >
                      Total Cap. <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3 text-right">Occupied</th>
                  <th className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort('remaining_capacity')}
                      className="inline-flex items-center gap-1 hover:text-[#202A28]"
                    >
                      Available <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort('utilization_pct')}
                      className="inline-flex items-center gap-1 hover:text-[#202A28]"
                    >
                      Load % <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort('safety_rating')}
                      className="inline-flex items-center gap-1 hover:text-[#202A28]"
                    >
                      Safety <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Medical</th>
                  <th className="px-4 py-3">Water Availability</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEEE9]">
                {filteredShelters.map((s) => {
                  const isSelected = s.shelter_id === selectedShelterId;
                  return (
                    <tr
                      key={s.shelter_id}
                      onClick={() => setSelectedShelterId(s.shelter_id)}
                      className={`cursor-pointer transition-colors ${
                        isSelected ? 'bg-[#EDF3F1]' : 'hover:bg-[#F7F7F2]'
                      }`}
                    >
                      <td className="font-mono-tabular px-4 py-2.5 font-semibold text-[#173D35]">
                        {s.shelter_id}
                      </td>
                      <td className="px-4 py-2.5 font-medium text-[#202A28]">{s.shelter_name}</td>
                      <td className="px-4 py-2.5 text-[#64716D]">{s.district}</td>
                      <td className="font-mono-tabular px-4 py-2.5 text-right text-[#202A28]">
                        {s.total_capacity.toLocaleString()}
                      </td>
                      <td className="font-mono-tabular px-4 py-2.5 text-right text-[#202A28]">
                        {s.projected_occupied.toLocaleString()}
                      </td>
                      <td className="font-mono-tabular px-4 py-2.5 text-right font-semibold text-[#31877D]">
                        {s.remaining_capacity.toLocaleString()}
                      </td>
                      <td className="font-mono-tabular px-4 py-2.5 text-right">
                        <span
                          className={
                            s.utilization_pct >= 90
                              ? 'font-semibold text-[#B84A42]'
                              : s.utilization_pct >= 70
                                ? 'font-medium text-[#A66F20]'
                                : 'text-[#202A28]'
                          }
                        >
                          {s.utilization_pct.toFixed(1)}%
                        </span>
                      </td>
                      <td className="font-mono-tabular px-4 py-2.5 text-right font-medium text-[#202A28]">
                        {s.safety_rating.toFixed(1)}
                      </td>
                      <td className="px-4 py-2.5">
                        <StatusLabel status={s.accessibility_status} />
                      </td>
                      <td className="px-4 py-2.5 text-[#202A28]">
                        {s.medical_aid_available === 'Yes' ? 'Available' : 'Referral'}
                      </td>
                      <td className="px-4 py-2.5 text-[#64716D]">
                        {deriveWaterReadiness(s.accessibility_status, s.power_backup)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      {/* QAOA Evacuee Zone Assignments */}
      <SectionCard
        title="QAOA Zone-to-Shelter Assignment Plan"
        subtitle="Populations routed to verified shelters under capacity, safety, and distance QUBO constraints"
        noPadding
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#ECEEE9] bg-[#F7F7F2] font-semibold text-[#64716D]">
              <tr>
                <th className="px-4 py-3">Affected Zone</th>
                <th className="px-4 py-3">District</th>
                <th className="px-4 py-3">Risk Level</th>
                <th className="px-4 py-3 text-right">Evacuees Needed</th>
                <th className="px-4 py-3">Assigned Shelter</th>
                <th className="px-4 py-3 text-right">Distance (km)</th>
                <th className="px-4 py-3 text-right">Sheltered</th>
                <th className="px-4 py-3 text-right">Overflow</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEEE9]">
              {data.assignments.map((a) => (
                <tr key={a.zone_id} className="hover:bg-[#F7F7F2]">
                  <td className="px-4 py-2.5 font-medium text-[#202A28]">{a.zone_name}</td>
                  <td className="px-4 py-2.5 text-[#64716D]">{a.district}</td>
                  <td className="px-4 py-2.5">
                    <RiskText level={a.severity_level} />
                  </td>
                  <td className="font-mono-tabular px-4 py-2.5 text-right text-[#202A28]">
                    {a.evacuees_needed.toLocaleString()}
                  </td>
                  <td className="px-4 py-2.5 font-medium text-[#173D35]">
                    {a.assigned_shelter_name}{' '}
                    <span className="font-mono-tabular text-[#64716D]">({a.assigned_shelter_id})</span>
                  </td>
                  <td className="font-mono-tabular px-4 py-2.5 text-right text-[#202A28]">
                    {a.distance_km.toFixed(1)}
                  </td>
                  <td className="font-mono-tabular px-4 py-2.5 text-right font-semibold text-[#31877D]">
                    {a.assigned_within_capacity.toLocaleString()}
                  </td>
                  <td className="font-mono-tabular px-4 py-2.5 text-right">
                    <span className={a.overflow_population > 0 ? 'font-semibold text-[#B84A42]' : 'text-[#64716D]'}>
                      {a.overflow_population.toLocaleString()}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </div>
  );
}
