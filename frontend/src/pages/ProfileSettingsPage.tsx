import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Download,
  KeyRound,
  Lock,
  Save,
  Settings,
  Shield,
  Trash2,
  User,
} from 'lucide-react';
import { EmptyState, GlassCard, StatusBadge, TableSkeleton } from '@/components';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { useToast } from '@/context/ToastContext';
import { profileApi } from '@/services/phishguardApi';
import { formatTimestamp } from '@/utils/formatters';

const profileSchema = z.object({
  full_name: z.string().trim().min(2, 'Full name must be at least 2 characters').max(120),
});

const passwordSchema = z
  .object({
    current_password: z.string().min(1, 'Current password is required'),
    new_password: z
      .string()
      .min(8, 'New password must be at least 8 characters')
      .max(128, 'Password too long'),
    confirm_password: z.string().min(8, 'Confirm your new password'),
  })
  .refine((d) => d.new_password === d.confirm_password, {
    message: 'New passwords do not match',
    path: ['confirm_password'],
  });

const deleteSchema = z
  .object({
    current_password: z.string().min(1, 'Current password is required'),
    confirmation_text: z.string(),
  })
  .superRefine((val, ctx) => {
    if (val.confirmation_text !== 'DELETE') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['confirmation_text'],
        message: 'Type DELETE exactly to confirm permanent account removal',
      });
    }
  });

type DeleteFormValues = z.infer<typeof deleteSchema>;

type SettingsTab = 'profile' | 'security' | 'preferences' | 'data';

