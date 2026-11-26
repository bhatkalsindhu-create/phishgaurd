import React, { useState } from 'react';
import {
  CheckCircle2,
  Loader2,
  Lock,
  MailWarning,
} from 'lucide-react';
import { GlassCard, PredictionBadge, StatusBadge } from '@/components';
import { useToast } from '@/context/ToastContext';
import { scansApi } from '@/services/phishguardApi';
import type { EmailAnalyzeResponse } from '@/types/api';
import { formatPercent } from '@/utils/formatters';

export function EmailAnalyzerPage() {
  const { showToast } = useToast();
  const [senderEmail, setSenderEmail] = useState('');
  const [replyToEmail, setReplyToEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<EmailAnalyzeResponse | null>(null);

  const loadSampleEmail = () => {
    setSenderEmail('security-notice@random-mailer.example.org');
    setReplyToEmail('collect-replies@other-host.example.net');
    setSubject('URGENT: Action required immediately — Account Suspended');
    setBody(
      'Dear user, your PayPal account detected unauthorized login. Verify your password within 24 hours at http://paypal.login-verify.tk/update/account?id=99182 to avoid permanent suspension.',
    );
  };

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !body.trim()) {
      showToast({ variant: 'warning', title: 'Missing fields', description: 'Enter both Subject and Email Body.' });
      return;
    }
    setLoading(true);
    try {
      const resp = await scansApi.analyzeEmail({
        sender_email: senderEmail.trim() || undefined,
        reply_to_email: replyToEmail.trim() || undefined,
        subject: subject.trim(),
        body,
      });
      setResult(resp);
      showToast({ variant: 'info', title: 'Email analyzed', description: resp.overallAssessment });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Analysis failed',
        description: err instanceof Error ? err.message : 'Unable to analyze email content.',
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <GlassCard accent="cyan" padding="lg">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-xl font-bold text-text-primary">Email Phishing Analyzer</h2>
            <p className="mt-1 text-xs text-text-muted sm:text-sm">
              Paste suspicious email text to detect rule-based social-engineering cues and evaluate
              extracted links through the trained URL ML model.
            </p>
          </div>
          <button
            type="button"
            onClick={loadSampleEmail}
            className="self-start rounded-xl border border-border-subtle bg-bg-elevated px-3.5 py-2 text-xs font-semibold text-accent-primary hover:border-accent-primary/40"
          >
            Load Fictional Sample Email
          </button>
        </div>

        <div className="mt-4 flex items-center gap-2 rounded-xl border border-border-subtle bg-bg-secondary/45 px-3.5 py-2.5 text-xs text-text-secondary">
          <Lock className="h-4 w-4 shrink-0 text-accent-primary" />
          <span>
            Privacy guarantee: PhishGuard never requests mailbox access, executes HTML/attachments,
            or persists pasted email bodies in the database.
          </span>
        </div>

        <form onSubmit={handleAnalyze} className="mt-5 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="text-xs font-semibold text-text-secondary">Sender Email (Optional)</label>
              <input
                type="email"
                value={senderEmail}
                onChange={(e) => setSenderEmail(e.target.value)}
                placeholder="sender@example.org"
                className="mt-1 w-full rounded-xl border border-border-subtle bg-bg-elevated px-3.5 py-2.5 text-xs text-text-primary focus:border-accent-primary focus:outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-text-secondary">Reply-To Address (Optional)</label>
              <input
                type="email"
                value={replyToEmail}
                onChange={(e) => setReplyToEmail(e.target.value)}
                placeholder="reply@example.net"
                className="mt-1 w-full rounded-xl border border-border-subtle bg-bg-elevated px-3.5 py-2.5 text-xs text-text-primary focus:border-accent-primary focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-text-secondary">Email Subject</label>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Subject line..."
              className="mt-1 w-full rounded-xl border border-border-subtle bg-bg-elevated px-3.5 py-2.5 text-sm text-text-primary focus:border-accent-primary focus:outline-none"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-text-secondary">Plaintext Email Body</label>
            <textarea
              rows={6}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Paste the email text containing any suspicious message or links..."
              className="mt-1 w-full rounded-2xl border border-border-subtle bg-bg-elevated p-4 text-xs leading-relaxed text-text-primary focus:border-accent-primary focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl bg-accent-primary px-6 py-2.5 text-xs font-bold text-white dark:text-slate-950"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <MailWarning className="h-4 w-4" />}
            <span>{loading ? 'Analyzing Email...' : 'Analyze Email Content'}</span>
          </button>
        </form>
      </GlassCard>

      {result && (
        <div className="space-y-6">
          <GlassCard accent={result.phishingUrlCount > 0 ? 'danger' : 'cyan'}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-bold text-text-primary">{result.overallAssessment}</h3>
              <StatusBadge
                variant={result.phishingUrlCount > 0 ? 'phishing' : 'info'}
                label={`${result.extractedUrlCount} Extracted URL(s) • ${result.phishingUrlCount} Phishing`}
              />
            </div>
            <p className="mt-1 text-xs text-text-muted">{result.privacyNotice}</p>
          </GlassCard>

          <div className="grid gap-6 lg:grid-cols-2">
            <GlassCard>
              <h3 className="text-sm font-bold text-text-primary">
                Rule-Based Email Text Indicators
              </h3>
              <p className="mt-0.5 text-[11px] text-text-muted">
                Heuristic checks on urgency, sensitive requests, and domain mismatches (separate from ML model).
              </p>
              <div className="mt-4 space-y-2.5">
                {result.ruleIndicators.length === 0 ? (
                  <p className="text-xs text-text-muted">No rule-based phishing text phrases detected.</p>
                ) : (
                  result.ruleIndicators.map((ind, idx) => (
                    <div key={idx} className="rounded-xl border border-border-subtle bg-bg-secondary/45 p-3 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-text-primary">{ind.category}</span>
                        <StatusBadge variant={ind.severity === 'high' ? 'danger' : 'warning'} label={ind.severity} />
                      </div>
                      <p className="mt-1 text-text-secondary">{ind.detail}</p>
                    </div>
                  ))
                )}
              </div>
            </GlassCard>

            <GlassCard>
              <h3 className="text-sm font-bold text-text-primary">
                ML-Based URL Predictions (Extracted Links)
              </h3>
              <p className="mt-0.5 text-[11px] text-text-muted">
                Each HTTP/HTTPS link extracted from the body is classified by the trained URL ML model.
              </p>
              <div className="mt-4 space-y-2.5">
                {result.urlAnalyses.length === 0 ? (
                  <p className="text-xs text-text-muted">No HTTP/HTTPS URLs were found in the email body.</p>
                ) : (
                  result.urlAnalyses.map((u, idx) => (
                    <div key={idx} className="rounded-xl border border-border-subtle bg-bg-secondary/45 p-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-mono font-semibold text-text-primary">{u.redactedUrl}</span>
                        {u.valid ? (
                          <PredictionBadge prediction={u.prediction} />
                        ) : (
                          <StatusBadge variant="warning" label="Invalid URL" />
                        )}
                      </div>
                      {u.valid && (
                        <p className="mt-1 font-mono text-[11px] text-text-muted">
                          Risk {u.riskScore}/100 ({u.riskLevel}) • Prob {formatPercent(u.phishingProbability)}
                        </p>
                      )}
                    </div>
                  ))
                )}
              </div>
            </GlassCard>
          </div>

          <GlassCard>
            <h3 className="text-sm font-bold text-text-primary">Security Recommendations</h3>
            <ul className="mt-3 space-y-2">
              {result.recommendations.map((r) => (
                <li key={r} className="flex items-start gap-2 text-xs text-text-secondary">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-accent-primary" />
                  <span>{r}</span>
                </li>
              ))}
            </ul>
          </GlassCard>
        </div>
      )}
    </div>
  );
}
