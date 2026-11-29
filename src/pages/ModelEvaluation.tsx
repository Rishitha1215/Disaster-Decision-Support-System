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
import { RefreshCw } from 'lucide-react';
import {
  DSSAP_COLORS,
  ErrorState,
  LoadingState,
  MetricCard,
  RiskText,
  SectionCard,
} from '../components/dssap/DesignSystem';
import { aegisApi } from '../services/api';
import type { MlEvaluationResponse } from '../types/aegis';

function pct(val: number): string {
  return `${(val * 100).toFixed(1)}%`;
}

export function ModelEvaluation() {
  const [data, setData] = useState<MlEvaluationResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadEvaluation = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await aegisApi.getMlEvaluation();
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch ML evaluation metrics');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadEvaluation();
  }, []);

  if (loading && !data) {
    return <LoadingState label="Running Scikit-learn cross-validation evaluation suite..." />;
  }

  if (error && !data) {
    return <ErrorState message={error} onRetry={loadEvaluation} />;
  }

  if (!data) return null;

  const { classification, regression_shelter_demand: regShelter, regression_response_time: regResponse } = data;

  const featureChartData = data.feature_importances.map((f) => ({
    feature: f.feature.replace(/_/g, ' '),
    classification: Number((f.classification_importance * 100).toFixed(1)),
    regression: Number((f.regression_importance * 100).toFixed(1)),
  }));

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col justify-between gap-4 rounded-md border border-[#D9DFD8] bg-white p-5 lg:flex-row lg:items-center">
        <div>
          <p className="text-xs font-medium text-[#64716D]">
            Scikit-learn Cross-Validation Diagnostics · {data.dataset_records_evaluated} Synthetic Scenario Records
          </p>
          <h2 className="font-display mt-1 text-xl font-bold text-[#202A28]">
            Machine Learning Model Evaluation
          </h2>
          <p className="mt-1 text-xs text-[#64716D]">
            Out-of-fold validation metrics computed directly by the Python Scikit-learn backend ({data.validation_strategy}). All scores reflect genuine model behavior on synthetic Coastal Andhra Pradesh disaster datasets.
          </p>
        </div>

        <button
          type="button"
          onClick={loadEvaluation}
          disabled={loading}
          className="inline-flex shrink-0 items-center gap-2 rounded border border-[#D9DFD8] bg-[#F7F7F2] px-4 py-2 text-xs font-semibold text-[#202A28] hover:bg-[#ECEEE9] disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Recompute Metrics
        </button>
      </div>

      {/* Classification Metrics Strip */}
      <div>
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-sm font-semibold text-[#173D35]">
            1. Disaster Severity Classification — {classification.model_name}
          </h3>
          <span className="text-xs text-[#64716D]">Target: {classification.target}</span>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <MetricCard
            label="Classification Accuracy"
            value={pct(classification.accuracy)}
            subtext="Out-of-fold stratified CV accuracy"
            tone="forest"
          />
          <MetricCard
            label="Weighted Precision"
            value={pct(classification.precision)}
            subtext="Positive predictive reliability"
            tone="teal"
          />
          <MetricCard
            label="Weighted Recall"
            value={pct(classification.recall)}
            subtext="True severity band capture rate"
            tone="default"
          />
          <MetricCard
            label="Weighted F1-Score"
            value={pct(classification.f1_score)}
            subtext="Harmonic mean of precision & recall"
            tone="forest"
          />
        </div>
      </div>

      {/* Regression Metrics Comparison */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <SectionCard
          title={`2A. Shelter Demand Regression — ${regShelter.model_name}`}
          subtitle={`Target: ${regShelter.target} (${regShelter.unit})`}
        >
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded bg-[#F7F7F2] p-3.5">
              <p className="text-xs text-[#64716D]">MAE</p>
              <p className="font-mono-tabular mt-1 text-xl font-bold text-[#202A28]">
                {regShelter.mae.toLocaleString()}
              </p>
              <p className="text-[11px] text-[#64716D]">{regShelter.unit}</p>
            </div>
            <div className="rounded bg-[#F7F7F2] p-3.5">
              <p className="text-xs text-[#64716D]">RMSE</p>
              <p className="font-mono-tabular mt-1 text-xl font-bold text-[#202A28]">
                {regShelter.rmse.toLocaleString()}
              </p>
              <p className="text-[11px] text-[#64716D]">{regShelter.unit}</p>
            </div>
            <div className="rounded bg-[#EDF3F1] p-3.5">
              <p className="text-xs text-[#173D35]">R² Score</p>
              <p className="font-mono-tabular mt-1 text-xl font-bold text-[#173D35]">
                {regShelter.r2.toFixed(4)}
              </p>
              <p className="text-[11px] text-[#31877D]">Explained variance</p>
            </div>
          </div>
        </SectionCard>

        <SectionCard
          title={`2B. Response Time Regression — ${regResponse.model_name}`}
          subtitle={`Target: ${regResponse.target} (${regResponse.unit})`}
        >
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded bg-[#F7F7F2] p-3.5">
              <p className="text-xs text-[#64716D]">MAE</p>
              <p className="font-mono-tabular mt-1 text-xl font-bold text-[#202A28]">
                {regResponse.mae.toFixed(2)}
              </p>
              <p className="text-[11px] text-[#64716D]">{regResponse.unit}</p>
            </div>
            <div className="rounded bg-[#F7F7F2] p-3.5">
              <p className="text-xs text-[#64716D]">RMSE</p>
              <p className="font-mono-tabular mt-1 text-xl font-bold text-[#202A28]">
                {regResponse.rmse.toFixed(2)}
              </p>
              <p className="text-[11px] text-[#64716D]">{regResponse.unit}</p>
            </div>
            <div className="rounded bg-[#EDF3F1] p-3.5">
              <p className="text-xs text-[#173D35]">R² Score</p>
              <p className="font-mono-tabular mt-1 text-xl font-bold text-[#173D35]">
                {regResponse.r2.toFixed(4)}
              </p>
              <p className="text-[11px] text-[#31877D]">Explained variance</p>
            </div>
          </div>
        </SectionCard>
      </div>

      {/* Per-Class Classification Report & Confusion Matrix */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="xl:col-span-6">
          <SectionCard
            title="Per-Class Severity Classification Breakdown"
            subtitle="Precision, recall, F1-score, and record support per risk tier"
            noPadding
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#ECEEE9] bg-[#F7F7F2] font-semibold text-[#64716D]">
                  <tr>
                    <th className="px-4 py-3">Severity Class</th>
                    <th className="px-4 py-3 text-right">Support</th>
                    <th className="px-4 py-3 text-right">Precision</th>
                    <th className="px-4 py-3 text-right">Recall</th>
                    <th className="px-4 py-3 text-right">F1-Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEEE9]">
                  {classification.per_class_metrics.map((row) => (
                    <tr key={row.label} className="hover:bg-[#F7F7F2]">
                      <td className="px-4 py-2.5">
                        <RiskText level={row.label} />
                      </td>
                      <td className="font-mono-tabular px-4 py-2.5 text-right text-[#64716D]">
                        {row.support}
                      </td>
                      <td className="font-mono-tabular px-4 py-2.5 text-right text-[#202A28]">
                        {pct(row.precision)}
                      </td>
                      <td className="font-mono-tabular px-4 py-2.5 text-right text-[#202A28]">
                        {pct(row.recall)}
                      </td>
                      <td className="font-mono-tabular px-4 py-2.5 text-right font-semibold text-[#173D35]">
                        {pct(row.f1_score)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionCard>
        </div>

        <div className="xl:col-span-6">
          <SectionCard
            title="Out-of-Fold Confusion Matrix"
            subtitle="Rows = Observed Severity Class · Columns = ML Predicted Severity Class"
          >
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-center text-xs">
                <thead>
                  <tr>
                    <th className="border border-[#ECEEE9] bg-[#F7F7F2] px-3 py-2 text-left text-[#64716D]">
                      Observed \ Predicted
                    </th>
                    {classification.labels.map((lbl) => (
                      <th
                        key={lbl}
                        className="border border-[#ECEEE9] bg-[#F7F7F2] px-3 py-2 font-semibold text-[#202A28]"
                      >
                        {lbl}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {classification.confusion_matrix.map((row, rIdx) => (
                    <tr key={classification.labels[rIdx]}>
                      <td className="border border-[#ECEEE9] bg-[#F7F7F2] px-3 py-2 text-left font-semibold text-[#202A28]">
                        {classification.labels[rIdx]}
                      </td>
                      {row.map((val, cIdx) => {
                        const isDiag = rIdx === cIdx;
                        return (
                          <td
                            key={cIdx}
                            className={`font-mono-tabular border border-[#ECEEE9] px-3 py-2.5 ${
                              isDiag
                                ? 'bg-[#EDF3F1] font-bold text-[#173D35]'
                                : val > 0
                                  ? 'bg-[#FDF4F3] font-semibold text-[#B84A42]'
                                  : 'bg-white text-[#64716D]'
                            }`}
                          >
                            {val}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionCard>
        </div>
      </div>

      {/* Feature Importance + Actual vs Predicted Shelter Demand */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="xl:col-span-6">
          <SectionCard
            title="Feature Importance Comparison (%)"
            subtitle="Relative weight of meteorological and exposure inputs across Random Forest models"
          >
            <div className="h-[300px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={featureChartData}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 20, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#ECEEE9" />
                  <XAxis type="number" unit="%" tick={{ fontSize: 11, fill: '#64716D' }} />
                  <YAxis
                    type="category"
                    dataKey="feature"
                    width={125}
                    tick={{ fontSize: 11, fill: '#202A28' }}
                  />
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
                    dataKey="classification"
                    name="Classifier Importance (%)"
                    fill={DSSAP_COLORS.forest}
                    radius={[0, 3, 3, 0]}
                  />
                  <Bar
                    dataKey="regression"
                    name="Shelter Regressor (%)"
                    fill={DSSAP_COLORS.teal}
                    radius={[0, 3, 3, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </SectionCard>
        </div>

        <div className="xl:col-span-6">
          <SectionCard
            title="Actual vs. Out-of-Fold Predicted Shelter Demand"
            subtitle="Comparison across sampled Coastal Andhra Pradesh scenario records"
          >
            <div className="h-[300px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.residual_samples} margin={{ top: 8, right: 16, left: 0, bottom: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#ECEEE9" />
                  <XAxis
                    dataKey="district"
                    tick={{ fontSize: 10, fill: '#64716D' }}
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
                  <Line
                    type="monotone"
                    dataKey="actual_shelter_demand"
                    name="Observed Demand"
                    stroke={DSSAP_COLORS.forest}
                    strokeWidth={2}
                    dot={{ r: 3 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="predicted_shelter_demand"
                    name="ML Predicted Demand"
                    stroke={DSSAP_COLORS.amber}
                    strokeWidth={2}
                    strokeDasharray="4 4"
                    dot={{ r: 3 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </SectionCard>
        </div>
      </div>

      {/* Methodology Note */}
      <div className="rounded-md border border-[#D9DFD8] bg-[#ECEEE9] px-5 py-4 text-xs text-[#202A28]">
        <p className="font-semibold text-[#173D35]">Validation Transparency Statement</p>
        <p className="mt-1 leading-relaxed text-[#64716D]">
          Every metric displayed above is computed live in Python using Scikit-learn out-of-fold cross-validation (<code className="font-mono-tabular text-[#202A28]">cross_val_predict</code>) across the structured synthetic Coastal Andhra Pradesh datasets. No scores are hardcoded or artificially inflated. Operational deployment would require re-training and calibration against verified historical meteorological and IMD/SDMA disaster archives.
        </p>
      </div>
    </div>
  );
}
