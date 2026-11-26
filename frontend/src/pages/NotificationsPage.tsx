import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  Check,
  CheckCheck,
  Info,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  TriangleAlert,
} from 'lucide-react';
import { EmptyState, GlassCard, StatusBadge, TableSkeleton } from '@/components';
import { useToast } from '@/context/ToastContext';
import { notificationsApi } from '@/services/phishguardApi';
import type { NotificationItem } from '@/types/api';
import { formatTimestamp } from '@/utils/formatters';

function getTypeIcon(type: string) {
  switch (type) {
    case 'danger':
      return { Icon: ShieldAlert, tone: 'text-status-danger bg-status-danger/10 border-status-danger/30' };
    case 'warning':
      return { Icon: TriangleAlert, tone: 'text-status-warning bg-status-warning/10 border-status-warning/30' };
    case 'success':
      return { Icon: ShieldCheck, tone: 'text-status-success bg-status-success/10 border-status-success/30' };
    default:
      return { Icon: Info, tone: 'text-accent-primary bg-accent-primary/10 border-accent-primary/30' };
  }
}

export function NotificationsPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [filter, setFilter] = useState<'all' | 'unread'>('all');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['notifications'],
    queryFn: notificationsApi.list,
  });

  const invalidate = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['notifications'] }),
      queryClient.invalidateQueries({ queryKey: ['notifications-unread'] }),
    ]);
  };

  const markReadMutation = useMutation({
    mutationFn: (id: string) => notificationsApi.markRead(id),
    onSuccess: invalidate,
  });

  const markAllMutation = useMutation({
    mutationFn: notificationsApi.markAllRead,
    onSuccess: async (res) => {
      await invalidate();
      showToast({
        variant: 'success',
        title: 'Notifications marked as read',
        description: `${res.markedCount} notification(s) updated.`,
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => notificationsApi.delete(id),
    onSuccess: async () => {
      await invalidate();
      showToast({
        variant: 'info',
        title: 'Notification removed',
      });
    },
  });

  const allItems: NotificationItem[] = data?.items ?? [];
  const filteredItems =
    filter === 'unread' ? allItems.filter((item) => !item.isRead) : allItems;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-text-primary">
              Security Notifications
            </h1>
            {data && (
              <StatusBadge
                variant={data.unreadCount > 0 ? 'warning' : 'success'}
                label={`${data.unreadCount} unread`}
              />
            )}
          </div>
          <p className="mt-1 text-sm text-text-muted">
            Real-time alerts from high-risk phishing detections, blockchain anchoring confirmations,
            and community threat moderation updates.
          </p>
        </div>

        <button
          type="button"
          onClick={() => markAllMutation.mutate()}
          disabled={markAllMutation.isPending || !data?.unreadCount}
          className="inline-flex items-center gap-2 rounded-xl border border-accent-primary/40 bg-accent-primary/10 px-4 py-2 text-xs font-semibold text-accent-primary transition hover:bg-accent-primary/20 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <CheckCheck className="h-4 w-4" />
          Mark All Read
        </button>
      </div>

      <div className="flex items-center gap-2">
        {(['all', 'unread'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setFilter(tab)}
            className={`rounded-xl px-4 py-2 text-xs font-semibold capitalize transition ${
              filter === tab
                ? 'bg-accent-primary text-slate-950'
                : 'border border-border-subtle bg-bg-secondary/70 text-text-secondary hover:text-text-primary'
            }`}
          >
            {tab === 'all' ? `All (${allItems.length})` : `Unread (${data?.unreadCount ?? 0})`}
          </button>
        ))}
      </div>

      <GlassCard padding="none" className="overflow-hidden">
        {isLoading ? (
          <div className="p-6">
            <TableSkeleton rows={4} />
          </div>
        ) : isError ? (
          <EmptyState
            icon={ShieldAlert}
            title="Failed to Load Notifications"
            description="Could not reach the notifications endpoint."
            actionLabel="Retry"
            onAction={() => void refetch()}
          />
        ) : filteredItems.length === 0 ? (
          <EmptyState
            icon={Bell}
            title={filter === 'unread' ? 'No Unread Alerts' : 'No Notifications Yet'}
            description={
              filter === 'unread'
                ? 'All caught up! Switch to "All" to review past event alerts.'
                : 'Scan a URL, submit a community report, or record proof on-chain to receive real event notifications.'
            }
            actionLabel="Open URL Scanner"
            actionTo="/scanner"
          />
        ) : (
          <div className="divide-y divide-border-subtle/70">
            {filteredItems.map((item) => {
              const { Icon, tone } = getTypeIcon(item.type);
              return (
                <div
                  key={item.id}
                  className={`flex flex-col justify-between gap-4 p-4 transition-colors sm:flex-row sm:items-center ${
                    item.isRead ? 'bg-transparent' : 'bg-accent-primary/5'
                  }`}
                >
                  <div className="flex items-start gap-3.5">
                    <div
                      className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${tone}`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-semibold text-text-primary">{item.title}</h3>
                        {!item.isRead && (
                          <span className="inline-block h-2 w-2 rounded-full bg-accent-primary" />
                        )}
                      </div>
                      <p className="text-xs leading-relaxed text-text-secondary sm:text-sm">
                        {item.message}
                      </p>
                      <p className="text-xs text-text-muted">{formatTimestamp(item.createdAt)}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-end sm:self-center">
                    {!item.isRead && (
                      <button
                        type="button"
                        onClick={() => markReadMutation.mutate(item.id)}
                        disabled={markReadMutation.isPending}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-bg-secondary px-3 py-1.5 text-xs font-medium text-text-primary transition hover:border-accent-primary/40"
                      >
                        <Check className="h-3.5 w-3.5 text-status-success" />
                        Mark Read
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => deleteMutation.mutate(item.id)}
                      disabled={deleteMutation.isPending}
                      aria-label={`Delete notification ${item.title}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-border-subtle bg-bg-secondary px-2.5 py-1.5 text-xs font-medium text-text-muted transition hover:border-status-danger/40 hover:text-status-danger"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Remove
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </GlassCard>
    </div>
  );
}
