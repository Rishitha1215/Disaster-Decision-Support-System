import { useEffect, useState } from 'react';
import { Download, RefreshCw, Search } from 'lucide-react';
import {
  ErrorState,
  LoadingState,
  MetricCard,
  SectionCard,
} from '../components/dssap/DesignSystem';
import { aegisApi } from '../services/api';
import type { DatasetRecordsResponse, DatasetSummaryItem } from '../types/aegis';

export function DatasetExplorer() {
  const [datasets, setDatasets] = useState<DatasetSummaryItem[]>([]);
  const [selectedKey, setSelectedKey] = useState<string>('disaster_scenarios');
  const [recordsData, setRecordsData] = useState<DatasetRecordsResponse | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [loadingList, setLoadingList] = useState(true);
  const [loadingRecords, setLoadingRecords] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadList = async () => {
    setLoadingList(true);
    setError(null);
    try {
      const res = await aegisApi.getDatasets();
      setDatasets(res.datasets);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch dataset catalogue');
    } finally {
      setLoadingList(false);
    }
  };

  const loadRecords = async (key: string, search: string) => {
    setLoadingRecords(true);
    setError(null);
    try {
      const res = await aegisApi.getDatasetRecords(key, {
        search: search.trim() || undefined,
        limit: 250,
      });
      setRecordsData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dataset records');
    } finally {
      setLoadingRecords(false);
    }
  };

  useEffect(() => {
    void loadList();
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadRecords(selectedKey, searchQuery);
    }, 180);
    return () => clearTimeout(timer);
  }, [selectedKey, searchQuery]);

  const handleRegenerate = async () => {
    setRegenerating(true);
    setNotice(null);
    setError(null);
    try {
      await aegisApi.regenerateDatasets();
      await loadList();
      await loadRecords(selectedKey, searchQuery);
      setNotice('All 7 synthetic demonstration CSV datasets regenerated via the Python data pipeline.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Dataset regeneration failed');
    } finally {
      setRegenerating(false);
    }
  };

  if (loadingList && datasets.length === 0) {
    return <LoadingState label="Loading DSSAP synthetic dataset catalogue..." />;
  }

  const totalRowsAll = datasets.reduce((acc, d) => acc + d.row_count, 0);
  const totalMissingDetected = datasets.reduce((acc, d) => acc + d.missing_values_detected, 0);
  const dtypeEntries = recordsData?.column_dtypes ? Object.entries(recordsData.column_dtypes) : [];
  const imputedEntries = recordsData?.quality_report?.imputed_columns
    ? Object.entries(recordsData.quality_report.imputed_columns)
    : [];

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col justify-between gap-4 rounded-md border border-[#D9DFD8] bg-white p-5 lg:flex-row lg:items-center">
        <div>
          <p className="text-xs font-semibold text-[#A66F20]">
            SYNTHETIC DEMONSTRATION DATA · Coastal Andhra Pradesh Disaster Model
          </p>
          <h2 className="font-display mt-1 text-xl font-bold text-[#202A28]">
            Dataset Explorer, Schema Inspector &amp; CSV Export
          </h2>
          <p className="mt-1 text-xs text-[#64716D]">
            Inspect all 7 structured CSV datasets powering DSSAP machine learning and Qiskit QAOA modules, including column data types, missing-value imputation logs, and summary statistics. Synthetic demonstration data is never presented as official government records.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleRegenerate}
            disabled={regenerating}
            className="inline-flex items-center gap-2 rounded border border-[#D9DFD8] bg-[#F7F7F2] px-3.5 py-2 text-xs font-medium text-[#202A28] hover:bg-[#ECEEE9] disabled:opacity-60 whitespace-nowrap"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${regenerating ? 'animate-spin' : ''}`} />
            {regenerating ? 'Regenerating...' : 'Regenerate CSVs'}
          </button>
          <a
            href={aegisApi.getDatasetDownloadUrl(selectedKey)}
            download={recordsData?.filename ?? `${selectedKey}.csv`}
            className="inline-flex items-center gap-2 rounded bg-[#173D35] px-4 py-2 text-xs font-semibold text-white hover:bg-[#112F29] whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Download CSV
          </a>
        </div>
      </div>

      {notice && (
        <div className="rounded-md border border-[#B7D7D2] bg-[#EDF6F4] px-4 py-3 text-xs font-medium text-[#173D35]">
          {notice}
        </div>
      )}
      {error && <ErrorState message={error} onRetry={() => loadRecords(selectedKey, searchQuery)} />}

      {/* Catalogue KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label="Registered Datasets"
          value={datasets.length}
          subtext="Structured CSV files under /data/"
          tone="forest"
        />
        <MetricCard
          label="Total Synthetic Records"
          value={totalRowsAll.toLocaleString()}
          subtext="Across scenarios, shelters, depots & corridors"
          tone="default"
        />
        <MetricCard
          label="Missing Cells Audited"
          value={`${totalMissingDetected} → 0`}
          subtext="Cleaned via deterministic median/mode imputation"
          tone="teal"
        />
        <MetricCard
          label="Data Classification"
          value="Synthetic"
          subtext="Calibrated for Coastal Andhra Pradesh demos"
          tone="amber"
        />
      </div>

      {/* Dataset Selector Grid */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
        {datasets.map((ds) => {
          const active = ds.key === selectedKey;
          return (
            <button
              key={ds.key}
              type="button"
              onClick={() => {
                setSelectedKey(ds.key);
                setSearchQuery('');
              }}
              className={`rounded-md border p-3 text-left transition-colors ${
                active
                  ? 'border-[#173D35] bg-[#EDF3F1]'
                  : 'border-[#D9DFD8] bg-white hover:border-[#64716D]'
              }`}
            >
              <p className="truncate text-xs font-semibold text-[#202A28]">{ds.title}</p>
              <p className="font-mono-tabular mt-1 truncate text-[11px] text-[#64716D]">
                {ds.filename}
              </p>
              <p className="font-mono-tabular mt-1.5 text-[11px] font-medium text-[#31877D]">
                {ds.row_count} rows · {ds.column_count} cols
              </p>
            </button>
          );
        })}
      </div>

      {/* Selected Dataset Schema, Missing-Value Stats, Numeric Summary & Table */}
      {recordsData && (
        <>
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            {/* Schema & Column Data Types */}
            <div className="xl:col-span-7">
              <SectionCard
                title={`${recordsData.title} — Column Schema & Data Types`}
                subtitle={`${recordsData.filename} · ${recordsData.description}`}
              >
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#ECEEE9] bg-[#F7F7F2] font-semibold text-[#64716D]">
                      <tr>
                        <th className="px-3 py-2">Column Name</th>
                        <th className="px-3 py-2">Pandas Data Type</th>
                        <th className="px-3 py-2 text-right">Imputed Cells</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ECEEE9]">
                      {recordsData.columns.map((col) => {
                        const dtype = recordsData.column_dtypes?.[col] ?? 'object';
                        const imputed = recordsData.quality_report?.imputed_columns?.[col] ?? 0;
                        return (
                          <tr key={col} className="hover:bg-[#F7F7F2]">
                            <td className="font-mono-tabular px-3 py-2 font-medium text-[#202A28]">
                              {col}
                            </td>
                            <td className="font-mono-tabular px-3 py-2 text-[#31877D]">{dtype}</td>
                            <td className="font-mono-tabular px-3 py-2 text-right text-[#64716D]">
                              {imputed > 0 ? (
                                <span className="font-semibold text-[#A66F20]">{imputed}</span>
                              ) : (
                                '0'
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                {dtypeEntries.length === 0 && (
                  <p className="mt-2 text-xs text-[#64716D]">
                    Column types inferred from cleaned CSV schema.
                  </p>
                )}
              </SectionCard>
            </div>

            {/* Quality & Summary Statistics */}
            <div className="xl:col-span-5">
              <SectionCard
                title="Data Quality & Summary Statistics"
                subtitle="Missing-value remediation and numeric distribution bounds"
              >
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="rounded bg-[#F7F7F2] p-3">
                    <p className="text-[#64716D]">Raw Missing Values</p>
                    <p className="font-mono-tabular mt-1 text-lg font-bold text-[#A66F20]">
                      {recordsData.quality_report.missing_values_before}
                    </p>
                  </div>
                  <div className="rounded bg-[#F7F7F2] p-3">
                    <p className="text-[#64716D]">Post-Cleaning Missing</p>
                    <p className="font-mono-tabular mt-1 text-lg font-bold text-[#31877D]">
                      {recordsData.quality_report.missing_values_after}
                    </p>
                  </div>
                </div>

                {imputedEntries.length > 0 && (
                  <div className="mt-3 rounded border border-[#D9DFD8] bg-[#F7F7F2] p-3 text-xs">
                    <p className="font-semibold text-[#173D35]">Imputed Columns Log</p>
                    <p className="mt-1 text-[#64716D]">
                      {imputedEntries.map(([c, n]) => `${c} (${n})`).join(' · ')}
                    </p>
                  </div>
                )}

                {recordsData.numeric_stats.length > 0 && (
                  <div className="mt-4 space-y-2.5">
                    <p className="text-xs font-semibold text-[#202A28]">Numeric Column Distributions</p>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {recordsData.numeric_stats.slice(0, 6).map((st) => (
                        <div key={st.column} className="rounded border border-[#ECEEE9] bg-white p-2.5">
                          <p className="truncate font-mono-tabular text-[11px] font-medium text-[#173D35]">
                            {st.column}
                          </p>
                          <p className="font-mono-tabular mt-1 text-xs font-semibold text-[#202A28]">
                            mean {st.mean.toLocaleString()}
                          </p>
                          <p className="font-mono-tabular mt-0.5 text-[11px] text-[#64716D]">
                            min {st.min.toLocaleString()} · med {st.median.toLocaleString()} · max {st.max.toLocaleString()}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </SectionCard>
            </div>
          </div>

          {/* Dataset Records Preview Table */}
          <SectionCard
            title="Dataset Records Preview"
            subtitle={`Showing ${recordsData.filtered_rows} of ${recordsData.total_rows} cleaned synthetic records`}
            action={
              <div className="relative w-full sm:w-72">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#64716D]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search district, ID, condition..."
                  className="w-full rounded border border-[#D9DFD8] bg-[#F7F7F2] py-1.5 pr-3 pl-8 text-xs text-[#202A28] focus:border-[#173D35] focus:outline-none"
                />
              </div>
            }
            noPadding
          >
            {loadingRecords ? (
              <div className="p-8 text-xs text-[#64716D]">Filtering dataset records...</div>
            ) : (
              <div className="max-h-[480px] overflow-auto">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 border-b border-[#ECEEE9] bg-[#F7F7F2] font-semibold text-[#64716D]">
                    <tr>
                      {recordsData.columns.map((col) => (
                        <th key={col} className="px-3.5 py-2.5 whitespace-nowrap">
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECEEE9]">
                    {recordsData.records.length === 0 ? (
                      <tr>
                        <td
                          colSpan={recordsData.columns.length}
                          className="px-4 py-8 text-center text-sm text-[#64716D]"
                        >
                          No records matched search query &ldquo;{searchQuery}&rdquo;.
                        </td>
                      </tr>
                    ) : (
                      recordsData.records.map((row, idx) => (
                        <tr key={idx} className="hover:bg-[#F7F7F2]">
                          {recordsData.columns.map((col) => {
                            const val = row[col];
                            const isNum = typeof val === 'number';
                            return (
                              <td
                                key={col}
                                className={`px-3.5 py-2 whitespace-nowrap ${
                                  isNum ? 'font-mono-tabular text-right text-[#202A28]' : 'text-[#202A28]'
                                }`}
                              >
                                {val === null || val === undefined
                                  ? '—'
                                  : isNum
                                    ? val.toLocaleString()
                                    : String(val)}
                              </td>
                            );
                          })}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>
        </>
      )}
    </div>
  );
}
