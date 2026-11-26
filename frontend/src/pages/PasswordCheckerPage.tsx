import { useMemo, useState } from 'react';
import zxcvbn from 'zxcvbn';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  RefreshCw,
} from 'lucide-react';
import { GlassCard } from '@/components';
import { useToast } from '@/context/ToastContext';

const SCORE_LABELS = ['Very Weak', 'Weak', 'Fair', 'Strong', 'Very Strong'];
const SCORE_COLORS = ['bg-status-danger', 'bg-status-danger', 'bg-status-warning', 'bg-accent-primary', 'bg-status-success'];

function generateSecurePassword(length: number, includeSymbols: boolean): string {
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const digits = '23456789';
  const symbols = '!@#$%^&*()-_=+[]{}';
  const charset = `${lower}${upper}${digits}${includeSymbols ? symbols : ''}`;

  const randomValues = new Uint32Array(length);
  window.crypto.getRandomValues(randomValues);
  return Array.from(randomValues, (val) => charset[val % charset.length]).join('');
}

export function PasswordCheckerPage() {
  const { showToast } = useToast();
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [genLength, setGenLength] = useState(16);
  const [includeSymbols, setIncludeSymbols] = useState(true);
  const [generatedPw, setGeneratedPw] = useState('');

  const analysis = useMemo(() => {
    if (!password) return null;
    return zxcvbn(password);
  }, [password]);

  const handleGenerate = () => {
    const pw = generateSecurePassword(genLength, includeSymbols);
    setGeneratedPw(pw);
  };

  const handleCopyGenerated = async () => {
    if (!generatedPw) return;
    try {
      await navigator.clipboard.writeText(generatedPw);
      showToast({ variant: 'info', title: 'Generated password copied to clipboard' });
    } catch {
      showToast({ variant: 'error', title: 'Clipboard access blocked' });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-2.5 rounded-2xl border border-status-success/30 bg-status-success/5 p-4 text-xs text-text-secondary">
        <Lock className="mt-0.5 h-4 w-4 shrink-0 text-status-success" />
        <span>
          <strong>100% Client-Side Privacy Guarantee:</strong> Entered and generated passwords are
          evaluated purely inside browser memory using <code className="font-mono">zxcvbn</code> and{' '}
          <code className="font-mono">crypto.getRandomValues</code>. They are never transmitted to
          any server or stored in browser storage, logs, or scan history.
        </span>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <GlassCard accent="cyan" padding="lg" className="lg:col-span-7">
          <div className="flex items-center gap-2 text-accent-primary">
            <KeyRound className="h-5 w-5" />
            <h2 className="text-lg font-bold text-text-primary">Password Strength Estimator</h2>
          </div>

          <div className="relative mt-4">
            <input
              type={showPw ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Type or paste a candidate password to check..."
              autoComplete="off"
              className="w-full rounded-2xl border border-border-subtle bg-bg-elevated px-4 py-3.5 pr-12 font-mono text-sm text-text-primary focus:border-accent-primary focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowPw((p) => !p)}
              aria-label={showPw ? 'Hide password' : 'Show password'}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary"
            >
              {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>

          {analysis && (
            <div className="mt-5 space-y-4">
              <div>
                <div className="flex justify-between text-xs font-semibold">
                  <span className="text-text-muted">Estimated Strength</span>
                  <span className="text-text-primary">{SCORE_LABELS[analysis.score]} ({analysis.score}/4)</span>
                </div>
                <div className="mt-2 grid grid-cols-5 gap-1.5">
                  {[0, 1, 2, 3, 4].map((idx) => (
                    <div
                      key={idx}
                      className={`h-2 rounded-full ${
                        idx <= analysis.score ? SCORE_COLORS[analysis.score] : 'bg-bg-secondary'
                      }`}
                    />
                  ))}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 text-xs">
                <div className="rounded-xl border border-border-subtle bg-bg-secondary/45 p-3">
                  <p className="text-text-muted">Length Assessment</p>
                  <p className="mt-1 font-mono font-bold text-text-primary">
                    {password.length} characters ({password.length >= 12 ? 'Meets 12+ guideline' : 'Below 12 chars'})
                  </p>
                </div>
                <div className="rounded-xl border border-border-subtle bg-bg-secondary/45 p-3">
                  <p className="text-text-muted">Offline Crack Estimate (Heuristic)</p>
                  <p className="mt-1 font-semibold text-text-primary">
                    {String(analysis.crack_times_display.offline_slow_hashing_1e4_per_second)}
                  </p>
                </div>
              </div>

              {analysis.feedback.warning && (
                <div className="flex items-start gap-2 rounded-xl border border-status-warning/40 bg-status-warning/10 p-3 text-xs text-status-warning">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{analysis.feedback.warning}</span>
                </div>
              )}

              {analysis.feedback.suggestions.length > 0 && (
                <ul className="space-y-1.5 text-xs text-text-secondary">
                  {analysis.feedback.suggestions.map((s) => (
                    <li key={s} className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent-primary" />
                      <span>{s}</span>
                    </li>
                  ))}
                </ul>
              )}

              <p className="text-[11px] text-text-muted">
                Note: Strength ratings are statistical estimates and do not account for phishing
                exposure or password reuse across breached sites.
              </p>
            </div>
          )}
        </GlassCard>

        <GlassCard accent="violet" padding="lg" className="lg:col-span-5">
          <h2 className="text-lg font-bold text-text-primary">Secure Random Password Generator</h2>
          <p className="mt-1 text-xs text-text-muted">
            Uses Web Crypto CSPRNG (<code className="font-mono">crypto.getRandomValues</code>).
          </p>

          <div className="mt-5 space-y-4">
            <div>
              <label className="flex justify-between text-xs font-semibold text-text-secondary">
                <span>Password Length</span>
                <span className="font-mono text-accent-primary">{genLength}</span>
              </label>
              <input
                type="range"
                min={12}
                max={32}
                value={genLength}
                onChange={(e) => setGenLength(Number(e.target.value))}
                className="mt-2 w-full"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-text-secondary">
              <input
                type="checkbox"
                checked={includeSymbols}
                onChange={(e) => setIncludeSymbols(e.target.checked)}
                className="rounded"
              />
              <span>Include special symbols (!@#$%^&*)</span>
            </label>

            <button
              type="button"
              onClick={handleGenerate}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-accent-secondary py-2.5 text-xs font-bold text-white"
            >
              <RefreshCw className="h-4 w-4" />
              <span>Generate Password</span>
            </button>

            {generatedPw && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-border-subtle bg-bg-secondary/60 p-3">
                <span className="break-all font-mono text-xs text-text-primary">{generatedPw}</span>
                <button
                  type="button"
                  onClick={() => void handleCopyGenerated()}
                  aria-label="Copy generated password"
                  className="shrink-0 rounded-lg border border-border-subtle p-1.5 text-text-muted hover:text-accent-primary"
                >
                  <Copy className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        </GlassCard>
      </div>
    </div>
  );
}
