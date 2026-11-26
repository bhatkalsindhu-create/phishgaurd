import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  History,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import {
  BlockchainStatusBadge,
  EmptyState,
  GlassCard,
  PredictionBadge,
  SlideDrawer,
  TableSkeleton,
} from '@/components';
import { useToast } from '@/context/ToastContext';
import { reportsApi, scansApi } from '@/services/phishguardApi';
import type { ScanResult } from '@/types/api';
import { formatPercent, formatTimestamp, truncateMiddle } from '@/utils/formatters';

export function HistoryPage() {
  const { showToast } = useToast();
  const [searchParams] = useSearchParams();

  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [classification, setClassification] = useState('');
  const [riskLevel, setRiskLevel] = useState('');
  const [scanType, setScanType] = useState('');
  const [bcStatus, setBcStatus] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortBy, setSortBy] = useState<'createdAt' | 'riskScore'>('createdAt');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [selectedScan, setSelectedScan] = useState<ScanResult | null>(null);
  const [confirmDeleteScan, setConfirmDeleteScan] = useState<ScanResult | null>(null);

  const historyQuery = useQuery({
    queryKey: ['scan-history', page, pageSize, search, classification, riskLevel, scanType, bcStatus, dateFrom, dateTo, sortBy],
    queryFn: () =>
      scansApi.list({
        page,
        page_size: pageSize,
        search: search.trim() || undefined,
        classification: classification || undefined,
        risk_level: riskLevel || undefined,
        scan_type: scanType || undefined,
        blockchain_status: bcStatus || undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        sort_by: sortBy,
        sort_order: 'desc',
      }),
  });

  const data = historyQuery.data;

  const handleDelete = async () => {
    if (!confirmDeleteScan) return;
    try {
      const res = await scansApi.deleteById(confirmDeleteScan.scanId);
      showToast({ variant: 'info', title: 'Off-chain record deleted', description: res.onChainNote });
      setConfirmDeleteScan(null);
      await historyQuery.refetch();
    } catch (err) {
      showToast({ variant: 'error', title: 'Delete failed', description: err instanceof Error ? err.message : 'Error.' });
    }
  };

  return (
    <div className="space-y-6">
      <GlassCard>
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search Scan ID or hostname..."
              className="w-full rounded-xl border border-border-subtle bg-bg-elevated py-2 pl-9 pr-3 text-xs text-text-primary focus:border-accent-primary focus:outline-none"
            />
          </div>

          <select
            value={classification}
            onChange={(e) => {
              setClassification(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-border-subtle bg-bg-elevated px-3 py-2 text-xs text-text-primary"
          >
            <option value="">All Classifications</option>
            <option value="Phishing">Phishing</option>
            <option value="Legitimate">Legitimate</option>
          </select>

          <select
            value={riskLevel}
            onChange={(e) => {
              setRiskLevel(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-border-subtle bg-bg-elevated px-3 py-2 text-xs text-text-primary"
          >
            <option value="">All Risk Levels</option>
            <option value="Low">Low (0-29)</option>
            <option value="Moderate">Moderate (30-59)</option>
            <option value="High">High (60-79)</option>
            <option value="Critical">Critical (80-100)</option>
          </select>

          <select
            value={scanType}
            onChange={(e) => {
              setScanType(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-border-subtle bg-bg-elevated px-3 py-2 text-xs text-text-primary"
          >
            <option value="">All Scan Types</option>
            <option value="url">URL Scanner</option>
            <option value="bulk">Bulk Scanner</option>
            <option value="qr">QR Scanner</option>
          </select>

          <select
            value={bcStatus}
            onChange={(e) => {
              setBcStatus(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-border-subtle bg-bg-elevated px-3 py-2 text-xs text-text-primary"
          >
            <option value="">All Blockchain States</option>
            <option value="confirmed">Confirmed On-Chain</option>
            <option value="not_recorded">Off-Chain Only</option>
            <option value="failed">Failed</option>
          </select>

          <input
            type="date"
            aria-label="Date from"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="rounded-xl border border-border-subtle bg-bg-elevated px-3 py-2 text-xs text-text-primary"
          />
          <input
            type="date"
            aria-label="Date to"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="rounded-xl border border-border-subtle bg-bg-elevated px-3 py-2 text-xs text-text-primary"
          />

          <div className="flex gap-2">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'createdAt' | 'riskScore')}
              className="flex-1 rounded-xl border border-border-subtle bg-bg-elevated px-3 py-2 text-xs text-text-primary"
            >
              <option value="createdAt">Newest First</option>
              <option value="riskScore">Highest Risk</option>
            </select>
            <button
              type="button"
              onClick={() => void scansApi.exportCsv()}
              className="inline-flex items-center gap-1 rounded-xl border border-accent-primary/40 bg-accent-primary/10 px-3 py-2 text-xs font-semibold text-accent-primary"
            >
              <Download className="h-3.5 w-3.5" />
              <span>CSV</span>
            </button>
            <button
              type="button"
              onClick={() => void historyQuery.refetch()}
              aria-label="Refresh history"
              className="rounded-xl border border-border-subtle bg-bg-elevated p-2 text-text-muted hover:text-text-primary"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
          </div>
        </div>
      </GlassCard>

      <GlassCard padding="none" className="overflow-hidden">
        {historyQuery.isLoading ? (
          <div className="p-6">
            <TableSkeleton rows={6} columns={7} />
          </div>
        ) : !data?.items.length ? (
          <EmptyState
            icon={History}
            title="No Matching Scan Records"
            description="Submit a URL in the Scanner or clear active filters to view your history."
            actionLabel="Open URL Scanner"
            actionTo="/scanner"
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border-subtle bg-bg-secondary/60 font-mono uppercase text-text-muted">
                <tr>
                  <th className="px-4 py-3.5">Scan ID</th>
                  <th className="px-4 py-3.5">Redacted URL / Host</th>
                  <th className="px-4 py-3.5">Type</th>
                  <th className="px-4 py-3.5">Prediction</th>
                  <th className="px-4 py-3.5">Risk</th>
                  <th className="px-4 py-3.5">Date</th>
                  <th className="px-4 py-3.5">Blockchain</th>
                  <th className="px-4 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {data.items.map((scan) => (
                  <tr key={scan.scanId} className="hover:bg-bg-secondary/35">
                    <td className="px-4 py-3 font-mono text-text-secondary">{truncateMiddle(scan.scanId, 8, 4)}</td>
                    <td className="max-w-xs px-4 py-3">
                      <p className="truncate font-mono font-semibold text-text-primary">{scan.hostname}</p>
                      <p className="truncate font-mono text-[11px] text-text-muted">{scan.redactedUrl}</p>
                    </td>
                    <td className="px-4 py-3 font-mono uppercase text-text-muted">{scan.scanType}</td>
                    <td className="px-4 py-3">
                      <PredictionBadge prediction={scan.prediction} />
                    </td>
                    <td className="px-4 py-3 font-mono font-bold text-text-primary">
                      {scan.riskScore} ({scan.riskLevel})
                    </td>
                    <td className="px-4 py-3 text-text-muted">{formatTimestamp(scan.createdAt)}</td>
                    <td className="px-4 py-3">
                      <BlockchainStatusBadge status={scan.blockchainStatus} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedScan(scan)}
                          className="rounded-lg border border-border-subtle px-2 py-1 text-text-primary hover:border-accent-primary/40"
                          title="View Details"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void reportsApi.download(scan.scanId, 'json')}
                          className="rounded-lg border border-border-subtle px-2 py-1 text-accent-primary hover:border-accent-primary/40"
                          title="Download Report"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteScan(scan)}
                          className="rounded-lg border border-border-subtle px-2 py-1 text-status-danger hover:border-status-danger/40"
                          title="Delete Off-Chain Record"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle px-5 py-3 text-xs text-text-muted">
          <div className="flex items-center gap-2">
            <span>Total: {data?.total ?? 0}</span>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
              className="rounded border border-border-subtle bg-bg-elevated px-2 py-1 text-text-primary"
            >
              <option value={10}>10 / page</option>
              <option value={25}>25 / page</option>
              <option value={50}>50 / page</option>
            </select>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="inline-flex items-center gap-1 rounded border border-border-subtle px-2.5 py-1 disabled:opacity-45"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>Prev</span>
            </button>
            <span className="font-mono">
              {page} / {data?.totalPages ?? 1}
            </span>
            <button
              type="button"
              disabled={page >= (data?.totalPages ?? 1)}
              onClick={() => setPage((p) => p + 1)}
              className="inline-flex items-center gap-1 rounded border border-border-subtle px-2.5 py-1 disabled:opacity-45"
            >
              <span>Next</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </GlassCard>

      <SlideDrawer
        open={Boolean(selectedScan)}
        onClose={() => setSelectedScan(null)}
        title="Scan Record Details"
        subtitle={selectedScan?.scanId}
      >
        {selectedScan && (
          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <PredictionBadge prediction={selectedScan.prediction} />
              <BlockchainStatusBadge status={selectedScan.blockchainStatus} />
            </div>
            <div className="rounded-xl border border-border-subtle bg-bg-secondary/50 p-3 space-y-1.5">
              <p className="text-text-muted">Redacted URL (Non-clickable)</p>
              <p className="break-all font-mono text-text-primary">{selectedScan.redactedUrl}</p>
              <p className="pt-1 text-text-muted">URL SHA-256</p>
              <p className="break-all font-mono text-[11px] text-text-secondary">{selectedScan.urlHash}</p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-border-subtle p-3">
                <p className="text-text-muted">Risk Score</p>
                <p className="mt-1 font-mono text-base font-bold">{selectedScan.riskScore}/100 ({selectedScan.riskLevel})</p>
              </div>
              <div className="rounded-xl border border-border-subtle p-3">
                <p className="text-text-muted">Probability</p>
                <p className="mt-1 font-mono text-base font-bold">{formatPercent(selectedScan.phishingProbability)}</p>
              </div>
            </div>
            {selectedScan.transactionHash && (
              <div className="rounded-xl border border-status-success/30 bg-status-success/5 p-3">
                <p className="font-semibold text-status-success">Ethereum Transaction</p>
                <p className="mt-1 break-all font-mono">{selectedScan.transactionHash}</p>
                <p className="mt-0.5 font-mono text-text-muted">Block #{selectedScan.blockNumber}</p>
              </div>
            )}
            <div className="space-y-1.5">
              <p className="font-semibold uppercase text-text-muted">Observed Characteristics</p>
              {selectedScan.observedCharacteristics.map((c) => (
                <div key={c.key} className="flex justify-between rounded-lg border border-border-subtle px-3 py-2">
                  <span className="text-text-secondary">{c.label}</span>
                  <span className="font-mono font-semibold text-text-primary">{String(c.value)}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </SlideDrawer>

      {confirmDeleteScan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <GlassCard className="max-w-md w-full" padding="lg">
            <h3 className="text-base font-bold text-text-primary">Delete Off-Chain Scan Record?</h3>
            <p className="mt-2 text-xs leading-relaxed text-text-secondary">
              This removes <span className="font-mono font-semibold">{confirmDeleteScan.scanId}</span> from
              your personal SQLite scan history. Note: deleting off-chain database records does not
              delete any cryptographic hashes previously committed to the Ethereum blockchain.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteScan(null)}
                className="rounded-xl border border-border-subtle px-4 py-2 text-xs font-semibold text-text-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleDelete()}
                className="rounded-xl bg-status-danger px-4 py-2 text-xs font-bold text-white"
              >
                Delete Off-Chain Record
              </button>
            </div>
          </GlassCard>
        </div>
      )}
    </div>
  );
}
