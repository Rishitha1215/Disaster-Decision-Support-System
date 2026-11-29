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

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (body?.detail) detail = String(body.detail);
    } catch {
      // ignore non-json error body
    }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

export const aegisApi = {
  getScenarios: () => requestJson<{ scenarios: ScenarioSummary[] }>('/api/scenarios'),

  getOverview: (scenarioId: string) =>
    requestJson<OverviewResponse>(`/api/overview?scenario_id=${encodeURIComponent(scenarioId)}`),

  getMonitoring: (scenarioId: string) =>
    requestJson<MonitoringResponse>(`/api/monitoring?scenario_id=${encodeURIComponent(scenarioId)}`),

  getMlIntelligence: (scenarioId: string) =>
    requestJson<DisasterIntelligenceResponse>(
      `/api/ml/intelligence?scenario_id=${encodeURIComponent(scenarioId)}`,
    ),

  getMlEvaluation: () => requestJson<MlEvaluationResponse>('/api/ml/evaluation'),

  optimizeResources: (payload: {
    scenario_id: string;
    resource_type?: string | null;
    p_layers: number;
    shots: number;
  }) =>
    requestJson<ResourceOptimizationResponse>('/api/optimize/resources', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  optimizeShelters: (payload: { scenario_id: string; p_layers: number; shots: number }) =>
    requestJson<ShelterOptimizationResponse>('/api/optimize/shelters', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  optimizeEvacuation: (payload: { scenario_id: string; p_layers: number; shots: number }) =>
    requestJson<EvacuationOptimizationResponse>('/api/optimize/evacuation', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  runAllOptimizations: (payload: { scenario_id: string; p_layers: number; shots: number }) =>
    requestJson<AnalyticsResponse>('/api/optimize/run-all', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getAnalytics: (scenarioId: string) =>
    requestJson<AnalyticsResponse>(`/api/analytics?scenario_id=${encodeURIComponent(scenarioId)}`),

  getDatasets: () => requestJson<{ datasets: DatasetSummaryItem[] }>('/api/datasets'),

  getDatasetRecords: (
    key: string,
    params: { search?: string; scenario_id?: string; district?: string; limit?: number } = {},
  ) => {
    const qs = new URLSearchParams();
    if (params.search) qs.set('search', params.search);
    if (params.scenario_id) qs.set('scenario_id', params.scenario_id);
    if (params.district) qs.set('district', params.district);
    if (params.limit) qs.set('limit', String(params.limit));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return requestJson<DatasetRecordsResponse>(`/api/datasets/${encodeURIComponent(key)}${suffix}`);
  },

  getDatasetDownloadUrl: (key: string) => `/api/datasets/${encodeURIComponent(key)}/download`,

  regenerateDatasets: () =>
    requestJson<{ status: string; files: Record<string, number> }>('/api/datasets/regenerate', {
      method: 'POST',
    }),
};