export function ProfileSettingsPage() {
  const queryClient = useQueryClient();
  const { user, refreshSession, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState<SettingsTab>('profile');

  const profileQuery = useQuery({
    queryKey: ['profile-detail'],
    queryFn: profileApi.get,
  });

  const preferencesQuery = useQuery({
    queryKey: ['user-preferences'],
    queryFn: profileApi.getPreferences,
  });

  const profileForm = useForm<z.infer<typeof profileSchema>>({
    resolver: zodResolver(profileSchema),
    defaultValues: { full_name: user?.fullName ?? '' },
  });

  useEffect(() => {
    if (profileQuery.data?.user.fullName) {
      profileForm.reset({ full_name: profileQuery.data.user.fullName });
    }
  }, [profileQuery.data, profileForm]);

  const passwordForm = useForm<z.infer<typeof passwordSchema>>({
    resolver: zodResolver(passwordSchema),
    defaultValues: { current_password: '', new_password: '', confirm_password: '' },
  });

  const deleteForm = useForm<DeleteFormValues>({
    resolver: zodResolver(deleteSchema),
    defaultValues: { current_password: '', confirmation_text: '' },
  });

  const updateNameMutation = useMutation({
    mutationFn: (values: z.infer<typeof profileSchema>) => profileApi.update(values.full_name),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['profile-detail'] }),
        refreshSession(),
      ]);
      showToast({
        variant: 'success',
        title: 'Profile updated',
        description: 'Your display name has been saved.',
      });
    },
    onError: (err) => {
      showToast({
        variant: 'error',
        title: 'Update failed',
        description: err instanceof Error ? err.message : 'Unable to update profile.',
      });
    },
  });

  const changePasswordMutation = useMutation({
    mutationFn: (values: z.infer<typeof passwordSchema>) => profileApi.changePassword(values),
    onSuccess: (res) => {
      passwordForm.reset();
      showToast({
        variant: 'success',
        title: 'Password updated',
        description: res.message,
      });
    },
    onError: (err) => {
      showToast({
        variant: 'error',
        title: 'Password change failed',
        description: err instanceof Error ? err.message : 'Verify your current password.',
      });
    },
  });

  const updatePreferencesMutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) => profileApi.updatePreferences(payload),
    onSuccess: async (updated) => {
      queryClient.setQueryData(['user-preferences'], updated);
      if (updated.theme === 'dark' || updated.theme === 'light') {
        setTheme(updated.theme);
      }
      showToast({
        variant: 'success',
        title: 'Preferences saved',
      });
    },
    onError: (err) => {
      showToast({
        variant: 'error',
        title: 'Failed to save preferences',
        description: err instanceof Error ? err.message : 'Request rejected.',
      });
    },
  });

  const deleteAccountMutation = useMutation({
    mutationFn: (values: z.infer<typeof deleteSchema>) => profileApi.deleteAccount(values),
    onSuccess: async (res) => {
      showToast({
        variant: 'info',
        title: 'Account Deleted',
        description: res.message,
      });
      await logout();
    },
    onError: (err) => {
      showToast({
        variant: 'error',
        title: 'Account deletion failed',
        description: err instanceof Error ? err.message : 'Invalid password or confirmation.',
      });
    },
  });

  const handleExportData = async () => {
    try {
      await profileApi.exportData();
      showToast({
        variant: 'success',
        title: 'Personal data exported',
        description: 'Downloaded phishguard-personal-data.json.',
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Export failed',
        description: err instanceof Error ? err.message : 'Could not export personal data.',
      });
    }
  };

  const prefs = preferencesQuery.data;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-text-primary">
          Profile & Security Settings
        </h1>
        <p className="mt-1 text-sm text-text-muted">
          Manage your analyst identity, Argon2-protected credentials, notification preferences, and
          personal data portability.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          { id: 'profile' as const, label: 'Profile & Quiz History', icon: User },
          { id: 'security' as const, label: 'Password & Auth', icon: KeyRound },
          { id: 'preferences' as const, label: 'Preferences', icon: Settings },
          { id: 'data' as const, label: 'Data Export & Deletion', icon: Shield },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveTab(id)}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
              activeTab === id
                ? 'bg-accent-primary text-slate-950'
                : 'border border-border-subtle bg-bg-secondary/70 text-text-secondary hover:text-text-primary'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </div>

      {activeTab === 'profile' && (
        <div className="grid gap-6 lg:grid-cols-3">
          <GlassCard className="space-y-5 lg:col-span-2">
            {profileQuery.isLoading ? (
              <TableSkeleton rows={3} />
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border-subtle pb-4">
                  <div className="flex items-center gap-3.5">
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-accent-primary/40 bg-accent-primary/10 text-base font-bold text-accent-primary">
                      {(profileQuery.data?.user.fullName || user?.fullName || 'PG')
                        .slice(0, 2)
                        .toUpperCase()}
                    </div>
                    <div>
                      <h2 className="text-base font-semibold text-text-primary">
                        {profileQuery.data?.user.fullName ?? user?.fullName}
                      </h2>
                      <p className="text-xs text-text-muted">
                        {profileQuery.data?.user.email ?? user?.email}
                      </p>
                    </div>
                  </div>
                  <StatusBadge
                    variant={user?.role === 'admin' ? 'info' : 'success'}
                    label={`Role: ${(user?.role ?? 'user').toUpperCase()}`}
                  />
                </div>

                <form
                  onSubmit={profileForm.handleSubmit((v) => updateNameMutation.mutate(v))}
                  className="space-y-4"
                >
                  <div>
                    <label
                      htmlFor="profile-full-name"
                      className="mb-1.5 block text-xs font-medium text-text-secondary"
                    >
                      Display Name
                    </label>
                    <input
                      id="profile-full-name"
                      type="text"
                      {...profileForm.register('full_name')}
                      className="w-full rounded-xl border border-border-subtle bg-bg-primary/70 px-3.5 py-2.5 text-sm text-text-primary outline-none focus:border-accent-primary"
                    />
                    {profileForm.formState.errors.full_name && (
                      <p className="mt-1 text-xs text-status-danger">
                        {profileForm.formState.errors.full_name.message}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-text-muted">
                      Member since:{' '}
                      {formatTimestamp(profileQuery.data?.user.createdAt ?? user?.createdAt)}
                    </span>
                    <button
                      type="submit"
                      disabled={updateNameMutation.isPending}
                      className="inline-flex items-center gap-2 rounded-xl bg-accent-primary px-4 py-2 text-xs font-semibold text-slate-950 transition hover:opacity-90 disabled:opacity-50"
                    >
                      <Save className="h-3.5 w-3.5" />
                      {updateNameMutation.isPending ? 'Saving...' : 'Save Name'}
                    </button>
                  </div>
                </form>
              </>
            )}
          </GlassCard>

          <GlassCard className="space-y-4">
            <h3 className="text-sm font-semibold text-text-primary">Account Activity Summary</h3>
            <div className="space-y-3">
              <div className="rounded-xl border border-border-subtle bg-bg-secondary/60 p-3">
                <span className="text-xs text-text-muted">Total Scans Executed</span>
                <p className="mt-1 font-mono text-xl font-bold text-text-primary">
                  {profileQuery.data?.stats.totalScans ?? 0}
                </p>
              </div>
              <div className="rounded-xl border border-border-subtle bg-bg-secondary/60 p-3">
                <span className="text-xs text-text-muted">Phishing URLs Flagged</span>
                <p className="mt-1 font-mono text-xl font-bold text-status-danger">
                  {profileQuery.data?.stats.phishingDetected ?? 0}
                </p>
              </div>
              <div className="rounded-xl border border-border-subtle bg-bg-secondary/60 p-3">
                <span className="text-xs text-text-muted">On-Chain Audit Records</span>
                <p className="mt-1 font-mono text-xl font-bold text-accent-primary">
                  {profileQuery.data?.stats.blockchainRecords ?? 0}
                </p>
              </div>
            </div>
          </GlassCard>

          <GlassCard className="lg:col-span-3">
            <div className="mb-4 flex items-center gap-2">
              <Award className="h-4 w-4 text-accent-primary" />
              <h3 className="text-sm font-semibold text-text-primary">
                Phishing Awareness Quiz History
              </h3>
            </div>
            {profileQuery.data?.quizHistory?.length ? (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {profileQuery.data.quizHistory.map((q) => (
                  <div
                    key={q.id}
                    className="flex items-center justify-between rounded-xl border border-border-subtle bg-bg-secondary/60 p-3.5"
                  >
                    <div>
                      <p className="text-sm font-semibold text-text-primary">
                        {q.score} / {q.totalQuestions} Correct
                      </p>
                      <p className="text-xs text-text-muted">{formatTimestamp(q.completedAt)}</p>
                    </div>
                    <StatusBadge
                      variant={q.score / q.totalQuestions >= 0.7 ? 'success' : 'warning'}
                      label={`${Math.round((q.score / q.totalQuestions) * 100)}%`}
                    />
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState
                icon={Award}
                title="No Saved Quiz Scores Yet"
                description="Complete the Phishing Awareness Quiz to benchmark your phishing detection instincts and track progress."
                actionLabel="Open Awareness Quiz"
                actionTo="/awareness"
                compact
              />
            )}
          </GlassCard>
        </div>
      )}

      {activeTab === 'security' && (
        <GlassCard className="max-w-xl space-y-5">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-accent-primary/30 bg-accent-primary/10 text-accent-primary">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-text-primary">Update Account Password</h2>
              <p className="mt-0.5 text-xs text-text-muted">
                Passwords are salted and hashed server-side using Argon2id and never logged or
                returned to clients.
              </p>
            </div>
          </div>

          <form
            onSubmit={passwordForm.handleSubmit((v) => changePasswordMutation.mutate(v))}
            className="space-y-4"
          >
            <div>
              <label className="mb-1 block text-xs font-medium text-text-secondary">
                Current Password
              </label>
              <input
                type="password"
                {...passwordForm.register('current_password')}
                className="w-full rounded-xl border border-border-subtle bg-bg-primary/70 px-3.5 py-2.5 text-sm text-text-primary outline-none focus:border-accent-primary"
              />
              {passwordForm.formState.errors.current_password && (
                <p className="mt-1 text-xs text-status-danger">
                  {passwordForm.formState.errors.current_password.message}
                </p>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-text-secondary">
                New Password (min 8 characters)
              </label>
              <input
                type="password"
                {...passwordForm.register('new_password')}
                className="w-full rounded-xl border border-border-subtle bg-bg-primary/70 px-3.5 py-2.5 text-sm text-text-primary outline-none focus:border-accent-primary"
              />
              {passwordForm.formState.errors.new_password && (
                <p className="mt-1 text-xs text-status-danger">
                  {passwordForm.formState.errors.new_password.message}
                </p>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-text-secondary">
                Confirm New Password
              </label>
              <input
                type="password"
                {...passwordForm.register('confirm_password')}
                className="w-full rounded-xl border border-border-subtle bg-bg-primary/70 px-3.5 py-2.5 text-sm text-text-primary outline-none focus:border-accent-primary"
              />
              {passwordForm.formState.errors.confirm_password && (
                <p className="mt-1 text-xs text-status-danger">
                  {passwordForm.formState.errors.confirm_password.message}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={changePasswordMutation.isPending}
              className="inline-flex items-center gap-2 rounded-xl bg-accent-primary px-5 py-2.5 text-xs font-semibold text-slate-950 transition hover:opacity-90 disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" />
              {changePasswordMutation.isPending ? 'Updating...' : 'Change Password'}
            </button>
          </form>
        </GlassCard>
      )}

      {activeTab === 'preferences' && (
        <GlassCard className="max-w-2xl space-y-6">
          {preferencesQuery.isLoading || !prefs ? (
            <TableSkeleton rows={4} />
          ) : (
            <>
              <div>
                <h2 className="text-base font-semibold text-text-primary">Workspace Theme</h2>
                <p className="mt-0.5 text-xs text-text-muted">
                  Synchronize dark/light appearance across your browser and saved server profile.
                </p>
                <div className="mt-3 flex gap-3">
                  {(['dark', 'light'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => updatePreferencesMutation.mutate({ theme: mode })}
                      className={`rounded-xl border px-4 py-2.5 text-xs font-semibold capitalize transition ${
                        (prefs.theme ?? theme) === mode
                          ? 'border-accent-primary bg-accent-primary/15 text-accent-primary'
                          : 'border-border-subtle bg-bg-secondary/60 text-text-secondary'
                      }`}
                    >
                      {mode} Mode
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-3 border-t border-border-subtle pt-5">
                <h2 className="text-base font-semibold text-text-primary">
                  Notification & Scanning Defaults
                </h2>
                {[
                  {
                    key: 'notify_scan_complete',
                    checked: prefs.notifyScanComplete,
                    title: 'Scan completion notifications',
                    desc: 'Add an activity notification when scans complete.',
                  },
                  {
                    key: 'notify_high_risk',
                    checked: prefs.notifyHighRisk,
                    title: 'High-risk phishing alerts',
                    desc: 'Receive elevated alert entries when a scan detects high phishing probability.',
                  },
                  {
                    key: 'notify_blockchain',
                    checked: prefs.notifyBlockchain,
                    title: 'Blockchain confirmation updates',
                    desc: 'Log notification entries when Ethereum audit transactions confirm.',
                  },
                  {
                    key: 'notify_reports',
                    checked: prefs.notifyReports,
                    title: 'Community threat report status updates',
                    desc: 'Notify when moderators review your community threat submissions.',
                  },
                  {
                    key: 'default_blockchain_record',
                    checked: prefs.defaultBlockchainRecord,
                    title: 'Default automatic blockchain recording',
                    desc: 'Pre-select automatic Ethereum proof anchoring on new URL scans.',
                  },
                ].map((opt) => (
                  <label
                    key={opt.key}
                    className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-border-subtle bg-bg-secondary/50 p-3.5"
                  >
                    <div>
                      <p className="text-sm font-medium text-text-primary">{opt.title}</p>
                      <p className="text-xs text-text-muted">{opt.desc}</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={opt.checked}
                      disabled={updatePreferencesMutation.isPending}
                      onChange={(e) =>
                        updatePreferencesMutation.mutate({ [opt.key]: e.target.checked })
                      }
                      className="h-4 w-4 accent-cyan-400"
                    />
                  </label>
                ))}
              </div>
            </>
          )}
        </GlassCard>
      )}

      {activeTab === 'data' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <GlassCard className="space-y-4">
            <h2 className="text-base font-semibold text-text-primary">Personal Data Export</h2>
            <p className="text-xs leading-relaxed text-text-muted sm:text-sm">
              Download a structured JSON archive containing your account profile, redacted scan
              history, notification log, preferences, and awareness quiz scores stored in SQLite.
            </p>
            <button
              type="button"
              onClick={() => void handleExportData()}
              className="inline-flex items-center gap-2 rounded-xl border border-accent-primary/40 bg-accent-primary/10 px-4 py-2.5 text-xs font-semibold text-accent-primary transition hover:bg-accent-primary/20"
            >
              <Download className="h-4 w-4" />
              Download Personal Archive (JSON)
            </button>
          </GlassCard>

          <GlassCard accent="danger" className="space-y-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-status-danger" />
              <div>
                <h2 className="text-base font-semibold text-text-primary">
                  Delete Account & Off-Chain History
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-text-muted">
                  Permanently removes your user account, email, password hash, scan records, and
                  refresh sessions from SQLite. Note: cryptographic SHA-256 digests already anchored
                  to Ethereum blocks contain no personal data and remain immutable on the blockchain
                  by design.
                </p>
              </div>
            </div>

            <form
              onSubmit={deleteForm.handleSubmit((v) => deleteAccountMutation.mutate(v))}
              className="space-y-3"
            >
              <div>
                <label className="mb-1 block text-xs font-medium text-text-secondary">
                  Current Password
                </label>
                <input
                  type="password"
                  {...deleteForm.register('current_password')}
                  className="w-full rounded-xl border border-border-subtle bg-bg-primary/70 px-3 py-2 text-sm text-text-primary outline-none focus:border-status-danger"
                />
                {deleteForm.formState.errors.current_password && (
                  <p className="mt-1 text-xs text-status-danger">
                    {deleteForm.formState.errors.current_password.message}
                  </p>
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-text-secondary">
                  Type <code className="font-mono text-status-danger">DELETE</code> to confirm
                </label>
                <input
                  type="text"
                  {...deleteForm.register('confirmation_text')}
                  placeholder="DELETE"
                  className="w-full rounded-xl border border-border-subtle bg-bg-primary/70 px-3 py-2 text-sm text-text-primary outline-none focus:border-status-danger"
                />
                {deleteForm.formState.errors.confirmation_text && (
                  <p className="mt-1 text-xs text-status-danger">
                    {deleteForm.formState.errors.confirmation_text.message}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={deleteAccountMutation.isPending}
                className="inline-flex items-center gap-2 rounded-xl bg-status-danger px-4 py-2 text-xs font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {deleteAccountMutation.isPending ? 'Deleting Account...' : 'Permanently Delete Account'}
              </button>
            </form>
          </GlassCard>
        </div>
      )}
    </div>
  );
}
