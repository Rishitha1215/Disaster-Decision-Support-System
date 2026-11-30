import type {
  AnalyticsResponse,
  DatasetRecordsResponse,
  DatasetSummaryItem,
  DisasterIntelligenceResponse,
  EvacuationOptimizationResponse,
  MlEvaluationResponse,
  MonitoringResponse,
  OverviewResponse,
  ResourceOptimizationResponse,
  ScenarioSummary,
  ShelterOptimizationResponse,
} from '../types/aegis';

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, '');
const STATIC_BASE = `${import.meta.env.BASE_URL || '/'}static-api`;

// Tracks whether the app is running on static hosting (e.g., GitHub Pages) without a live FastAPI server
let useStaticFallback = false;

function apiUrl(path: string): string {
  return `${API_BASE}${path}`;
}

async function fetchStaticJson<T>(relativePath: string): Promise<T> {
  const res = await fetch(`${STATIC_BASE}/${relativePath}`);
  if (!res.ok) {
    throw new Error(`Static snapshot unavailable (${res.status})`);
  }
  return res.json() as Promise<T>;
}

async function requestWithFallback<T>(
  url: string,
  init: RequestInit | undefined,
  staticPath: string,
): Promise<T> {
  if (useStaticFallback && !API_BASE) {
    return fetchStaticJson<T>(staticPath);
  }

  try {
    const res = await fetch(apiUrl(url), {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
    });

    const contentType = res.headers.get('content-type') ?? '';
    if (res.ok && contentType.includes('application/json')) {
      return res.json() as Promise<T>;
    }

    // Static hosts (like GitHub Pages) return 404/405 HTML for /api/* paths
    if (!API_BASE && (res.status === 404 || res.status === 405 || !contentType.includes('application/json'))) {
      useStaticFallback = true;
      return fetchStaticJson<T>(staticPath);
    }

    let detail = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (body?.detail) detail = String(body.detail);
    } catch {
      // ignore non-json error body
    }
    throw new Error(detail);
  } catch (err) {
    if (!API_BASE) {
      try {
        const snapshot = await fetchStaticJson<T>(staticPath);
        useStaticFallback = true;
        return snapshot;
      } catch {
        // fall through to original error
      }
    }
    throw err;
  }
}

export const aegisApi = {
  getScenarios: () =>
    requestWithFallback<{ scenarios: ScenarioSummary[] }>(
      '/api/scenarios',
      undefined,
      'scenarios.json',
    ),

  getOverview: (scenarioId: string) =>
    requestWithFallback<OverviewResponse>(
      `/api/overview?scenario_id=${encodeURIComponent(scenarioId)}`,
      undefined,
      `overview_${encodeURIComponent(scenarioId)}.json`,
    ),

  getMonitoring: (scenarioId: string) =>
    requestWithFallback<MonitoringResponse>(
      `/api/monitoring?scenario_id=${encodeURIComponent(scenarioId)}`,
      undefined,
      `monitoring_${encodeURIComponent(scenarioId)}.json`,
    ),

  getMlIntelligence: (scenarioId: string) =>
    requestWithFallback<DisasterIntelligenceResponse>(
      `/api/ml/intelligence?scenario_id=${encodeURIComponent(scenarioId)}`,
      undefined,
      `intelligence_${encodeURIComponent(scenarioId)}.json`,
    ),

  getMlEvaluation: () =>
    requestWithFallback<MlEvaluationResponse>(
      '/api/ml/evaluation',
      undefined,
      'ml-evaluation.json',
    ),

  optimizeResources: (payload: {
    scenario_id: string;
    resource_type?: string | null;
    p_layers: number;
    shots: number;
  }) =>
    requestWithFallback<ResourceOptimizationResponse>(
      '/api/optimize/resources',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      `opt_resources_${encodeURIComponent(payload.scenario_id)}.json`,
    ),

  optimizeShelters: (payload: { scenario_id: string; p_layers: number; shots: number }) =>
    requestWithFallback<ShelterOptimizationResponse>(
      '/api/optimize/shelters',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      `opt_shelters_${encodeURIComponent(payload.scenario_id)}.json`,
    ),

  optimizeEvacuation: (payload: { scenario_id: string; p_layers: number; shots: number }) =>
    requestWithFallback<EvacuationOptimizationResponse>(
      '/api/optimize/evacuation',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      `opt_evacuation_${encodeURIComponent(payload.scenario_id)}.json`,
    ),

  runAllOptimizations: (payload: { scenario_id: string; p_layers: number; shots: number }) =>
    requestWithFallback<AnalyticsResponse>(
      '/api/optimize/run-all',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      `analytics_${encodeURIComponent(payload.scenario_id)}.json`,
    ),

  getAnalytics: (scenarioId: string) =>
    requestWithFallback<AnalyticsResponse>(
      `/api/analytics?scenario_id=${encodeURIComponent(scenarioId)}`,
      undefined,
      `analytics_${encodeURIComponent(scenarioId)}.json`,
    ),

  getDatasets: () =>
    requestWithFallback<{ datasets: DatasetSummaryItem[] }>(
      '/api/datasets',
      undefined,
      'datasets.json',
    ),

  getDatasetRecords: async (
    key: string,
    params: { search?: string; scenario_id?: string; district?: string; limit?: number } = {},
  ): Promise<DatasetRecordsResponse> => {
    const qs = new URLSearchParams();
    if (params.search) qs.set('search', params.search);
    if (params.scenario_id) qs.set('scenario_id', params.scenario_id);
    if (params.district) qs.set('district', params.district);
    if (params.limit) qs.set('limit', String(params.limit));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';

    const data = await requestWithFallback<DatasetRecordsResponse>(
      `/api/datasets/${encodeURIComponent(key)}${suffix}`,
      undefined,
      `dataset_${encodeURIComponent(key)}.json`,
    );

    // Apply client-side search filter when served from static snapshot
    if (useStaticFallback && params.search) {
      const q = params.search.trim().toLowerCase();
      const filtered = data.records.filter((row) =>
        Object.values(row).some((val) => String(val ?? '').toLowerCase().includes(q)),
      );
      return {
        ...data,
        filtered_rows: filtered.length,
        records: filtered.slice(0, params.limit ?? 250),
      };
    }

    return data;
  },

  getDatasetDownloadUrl: (key: string) =>
    useStaticFallback && !API_BASE
      ? `${STATIC_BASE}/csv/${encodeURIComponent(key)}.csv`
      : apiUrl(`/api/datasets/${encodeURIComponent(key)}/download`),

  regenerateDatasets: async () => {
    if (useStaticFallback && !API_BASE) {
      return { status: 'Static GitHub Pages snapshot mode (pre-generated CSVs active)', files: {} };
    }
    const res = await fetch(apiUrl('/api/datasets/regenerate'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    });
    if (!res.ok) {
      throw new Error(`Dataset regeneration failed (${res.status})`);
    }
    return res.json() as Promise<{ status: string; files: Record<string, number> }>;
  },
};
