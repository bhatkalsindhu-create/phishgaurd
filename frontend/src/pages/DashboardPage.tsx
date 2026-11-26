import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  Blocks,
  BrainCircuit,
  Clock,
  ExternalLink,
  Flag,
  RefreshCw,
  ScanSearch,
  Server,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  BlockchainStatusBadge,
  EmptyState,
  GlassCard,
  HealthStatusBadge,
  KpiSkeletonGrid,
  PredictionBadge,
  ServiceOfflineNotice,
  Skeleton,
} from '@/components';
import { useSystemStatus } from '@/context/SystemStatusContext';
import { dashboardApi, mlApi } from '@/services/phishguardApi';
import { formatNumber, formatPercent, formatTimestamp } from '@/utils/formatters';

export function DashboardPage() {
  const { health, refreshHealth } = useSystemStatus();

  const statsQuery = useQuery({ queryKey: ['dashboard-stats'], queryFn: dashboardApi.stats });
  const activityQuery = useQuery({ queryKey: ['dashboard-activity'], queryFn: dashboardApi.activity });
  const distQuery = useQuery({
    queryKey: ['dashboard-dist'],
    queryFn: dashboardApi.threatDistribution,
  });
  const mlQuery = useQuery({ queryKey: ['ml-metrics-overview'], queryFn: mlApi.metrics, retry: false });

  const stats = statsQuery.data;
  const activity = activityQuery.data;
  const dist = distQuery.data;

  const isLoading = statsQuery.isLoading;
  const hasError = statsQuery.isError;

  const refetchAll = async () => {
    await refreshHealth();
    await Promise.all([statsQuery.refetch(), activityQuery.refetch(), distQuery.refetch()]);
  };

  const kpis = [
    { label: 'Total URLs Scanned', value: formatNumber(stats?.totalUrlsScanned), icon: ScanSearch, tone: 'text-accent-primary' },
    { label: 'Phishing Predictions', value: formatNumber(stats?.phishingPredictions), icon: ShieldAlert, tone: 'text-status-danger' },
    { label: 'Legitimate Predictions', value: formatNumber(stats?.legitimatePredictions), icon: ShieldCheck, tone: 'text-status-success' },
    { label: 'High-Risk URLs Detected', value: formatNumber(stats?.highRiskUrlsDetected), icon: Activity, tone: 'text-status-warning' },
    { label: 'Verified Blockchain', value: formatNumber(stats?.verifiedBlockchainRecords), icon: Blocks, tone: 'text-accent-secondary' },
    { label: 'Pending Blockchain', value: formatNumber(stats?.pendingBlockchainRecords), icon: Clock, tone: 'text-status-warning' },
    { label: 'Community Reports', value: formatNumber(stats?.communityReports), icon: Flag, tone: 'text-accent-primary' },
    { label: 'Model Eval Accuracy', value: formatPercent(stats?.modelEvaluationAccuracy), icon: BrainCircuit, tone: 'text-status-success' },
  ];

  return (
    <div className="space-y-6">
      {/* Infrastructure Health Strip */}
      <div className="grid gap-4 md:grid-cols-3">
        <GlassCard padding="sm" className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Server className="h-5 w-5 text-accent-primary" />
            <div>
              <p className="text-[11px] text-text-muted">Backend &amp; SQLite</p>
              <p className="text-sm font-semibold text-text-primary">FastAPI ORM</p>
            </div>
          </div>
          <HealthStatusBadge state={health.backend.status} />
        </GlassCard>

        <GlassCard padding="sm" className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <BrainCircuit className="h-5 w-5 text-accent-primary" />
            <div>
              <p className="text-[11px] text-text-muted">ML Inference</p>
              <p className="text-sm font-semibold text-text-primary">
                {health.mlModel.activeModel || 'Awaiting Artifact'}
              </p>
            </div>
          </div>
          <HealthStatusBadge state={health.mlModel.status} />
        </GlassCard>

        <GlassCard padding="sm" className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Blocks className="h-5 w-5 text-accent-secondary" />
            <div>
              <p className="text-[11px] text-text-muted">Ethereum Registry</p>
              <p className="text-sm font-semibold text-text-primary">
                {health.blockchain.networkName || 'Hardhat RPC'}
              </p>
            </div>
          </div>
          <HealthStatusBadge state={health.blockchain.status} />
        </GlassCard>
      </div>

      {hasError && (
        <ServiceOfflineNotice
          title="Unable to Load Dashboard Telemetry"
          description={statsQuery.error instanceof Error ? statsQuery.error.message : 'Backend unavailable.'}
          onRetry={() => void refetchAll()}
        />
      )}

      {/* 8 KPI Cards */}
      {isLoading ? (
        <KpiSkeletonGrid count={8} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {kpis.map((kpi) => {
            const Icon = kpi.icon;
            return (
              <GlassCard key={kpi.label} hover padding="sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-text-muted">{kpi.label}</span>
                  <Icon className={`h-4 w-4 ${kpi.tone}`} />
                </div>
                <p className="mt-2.5 font-mono text-2xl font-bold text-text-primary">{kpi.value}</p>
              </GlassCard>
            );
          })}
        </div>
      )}

      {/* Daily Scanning Activity & Threat Distribution */}
      <div className="grid gap-6 lg:grid-cols-12">
        <GlassCard className="lg:col-span-7">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-text-primary">Daily Scanning Activity</h2>
              <p className="text-xs text-text-muted">Real SQLite daily counts for your account</p>
            </div>
            <button
              type="button"
              onClick={() => void refetchAll()}
              aria-label="Refresh dashboard"
              className="rounded-lg p-1.5 text-text-muted hover:bg-bg-secondary hover:text-text-primary"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
          </div>
          <div className="mt-4 h-64">
            {activityQuery.isLoading ? (
              <Skeleton className="h-full w-full" />
            ) : !activity?.dailyActivity.length ? (
              <EmptyState
                compact
                icon={ScanSearch}
                title="No Daily Scans Recorded Yet"
                description="Analyze your first URL in the Scanner to begin populating real telemetry charts."
                actionLabel="Open URL Scanner"
                actionTo="/scanner"
              />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={activity.dailyActivity}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                  <XAxis dataKey="date" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} />
                  <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 11 }} allowDecimals={false} />
                  <Tooltip contentStyle={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', borderRadius: '10px', fontSize: '12px' }} />
                  <Line type="monotone" dataKey="phishing" name="Phishing" stroke="#EF4444" strokeWidth={2} />
                  <Line type="monotone" dataKey="legitimate" name="Legitimate" stroke="#22C55E" strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </GlassCard>

        <GlassCard className="lg:col-span-5">
          <h2 className="text-base font-semibold text-text-primary">Threat Classification Distribution</h2>
          <p className="text-xs text-text-muted">Phishing vs. Legitimate URL ratio</p>
          <div className="mt-4 h-64">
            {distQuery.isLoading ? (
              <Skeleton className="h-full w-full" />
            ) : !dist?.classificationDistribution.length ? (
              <EmptyState
                compact
                icon={Activity}
                title="No Classification Data"
                description="Classification proportions appear once URLs have been scanned."
              />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={dist.classificationDistribution}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={56}
                    outerRadius={86}
                    paddingAngle={4}
                  >
                    {dist.classificationDistribution.map((item) => (
                      <Cell key={item.name} fill={item.color} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', borderRadius: '10px', fontSize: '12px' }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </GlassCard>
      </div>

      {/* Weekly Trends, Risk Level Distribution & Blockchain Activity */}
      <div className="grid gap-6 lg:grid-cols-3">
        <GlassCard>
          <h2 className="text-sm font-semibold text-text-primary">Weekly Scanning Trends</h2>
          <div className="mt-3 h-52">
            {!activity?.weeklyTrends.length ? (
              <EmptyState compact icon={ScanSearch} title="No Weekly Trends" description="Weekly scan volume populates automatically." />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={activity.weeklyTrends}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                  <XAxis dataKey="week" tick={{ fill: 'var(--text-muted)', fontSize: 10 }} />
                  <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 10 }} allowDecimals={false} />
                  <Tooltip contentStyle={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', borderRadius: '10px', fontSize: '12px' }} />
                  <Area type="monotone" dataKey="total" stroke="#00D9FF" fill="#00D9FF" fillOpacity={0.18} />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </GlassCard>

        <GlassCard>
          <h2 className="text-sm font-semibold text-text-primary">Risk Level Distribution</h2>
          <div className="mt-3 h-52">
            {!dist?.riskLevelDistribution.length ? (
              <EmptyState compact icon={ShieldAlert} title="No Risk Buckets" description="Low, Moderate, High, and Critical counts render after scanning." />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dist.riskLevelDistribution}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                  <XAxis dataKey="level" tick={{ fill: 'var(--text-muted)', fontSize: 10 }} />
                  <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 10 }} allowDecimals={false} />
                  <Tooltip contentStyle={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', borderRadius: '10px', fontSize: '12px' }} />
                  <Bar dataKey="count" fill="#8B5CF6" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </GlassCard>

        <GlassCard>
          <h2 className="text-sm font-semibold text-text-primary">Blockchain Transaction Activity</h2>
          <div className="mt-3 h-52">
            {!activity?.blockchainActivity.length ? (
              <EmptyState compact icon={Blocks} title="No Anchored Txs" description="Daily Ethereum confirmations appear here after anchoring scans." />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={activity.blockchainActivity}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                  <XAxis dataKey="date" tick={{ fill: 'var(--text-muted)', fontSize: 10 }} />
                  <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 10 }} allowDecimals={false} />
                  <Tooltip contentStyle={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', borderRadius: '10px', fontSize: '12px' }} />
                  <Bar dataKey="confirmed" fill="#22C55E" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </GlassCard>
      </div>

      {/* Recent Scans & ML Model Performance Overview */}
      <div className="grid gap-6 lg:grid-cols-12">
        <GlassCard className="lg:col-span-7">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-text-primary">Recent Scan Activity</h2>
            <Link to="/history" className="inline-flex items-center gap-1 text-xs font-semibold text-accent-primary hover:underline">
              <span>View All</span>
              <ExternalLink className="h-3 w-3" />
            </Link>
          </div>
          <div className="mt-4">
            {!stats?.recentScans.length ? (
              <EmptyState
                compact
                icon={ScanSearch}
                title="No Scans Yet"
                description="Your recent URL, bulk, and QR scans will appear here."
                actionLabel="Scan a URL"
                actionTo="/scanner"
              />
            ) : (
              <div className="divide-y divide-border-subtle">
                {stats.recentScans.map((scan) => (
                  <div key={scan.scanId} className="flex items-center justify-between gap-3 py-3 text-xs">
                    <div className="min-w-0">
                      <p className="truncate font-mono font-semibold text-text-primary">{scan.hostname}</p>
                      <p className="text-[11px] text-text-muted">
                        {scan.scanType.toUpperCase()} • {formatTimestamp(scan.createdAt)}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <PredictionBadge prediction={scan.prediction} />
                      <BlockchainStatusBadge status={scan.blockchainStatus} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </GlassCard>

        <GlassCard className="lg:col-span-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-text-primary">ML Model Overview</h2>
            <Link to="/ml-analytics" className="text-xs font-semibold text-accent-primary hover:underline">
              Open Lab
            </Link>
          </div>
          {mlQuery.data ? (
            <div className="mt-4 space-y-3 text-xs">
              <div className="rounded-xl border border-border-subtle bg-bg-secondary/40 p-3">
                <p className="text-text-muted">Active Classifier</p>
                <p className="mt-0.5 font-semibold text-text-primary">
                  {mlQuery.data.activeModel.name} (v{mlQuery.data.activeModel.version})
                </p>
                <p className="mt-0.5 text-[11px] text-text-muted">{mlQuery.data.dataset.name}</p>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-xl border border-border-subtle p-3">
                  <p className="text-text-muted">Test Accuracy</p>
                  <p className="mt-1 font-mono text-base font-bold text-text-primary">
                    {formatPercent(mlQuery.data.activeModel.accuracy)}
                  </p>
                </div>
                <div className="rounded-xl border border-border-subtle p-3">
                  <p className="text-text-muted">Test F1-Score</p>
                  <p className="mt-1 font-mono text-base font-bold text-text-primary">
                    {formatPercent(mlQuery.data.activeModel.f1Score)}
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <EmptyState compact icon={BrainCircuit} title="ML Metrics Unavailable" description="Ensure trained artifacts exist in ml/." />
          )}
        </GlassCard>
      </div>
    </div>
  );
}
