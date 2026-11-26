import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Blocks,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Eye,
  Hash,
  Info,
  Network,
  RefreshCw,
  Search,
  ShieldCheck,
} from 'lucide-react';
import {
  BlockchainStatusBadge,
  EmptyState,
  GlassCard,
  HealthStatusBadge,
  PredictionBadge,
  SlideDrawer,
  TableSkeleton,
} from '@/components';
import { useToast } from '@/context/ToastContext';
import { blockchainApi } from '@/services/phishguardApi';
import type { BlockchainRecordItem } from '@/types/api';
import { formatNumber, formatTimestamp, truncateMiddle } from '@/utils/formatters';

export function ExplorerPage() {
  const { showToast } = useToast();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selectedRecord, setSelectedRecord] = useState<BlockchainRecordItem | null>(null);
  const [verifyMsg, setVerifyMsg] = useState<string | null>(null);

  const statsQuery = useQuery({ queryKey: ['bc-stats'], queryFn: blockchainApi.stats });
  const recordsQuery = useQuery({
    queryKey: ['bc-records', page, search],
    queryFn: () => blockchainApi.records({ page, page_size: 10, search: search.trim() || undefined }),
  });

  const stats = statsQuery.data;
  const records = recordsQuery.data;

  const copyHash = async (val: string | null | undefined, label: string) => {
    if (!val) return;
    try {
      await navigator.clipboard.writeText(val);
      showToast({ variant: 'info', title: `${label} copied`, description: truncateMiddle(val, 14, 10) });
    } catch {
      showToast({ variant: 'error', title: 'Clipboard blocked' });
    }
  };

  const handleVerifyRow = async (scanId: string) => {
    try {
      const res = await blockchainApi.verifyScan(scanId);
      setVerifyMsg(res.message);
      showToast({
        variant: res.verified ? 'success' : 'warning',
        title: res.verified ? 'Verified On-Chain' : 'Verification Notice',
        description: res.message,
      });
    } catch (err) {
      showToast({ variant: 'error', title: 'Verification failed', description: err instanceof Error ? err.message : 'Error.' });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-2.5 rounded-2xl border border-accent-secondary/30 bg-accent-secondary/5 p-3.5 text-xs text-text-secondary">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-accent-secondary" />
        <span>
          <strong>Network Notice:</strong> When running on the Hardhat local Ethereum development
          network (Chain ID 31337), transactions are real local EVM receipts—not public mainnet
          activity—and local ledger state resets if the development node restarts.
        </span>
      </div>

      {/* Stats Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <GlassCard padding="sm">
          <div className="flex justify-between text-xs text-text-muted">
            <span>Network &amp; Chain ID</span>
            <Network className="h-4 w-4 text-accent-primary" />
          </div>
          <p className="mt-2 text-sm font-bold text-text-primary">{stats?.networkName || 'Hardhat Local'}</p>
          <p className="font-mono text-xs text-text-muted">Chain ID: {stats?.chainId ?? '—'}</p>
        </GlassCard>

        <GlassCard padding="sm">
          <div className="flex justify-between text-xs text-text-muted">
            <span>Connection &amp; Block</span>
            <Blocks className="h-4 w-4 text-accent-secondary" />
          </div>
          <div className="mt-2 flex items-center justify-between">
            <HealthStatusBadge state={stats?.connected ? 'online' : 'offline'} />
            <span className="font-mono text-xs text-text-primary">Block #{stats?.latestBlock ?? '—'}</span>
          </div>
        </GlassCard>

        <GlassCard padding="sm">
          <div className="flex justify-between text-xs text-text-muted">
            <span>Smart Contract</span>
            {stats?.contractAddress && (
              <button type="button" onClick={() => void copyHash(stats.contractAddress, 'Contract address')}>
                <Copy className="h-3.5 w-3.5 text-text-muted hover:text-accent-primary" />
              </button>
            )}
          </div>
          <p className="mt-2 truncate font-mono text-xs font-semibold text-text-primary">
            {stats?.contractAddress ? truncateMiddle(stats.contractAddress, 10, 8) : 'Not Deployed'}
          </p>
          <p className="font-mono text-[11px] text-text-muted">
            On-chain records: {formatNumber(stats?.totalRecordedScans)}
          </p>
        </GlassCard>

        <GlassCard padding="sm">
          <div className="flex justify-between text-xs text-text-muted">
            <span>Confirmed / Avg Confirm</span>
            <Clock className="h-4 w-4 text-status-success" />
          </div>
          <p className="mt-2 font-mono text-sm font-bold text-text-primary">
            {formatNumber(stats?.confirmedTransactionCount)} tx(s)
          </p>
          <p className="font-mono text-[11px] text-text-muted">
            Avg confirm: {stats?.averageConfirmationSeconds !== null && stats?.averageConfirmationSeconds !== undefined ? `${stats.averageConfirmationSeconds}s` : '—'}
          </p>
        </GlassCard>
      </div>

      {verifyMsg && (
        <GlassCard accent="cyan">
          <div className="flex items-center gap-2 text-xs text-text-primary">
            <ShieldCheck className="h-4 w-4 text-accent-primary" />
            <span>{verifyMsg}</span>
          </div>
        </GlassCard>
      )}

      {/* Search & Records Table */}
      <GlassCard padding="none" className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle px-5 py-4">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search by transaction hash, scan ID, or URL hash..."
              className="w-full rounded-xl border border-border-subtle bg-bg-elevated py-2 pl-9 pr-3 font-mono text-xs text-text-primary focus:border-accent-primary focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => void Promise.all([statsQuery.refetch(), recordsQuery.refetch()])}
            className="inline-flex items-center gap-1.5 rounded-xl border border-border-subtle bg-bg-elevated px-3 py-2 text-xs font-semibold text-text-primary"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh Records</span>
          </button>
        </div>

        {recordsQuery.isLoading ? (
          <div className="p-6">
            <TableSkeleton rows={5} columns={7} />
          </div>
        ) : !records?.items.length ? (
          <EmptyState
            icon={Hash}
            title="No Recorded Blockchain Transactions"
            description="Record a scan on Ethereum from the URL Scanner or Bulk Scanner to inspect real transaction hashes here."
            actionLabel="Go to URL Scanner"
            actionTo="/scanner"
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border-subtle bg-bg-secondary/60 font-mono uppercase text-text-muted">
                <tr>
                  <th className="px-4 py-3">Tx Hash</th>
                  <th className="px-4 py-3">Scan ID Hash</th>
                  <th className="px-4 py-3">URL Hash</th>
                  <th className="px-4 py-3">Integrity Hash</th>
                  <th className="px-4 py-3">Block</th>
                  <th className="px-4 py-3">Prediction</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {records.items.map((rec) => (
                  <tr key={rec.id} className="hover:bg-bg-secondary/35">
                    <td className="px-4 py-3 font-mono text-text-primary">
                      {rec.transactionHash ? (
                        <button
                          type="button"
                          onClick={() => void copyHash(rec.transactionHash, 'Transaction hash')}
                          className="inline-flex items-center gap-1 hover:text-accent-primary"
                        >
                          <span>{truncateMiddle(rec.transactionHash, 10, 6)}</span>
                          <Copy className="h-3 w-3 text-text-muted" />
                        </button>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-text-muted">{truncateMiddle(rec.scanIdHash, 8, 6)}</td>
                    <td className="px-4 py-3 font-mono text-text-muted">{truncateMiddle(rec.urlHash, 8, 6)}</td>
                    <td className="px-4 py-3 font-mono text-text-muted">{truncateMiddle(rec.recordHash, 8, 6)}</td>
                    <td className="px-4 py-3 font-mono">#{rec.blockNumber ?? '—'}</td>
                    <td className="px-4 py-3">
                      {rec.prediction ? <PredictionBadge prediction={rec.prediction} /> : '—'}
                    </td>
                    <td className="px-4 py-3">
                      <BlockchainStatusBadge status={rec.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleVerifyRow(rec.scanId)}
                          className="rounded-lg border border-accent-secondary/40 bg-accent-secondary/10 px-2.5 py-1 text-[11px] font-semibold text-accent-secondary"
                        >
                          Verify
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedRecord(rec)}
                          className="rounded-lg border border-border-subtle p-1.5 text-text-primary"
                          title="Inspect Receipt"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex items-center justify-between border-t border-border-subtle px-5 py-3 text-xs text-text-muted">
          <span>Total Records: {records?.total ?? 0}</span>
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
            <span className="font-mono">{page} / {records?.totalPages ?? 1}</span>
            <button
              type="button"
              disabled={page >= (records?.totalPages ?? 1)}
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
        open={Boolean(selectedRecord)}
        onClose={() => setSelectedRecord(null)}
        title="Blockchain Transaction Receipt"
        subtitle={selectedRecord?.scanId}
      >
        {selectedRecord && (
          <div className="space-y-4 text-xs">
            <BlockchainStatusBadge status={selectedRecord.status} />
            <div className="space-y-2.5 rounded-xl border border-border-subtle bg-bg-secondary/50 p-4 font-mono">
              <div>
                <p className="font-sans text-text-muted">Transaction Hash</p>
                <p className="break-all text-text-primary">{selectedRecord.transactionHash || '—'}</p>
              </div>
              <div>
                <p className="font-sans text-text-muted">Scan ID Hash</p>
                <p className="break-all text-text-primary">{selectedRecord.scanIdHash}</p>
              </div>
              <div>
                <p className="font-sans text-text-muted">URL SHA-256 Hash</p>
                <p className="break-all text-text-primary">{selectedRecord.urlHash}</p>
              </div>
              <div>
                <p className="font-sans text-text-muted">Canonical Integrity Hash</p>
                <p className="break-all text-accent-primary">{selectedRecord.recordHash}</p>
              </div>
              <div>
                <p className="font-sans text-text-muted">Contract Address</p>
                <p className="break-all text-text-secondary">{selectedRecord.contractAddress}</p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-border-subtle p-3">
                <p className="text-text-muted">Block Number</p>
                <p className="mt-1 font-mono font-bold">#{selectedRecord.blockNumber ?? '—'}</p>
              </div>
              <div className="rounded-xl border border-border-subtle p-3">
                <p className="text-text-muted">Gas Used</p>
                <p className="mt-1 font-mono font-bold">{formatNumber(selectedRecord.gasUsed)}</p>
              </div>
              <div className="rounded-xl border border-border-subtle p-3">
                <p className="text-text-muted">Risk Score</p>
                <p className="mt-1 font-mono font-bold">{selectedRecord.riskScore ?? '—'}/100</p>
              </div>
              <div className="rounded-xl border border-border-subtle p-3">
                <p className="text-text-muted">Recorded At</p>
                <p className="mt-1 font-medium">{formatTimestamp(selectedRecord.recordedAt)}</p>
              </div>
            </div>
          </div>
        )}
      </SlideDrawer>
    </div>
  );
}
