import { useQuery } from '@tanstack/react-query';
import {
  BarChart3,
  BrainCircuit,
  Clock,
  Database,
  Download,
  FileSpreadsheet,
  Info,
  Layers,
} from 'lucide-react';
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
import { EmptyState, GlassCard, Skeleton, StatusBadge } from '@/components';
import { apiConfig } from '@/services/apiClient';
import { mlApi } from '@/services/phishguardApi';
import { formatNumber, formatTimestamp } from '@/utils/formatters';

export function AnalyticsPage() {
  const expQuery = useQuery({ queryKey: ['ml-experiments'], queryFn: mlApi.experiments });
  const metrics = expQuery.data?.metrics;
  const experiments = expQuery.data?.experiments;
  const chartUrls = expQuery.data?.chartUrls || [];

  const downloadJson = (filename: string, obj: unknown) => {
    const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const downloadCsv = () => {
    if (!metrics?.models.length) return;
    const headers = ['Model', 'Accuracy', 'Precision', 'Recall', 'F1_Score', 'ROC_AUC', 'FPR', 'FNR', 'Train_Sec', 'Latency_ms'];
    const rows = metrics.models.map((m) => [
      m.modelName,
      m.accuracy,
      m.precision,
      m.recall,
      m.f1Score,
      m.rocAuc,
      m.falsePositiveRate,
      m.falseNegativeRate,
      m.trainingDurationSeconds,
      m.predictionLatencyMsPerUrl,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'phishguard-ml-metrics.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  if (expQuery.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-80 w-full" />
      </div>
    );
  }

  if (!metrics) {
    return (
      <GlassCard>
        <EmptyState
          icon={BrainCircuit}
          title="ML Evaluation Metrics Unavailable"
          description="Ensure the backend is running and ml/metrics.json has been generated."
        />
      </GlassCard>
    );
  }

  const comparisonData = metrics.models.map((m) => ({
    name: m.modelName,
    Accuracy: Number((m.accuracy * 100).toFixed(2)),
    Precision: Number((m.precision * 100).toFixed(2)),
    Recall: Number((m.recall * 100).toFixed(2)),
    'F1-Score': Number((m.f1Score * 100).toFixed(2)),
    'ROC-AUC': Number((m.rocAuc * 100).toFixed(2)),
  }));

  const lrModel = metrics.models.find((m) => m.modelName === 'Logistic Regression');
  const rfModel = metrics.models.find((m) => m.modelName === 'Random Forest');
  const rocMerged = (lrModel?.rocCurve || []).map((pt, i) => ({
    fpr: pt.fpr,
    lrTpr: pt.tpr,
    rfTpr: rfModel?.rocCurve[i]?.tpr ?? null,
  }));

  const backendOrigin = apiConfig.baseUrl.replace(/\/api$/, '');

  return (
    <div className="space-y-6">
      {/* Header + Download Buttons */}
      <GlassCard accent="cyan">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-xl font-bold text-text-primary">Machine Learning Analytics Laboratory</h2>
            <p className="mt-1 text-xs text-text-muted">
              {metrics.dataset.name} • {metrics.dataset.splitStrategy} • License: {metrics.dataset.license}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => downloadJson('phishguard-experiments.json', { metrics, experiments })}
              className="inline-flex items-center gap-1.5 rounded-xl border border-accent-primary/40 bg-accent-primary/10 px-3.5 py-2 text-xs font-semibold text-accent-primary"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download JSON</span>
            </button>
            <button
              type="button"
              onClick={downloadCsv}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border-subtle bg-bg-elevated px-3.5 py-2 text-xs font-semibold text-text-primary"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>
      </GlassCard>

      {/* Dataset & Active Model Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <GlassCard padding="sm">
          <div className="flex justify-between text-xs text-text-muted">
            <span>Dataset Splits</span>
            <Database className="h-4 w-4 text-accent-primary" />
          </div>
          <p className="mt-2 font-mono text-sm font-bold text-text-primary">
            {formatNumber(metrics.dataset.totalSamples)} usable URLs
          </p>
          <p className="mt-0.5 font-mono text-[11px] text-text-muted">
            Train {formatNumber(metrics.dataset.trainingSamples)} • Val {formatNumber(metrics.dataset.validationSamples)} • Test {formatNumber(metrics.dataset.testingSamples)}
          </p>
        </GlassCard>

        <GlassCard padding="sm">
          <div className="flex justify-between text-xs text-text-muted">
            <span>Class Balance</span>
            <Layers className="h-4 w-4 text-accent-secondary" />
          </div>
          <p className="mt-2 font-mono text-sm font-bold text-text-primary">
            Legit {formatNumber(metrics.dataset.legitimateSamples)} / Phish {formatNumber(metrics.dataset.phishingSamples)}
          </p>
          <p className="mt-0.5 text-[11px] text-text-muted">
            Features: {metrics.dataset.featureCount} lexical + char n-grams
          </p>
        </GlassCard>

        <GlassCard padding="sm">
          <div className="flex justify-between text-xs text-text-muted">
            <span>Active Production Model</span>
            <BrainCircuit className="h-4 w-4 text-status-success" />
          </div>
          <p className="mt-2 text-sm font-bold text-text-primary">
            {metrics.activeModel.name} (v{metrics.activeModel.version})
          </p>
          <p className="mt-0.5 text-[11px] text-text-muted">
            Trained {formatTimestamp(metrics.activeModel.trainedAt)}
          </p>
        </GlassCard>

        <GlassCard padding="sm">
          <div className="flex justify-between text-xs text-text-muted">
            <span>Speed &amp; Latency</span>
            <Clock className="h-4 w-4 text-accent-primary" />
          </div>
          <p className="mt-2 font-mono text-sm font-bold text-text-primary">
            Train: {metrics.activeModel.trainingDurationSeconds}s
          </p>
          <p className="mt-0.5 font-mono text-[11px] text-text-muted">
            Inference: {metrics.activeModel.predictionLatencyMsPerUrl} ms / URL
          </p>
        </GlassCard>
      </div>

      {/* Model Comparison Bar Chart & ROC Curves */}
      <div className="grid gap-6 lg:grid-cols-12">
        <GlassCard className="lg:col-span-7">
          <h3 className="text-base font-bold text-text-primary">
            Logistic Regression vs. Random Forest (Held-Out Test Set)
          </h3>
          <div className="mt-4 h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={comparisonData}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                <XAxis dataKey="name" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} />
                <YAxis domain={[0, 100]} tick={{ fill: 'var(--text-muted)', fontSize: 11 }} />
                <Tooltip contentStyle={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', borderRadius: '10px', fontSize: '12px' }} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="Accuracy" fill="#00D9FF" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Precision" fill="#8B5CF6" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Recall" fill="#22C55E" radius={[4, 4, 0, 0]} />
                <Bar dataKey="F1-Score" fill="#F59E0B" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </GlassCard>

        <GlassCard className="lg:col-span-5">
          <h3 className="text-base font-bold text-text-primary">ROC Curves Comparison</h3>
          <p className="text-xs text-text-muted">
            LR AUC {lrModel?.rocAuc} vs. RF AUC {rfModel?.rocAuc}
          </p>
          <div className="mt-4 h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={rocMerged}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                <XAxis dataKey="fpr" tick={{ fill: 'var(--text-muted)', fontSize: 10 }} />
                <YAxis domain={[0, 1]} tick={{ fill: 'var(--text-muted)', fontSize: 10 }} />
                <Tooltip contentStyle={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', borderRadius: '10px', fontSize: '12px' }} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Line type="monotone" dataKey="lrTpr" name="Logistic Regression" stroke="#00D9FF" dot={false} strokeWidth={2} />
                <Line type="monotone" dataKey="rfTpr" name="Random Forest" stroke="#8B5CF6" dot={false} strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </GlassCard>
      </div>

      {/* Confusion Matrices & Global Feature Importance */}
      <div className="grid gap-6 lg:grid-cols-12">
        <GlassCard className="lg:col-span-6">
          <h3 className="text-base font-bold text-text-primary">Held-Out Test Confusion Matrices</h3>
          <div className="mt-4 space-y-5">
            {metrics.models.map((m) => (
              <div key={m.modelName} className="rounded-xl border border-border-subtle bg-bg-secondary/35 p-4">
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-sm font-bold text-text-primary">{m.modelName}</span>
                  <StatusBadge variant={m.isProduction ? 'online' : 'neutral'} label={m.isProduction ? 'Selected Active' : 'Evaluated'} />
                </div>
                <div className="grid grid-cols-2 gap-2 text-center font-mono text-xs">
                  <div className="rounded-lg border border-status-success/30 bg-status-success/10 p-2.5">
                    <p className="text-lg font-bold text-status-success">{m.confusionMatrix.trueNegative}</p>
                    <p className="text-[10px] text-text-muted">True Negative (Legit)</p>
                  </div>
                  <div className="rounded-lg border border-status-warning/30 bg-status-warning/10 p-2.5">
                    <p className="text-lg font-bold text-status-warning">{m.confusionMatrix.falsePositive}</p>
                    <p className="text-[10px] text-text-muted">False Positive</p>
                  </div>
                  <div className="rounded-lg border border-status-danger/30 bg-status-danger/10 p-2.5">
                    <p className="text-lg font-bold text-status-danger">{m.confusionMatrix.falseNegative}</p>
                    <p className="text-[10px] text-text-muted">False Negative</p>
                  </div>
                  <div className="rounded-lg border border-status-success/30 bg-status-success/10 p-2.5">
                    <p className="text-lg font-bold text-status-success">{m.confusionMatrix.truePositive}</p>
                    <p className="text-[10px] text-text-muted">True Positive (Phish)</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </GlassCard>

        <GlassCard className="lg:col-span-6">
          <h3 className="text-base font-bold text-text-primary">Random Forest Global Feature Importance</h3>
          <p className="mt-1 text-xs text-text-muted">{metrics.featureImportanceNote}</p>
          <div className="mt-4 h-80">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={metrics.featureImportance} layout="vertical" margin={{ left: 28 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                <XAxis type="number" tick={{ fill: 'var(--text-muted)', fontSize: 10 }} />
                <YAxis type="category" dataKey="label" width={145} tick={{ fill: 'var(--text-secondary)', fontSize: 10 }} />
                <Tooltip contentStyle={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', borderRadius: '10px', fontSize: '12px' }} />
                <Bar dataKey="importance" fill="#00D9FF" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </GlassCard>
      </div>

      {/* Metrics Explanation & Generated Matplotlib Experiment Figures */}
      <GlassCard>
        <div className="flex items-center gap-2 text-accent-primary">
          <Info className="h-4 w-4" />
          <h3 className="text-base font-bold text-text-primary">Understanding Evaluation Metrics</h3>
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4 text-xs">
          <div className="rounded-xl border border-border-subtle p-3.5">
            <p className="font-bold text-text-primary">Accuracy</p>
            <p className="mt-1 text-text-muted">Overall proportion of correctly classified URLs across both phishing and legitimate classes.</p>
          </div>
          <div className="rounded-xl border border-border-subtle p-3.5">
            <p className="font-bold text-text-primary">Precision</p>
            <p className="mt-1 text-text-muted">Of URLs flagged as phishing, the fraction that are genuinely phishing (controls false alarms).</p>
          </div>
          <div className="rounded-xl border border-border-subtle p-3.5">
            <p className="font-bold text-text-primary">Recall</p>
            <p className="mt-1 text-text-muted">Of all actual phishing URLs in the test set, the fraction successfully caught by the model.</p>
          </div>
          <div className="rounded-xl border border-border-subtle p-3.5">
            <p className="font-bold text-text-primary">F1-Score</p>
            <p className="mt-1 text-text-muted">Harmonic mean balancing Precision and Recall, used as the validation selection criterion.</p>
          </div>
        </div>
      </GlassCard>

      {chartUrls.length > 0 && (
        <GlassCard>
          <div className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-accent-secondary" />
            <h3 className="text-base font-bold text-text-primary">Generated Experiment Figures (Matplotlib)</h3>
          </div>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {chartUrls.map((url) => (
              <div key={url} className="overflow-hidden rounded-xl border border-border-subtle bg-bg-secondary/40 p-2">
                <img src={`${backendOrigin}${url}`} alt={url} className="h-auto w-full rounded-lg" loading="lazy" />
              </div>
            ))}
          </div>
        </GlassCard>
      )}
    </div>
  );
}
