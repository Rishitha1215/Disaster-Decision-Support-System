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
import { Play } from 'lucide-react';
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
import type { DatasetRecordsResponse, ResourceOptimizationResponse } from '../types/aegis';

interface ReliefResourcesProps {
  scenarioId: string;
}

interface WarehouseSummary {
  storage_location: string;
  depot_city: string;
  operational_lines: number;
  total_lines: number;
  food_packets: number;
  drinking_water_litres: number;
  medical_kits: number;
  rescue_teams: number;
  emergency_vehicles: number;
  statuses: string[];
}

export function ReliefResources({ scenarioId }: ReliefResourcesProps) {
  const [data, setData] = useState<ResourceOptimizationResponse | null>(null);
  const [inventory, setInventory] = useState<DatasetRecordsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [pLayers, setPLayers] = useState(2);
  const [shots, setShots] = useState(1024);
  const [resourceFilter, setResourceFilter] = useState('All');
  const [districtFilter, setDistrictFilter] = useState('All');

  const loadData = async (depth = pLayers, numShots = shots) => {
    setLoading(true);
    setError(null);
    try {
      const [optRes, invRes] = await Promise.all([
        aegisApi.optimizeResources({
          scenario_id: scenarioId,
          p_layers: depth,
          shots: numShots,
        }),
        aegisApi.getDatasetRecords('resource_inventory', { limit: 250 }),
      ]);
      setData(optRes);
      setInventory(invRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load relief resource inventory');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData(pLayers, shots);
  }, [scenarioId]);

  const warehouses = useMemo<WarehouseSummary[]>(() => {
    if (!inventory) return [];
    const grouped = new Map<string, WarehouseSummary>();
    for (const row of inventory.records) {
      const loc = String(row.storage_location ?? 'Unknown Depot');
      const city = String(row.depot_city ?? '');
      const rtype = String(row.resource_type ?? '');
      const qty = Number(row.available_quantity ?? 0);
      const status = String(row.operational_status ?? 'Operational');

      if (!grouped.has(loc)) {
        grouped.set(loc, {
          storage_location: loc,
          depot_city: city,
          operational_lines: 0,
          total_lines: 0,
          food_packets: 0,
          drinking_water_litres: 0,
          medical_kits: 0,
          rescue_teams: 0,
          emergency_vehicles: 0,
          statuses: [],
        });
      }
      const entry = grouped.get(loc)!;
      entry.total_lines += 1;
      if (status === 'Operational') entry.operational_lines += 1;
      if (!entry.statuses.includes(status)) entry.statuses.push(status);

      const lower = rtype.toLowerCase();
      if (lower.includes('food')) entry.food_packets += qty;
      else if (lower.includes('water') && !lower.includes('pump')) entry.drinking_water_litres += qty;
      else if (lower.includes('med')) entry.medical_kits += qty;
      else if (lower.includes('rescue')) entry.rescue_teams += qty;
      else if (lower.includes('ambulance') || lower.includes('pump')) entry.emergency_vehicles += qty;
    }
    return Array.from(grouped.values()).sort((a, b) => a.depot_city.localeCompare(b.depot_city));
  }, [inventory]);

  const resourceTypes = useMemo(() => {
    if (!data) return ['All'];
    return ['All', ...data.by_resource.map((r) => r.resource_type)];
  }, [data]);

  const districts = useMemo(() => {
    if (!data) return ['All'];
    return ['All', ...Array.from(new Set(data.district_shortages.map((s) => s.district))).sort()];
  }, [data]);

  const filteredAllocations = useMemo(() => {
    if (!data) return [];
    return data.allocations.filter((a) => {
      if (resourceFilter !== 'All' && a.resource_type !== resourceFilter) return false;
      if (districtFilter !== 'All' && a.district !== districtFilter) return false;
      return true;
    });
  }, [data, resourceFilter, districtFilter]);

  const filteredShortages = useMemo(() => {
    if (!data) return [];
    return data.district_shortages.filter((s) => {
      if (resourceFilter !== 'All' && s.resource_type !== resourceFilter) return false;
      if (districtFilter !== 'All' && s.district !== districtFilter) return false;
      return true;
    });
  }, [data, resourceFilter, districtFilter]);

  if (loading && !data) {
    return <LoadingState label="Loading warehouse inventories and QAOA resource dispatch plans..." />;
  }

  if (error && !data) {
    return <ErrorState message={error} onRetry={() => loadData()} />;
  }

  if (!data) return null;

  const totalShortageItems = data.district_shortages.filter((s) => s.qaoa_shortage > 0).length;
  const coverageChartData = data.by_resource.map((r) => ({
    resource: r.resource_type,
    qaoaCoverage: Number(r.qaoa_coverage_pct.toFixed(1)),
    classicalCoverage: Number(r.classical_coverage_pct.toFixed(1)),
    utilization: Number(r.qaoa_utilization_pct.toFixed(1)),
  }));

  return (
    <div className="space-y-6">
      {/* Header & QAOA Control */}
      <div className="flex flex-col justify-between gap-4 rounded-md border border-[#D9DFD8] bg-white p-5 lg:flex-row lg:items-center">
        <div>
          <p className="text-xs font-medium text-[#64716D]">
            State &amp; District Relief Depots · Synthetic Demonstration Inventory
          </p>
          <h2 className="font-display mt-1 text-xl font-bold text-[#202A28]">
            Relief Resource Management — {data.scenario_name}
          </h2>
          <p className="mt-1 text-xs text-[#64716D]">
            Track food stock, drinking water, medical kits, rescue teams, ambulances, and dewatering pumps across regional warehouses with QAOA dispatch optimization.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5">
            <label htmlFor="res-depth" className="text-xs font-medium text-[#64716D]">
              QAOA p
            </label>
            <select
              id="res-depth"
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
            <label htmlFor="res-shots" className="text-xs font-medium text-[#64716D]">
              Shots
            </label>
            <select
              id="res-shots"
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
            onClick={() => loadData(pLayers, shots)}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded bg-[#173D35] px-4 py-2 text-xs font-semibold text-white hover:bg-[#112F29] disabled:opacity-60"
          >
            <Play className="h-3.5 w-3.5" />
            {loading ? 'Optimizing...' : 'Re-Run Resource QAOA'}
          </button>
        </div>
      </div>

      {error && <ErrorState message={error} onRetry={() => loadData()} />}

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <MetricCard
          label="Active Relief Warehouses"
          value={warehouses.length}
          subtext={`${data.summary_metrics.resource_types_optimized} resource categories tracked`}
          tone="forest"
        />
        <MetricCard
          label="QAOA Demand Coverage"
          value={`${data.summary_metrics.avg_demand_coverage_qaoa_pct.toFixed(1)}%`}
          subtext={`Classical baseline: ${data.summary_metrics.avg_demand_coverage_classical_pct.toFixed(1)}%`}
          tone="teal"
        />
        <MetricCard
          label="Depot Utilization"
          value={`${data.summary_metrics.avg_resource_utilization_qaoa_pct.toFixed(1)}%`}
          subtext={`QUBO approx. ratio ${data.summary_metrics.avg_approximation_ratio.toFixed(3)}`}
          tone="default"
        />
        <MetricCard
          label="District Shortage Lines"
          value={totalShortageItems}
          subtext={`Out of ${data.district_shortages.length} district-resource pairs`}
          tone={totalShortageItems > 0 ? 'amber' : 'teal'}
        />
        <MetricCard
          label="Constraint Violations"
          value={data.summary_metrics.qaoa_constraint_violations}
          subtext={`Classical baseline violations: ${data.summary_metrics.classical_constraint_violations}`}
          tone={data.summary_metrics.qaoa_constraint_violations === 0 ? 'teal' : 'critical'}
        />
      </div>

      {/* Category Balance + Coverage Chart */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="xl:col-span-7">
          <SectionCard
            title="Demand Coverage by Relief Category (QAOA vs. Classical)"
            subtitle="Percentage of scenario district demand satisfied without violating depot stock limits"
          >
            <div className="h-[290px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={coverageChartData} margin={{ top: 8, right: 16, left: 0, bottom: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#ECEEE9" />
                  <XAxis
                    dataKey="resource"
                    tick={{ fontSize: 11, fill: '#64716D' }}
                    angle={-15}
                    textAnchor="end"
                    height={44}
                  />
                  <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 11, fill: '#64716D' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: '#D9DFD8',
                      borderRadius: '6px',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar
                    dataKey="qaoaCoverage"
                    name="QAOA Coverage (%)"
                    fill={DSSAP_COLORS.forest}
                    radius={[3, 3, 0, 0]}
                  />
                  <Bar
                    dataKey="classicalCoverage"
                    name="Classical Baseline (%)"
                    fill={DSSAP_COLORS.amber}
                    radius={[3, 3, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </SectionCard>
        </div>

        <div className="xl:col-span-5">
          <SectionCard
            title="Statewide Stock vs. Demand Summary"
            subtitle="Aggregated inventory balance per relief resource category"
            noPadding
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#ECEEE9] bg-[#F7F7F2] font-semibold text-[#64716D]">
                  <tr>
                    <th className="px-4 py-2.5">Resource</th>
                    <th className="px-3 py-2.5 text-right">Stock</th>
                    <th className="px-3 py-2.5 text-right">Demand</th>
                    <th className="px-3 py-2.5 text-right">Shortage</th>
                    <th className="px-4 py-2.5 text-right">Avg ETA</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEEE9]">
                  {data.by_resource.map((r) => (
                    <tr key={r.resource_type} className="hover:bg-[#F7F7F2]">
                      <td className="px-4 py-2.5">
                        <p className="font-medium text-[#202A28]">{r.resource_type}</p>
                        <p className="text-[11px] text-[#64716D]">{r.unit}</p>
                      </td>
                      <td className="font-mono-tabular px-3 py-2.5 text-right text-[#202A28]">
                        {r.total_available_supply.toLocaleString()}
                      </td>
                      <td className="font-mono-tabular px-3 py-2.5 text-right text-[#202A28]">
                        {r.total_demand.toLocaleString()}
                      </td>
                      <td className="font-mono-tabular px-3 py-2.5 text-right">
                        <span className={r.qaoa_shortage_total > 0 ? 'font-semibold text-[#B84A42]' : 'text-[#31877D]'}>
                          {r.qaoa_shortage_total.toLocaleString()}
                        </span>
                      </td>
                      <td className="font-mono-tabular px-4 py-2.5 text-right text-[#64716D]">
                        {r.qaoa_avg_delivery_min.toFixed(0)} min
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionCard>
        </div>
      </div>

      {/* Regional Warehouse Stock Ledger */}
      <SectionCard
        title="Regional Relief Warehouse Locations & Stock Ledger"
        subtitle="Pre-positioned food packets, drinking water, medical kits, rescue teams, and emergency response vehicles (ambulances & dewatering pumps)"
        noPadding
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#ECEEE9] bg-[#F7F7F2] font-semibold text-[#64716D]">
              <tr>
                <th className="px-4 py-3">Warehouse / Depot</th>
                <th className="px-4 py-3">Hub City</th>
                <th className="px-4 py-3 text-right">Food Packets</th>
                <th className="px-4 py-3 text-right">Drinking Water (L)</th>
                <th className="px-4 py-3 text-right">Medical Kits</th>
                <th className="px-4 py-3 text-right">Rescue Teams</th>
                <th className="px-4 py-3 text-right">Emergency Vehicles</th>
                <th className="px-4 py-3">Readiness</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEEE9]">
              {warehouses.map((w) => {
                const allOperational = w.operational_lines === w.total_lines;
                return (
                  <tr key={w.storage_location} className="hover:bg-[#F7F7F2]">
                    <td className="px-4 py-2.5 font-medium text-[#202A28]">{w.storage_location}</td>
                    <td className="px-4 py-2.5 text-[#64716D]">{w.depot_city}</td>
                    <td className="font-mono-tabular px-4 py-2.5 text-right text-[#202A28]">
                      {w.food_packets.toLocaleString()}
                    </td>
                    <td className="font-mono-tabular px-4 py-2.5 text-right text-[#202A28]">
                      {w.drinking_water_litres.toLocaleString()}
                    </td>
                    <td className="font-mono-tabular px-4 py-2.5 text-right text-[#202A28]">
                      {w.medical_kits.toLocaleString()}
                    </td>
                    <td className="font-mono-tabular px-4 py-2.5 text-right text-[#202A28]">
                      {w.rescue_teams.toLocaleString()}
                    </td>
                    <td className="font-mono-tabular px-4 py-2.5 text-right text-[#202A28]">
                      {w.emergency_vehicles.toLocaleString()}
                    </td>
                    <td className="px-4 py-2.5">
                      <StatusLabel status={allOperational ? 'Operational' : 'Limited'} />
                      <span className="font-mono-tabular ml-1.5 text-[11px] text-[#64716D]">
                        ({w.operational_lines}/{w.total_lines})
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </SectionCard>

      {/* Filter Controls for Dispatch & Shortages */}
      <SectionCard
        title="QAOA Dispatch Recommendations & District Shortages"
        subtitle="Filter concrete warehouse-to-district assignments and residual unmet demand"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by resource category"
              value={resourceFilter}
              onChange={(e) => setResourceFilter(e.target.value)}
              className="rounded border border-[#D9DFD8] bg-[#F7F7F2] px-2.5 py-1.5 text-xs text-[#202A28] focus:border-[#173D35] focus:outline-none"
            >
              {resourceTypes.map((r) => (
                <option key={r} value={r}>
                  {r === 'All' ? 'All Resource Types' : r}
                </option>
              ))}
            </select>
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
          </div>
        }
        noPadding
      >
        <div className="grid grid-cols-1 divide-y divide-[#ECEEE9] xl:grid-cols-12 xl:divide-x xl:divide-y-0">
          {/* Allocations Table */}
          <div className="xl:col-span-7">
            <div className="border-b border-[#ECEEE9] bg-[#F7F7F2] px-4 py-2 text-xs font-semibold text-[#173D35]">
              QAOA Warehouse-to-District Dispatch ({filteredAllocations.length} dispatches)
            </div>
            {filteredAllocations.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  title="No matching dispatches"
                  description="Adjust the resource or district filter to view QAOA dispatch plans."
                />
              </div>
            ) : (
              <div className="max-h-[380px] overflow-auto">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 border-b border-[#ECEEE9] bg-white font-semibold text-[#64716D]">
                    <tr>
                      <th className="px-4 py-2.5">District</th>
                      <th className="px-3 py-2.5">Resource</th>
                      <th className="px-3 py-2.5">Source Depot</th>
                      <th className="px-3 py-2.5 text-right">Allocated</th>
                      <th className="px-3 py-2.5 text-right">ETA</th>
                      <th className="px-4 py-2.5 text-right">Est. Cost (INR)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECEEE9]">
                    {filteredAllocations.map((a, idx) => (
                      <tr key={`${a.resource_id}-${a.district}-${idx}`} className="hover:bg-[#F7F7F2]">
                        <td className="px-4 py-2">
                          <p className="font-medium text-[#202A28]">{a.district}</p>
                          <p className="text-[11px]"><RiskText level={a.severity_level} /></p>
                        </td>
                        <td className="px-3 py-2 text-[#202A28]">{a.resource_type}</td>
                        <td className="px-3 py-2 text-[#64716D]">
                          {a.depot_city} ({a.distance_km.toFixed(0)} km)
                        </td>
                        <td className="font-mono-tabular px-3 py-2 text-right font-semibold text-[#173D35]">
                          {a.allocated_quantity.toLocaleString()}
                        </td>
                        <td className="font-mono-tabular px-3 py-2 text-right text-[#202A28]">
                          {a.estimated_delivery_min.toFixed(0)}m
                        </td>
                        <td className="font-mono-tabular px-4 py-2 text-right text-[#64716D]">
                          ₹{a.transport_cost_inr.toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* District Shortages Table */}
          <div className="xl:col-span-5">
            <div className="border-b border-[#ECEEE9] bg-[#F7F7F2] px-4 py-2 text-xs font-semibold text-[#173D35]">
              District Demand &amp; Shortage Ledger ({filteredShortages.length} entries)
            </div>
            <div className="max-h-[380px] overflow-auto">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 border-b border-[#ECEEE9] bg-white font-semibold text-[#64716D]">
                  <tr>
                    <th className="px-4 py-2.5">District / Item</th>
                    <th className="px-3 py-2.5 text-right">Demand</th>
                    <th className="px-3 py-2.5 text-right">QAOA Gap</th>
                    <th className="px-4 py-2.5 text-right">Coverage</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEEE9]">
                  {filteredShortages.map((s, idx) => (
                    <tr key={`${s.district}-${s.resource_type}-${idx}`} className="hover:bg-[#F7F7F2]">
                      <td className="px-4 py-2">
                        <p className="font-medium text-[#202A28]">{s.district}</p>
                        <p className="text-[11px] text-[#64716D]">{s.resource_type}</p>
                      </td>
                      <td className="font-mono-tabular px-3 py-2 text-right text-[#202A28]">
                        {s.demand.toLocaleString()}
                      </td>
                      <td className="font-mono-tabular px-3 py-2 text-right">
                        <span className={s.qaoa_shortage > 0 ? 'font-semibold text-[#B84A42]' : 'text-[#31877D]'}>
                          {s.qaoa_shortage.toLocaleString()}
                        </span>
                      </td>
                      <td className="font-mono-tabular px-4 py-2 text-right font-medium text-[#202A28]">
                        {s.coverage_pct.toFixed(1)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </SectionCard>
    </div>
  );
}
