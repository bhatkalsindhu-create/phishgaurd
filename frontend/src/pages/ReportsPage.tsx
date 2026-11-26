import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Download,
  ExternalLink,
  FileJson,
  FileSpreadsheet,
  FileText,
  Filter,
  Printer,
  RefreshCw,
  Search,
  ShieldAlert,
} from 'lucide-react';
import {
  BlockchainStatusBadge,
  EmptyState,
  GlassCard,
  PredictionBadge,
  SlideDrawer,
  StatusBadge,
  TableSkeleton,
} from '@/components';
import { useToast } from '@/context/ToastContext';
import { reportsApi } from '@/services/phishguardApi';
import type { BlockchainStatusType, ScanResult } from '@/types/api';
import { formatTimestamp, truncateMiddle } from '@/utils/formatters';

interface ReportSummaryRow {
  reportId: string;
  scanId: string;
  scanType: string;
  redactedUrl: string;
  hostname: string;
  prediction: string;
  riskScore: number;
  riskLevel: string;
  modelName: string;
  modelVersion: string;
  blockchainStatus: BlockchainStatusType;
  transactionHash: string | null;
  createdAt: string;
}

export function ReportsPage() {
  const { showToast } = useToast();
  const [search, setSearch] = useState('');
  const [classification, setClassification] = useState('');
  const [selectedScanId, setSelectedScanId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ['reports', search, classification],
    queryFn: () =>
      reportsApi.list({
        search: search.trim() || undefined,
        classification: classification || undefined,
      }),
  });

  const detailQuery = useQuery<ScanResult & { reportId: string; disclaimer: string }>({
    queryKey: ['report-detail', selectedScanId],
    queryFn: () => reportsApi.detail(selectedScanId!),
    enabled: Boolean(selectedScanId),
  });

  const items = ((data?.items ?? []) as unknown as ReportSummaryRow[]) || [];

  const handleDownload = async (scanId: string, format: 'json' | 'csv') => {
    setDownloadingId(`${scanId}-${format}`);
    try {
      await reportsApi.download(scanId, format);
      showToast({
        variant: 'success',
        title: `Report exported (${format.toUpperCase()})`,
        description: `Downloaded security audit report for scan ${scanId}.`,
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Export failed',
        description: err instanceof Error ? err.message : 'Unable to export report.',
      });
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center print:hidden">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-text-primary">
            Security Audit Reports
          </h1>
          <p className="mt-1 text-sm text-text-muted">
            Generate print-ready, JSON, and CSV inspection reports backed by persisted scan records
            and blockchain verification metadata.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refetch()}
          disabled={isFetching}
          className="inline-flex items-center gap-2 rounded-xl border border-border-subtle bg-bg-secondary/80 px-3.5 py-2 text-xs font-medium text-text-primary transition hover:border-accent-primary/40"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`} />
          Refresh Reports
        </button>
      </div>

      <GlassCard className="print:hidden">
        <div className="grid gap-3 md:grid-cols-3">
          <div className="relative md:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by scan ID or hostname..."
              className="w-full rounded-xl border border-border-subtle bg-bg-primary/70 py-2.5 pl-9 pr-3 text-sm text-text-primary outline-none transition focus:border-accent-primary"
            />
          </div>
          <div className="relative">
            <Filter className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
            <select
              aria-label="Filter reports by classification"
              value={classification}
              onChange={(e) => setClassification(e.target.value)}
              className="w-full rounded-xl border border-border-subtle bg-bg-primary/70 py-2.5 pl-9 pr-3 text-sm text-text-primary outline-none transition focus:border-accent-primary"
            >
              <option value="">All Classifications</option>
              <option value="Phishing">Phishing Only</option>
              <option value="Legitimate">Legitimate Only</option>
            </select>
          </div>
        </div>
      </GlassCard>

      <GlassCard padding="none" className="overflow-hidden print:hidden">
        {isLoading ? (
          <div className="p-6">
            <TableSkeleton rows={5} />
          </div>
        ) : isError ? (
          <EmptyState
            icon={ShieldAlert}
            title="Unable to Load Reports"
            description="Could not retrieve your security reports from the FastAPI backend."
            actionLabel="Retry"
            onAction={() => void refetch()}
          />
        ) : items.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="No Security Reports Available"
            description="Scan a URL, bulk batch, email snippet, or QR code first to generate structured forensic reports."
            actionLabel="Open URL Scanner"
            actionTo="/scanner"
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead className="border-b border-border-subtle bg-bg-secondary/60 text-xs uppercase tracking-wider text-text-muted">
                <tr>
                  <th className="px-4 py-3">Report ID</th>
                  <th className="px-4 py-3">Target Host</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Prediction</th>
                  <th className="px-4 py-3">Risk</th>
                  <th className="px-4 py-3">Blockchain</th>
                  <th className="px-4 py-3">Generated</th>
                  <th className="px-4 py-3 text-right">Exports & Preview</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle/60">
                {items.map((row) => (
                  <tr
                    key={row.scanId}
                    className="transition-colors hover:bg-bg-secondary/40"
                  >
                    <td className="px-4 py-3 font-mono text-xs text-accent-primary">
                      {row.reportId}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-text-primary">{row.hostname}</div>
                      <div className="max-w-[240px] truncate font-mono text-xs text-text-muted">
                        {row.redactedUrl}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge variant="neutral" label={row.scanType.toUpperCase()} />
                    </td>
                    <td className="px-4 py-3">
                      <PredictionBadge prediction={row.prediction} />
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-text-primary">
                      {row.riskScore}/100 ({row.riskLevel})
                    </td>
                    <td className="px-4 py-3">
                      <BlockchainStatusBadge status={row.blockchainStatus} />
                    </td>
                    <td className="px-4 py-3 text-xs text-text-muted">
                      {formatTimestamp(row.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedScanId(row.scanId)}
                          className="inline-flex items-center gap-1 rounded-lg border border-border-subtle bg-bg-secondary/80 px-2.5 py-1.5 text-xs font-medium text-text-primary transition hover:border-accent-primary/40"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          View
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDownload(row.scanId, 'json')}
                          disabled={downloadingId === `${row.scanId}-json`}
                          title="Download JSON report"
                          className="inline-flex items-center gap-1 rounded-lg border border-border-subtle bg-bg-secondary/80 px-2 py-1.5 text-xs font-medium text-text-secondary transition hover:border-accent-primary/40 hover:text-text-primary"
                        >
                          <FileJson className="h-3.5 w-3.5 text-accent-primary" />
                          JSON
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDownload(row.scanId, 'csv')}
                          disabled={downloadingId === `${row.scanId}-csv`}
                          title="Download CSV report"
                          className="inline-flex items-center gap-1 rounded-lg border border-border-subtle bg-bg-secondary/80 px-2 py-1.5 text-xs font-medium text-text-secondary transition hover:border-accent-primary/40 hover:text-text-primary"
                        >
                          <FileSpreadsheet className="h-3.5 w-3.5 text-accent-secondary" />
                          CSV
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </GlassCard>

      <SlideDrawer
        open={Boolean(selectedScanId)}
        onClose={() => setSelectedScanId(null)}
        title={detailQuery.data ? `Security Report ${detailQuery.data.reportId}` : 'Loading Report...'}
        subtitle={
          detailQuery.data
            ? `Scan ${detailQuery.data.scanId} • ${formatTimestamp(detailQuery.data.createdAt)}`
            : undefined
        }
      >
        {detailQuery.isLoading ? (
          <TableSkeleton rows={4} />
        ) : detailQuery.isError || !detailQuery.data ? (
          <EmptyState
            icon={ShieldAlert}
            title="Report Unavailable"
            description="Could not load detailed report metadata."
            compact
          />
        ) : (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-accent-primary px-3.5 py-2 text-xs font-semibold text-slate-950 transition hover:opacity-90"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Print / Save PDF
                </button>
                <button
                  type="button"
                  onClick={() => void handleDownload(detailQuery.data.scanId, 'json')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-border-subtle bg-bg-secondary px-3 py-2 text-xs font-medium text-text-primary"
                >
                  <Download className="h-3.5 w-3.5" />
                  JSON
                </button>
                <button
                  type="button"
                  onClick={() => void handleDownload(detailQuery.data.scanId, 'csv')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-border-subtle bg-bg-secondary px-3 py-2 text-xs font-medium text-text-primary"
                >
                  <Download className="h-3.5 w-3.5" />
                  CSV
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-border-subtle bg-bg-secondary/50 p-4 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-text-muted">Prediction Verdict</span>
                <PredictionBadge prediction={detailQuery.data.prediction} />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-text-muted">Risk Score</span>
                <span className="font-mono font-semibold text-text-primary">
                  {detailQuery.data.riskScore}/100 ({detailQuery.data.riskLevel})
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-text-muted">Phishing Probability</span>
                <span className="font-mono text-text-primary">
                  {(detailQuery.data.phishingProbability * 100).toFixed(2)}%
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-text-muted">Model & Version</span>
                <span className="font-mono text-text-primary">
                  {detailQuery.data.modelName} ({detailQuery.data.modelVersion})
                </span>
              </div>
              <div>
                <span className="text-text-muted">Redacted URL (Non-clickable)</span>
                <p className="mt-1 break-all rounded-lg bg-bg-primary/70 p-2 font-mono text-xs text-text-primary">
                  {detailQuery.data.redactedUrl}
                </p>
              </div>
              <div>
                <span className="text-text-muted">URL SHA-256 Digest</span>
                <p className="mt-1 break-all font-mono text-[11px] text-text-secondary">
                  {detailQuery.data.urlHash}
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-border-subtle bg-bg-secondary/50 p-4 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-text-primary">Blockchain Audit Trail</span>
                <BlockchainStatusBadge status={detailQuery.data.blockchainStatus} />
              </div>
              {detailQuery.data.transactionHash ? (
                <>
                  <div className="flex justify-between gap-2">
                    <span className="text-text-muted">Transaction Hash</span>
                    <span className="font-mono text-accent-primary">
                      {truncateMiddle(detailQuery.data.transactionHash, 14, 10)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-text-muted">Block Number</span>
                    <span className="font-mono text-text-primary">
                      {detailQuery.data.blockNumber ?? '—'}
                    </span>
                  </div>
                </>
              ) : (
                <p className="text-text-muted">
                  This scan has not yet been anchored on-chain. Open Scan History or URL Scanner to
                  record its canonical SHA-256 digest onto Ethereum.
                </p>
              )}
            </div>

            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-text-muted">
                Extracted Lexical Characteristics
              </h3>
              <div className="space-y-1.5">
                {detailQuery.data.observedCharacteristics.slice(0, 8).map((feat) => (
                  <div
                    key={feat.key}
                    className="flex items-center justify-between rounded-lg border border-border-subtle/70 bg-bg-secondary/40 px-3 py-2 text-xs"
                  >
                    <span className="text-text-secondary">{feat.label}</span>
                    <span className="font-mono font-medium text-text-primary">
                      {String(feat.value)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-text-muted">
                Safety Recommendations
              </h3>
              <ul className="space-y-1.5 text-xs text-text-secondary">
                {detailQuery.data.recommendations.map((rec, idx) => (
                  <li key={idx} className="rounded-lg bg-bg-secondary/40 px-3 py-2">
                    {rec}
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl border border-status-warning/30 bg-status-warning/10 p-3 text-xs leading-relaxed text-text-secondary">
              <strong className="text-status-warning">Technical Scope Disclaimer:</strong>{' '}
              {detailQuery.data.disclaimer}
            </div>
          </div>
        )}
      </SlideDrawer>
    </div>
  );
}
