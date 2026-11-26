import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  CheckCircle2,
  ClipboardList,
  Search,
  ShieldAlert,
  ShieldCheck,
  UserCog,
  Users,
  XCircle,
} from 'lucide-react';
import { EmptyState, GlassCard, StatusBadge, TableSkeleton } from '@/components';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { adminApi } from '@/services/phishguardApi';
import { formatTimestamp } from '@/utils/formatters';

type AdminTab = 'users' | 'threats' | 'audit';

export function AdminPage() {
  const { user: currentAdmin } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<AdminTab>('users');
  const [userSearch, setUserSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [threatStatusFilter, setThreatStatusFilter] = useState('pending');
  const [notesByReport, setNotesByReport] = useState<Record<string, string>>({});

  const statsQuery = useQuery({
    queryKey: ['admin-stats'],
    queryFn: adminApi.stats,
  });

  const usersQuery = useQuery({
    queryKey: ['admin-users', userSearch, roleFilter],
    queryFn: () =>
      adminApi.users({
        search: userSearch.trim() || undefined,
        role: roleFilter || undefined,
      }),
  });

  const threatsQuery = useQuery({
    queryKey: ['admin-threats', threatStatusFilter],
    queryFn: () => adminApi.threats(threatStatusFilter || undefined),
  });

  const auditQuery = useQuery({
    queryKey: ['admin-audit-logs'],
    queryFn: adminApi.auditLogs,
    enabled: activeTab === 'audit',
  });

  const refreshAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['admin-stats'] }),
      queryClient.invalidateQueries({ queryKey: ['admin-users'] }),
      queryClient.invalidateQueries({ queryKey: ['admin-threats'] }),
      queryClient.invalidateQueries({ queryKey: ['admin-audit-logs'] }),
    ]);
  };

  const userStatusMutation = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: { is_active?: boolean; role?: 'user' | 'admin' };
    }) => adminApi.updateUserStatus(id, payload),
    onSuccess: async () => {
      await refreshAll();
      showToast({
        variant: 'success',
        title: 'User status updated',
      });
    },
    onError: (err) => {
      showToast({
        variant: 'error',
        title: 'User update rejected',
        description: err instanceof Error ? err.message : 'Unable to update user record.',
      });
    },
  });

  const moderateMutation = useMutation({
    mutationFn: ({
      id,
      status,
      moderation_notes,
    }: {
      id: string;
      status: 'pending' | 'reviewed' | 'rejected';
      moderation_notes: string;
    }) => adminApi.moderateThreat(id, { status, moderation_notes }),
    onSuccess: async () => {
      await refreshAll();
      showToast({
        variant: 'success',
        title: 'Moderation decision recorded',
      });
    },
    onError: (err) => {
      showToast({
        variant: 'error',
        title: 'Moderation update failed',
        description: err instanceof Error ? err.message : 'Could not update report.',
      });
    },
  });

  const stats = statsQuery.data;

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2.5">
          <UserCog className="h-6 w-6 text-accent-primary" />
          <h1 className="text-2xl font-bold tracking-tight text-text-primary">
            Administrator Operations Console
          </h1>
        </div>
        <p className="mt-1 text-sm text-text-muted">
          Role-protected administrative governance for platform analytics, user access control,
          community threat report moderation, and immutable action auditing.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <GlassCard className="space-y-1">
          <span className="text-xs text-text-muted">Total Users (Active)</span>
          <p className="font-mono text-2xl font-bold text-text-primary">
            {stats ? `${stats.totalUsers} (${stats.activeUsers})` : '—'}
          </p>
        </GlassCard>
        <GlassCard className="space-y-1">
          <span className="text-xs text-text-muted">Platform Scans (Phishing)</span>
          <p className="font-mono text-2xl font-bold text-text-primary">
            {stats ? `${stats.totalScans} (${stats.phishingPredictions})` : '—'}
          </p>
        </GlassCard>
        <GlassCard className="space-y-1">
          <span className="text-xs text-text-muted">On-Chain Audit Records</span>
          <p className="font-mono text-2xl font-bold text-accent-primary">
            {stats?.blockchainRecords ?? '—'}
          </p>
        </GlassCard>
        <GlassCard className="space-y-1">
          <span className="text-xs text-text-muted">Community Reports (Pending)</span>
          <p className="font-mono text-2xl font-bold text-status-warning">
            {stats ? `${stats.communityReports} (${stats.pendingModeration})` : '—'}
          </p>
        </GlassCard>
      </div>

      {stats?.systemHealth && (
        <GlassCard className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-medium text-text-secondary">
            <Activity className="h-4 w-4 text-accent-primary" />
            Live Subsystem Snapshot:
          </div>
          <div className="flex flex-wrap gap-2">
            {Object.entries(stats.systemHealth).map(([k, val]) => (
              <StatusBadge
                key={k}
                variant={
                  val === 'online' || val === 'connected' || val?.startsWith('Logistic') || val?.startsWith('Random')
                    ? 'online'
                    : val === 'offline'
                    ? 'offline'
                    : 'info'
                }
                label={`${k}: ${val ?? 'unknown'}`}
              />
            ))}
          </div>
        </GlassCard>
      )}

      <div className="flex flex-wrap gap-2">
        {[
          { id: 'users' as const, label: 'User Access Control', icon: Users },
          { id: 'threats' as const, label: 'Threat Moderation Queue', icon: ShieldAlert },
          { id: 'audit' as const, label: 'Admin Audit Trail', icon: ClipboardList },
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

      {activeTab === 'users' && (
        <div className="space-y-4">
          <GlassCard className="grid gap-3 md:grid-cols-3">
            <div className="relative md:col-span-2">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Filter users by name or email..."
                className="w-full rounded-xl border border-border-subtle bg-bg-primary/70 py-2.5 pl-9 pr-3 text-sm text-text-primary outline-none focus:border-accent-primary"
              />
            </div>
            <select
              aria-label="Filter users by role"
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="rounded-xl border border-border-subtle bg-bg-primary/70 px-3 py-2.5 text-sm text-text-primary outline-none focus:border-accent-primary"
            >
              <option value="">All Roles</option>
              <option value="user">Users</option>
              <option value="admin">Admins</option>
            </select>
          </GlassCard>

          <GlassCard padding="none" className="overflow-hidden">
            {usersQuery.isLoading ? (
              <div className="p-6">
                <TableSkeleton rows={4} />
              </div>
            ) : !usersQuery.data?.items?.length ? (
              <EmptyState
                icon={Users}
                title="No Matching Users"
                description="Try adjusting the search query or role filter."
                compact
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-left text-sm">
                  <thead className="border-b border-border-subtle bg-bg-secondary/60 text-xs uppercase tracking-wider text-text-muted">
                    <tr>
                      <th className="px-4 py-3">User</th>
                      <th className="px-4 py-3">Role</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Scans</th>
                      <th className="px-4 py-3">Joined</th>
                      <th className="px-4 py-3 text-right">Controls</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle/60">
                    {usersQuery.data.items.map((u) => {
                      const isSelf = u.id === currentAdmin?.id;
                      return (
                        <tr key={u.id} className="hover:bg-bg-secondary/40">
                          <td className="px-4 py-3">
                            <div className="font-medium text-text-primary">{u.fullName}</div>
                            <div className="font-mono text-xs text-text-muted">{u.email}</div>
                          </td>
                          <td className="px-4 py-3">
                            <StatusBadge
                              variant={u.role === 'admin' ? 'info' : 'neutral'}
                              label={u.role.toUpperCase()}
                            />
                          </td>
                          <td className="px-4 py-3">
                            <StatusBadge
                              variant={u.isActive ? 'online' : 'offline'}
                              label={u.isActive ? 'Active' : 'Disabled'}
                            />
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-text-primary">
                            {u.scanCount}
                          </td>
                          <td className="px-4 py-3 text-xs text-text-muted">
                            {formatTimestamp(u.createdAt)}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                disabled={isSelf || userStatusMutation.isPending}
                                onClick={() =>
                                  userStatusMutation.mutate({
                                    id: u.id,
                                    payload: { is_active: !u.isActive },
                                  })
                                }
                                title={
                                  isSelf
                                    ? 'You cannot disable your active session'
                                    : undefined
                                }
                                className="rounded-lg border border-border-subtle bg-bg-secondary px-2.5 py-1.5 text-xs font-medium text-text-primary transition hover:border-accent-primary/40 disabled:cursor-not-allowed disabled:opacity-40"
                              >
                                {u.isActive ? 'Disable' : 'Activate'}
                              </button>
                              <button
                                type="button"
                                disabled={isSelf || userStatusMutation.isPending}
                                onClick={() =>
                                  userStatusMutation.mutate({
                                    id: u.id,
                                    payload: { role: u.role === 'admin' ? 'user' : 'admin' },
                                  })
                                }
                                className="rounded-lg border border-border-subtle bg-bg-secondary px-2.5 py-1.5 text-xs font-medium text-text-secondary transition hover:border-accent-secondary/40 hover:text-text-primary disabled:cursor-not-allowed disabled:opacity-40"
                              >
                                {u.role === 'admin' ? 'Demote' : 'Make Admin'}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </GlassCard>
        </div>
      )}

      {activeTab === 'threats' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {[
              { val: 'pending', label: 'Pending Review' },
              { val: 'reviewed', label: 'Reviewed / Approved' },
              { val: 'rejected', label: 'Rejected' },
              { val: '', label: 'All Submissions' },
            ].map((item) => (
              <button
                key={item.val || 'all'}
                type="button"
                onClick={() => setThreatStatusFilter(item.val)}
                className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                  threatStatusFilter === item.val
                    ? 'bg-accent-secondary text-white'
                    : 'border border-border-subtle bg-bg-secondary/70 text-text-secondary'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {threatsQuery.isLoading ? (
            <GlassCard>
              <TableSkeleton rows={3} />
            </GlassCard>
          ) : !threatsQuery.data?.items?.length ? (
            <GlassCard>
              <EmptyState
                icon={ShieldCheck}
                title="Moderation Queue Empty"
                description="No community threat reports match the current status filter."
                compact
              />
            </GlassCard>
          ) : (
            <div className="grid gap-4">
              {threatsQuery.data.items.map((rep) => (
                <GlassCard key={rep.id} className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-semibold text-text-primary">
                          {rep.redactedDomain}
                        </span>
                        <StatusBadge variant="neutral" label={rep.category} />
                      </div>
                      <p className="mt-1 text-xs text-text-muted">
                        Submitted {formatTimestamp(rep.createdAt)}
                        {rep.scanId ? ` • Linked Scan: ${rep.scanId}` : ''}
                      </p>
                    </div>
                    <StatusBadge
                      variant={
                        rep.status === 'reviewed'
                          ? 'success'
                          : rep.status === 'rejected'
                          ? 'danger'
                          : 'warning'
                      }
                      label={rep.status.toUpperCase()}
                    />
                  </div>

                  <p className="rounded-xl bg-bg-secondary/60 p-3 text-xs leading-relaxed text-text-secondary sm:text-sm">
                    {rep.description}
                  </p>

                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <input
                      type="text"
                      value={notesByReport[rep.id] ?? rep.moderationNotes ?? ''}
                      onChange={(e) =>
                        setNotesByReport((prev) => ({ ...prev, [rep.id]: e.target.value }))
                      }
                      placeholder="Add moderator review notes..."
                      className="flex-1 rounded-xl border border-border-subtle bg-bg-primary/70 px-3 py-2 text-xs text-text-primary outline-none focus:border-accent-primary"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={moderateMutation.isPending}
                        onClick={() =>
                          moderateMutation.mutate({
                            id: rep.id,
                            status: 'reviewed',
                            moderation_notes:
                              notesByReport[rep.id] ??
                              rep.moderationNotes ??
                              'Verified threat submission by administrator.',
                          })
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl bg-status-success/20 px-3.5 py-2 text-xs font-semibold text-status-success transition hover:bg-status-success/30"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Mark Reviewed
                      </button>
                      <button
                        type="button"
                        disabled={moderateMutation.isPending}
                        onClick={() =>
                          moderateMutation.mutate({
                            id: rep.id,
                            status: 'rejected',
                            moderation_notes:
                              notesByReport[rep.id] ??
                              rep.moderationNotes ??
                              'Insufficient evidence or false-positive submission.',
                          })
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl bg-status-danger/20 px-3.5 py-2 text-xs font-semibold text-status-danger transition hover:bg-status-danger/30"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Reject
                      </button>
                    </div>
                  </div>
                </GlassCard>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'audit' && (
        <GlassCard padding="none" className="overflow-hidden">
          {auditQuery.isLoading ? (
            <div className="p-6">
              <TableSkeleton rows={4} />
            </div>
          ) : !auditQuery.data?.items?.length ? (
            <EmptyState
              icon={ClipboardList}
              title="No Admin Audit Logs Yet"
              description="User status updates and threat moderation actions automatically log immutable audit records here."
              compact
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[700px] text-left text-sm">
                <thead className="border-b border-border-subtle bg-bg-secondary/60 text-xs uppercase tracking-wider text-text-muted">
                  <tr>
                    <th className="px-4 py-3">Action</th>
                    <th className="px-4 py-3">Target</th>
                    <th className="px-4 py-3">Details</th>
                    <th className="px-4 py-3">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle/60">
                  {auditQuery.data.items.map((log) => (
                    <tr key={log.id} className="hover:bg-bg-secondary/40">
                      <td className="px-4 py-3 font-mono text-xs text-accent-primary">
                        {log.action}
                      </td>
                      <td className="px-4 py-3 text-xs text-text-primary">
                        {log.targetType}: <span className="font-mono">{log.targetId}</span>
                      </td>
                      <td className="px-4 py-3 text-xs text-text-secondary">{log.details}</td>
                      <td className="px-4 py-3 text-xs text-text-muted">
                        {formatTimestamp(log.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </GlassCard>
      )}
    </div>
  );
}
