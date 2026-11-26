import React, { useMemo, useRef, useState } from 'react';
import {
  Blocks,
  Download,
  FileUp,
  Layers,
  Loader2,
  Play,
  StopCircle,
} from 'lucide-react';
import { BlockchainStatusBadge, EmptyState, GlassCard, PredictionBadge } from '@/components';
import { useToast } from '@/context/ToastContext';
import { blockchainApi, scansApi } from '@/services/phishguardApi';
import type { ScanResult } from '@/types/api';
import { exportScansToCsv, formatPercent } from '@/utils/formatters';
import { validateUrlInput } from '@/utils/urlValidation';

export function BulkScannerPage() {
  const { showToast } = useToast();
  const abortRef = useRef<AbortController | null>(null);

  const [rawText, setRawText] = useState('');
  const [batchLimit, setBatchLimit] = useState(50);
  const [isRunning, setIsRunning] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [results, setResults] = useState<ScanResult[]>([]);
  const [errors, setErrors] = useState<Array<{ input: string; error: string }>>([]);
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [filterPred, setFilterPred] = useState<'all' | 'Phishing' | 'Legitimate'>('all');
  const [sortDesc, setSortDesc] = useState(true);
  const [isRecordingBatch, setIsRecordingBatch] = useState(false);

  const parsedUrls = useMemo(
    () =>
      rawText
        .split(/[\r\n,]+/)
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, batchLimit),
    [rawText, batchLimit],
  );

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 512 * 1024) {
      showToast({ variant: 'error', title: 'File too large', description: 'Upload TXT/CSV files under 512 KB.' });
      return;
    }
    const text = await file.text();
    const lines = text
      .split(/\r?\n/)
      .map((line) => line.split(',')[0]?.trim() || '')
      .filter((item) => item && /^https?:\/\//i.test(item));
    setRawText(lines.join('\n'));
    showToast({ variant: 'info', title: 'File loaded', description: `Found ${lines.length} HTTP/HTTPS URL(s).` });
  };

  const handleRunBulk = async () => {
    if (parsedUrls.length === 0) {
      showToast({ variant: 'warning', title: 'No URLs provided', description: 'Paste URLs or upload a TXT/CSV file.' });
      return;
    }

    const validUrls: string[] = [];
    const localErrors: Array<{ input: string; error: string }> = [];
    for (const u of parsedUrls) {
      const check = validateUrlInput(u);
      if (check.valid && check.normalizedUrl) {
        validUrls.push(check.normalizedUrl);
      } else {
        localErrors.push({ input: u, error: check.error || 'Invalid URL' });
      }
    }

    setResults([]);
    setErrors(localErrors);
    setSelectedIds({});

    if (validUrls.length === 0) {
      showToast({ variant: 'error', title: 'All inputs failed validation' });
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setIsRunning(true);
    setProgress({ done: 0, total: validUrls.length });

    // Process in chunks of 10 so real progress & cancellation work smoothly
    const chunkSize = 10;
    const accumulated: ScanResult[] = [];
    const serverErrors = [...localErrors];

    try {
      for (let i = 0; i < validUrls.length; i += chunkSize) {
        if (controller.signal.aborted) break;
        const slice = validUrls.slice(i, i + chunkSize);
        const resp = await scansApi.analyzeBulk(
          { urls: slice, batch_limit: chunkSize, record_on_blockchain: false },
          controller.signal,
        );
        accumulated.push(...resp.results);
        serverErrors.push(...resp.errors);
        setResults([...accumulated]);
        setErrors([...serverErrors]);
        setProgress({ done: Math.min(i + slice.length, validUrls.length), total: validUrls.length });
      }
      if (!controller.signal.aborted) {
        showToast({
          variant: 'success',
          title: 'Bulk scan complete',
          description: `Processed ${accumulated.length} valid URL(s).`,
        });
      }
    } catch (err) {
      showToast({
        variant: 'warning',
        title: controller.signal.aborted ? 'Bulk scan cancelled' : 'Bulk scan stopped',
        description: err instanceof Error ? err.message : 'Request interrupted.',
      });
    } finally {
      setIsRunning(false);
      abortRef.current = null;
    }
  };

  const handleCancel = () => {
    abortRef.current?.abort();
  };

  const handleRecordSelected = async () => {
    const ids = Object.entries(selectedIds)
      .filter(([, checked]) => checked)
      .map(([id]) => id);
    if (ids.length === 0) {
      showToast({ variant: 'warning', title: 'No scans selected' });
      return;
    }
    setIsRecordingBatch(true);
    let ok = 0;
    for (const id of ids) {
      try {
        const rec = await blockchainApi.record(id);
        ok += 1;
        setResults((prev) =>
          prev.map((item) =>
            item.scanId === id
              ? { ...item, blockchainStatus: rec.status, transactionHash: rec.transactionHash, blockNumber: rec.blockNumber }
              : item,
          ),
        );
      } catch {
        // Continue remaining selected items
      }
    }
    setIsRecordingBatch(false);
    showToast({ variant: ok > 0 ? 'success' : 'error', title: `Recorded ${ok}/${ids.length} on Ethereum` });
  };

  const filtered = useMemo(() => {
    const list = results.filter((r) => (filterPred === 'all' ? true : r.prediction === filterPred));
    return [...list].sort((a, b) => (sortDesc ? b.riskScore - a.riskScore : a.riskScore - b.riskScore));
  }, [results, filterPred, sortDesc]);

  return (
    <div className="space-y-6">
      <GlassCard accent="cyan" padding="lg">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-xl font-bold text-text-primary">Bulk URL Scanner</h2>
            <p className="mt-1 text-xs text-text-muted sm:text-sm">
              Analyze batches of URLs using the trained ML pipeline (up to {batchLimit} URLs per batch).
            </p>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-border-subtle bg-bg-elevated px-3.5 py-2 text-xs font-semibold text-text-primary hover:border-accent-primary/40">
            <FileUp className="h-4 w-4 text-accent-primary" />
            <span>Upload TXT / CSV</span>
            <input type="file" accept=".txt,.csv" onChange={(e) => void handleFileUpload(e)} className="hidden" />
          </label>
        </div>

        <textarea
          rows={6}
          value={rawText}
          onChange={(e) => setRawText(e.target.value)}
          placeholder={"https://www.stanford.edu/\nhttps://secure-verify-account.example.com/auth/confirm\nhttp://192.0.2.45/webmail/update-credentials.php"}
          className="mt-4 w-full rounded-2xl border border-border-subtle bg-bg-elevated p-4 font-mono text-xs text-text-primary focus:border-accent-primary focus:outline-none"
        />

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-xs">
            <label className="flex items-center gap-2 text-text-secondary">
              <span>Batch Limit:</span>
              <select
                value={batchLimit}
                onChange={(e) => setBatchLimit(Number(e.target.value))}
                className="rounded-lg border border-border-subtle bg-bg-elevated px-2.5 py-1.5 font-mono text-text-primary"
              >
                <option value={10}>10</option>
                <option value={25}>25</option>
                <option value={50}>50</option>
              </select>
            </label>
            <span className="font-mono text-text-muted">Queued: {parsedUrls.length}</span>
          </div>

          <div className="flex items-center gap-2.5">
            {isRunning && (
              <button
                type="button"
                onClick={handleCancel}
                className="inline-flex items-center gap-1.5 rounded-xl border border-status-danger/40 bg-status-danger/10 px-4 py-2 text-xs font-semibold text-status-danger"
              >
                <StopCircle className="h-4 w-4" />
                <span>Cancel</span>
              </button>
            )}
            <button
              type="button"
              disabled={isRunning}
              onClick={() => void handleRunBulk()}
              className="inline-flex items-center gap-2 rounded-xl bg-accent-primary px-5 py-2.5 text-xs font-bold text-white disabled:opacity-60 dark:text-slate-950"
            >
              {isRunning ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
              <span>{isRunning ? `Scanning ${progress.done}/${progress.total}` : 'Start Batch Scan'}</span>
            </button>
          </div>
        </div>

        {progress.total > 0 && (
          <div className="mt-4">
            <div className="h-2 w-full overflow-hidden rounded-full bg-bg-secondary">
              <div
                className="h-full bg-accent-primary transition-all"
                style={{ width: `${Math.round((progress.done / progress.total) * 100)}%` }}
              />
            </div>
          </div>
        )}
      </GlassCard>

      {errors.length > 0 && (
        <GlassCard accent="danger">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-status-danger">
            Skipped / Validation Errors ({errors.length})
          </h3>
          <ul className="mt-2 space-y-1 text-xs text-text-muted">
            {errors.slice(0, 8).map((er, idx) => (
              <li key={idx} className="font-mono">
                {er.input} — {er.error}
              </li>
            ))}
          </ul>
        </GlassCard>
      )}

      <GlassCard padding="none" className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle px-5 py-4">
          <div className="flex flex-wrap items-center gap-2">
            {(['all', 'Phishing', 'Legitimate'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilterPred(tab)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  filterPred === tab
                    ? 'bg-accent-primary/15 text-accent-primary border border-accent-primary/35'
                    : 'text-text-muted hover:text-text-primary'
                }`}
              >
                {tab === 'all' ? 'All Results' : tab}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setSortDesc((p) => !p)}
              className="rounded-lg border border-border-subtle px-3 py-1.5 text-xs text-text-secondary"
            >
              Sort Risk: {sortDesc ? 'High → Low' : 'Low → High'}
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={isRecordingBatch || results.length === 0}
              onClick={() => void handleRecordSelected()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-accent-secondary/40 bg-accent-secondary/10 px-3 py-1.5 text-xs font-semibold text-accent-secondary disabled:opacity-45"
            >
              <Blocks className="h-3.5 w-3.5" />
              <span>Record Selected On-Chain</span>
            </button>
            <button
              type="button"
              disabled={filtered.length === 0}
              onClick={() => exportScansToCsv(filtered, 'phishguard-bulk-results.csv')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-accent-primary/40 bg-accent-primary/10 px-3 py-1.5 text-xs font-semibold text-accent-primary disabled:opacity-45"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={Layers}
            title="No Bulk Results Yet"
            description="Submit a list of URLs above to run batch ML classification."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border-subtle bg-bg-secondary/60 font-mono uppercase text-text-muted">
                <tr>
                  <th className="px-4 py-3">Select</th>
                  <th className="px-4 py-3">Hostname / Redacted URL</th>
                  <th className="px-4 py-3">Prediction</th>
                  <th className="px-4 py-3">Risk Score</th>
                  <th className="px-4 py-3">Probability</th>
                  <th className="px-4 py-3">Blockchain</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {filtered.map((item) => (
                  <tr key={item.scanId} className="hover:bg-bg-secondary/35">
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        checked={Boolean(selectedIds[item.scanId])}
                        onChange={(e) =>
                          setSelectedIds((p) => ({ ...p, [item.scanId]: e.target.checked }))
                        }
                      />
                    </td>
                    <td className="max-w-xs px-4 py-3">
                      <p className="truncate font-mono font-semibold text-text-primary">{item.hostname}</p>
                      <p className="truncate font-mono text-[11px] text-text-muted">{item.redactedUrl}</p>
                    </td>
                    <td className="px-4 py-3">
                      <PredictionBadge prediction={item.prediction} />
                    </td>
                    <td className="px-4 py-3 font-mono font-bold text-text-primary">
                      {item.riskScore}/100 ({item.riskLevel})
                    </td>
                    <td className="px-4 py-3 font-mono text-text-secondary">
                      {formatPercent(item.phishingProbability)}
                    </td>
                    <td className="px-4 py-3">
                      <BlockchainStatusBadge status={item.blockchainStatus} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </GlassCard>
    </div>
  );
}
