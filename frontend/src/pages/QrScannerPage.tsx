import React, { useEffect, useRef, useState } from 'react';
import { BrowserQRCodeReader } from '@zxing/browser';
import {
  AlertTriangle,
  Blocks,
  Camera,
  ImageUp,
  Loader2,
  QrCode,
  StopCircle,
} from 'lucide-react';
import { BlockchainStatusBadge, GlassCard, PredictionBadge, RiskScoreGauge } from '@/components';
import { useToast } from '@/context/ToastContext';
import { blockchainApi, scansApi } from '@/services/phishguardApi';
import type { ScanResult } from '@/types/api';
import { validateUrlInput } from '@/utils/urlValidation';

export function QrScannerPage() {
  const { showToast } = useToast();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const controlsRef = useRef<{ stop: () => void } | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [decodedText, setDecodedText] = useState<string | null>(null);
  const [nonUrlNote, setNonUrlNote] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [scanResult, setScanResult] = useState<ScanResult | null>(null);

  useEffect(() => {
    return () => {
      controlsRef.current?.stop();
    };
  }, []);

  const processDecodedContent = async (rawPayload: string) => {
    setDecodedText(rawPayload);
    setNonUrlNote(null);
    setScanResult(null);

    const check = validateUrlInput(rawPayload);
    if (!check.valid || !check.normalizedUrl || !/^https?:\/\//i.test(rawPayload.trim())) {
      setNonUrlNote(
        'Decoded QR payload is not an HTTP/HTTPS URL. Displayed safely as non-clickable text; ML URL classification is unavailable for non-URL payloads.',
      );
      return;
    }

    setIsAnalyzing(true);
    try {
      const res = await scansApi.analyzeUrl({
        url: check.normalizedUrl,
        scan_type: 'qr',
      });
      setScanResult(res);
      showToast({ variant: 'info', title: `QR URL classified: ${res.prediction}` });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'ML scan failed',
        description: err instanceof Error ? err.message : 'Unable to inspect decoded QR URL.',
      });
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const objectUrl = URL.createObjectURL(file);
    try {
      const reader = new BrowserQRCodeReader();
      const decoded = await reader.decodeFromImageUrl(objectUrl);
      await processDecodedContent(decoded.getText());
    } catch {
      showToast({
        variant: 'error',
        title: 'No QR code detected',
        description: 'Could not decode a valid QR code from that image.',
      });
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  };

  const handleStartCamera = async () => {
    setCameraError(null);
    setCameraActive(true);
    try {
      const reader = new BrowserQRCodeReader();
      if (!videoRef.current) return;
      const controls = await reader.decodeFromVideoDevice(
        undefined,
        videoRef.current,
        (result) => {
          if (result) {
            controls.stop();
            setCameraActive(false);
            void processDecodedContent(result.getText());
          }
        },
      );
      controlsRef.current = controls;
    } catch (err) {
      setCameraActive(false);
      setCameraError(
        err instanceof Error
          ? `Camera unavailable or permission denied: ${err.message}`
          : 'Camera permission was denied or no camera device is present.',
      );
    }
  };

  const handleStopCamera = () => {
    controlsRef.current?.stop();
    setCameraActive(false);
  };

  const handleRecordBlockchain = async () => {
    if (!scanResult) return;
    try {
      const rec = await blockchainApi.record(scanResult.scanId);
      setScanResult((p) =>
        p ? { ...p, blockchainStatus: rec.status, transactionHash: rec.transactionHash, blockNumber: rec.blockNumber } : p,
      );
      showToast({ variant: 'success', title: 'QR scan recorded on Ethereum' });
    } catch (err) {
      showToast({ variant: 'error', title: 'Blockchain error', description: err instanceof Error ? err.message : 'Failed.' });
    }
  };

  return (
    <div className="space-y-6">
      <GlassCard accent="cyan" padding="lg">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-xl font-bold text-text-primary">QR Code Security Scanner</h2>
            <p className="mt-1 text-xs text-text-muted sm:text-sm">
              Decode QR codes locally in your browser using ZXing. Links are never opened
              automatically and are evaluated safely by the ML URL model.
            </p>
          </div>
          <QrCode className="h-7 w-7 text-accent-primary" />
        </div>

        <div className="mt-6 flex flex-wrap gap-3">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-accent-primary px-5 py-2.5 text-xs font-bold text-white dark:text-slate-950">
            <ImageUp className="h-4 w-4" />
            <span>Upload QR Image</span>
            <input type="file" accept="image/*" onChange={(e) => void handleImageUpload(e)} className="hidden" />
          </label>

          {!cameraActive ? (
            <button
              type="button"
              onClick={() => void handleStartCamera()}
              className="inline-flex items-center gap-2 rounded-xl border border-border-subtle bg-bg-elevated px-4 py-2.5 text-xs font-semibold text-text-primary hover:border-accent-primary/40"
            >
              <Camera className="h-4 w-4 text-accent-primary" />
              <span>Scan with Camera</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleStopCamera}
              className="inline-flex items-center gap-2 rounded-xl border border-status-danger/40 bg-status-danger/10 px-4 py-2.5 text-xs font-semibold text-status-danger"
            >
              <StopCircle className="h-4 w-4" />
              <span>Stop Camera</span>
            </button>
          )}
        </div>

        {cameraError && (
          <p className="mt-4 flex items-center gap-2 text-xs text-status-danger">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{cameraError}</span>
          </p>
        )}

        <div className={`mt-4 ${cameraActive ? 'block' : 'hidden'}`}>
          <video ref={videoRef} className="max-h-72 w-full max-w-md rounded-2xl border border-border-subtle bg-black" />
        </div>
      </GlassCard>

      {decodedText !== null && (
        <GlassCard>
          <p className="text-xs font-semibold uppercase tracking-wider text-text-muted">
            Decoded QR Content (Strictly Non-Clickable Text)
          </p>
          <div className="mt-2 rounded-xl border border-border-subtle bg-bg-secondary/60 p-3.5 font-mono text-xs break-all text-text-primary">
            {decodedText}
          </div>
          {nonUrlNote && <p className="mt-2 text-xs text-status-warning">{nonUrlNote}</p>}
        </GlassCard>
      )}

      {isAnalyzing && (
        <GlassCard className="flex items-center gap-3">
          <Loader2 className="h-5 w-5 animate-spin text-accent-primary" />
          <span className="text-sm text-text-primary">Evaluating decoded URL with PhishGuard ML model...</span>
        </GlassCard>
      )}

      {scanResult && (
        <GlassCard accent={scanResult.prediction === 'Phishing' ? 'danger' : 'success'} padding="lg">
          <div className="grid gap-6 md:grid-cols-12 md:items-center">
            <div className="flex flex-col items-center md:col-span-4">
              <RiskScoreGauge score={scanResult.riskScore} />
              <div className="mt-2 flex gap-2">
                <PredictionBadge prediction={scanResult.prediction} />
                <BlockchainStatusBadge status={scanResult.blockchainStatus} />
              </div>
            </div>
            <div className="space-y-3 md:col-span-8">
              <p className="font-mono text-xs text-text-primary">{scanResult.redactedUrl}</p>
              <ul className="space-y-1.5 text-xs text-text-secondary">
                {scanResult.recommendations.map((r) => (
                  <li key={r}>• {r}</li>
                ))}
              </ul>
              <button
                type="button"
                disabled={scanResult.blockchainStatus === 'confirmed'}
                onClick={() => void handleRecordBlockchain()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-accent-secondary/40 bg-accent-secondary/15 px-4 py-2 text-xs font-semibold text-accent-secondary disabled:opacity-50"
              >
                <Blocks className="h-4 w-4" />
                <span>{scanResult.blockchainStatus === 'confirmed' ? 'Anchored On-Chain' : 'Save QR Scan to Blockchain'}</span>
              </button>
            </div>
          </div>
        </GlassCard>
      )}
    </div>
  );
}
