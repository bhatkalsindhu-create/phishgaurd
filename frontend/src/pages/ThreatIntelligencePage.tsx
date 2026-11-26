import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Flag, Info, Search, ShieldAlert } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { EmptyState, GlassCard, StatusBadge } from '@/components';
import { useToast } from '@/context/ToastContext';
import { threatsApi } from '@/services/phishguardApi';
import { formatTimestamp } from '@/utils/formatters';
import { validateUrlInput } from '@/utils/urlValidation';

const THREAT_CATEGORIES = [
  'Phishing',
  'Credential theft',
  'Suspicious redirects',
  'Brand impersonation',
  'Fake shopping website',
  'Financial scam',
  'Other suspicious activity',
];

export function ThreatIntelligencePage() {
  const { showToast } = useToast();
  const [url, setUrl] = useState('');
  const [category, setCategory] = useState(THREAT_CATEGORIES[0]);
  const [description, setDescription] = useState('');
  const [scanId, setScanId] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState('');

  const listQuery = useQuery({
    queryKey: ['threat-reports', search, filterStatus],
    queryFn: () =>
      threatsApi.list({
        search: search.trim() || undefined,
        report_status: filterStatus || undefined,
        page_size: 20,
      }),
  });
  const statsQuery = useQuery({ queryKey: ['threat-stats'], queryFn: threatsApi.stats });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateUrlInput(url);
    if (!check.valid || !check.normalizedUrl) {
      showToast({ variant: 'warning', title: 'Invalid URL', description: check.error });
      return;
    }
    if (description.trim().length < 10) {
      showToast({ variant: 'warning', title: 'Description too short', description: 'Provide at least 10 characters.' });
      return;
    }

    setSubmitting(true);
    try {
      await threatsApi.report({
        url: check.normalizedUrl,
        category,
        description: description.trim(),
        scan_id: scanId.trim() || undefined,
      });
      setUrl('');
      setDescription('');
      setScanId('');
      showToast({ variant: 'success', title: 'Report submitted', description: 'Marked pending moderator review.' });
      await Promise.all([listQuery.refetch(), statsQuery.refetch()]);
    } catch (err) {
      showToast({ variant: 'error', title: 'Submission failed', description: err instanceof Error ? err.message : 'Error.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-12">
        <GlassCard accent="cyan" className="lg:col-span-5">
          <div className="flex items-center gap-2 text-accent-primary">
            <Flag className="h-5 w-5" />
            <h2 className="text-base font-bold text-text-primary">Report Suspicious URL</h2>
          </div>
          <p className="mt-1 text-xs text-text-muted">
            Domains are stored in defanged, non-clickable notation and clearly labeled until
            reviewed by an administrator.
          </p>

          <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
            <div>
              <label className="text-xs font-semibold text-text-secondary">Suspicious URL</label>
              <input
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://suspicious-domain.example.com/auth"
                className="mt-1 w-full rounded-xl border border-border-subtle bg-bg-elevated px-3 py-2 font-mono text-xs text-text-primary focus:border-accent-primary focus:outline-none"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-text-secondary">Threat Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1 w-full rounded-xl border border-border-subtle bg-bg-elevated px-3 py-2 text-xs text-text-primary"
              >
                {THREAT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-semibold text-text-secondary">Linked Scan ID (Optional)</label>
              <input
                type="text"
                value={scanId}
                onChange={(e) => setScanId(e.target.value)}
                placeholder="pg-..."
                className="mt-1 w-full rounded-xl border border-border-subtle bg-bg-elevated px-3 py-2 font-mono text-xs text-text-primary"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-text-secondary">Observation Description</label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe where the link was encountered and why it looks suspicious..."
                className="mt-1 w-full rounded-xl border border-border-subtle bg-bg-elevated p-3 text-xs text-text-primary"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-accent-primary py-2.5 text-xs font-bold text-white dark:text-slate-950"
            >
              {submitting ? 'Submitting...' : 'Submit Community Report'}
            </button>
          </form>
        </GlassCard>

        <div className="space-y-6 lg:col-span-7">
          <GlassCard>
            <h3 className="text-base font-bold text-text-primary">Aggregated Category Trends</h3>
            <div className="mt-3 h-52">
              {!statsQuery.data?.categoryTrends.length ? (
                <EmptyState compact icon={ShieldAlert} title="No Reports Yet" description="Trends appear once community threat reports are submitted." />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={statsQuery.data.categoryTrends}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                    <XAxis dataKey="category" tick={{ fill: 'var(--text-muted)', fontSize: 10 }} />
                    <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 10 }} allowDecimals={false} />
                    <Tooltip contentStyle={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)', borderRadius: '10px', fontSize: '12px' }} />
                    <Bar dataKey="count" fill="#F59E0B" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </GlassCard>

          <GlassCard>
            <h3 className="text-sm font-bold text-text-primary">Most Frequently Reported Domains</h3>
            <div className="mt-3 flex flex-wrap gap-2">
              {!statsQuery.data?.topReportedDomains.length ? (
                <p className="text-xs text-text-muted">No domains reported yet.</p>
              ) : (
                statsQuery.data.topReportedDomains.map((d) => (
                  <span
                    key={d.domain}
                    className="rounded-xl border border-border-subtle bg-bg-secondary/60 px-3 py-1.5 font-mono text-xs text-text-primary"
                  >
                    {d.domain} ({d.count})
                  </span>
                ))
              )}
            </div>
          </GlassCard>
        </div>
      </div>

      <GlassCard>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-text-muted">
            <Info className="h-4 w-4 text-accent-primary" />
            <span>
              Unverified community submissions are distinct from moderated reports and ML predictions.
            </span>
          </div>
          <div className="flex gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter domains..."
                className="rounded-xl border border-border-subtle bg-bg-elevated py-1.5 pl-8 pr-3 text-xs text-text-primary"
              />
            </div>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="rounded-xl border border-border-subtle bg-bg-elevated px-3 py-1.5 text-xs text-text-primary"
            >
              <option value="">All Statuses</option>
              <option value="pending">Pending (Unverified)</option>
              <option value="reviewed">Reviewed</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>
        </div>

        <div className="mt-4 divide-y divide-border-subtle">
          {!listQuery.data?.items.length ? (
            <EmptyState compact icon={Flag} title="No Threat Reports Found" description="Submit a report or clear filters." />
          ) : (
            listQuery.data.items.map((rep) => (
              <div key={rep.id} className="flex flex-col justify-between gap-3 py-3.5 sm:flex-row sm:items-center">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-text-primary">{rep.redactedDomain}</span>
                    <StatusBadge variant="info" label={rep.category} />
                    <StatusBadge
                      variant={rep.status === 'reviewed' ? 'success' : rep.status === 'rejected' ? 'danger' : 'warning'}
                      label={rep.status === 'pending' ? 'Unverified (Pending)' : rep.status === 'reviewed' ? 'Moderated: Reviewed' : 'Rejected'}
                    />
                  </div>
                  <p className="mt-1 text-xs text-text-secondary">{rep.description}</p>
                  {rep.moderationNotes && (
                    <p className="mt-1 text-[11px] text-accent-primary">Moderator note: {rep.moderationNotes}</p>
                  )}
                </div>
                <span className="shrink-0 text-[11px] text-text-muted">{formatTimestamp(rep.createdAt)}</span>
              </div>
            ))
          )}
        </div>
      </GlassCard>
    </div>
  );
}
