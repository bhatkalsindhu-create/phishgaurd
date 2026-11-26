import React, { useState } from 'react';
import {
  AlertTriangle,
  Blocks,
  CheckCircle2,
  ClipboardPaste,
  Download,
  Eraser,
  Fingerprint,
  Info,
  Loader2,
  RotateCcw,
  ScanSearch,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import {
  BlockchainStatusBadge,
  GlassCard,
  HealthStatusBadge,
  PredictionBadge,
  RiskScoreGauge,
} from '@/components';
import { useSystemStatus } from '@/context/SystemStatusContext';
import { useToast } from '@/context/ToastContext';
import { blockchainApi, reportsApi, scansApi } from '@/services/phishguardApi';
import type { ScanResult } from '@/types/api';
import { formatPercent, formatTimestamp, truncateMiddle } from '@/utils/formatters';
import { validateUrlInput } from '@/utils/urlValidation';

const DEMO_URLS = [
  { label: 'Educational Homepage', url: 'https://www.stanford.edu/', note: 'Standard educational domain' },
  { label: 'Reserved Example Login', url: 'https://secure-verify-account.example.com/auth/confirm?session=892a1f', note: 'RFC 2606 .example phishing pattern' },
  { label: 'RFC 5737 Test IP', url: 'http://192.0.2.45/webmail/update-credentials.php', note: 'Raw IP over plaintext HTTP' },
  { label: 'Lookalike TLD Sample', url: 'http://paypal.login-verify.tk/update/account?id=99182', note: 'Brand spoof + high-risk TLD' },
];

export function ScannerPage() {
  const { health } = useSystemStatus();
  const { showToast } = useToast();

  const [urlInput, setUrlInput] = useState('');
  const [recordOnChain, setRecordOnChain] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [isAnchoring, setIsAnchoring] = useState(false);
  const [result, setResult] = useState<ScanResult | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);

  const handlePaste = async () => {
    try {
      const txt = await navigator.clipboard.readText();
      if (!txt.trim()) {
        showToast({ variant: 'warning', title: 'Clipboard empty' });
        return;
      }
      setUrlInput(txt.trim());
      setValidationError(null);
    } catch {
      showToast({ variant: 'error', title: 'Clipboard blocked', description: 'Paste directly into the field.' });
    }
  };

  const handleClear = () => {
    setUrlInput('');
    setValidationError(null);
    setResult(null);
    setApiError(null);
  };

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateUrlInput(urlInput);
    if (!check.valid || !check.normalizedUrl) {
      setValidationError(check.error || 'Enter a valid http:// or https:// URL.');
      return;
    }
    if (check.normalizedUrl.length > 2048) {
      setValidationError('URL exceeds maximum 2048 character limit.');
      return;
    }

    setValidationError(null);
    setApiError(null);
    setIsScanning(true);
    try {
      const data = await scansApi.analyzeUrl({
        url: check.normalizedUrl,
        record_on_blockchain: recordOnChain,
        scan_type: 'url',
      });
      setResult(data);
      showToast({
        variant: data.prediction === 'Phishing' ? 'warning' : 'success',
        title: `Classification: ${data.prediction}`,
        description: `Risk score ${data.riskScore}/100 (${data.riskLevel} risk).`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to analyze URL.';
      setApiError(msg);
      showToast({ variant: 'error', title: 'Scan failed', description: msg });
    } finally {
      setIsScanning(false);
    }
  };

  const handleRecordBlockchain = async () => {
    if (!result) return;
    setIsAnchoring(true);
    try {
      const bc = await blockchainApi.record(result.scanId);
      setResult((prev) =>
        prev
          ? {
              ...prev,
              blockchainStatus: bc.status,
              transactionHash: bc.transactionHash,
              blockNumber: bc.blockNumber,
              recordHash: bc.recordHash,
            }
          : prev,
      );
      showToast({
        variant: 'success',
        title: 'Recorded on Ethereum',
        description: bc.transactionHash ? `Tx ${truncateMiddle(bc.transactionHash, 12, 8)}` : 'Anchored.',
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Blockchain recording failed',
        description: err instanceof Error ? err.message : 'Ethereum RPC unavailable.',
      });
    } finally {
      setIsAnchoring(false);
    }
  };

  return (
    <div className="space-y-6">
      <GlassCard accent="cyan" padding="lg">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <span className="font-mono text-xs font-semibold uppercase tracking-wider text-accent-primary">
              Primary Machine Learning Inspector
            </span>
            <h2 className="mt-1 text-xl font-bold text-text-primary sm:text-2xl">
              Intelligent URL Scanner
            </h2>
            <p className="mt-1 text-xs text-text-muted sm:text-sm">
              PhishGuard inspects lexical characteristics with your trained Scikit-learn model and
              never fetches or visits submitted URLs.
            </p>
          </div>
          <HealthStatusBadge state={health.mlModel.status} label={health.mlModel.activeModel || 'ML Model'} />
        </div>

        <form onSubmit={handleAnalyze} className="mt-6 space-y-4" noValidate>
          <div className="relative">
            <input
              type="url"
              value={urlInput}
              onChange={(e) => {
                setUrlInput(e.target.value);
                if (validationError) setValidationError(null);
              }}
              placeholder="https://example-login.example.com/auth"
              aria-label="URL to analyze"
              className={`w-full rounded-2xl border bg-bg-elevated px-4 py-4 pr-12 font-mono text-sm text-text-primary focus:outline-none focus:ring-2 ${
                validationError
                  ? 'border-status-danger focus:ring-status-danger/30'
                  : 'border-border-subtle focus:border-accent-primary focus:ring-accent-primary/25'
              }`}
            />
            {urlInput && (
              <button
                type="button"
                onClick={handleClear}
                aria-label="Clear URL"
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-2 text-text-muted hover:text-text-primary"
              >
                <Eraser className="h-4 w-4" />
              </button>
            )}
          </div>

          {validationError && (
            <p role="alert" className="flex items-center gap-2 text-xs font-medium text-status-danger">
              <AlertTriangle className="h-4 w-4" />
              <span>{validationError}</span>
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => void handlePaste()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-border-subtle bg-bg-elevated px-3.5 py-2 text-xs font-semibold text-text-secondary hover:border-accent-primary/40"
              >
                <ClipboardPaste className="h-4 w-4" />
                <span>Paste</span>
              </button>
              <button
                type="button"
                onClick={handleClear}
                className="inline-flex items-center gap-1.5 rounded-xl border border-border-subtle bg-bg-elevated px-3.5 py-2 text-xs font-semibold text-text-secondary"
              >
                <Eraser className="h-4 w-4" />
                <span>Clear</span>
              </button>
              <label className="inline-flex items-center gap-2 text-xs font-medium text-text-secondary">
                <input
                  type="checkbox"
                  checked={recordOnChain}
                  onChange={(e) => setRecordOnChain(e.target.checked)}
                  className="rounded"
                />
                <span>Record result on Ethereum blockchain</span>
              </label>
            </div>

            <button
              type="submit"
              disabled={isScanning}
              className="inline-flex items-center gap-2 rounded-xl bg-accent-primary px-6 py-2.5 text-sm font-bold text-white shadow-glow disabled:opacity-60 dark:text-slate-950"
            >
              {isScanning ? <Loader2 className="h-4 w-4 animate-spin" /> : <ScanSearch className="h-4 w-4" />}
              <span>{isScanning ? 'Analyzing...' : 'Analyze URL'}</span>
            </button>
          </div>
        </form>

        <div className="mt-6 border-t border-border-subtle pt-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
            Demonstration URLs (Reserved / Safe Inputs)
          </p>
          <div className="mt-2.5 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {DEMO_URLS.map((d) => (
              <button
                key={d.url}
                type="button"
                onClick={() => {
                  setUrlInput(d.url);
                  setValidationError(null);
                  setApiError(null);
                }}
                className="rounded-xl border border-border-subtle bg-bg-secondary/45 p-2.5 text-left hover:border-accent-primary/40"
              >
                <p className="text-xs font-semibold text-text-primary">{d.label}</p>
                <p className="mt-0.5 truncate font-mono text-[11px] text-text-muted">{d.url}</p>
              </button>
            ))}
          </div>
        </div>
      </GlassCard>

      {apiError && (
        <GlassCard accent="danger">
          <p className="text-sm font-semibold text-status-danger">Analysis Error</p>
          <p className="mt-1 text-xs text-text-secondary">{apiError}</p>
        </GlassCard>
      )}

      {result && (
        <div className="space-y-6">
          <GlassCard accent={result.prediction === 'Phishing' ? 'danger' : 'success'} padding="lg">
            <div className="grid gap-6 lg:grid-cols-12 lg:items-center">
              <div className="flex flex-col items-center border-b border-border-subtle pb-5 lg:col-span-4 lg:border-b-0 lg:border-r lg:pb-0 lg:pr-6">
                <RiskScoreGauge score={result.riskScore} />
                <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                  <PredictionBadge prediction={result.prediction} />
                  <span className="rounded-full border border-border-subtle bg-bg-secondary px-2.5 py-0.5 text-xs font-semibold text-text-primary">
                    {result.riskLevel} Risk
                  </span>
                </div>
                <p className="mt-2 text-center text-[11px] text-text-muted">
                  Display scale: 0-29 Low, 30-59 Moderate, 60-79 High, 80-100 Critical (ML threshold 0.50).
                </p>
              </div>

              <div className="space-y-4 lg:col-span-8">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[11px] uppercase tracking-wider text-text-muted">Redacted URL (Non-clickable)</p>
                    <p className="mt-0.5 break-all font-mono text-sm font-semibold text-text-primary">
                      {result.redactedUrl}
                    </p>
                    <p className="mt-1 text-xs text-text-muted">
                      Scan ID: <span className="font-mono">{result.scanId}</span> • {result.modelName} v
                      {result.modelVersion} • {formatTimestamp(result.createdAt)}
                    </p>
                  </div>
                  <BlockchainStatusBadge status={result.blockchainStatus} />
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-border-subtle bg-bg-secondary/45 p-3">
                    <div className="flex justify-between text-xs">
                      <span className="text-text-muted">Model-Estimated Phishing Probability</span>
                      <span className="font-mono font-bold text-text-primary">
                        {formatPercent(result.phishingProbability)}
                      </span>
                    </div>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-bg-main">
                      <div
                        className="h-full bg-status-danger"
                        style={{ width: `${Math.round(result.phishingProbability * 100)}%` }}
                      />
                    </div>
                  </div>

                  <div className="rounded-xl border border-border-subtle bg-bg-secondary/45 p-3">
                    <div className="flex justify-between text-xs">
                      <span className="text-text-muted">Prediction Confidence</span>
                      <span className="font-mono font-bold text-text-primary">
                        {formatPercent(result.confidence)}
                      </span>
                    </div>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-bg-main">
                      <div
                        className="h-full bg-accent-primary"
                        style={{ width: `${Math.round(result.confidence * 100)}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border-subtle bg-bg-secondary/40 p-3.5 text-xs">
                  <div className="min-w-0">
                    <span className="inline-flex items-center gap-1 text-text-muted">
                      <Fingerprint className="h-3.5 w-3.5 text-accent-secondary" />
                      URL SHA-256:
                    </span>
                    <p className="truncate font-mono text-text-primary">{result.urlHash}</p>
                    {result.transactionHash && (
                      <p className="mt-1 font-mono text-[11px] text-status-success">
                        Tx: {truncateMiddle(result.transactionHash, 14, 10)} (Block #{result.blockNumber})
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void handleRecordBlockchain()}
                      disabled={isAnchoring || result.blockchainStatus === 'confirmed'}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-accent-secondary/40 bg-accent-secondary/15 px-3.5 py-2 font-semibold text-accent-secondary disabled:opacity-50"
                    >
                      {isAnchoring ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Blocks className="h-3.5 w-3.5" />}
                      <span>{result.blockchainStatus === 'confirmed' ? 'Anchored' : 'Record on Blockchain'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void reportsApi.download(result.scanId, 'json')}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-border-subtle bg-bg-elevated px-3.5 py-2 font-semibold text-text-primary"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Download Report</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleClear}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-border-subtle bg-bg-elevated px-3.5 py-2 font-semibold text-text-secondary"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Scan Another</span>
                    </button>
                  </div>
                </div>

                <div className="flex items-start gap-2 rounded-xl border border-border-subtle bg-bg-secondary/30 p-3 text-[11px] text-text-muted">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-accent-primary" />
                  <span>
                    Disclaimer: Characteristics below reflect observed URL string patterns only—not
                    live SSL certificate validation, domain reputation, or webpage inspection. A
                    legitimate prediction does not guarantee a website is safe.
                  </span>
                </div>
              </div>
            </div>
          </GlassCard>

          <div className="grid gap-6 lg:grid-cols-12">
            <GlassCard className="lg:col-span-8">
              <h3 className="text-base font-semibold text-text-primary">
                Observed URL Characteristics (16 Lexical Signals)
              </h3>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {result.observedCharacteristics.map((feat) => (
                  <div key={feat.key} className="rounded-xl border border-border-subtle bg-bg-secondary/40 p-3">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-text-muted">{feat.label}</span>
                      <span className="font-mono font-bold text-text-primary">{String(feat.value)}</span>
                    </div>
                    <p className="mt-1 text-[11px] text-text-muted">{feat.description}</p>
                  </div>
                ))}
              </div>
            </GlassCard>

            <GlassCard className="lg:col-span-4">
              <div className="flex items-center gap-2">
                {result.prediction === 'Phishing' ? (
                  <ShieldAlert className="h-5 w-5 text-status-danger" />
                ) : (
                  <ShieldCheck className="h-5 w-5 text-status-success" />
                )}
                <h3 className="text-base font-semibold text-text-primary">Security Recommendations</h3>
              </div>
              <ul className="mt-4 space-y-3">
                {result.recommendations.map((rec) => (
                  <li key={rec} className="flex items-start gap-2 text-xs leading-relaxed text-text-secondary sm:text-sm">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-accent-primary" />
                    <span>{rec}</span>
                  </li>
                ))}
              </ul>
            </GlassCard>
          </div>
        </div>
      )}
    </div>
  );
}
