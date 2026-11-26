import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  CheckCircle2,
  Info,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { EmptyState, GlassCard, StatusBadge } from '@/components';
import { useToast } from '@/context/ToastContext';
import { blockchainApi } from '@/services/phishguardApi';
import type { IntegrityVerificationResponse } from '@/types/api';
import { formatTimestamp } from '@/utils/formatters';

export function VerificationPage() {
  const { showToast } = useToast();
  const recordsQuery = useQuery({
    queryKey: ['verification-records'],
    queryFn: () => blockchainApi.records({ page: 1, page_size: 25 }),
  });

  const confirmedRecords = (recordsQuery.data?.items || []).filter((r) => r.status === 'confirmed');
  const [selectedScanId, setSelectedScanId] = useState('');
  const [verification, setVerification] = useState<IntegrityVerificationResponse | null>(null);

  // Editable temporary demonstration copy
  const [tempPrediction, setTempPrediction] = useState<'Phishing' | 'Legitimate'>('Legitimate');
  const [tempRiskScore, setTempRiskScore] = useState<number>(0);
  const [demoResult, setDemoResult] = useState<IntegrityVerificationResponse | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!selectedScanId && confirmedRecords.length > 0) {
      setSelectedScanId(confirmedRecords[0].scanId);
    }
  }, [confirmedRecords, selectedScanId]);

  const handleVerifyOriginal = async () => {
    if (!selectedScanId) return;
    setBusy(true);
    setDemoResult(null);
    try {
      const res = await blockchainApi.verifyScan(selectedScanId);
      setVerification(res);
      if (res.scan) {
        setTempPrediction(res.scan.prediction);
        setTempRiskScore(res.scan.riskScore);
      }
      showToast({
        variant: res.verified ? 'success' : 'warning',
        title: res.verified ? 'Original Record Verified' : 'Mismatch Detected',
        description: res.message,
      });
    } catch (err) {
      showToast({ variant: 'error', title: 'Verification unavailable', description: err instanceof Error ? err.message : 'Error.' });
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyModified = async () => {
    if (!selectedScanId) return;
    setBusy(true);
    try {
      const res = await blockchainApi.verifyTamperDemo({
        scan_id: selectedScanId,
        modified_prediction: tempPrediction,
        modified_risk_score: Number(tempRiskScore),
      });
      setDemoResult(res);
      showToast({
        variant: res.verified ? 'success' : 'warning',
        title: res.verified ? 'Hashes Match' : 'Tamper Mismatch Detected',
        description: res.message,
      });
    } catch (err) {
      showToast({ variant: 'error', title: 'Demo error', description: err instanceof Error ? err.message : 'Error.' });
    } finally {
      setBusy(false);
    }
  };

  const handleReset = () => {
    setDemoResult(null);
    if (verification?.scan) {
      setTempPrediction(verification.scan.prediction);
      setTempRiskScore(verification.scan.riskScore);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-2.5 rounded-2xl border border-accent-primary/30 bg-accent-primary/5 p-4 text-xs text-text-secondary">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-accent-primary" />
        <span>
          <strong>Academic Tamper-Evident Demonstration:</strong> Modifying the temporary copy
          below never alters your saved SQLite history or smart contract records. Blockchain
          verification confirms <em>record integrity</em> since anchoring—it does not evaluate ML
          prediction correctness.
        </span>
      </div>

      {confirmedRecords.length === 0 ? (
        <GlassCard>
          <EmptyState
            icon={ShieldCheck}
            title="No Anchored Blockchain Records Available"
            description="Analyze a URL in the URL Scanner and record it on Ethereum first to demonstrate tamper-evident integrity verification."
            actionLabel="Open URL Scanner"
            actionTo="/scanner"
          />
        </GlassCard>
      ) : (
        <>
          <GlassCard accent="cyan">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex-1">
                <label className="text-xs font-semibold text-text-secondary">
                  Select Confirmed On-Chain Scan Record
                </label>
                <select
                  value={selectedScanId}
                  onChange={(e) => {
                    setSelectedScanId(e.target.value);
                    setVerification(null);
                    setDemoResult(null);
                  }}
                  className="mt-1.5 w-full rounded-xl border border-border-subtle bg-bg-elevated px-3.5 py-2.5 font-mono text-xs text-text-primary"
                >
                  {confirmedRecords.map((rec) => (
                    <option key={rec.scanId} value={rec.scanId}>
                      {rec.scanId} — {rec.hostname} (Block #{rec.blockNumber})
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                disabled={busy || !selectedScanId}
                onClick={() => void handleVerifyOriginal()}
                className="inline-flex items-center gap-2 rounded-xl bg-accent-primary px-5 py-2.5 text-xs font-bold text-white dark:text-slate-950"
              >
                <ShieldCheck className="h-4 w-4" />
                <span>Verify Original Record</span>
              </button>
            </div>
          </GlassCard>

          {verification?.scan && (
            <div className="grid gap-6 lg:grid-cols-2">
              {/* Original Immutable Record */}
              <GlassCard accent="success" padding="lg">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-text-primary">Original Stored Record</h2>
                  <StatusBadge
                    variant={verification.verified ? 'confirmed' : 'mismatch'}
                    label={verification.verified ? 'Integrity Verified' : 'Mismatch'}
                  />
                </div>

                <div className="mt-4 space-y-2 rounded-xl border border-border-subtle bg-bg-secondary/45 p-4 text-xs">
                  <p><span className="text-text-muted">Scan ID:</span> <span className="font-mono">{verification.scan.scanId}</span></p>
                  <p><span className="text-text-muted">Hostname:</span> <span className="font-mono">{verification.scan.hostname}</span></p>
                  <p><span className="text-text-muted">Original Prediction:</span> <strong>{verification.scan.prediction}</strong></p>
                  <p><span className="text-text-muted">Original Risk Score:</span> <strong className="font-mono">{verification.scan.riskScore}/100</strong></p>
                  <p><span className="text-text-muted">Timestamp:</span> {formatTimestamp(verification.scan.createdAt)}</p>
                  <p><span className="text-text-muted">Tx Hash:</span> <span className="break-all font-mono">{verification.scan.transactionHash}</span></p>
                </div>

                <div className="mt-4 space-y-2 rounded-xl border border-border-subtle p-3.5 font-mono text-[11px]">
                  <div>
                    <p className="font-sans text-text-muted">Stored Blockchain Hash (Immutable)</p>
                    <p className="break-all text-status-success">{verification.storedBlockchainHash || '—'}</p>
                  </div>
                  <div>
                    <p className="font-sans text-text-muted">Recomputed Original Hash</p>
                    <p className="break-all text-accent-primary">{verification.recomputedHash}</p>
                  </div>
                </div>
              </GlassCard>

              {/* Editable Tamper Simulation Copy */}
              <GlassCard accent={demoResult && !demoResult.verified ? 'danger' : 'violet'} padding="lg">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-text-primary">
                    Editable Temporary Copy (Tamper Test)
                  </h2>
                  <button
                    type="button"
                    onClick={handleReset}
                    className="inline-flex items-center gap-1 rounded-lg border border-border-subtle px-2.5 py-1 text-xs text-text-secondary hover:text-text-primary"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Reset</span>
                  </button>
                </div>

                <p className="mt-1 text-xs text-text-muted">
                  Simulate altering the off-chain classification or risk score and check if the
                  hash still matches the immutable Ethereum contract record.
                </p>

                <div className="mt-4 space-y-4">
                  <div>
                    <label className="text-xs font-semibold text-text-secondary">
                      Modified Prediction Label
                    </label>
                    <select
                      value={tempPrediction}
                      onChange={(e) => setTempPrediction(e.target.value as 'Phishing' | 'Legitimate')}
                      className="mt-1 w-full rounded-xl border border-border-subtle bg-bg-elevated px-3 py-2 text-xs text-text-primary"
                    >
                      <option value="Legitimate">Legitimate</option>
                      <option value="Phishing">Phishing</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-text-secondary">
                      Modified Risk Score ({tempRiskScore}/100)
                    </label>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={tempRiskScore}
                      onChange={(e) => setTempRiskScore(Number(e.target.value))}
                      className="mt-1 w-full"
                    />
                  </div>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleVerifyModified()}
                    className="w-full rounded-xl bg-accent-secondary py-2.5 text-xs font-bold text-white"
                  >
                    Recalculate Hash &amp; Verify Modified Record
                  </button>
                </div>

                {demoResult && (
                  <div
                    className={`mt-4 space-y-2 rounded-xl border p-4 text-xs ${
                      demoResult.verified
                        ? 'border-status-success/40 bg-status-success/10'
                        : 'border-status-danger/40 bg-status-danger/10'
                    }`}
                  >
                    <div className="flex items-center gap-2 font-bold">
                      {demoResult.verified ? (
                        <>
                          <CheckCircle2 className="h-4 w-4 text-status-success" />
                          <span className="text-status-success">Hash Matches On-Chain Proof</span>
                        </>
                      ) : (
                        <>
                          <ShieldAlert className="h-4 w-4 text-status-danger" />
                          <span className="text-status-danger">Integrity Mismatch Detected!</span>
                        </>
                      )}
                    </div>
                    <p className="text-text-secondary">{demoResult.message}</p>
                    <div className="space-y-1 font-mono text-[11px]">
                      <p className="text-text-muted">Recomputed Modified Hash:</p>
                      <p className="break-all text-status-danger">{demoResult.recomputedHash}</p>
                      <p className="text-text-muted">Stored Blockchain Hash:</p>
                      <p className="break-all text-status-success">{demoResult.storedBlockchainHash}</p>
                    </div>
                  </div>
                )}
              </GlassCard>
            </div>
          )}
        </>
      )}
    </div>
  );
}
