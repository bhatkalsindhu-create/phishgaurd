import type {
  BlockchainStatusType,
  PredictionLabel,
  ServiceConnectionState,
} from '@/types/api';

export type BadgeTone =
  | 'online'
  | 'offline'
  | 'degraded'
  | 'checking'
  | 'phishing'
  | 'legitimate'
  | 'suspicious'
  | 'confirmed'
  | 'verified'
  | 'pending'
  | 'not_recorded'
  | 'failed'
  | 'mismatch'
  | 'unavailable'
  | 'neutral'
  | 'info'
  | 'success'
  | 'warning'
  | 'danger';

interface StatusBadgeProps {
  variant?: BadgeTone;
  tone?: BadgeTone;
  label: string;
  pulse?: boolean;
  size?: 'sm' | 'md';
}

const VARIANT_CLASSES: Record<BadgeTone, { container: string; dot: string }> = {
  online: { container: 'border-status-success/30 bg-status-success/10 text-status-success', dot: 'bg-status-success' },
  success: { container: 'border-status-success/30 bg-status-success/10 text-status-success', dot: 'bg-status-success' },
  legitimate: { container: 'border-status-success/30 bg-status-success/10 text-status-success', dot: 'bg-status-success' },
  confirmed: { container: 'border-status-success/30 bg-status-success/10 text-status-success', dot: 'bg-status-success' },
  verified: { container: 'border-status-success/30 bg-status-success/10 text-status-success', dot: 'bg-status-success' },
  offline: { container: 'border-status-danger/30 bg-status-danger/10 text-status-danger', dot: 'bg-status-danger' },
  danger: { container: 'border-status-danger/30 bg-status-danger/10 text-status-danger', dot: 'bg-status-danger' },
  phishing: { container: 'border-status-danger/30 bg-status-danger/10 text-status-danger', dot: 'bg-status-danger' },
  failed: { container: 'border-status-danger/30 bg-status-danger/10 text-status-danger', dot: 'bg-status-danger' },
  mismatch: { container: 'border-status-danger/30 bg-status-danger/10 text-status-danger', dot: 'bg-status-danger' },
  degraded: { container: 'border-status-warning/30 bg-status-warning/10 text-status-warning', dot: 'bg-status-warning' },
  warning: { container: 'border-status-warning/30 bg-status-warning/10 text-status-warning', dot: 'bg-status-warning' },
  suspicious: { container: 'border-status-warning/30 bg-status-warning/10 text-status-warning', dot: 'bg-status-warning' },
  pending: { container: 'border-status-warning/30 bg-status-warning/10 text-status-warning', dot: 'bg-status-warning' },
  checking: { container: 'border-accent-primary/30 bg-accent-primary/10 text-accent-primary', dot: 'bg-accent-primary' },
  info: { container: 'border-accent-primary/30 bg-accent-primary/10 text-accent-primary', dot: 'bg-accent-primary' },
  not_recorded: { container: 'border-border-subtle bg-bg-secondary/70 text-text-muted', dot: 'bg-text-muted' },
  unavailable: { container: 'border-border-subtle bg-bg-secondary/70 text-text-muted', dot: 'bg-text-muted' },
  neutral: { container: 'border-border-subtle bg-bg-secondary/70 text-text-secondary', dot: 'bg-text-muted' },
};

export function StatusBadge({ variant, tone, label, pulse = false, size = 'sm' }: StatusBadgeProps) {
  const resolved = tone ?? variant ?? 'neutral';
  const styles = VARIANT_CLASSES[resolved];
  const sizing = size === 'sm' ? 'px-2.5 py-0.5 text-xs' : 'px-3 py-1 text-xs';
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border font-medium ${sizing} ${styles.container}`}>
      <span className="relative flex h-2 w-2">
        {pulse && <span className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 ${styles.dot}`} />}
        <span className={`relative inline-flex h-2 w-2 rounded-full ${styles.dot}`} />
      </span>
      <span>{label}</span>
    </span>
  );
}

export function HealthStatusBadge({ state, label }: { state: ServiceConnectionState; label?: string }) {
  const map: Record<ServiceConnectionState, string> = {
    online: 'Online',
    offline: 'Disconnected',
    degraded: 'Degraded',
    checking: 'Checking',
  };
  return <StatusBadge variant={state} label={label ?? map[state]} pulse={state === 'online' || state === 'checking'} />;
}

export function PredictionBadge({ prediction }: { prediction: PredictionLabel | string }) {
  const v: BadgeTone = prediction === 'Phishing' ? 'phishing' : prediction === 'Legitimate' ? 'legitimate' : 'suspicious';
  return <StatusBadge variant={v} label={prediction} />;
}

export function BlockchainStatusBadge({ status }: { status: BlockchainStatusType }) {
  const labels: Record<BlockchainStatusType, string> = {
    confirmed: 'Confirmed On-Chain',
    pending: 'Pending',
    not_recorded: 'Off-Chain Only',
    failed: 'Tx Failed',
    mismatch: 'Hash Mismatch',
    unavailable: 'Unavailable',
  };
  return <StatusBadge variant={status} label={labels[status] ?? status} />;
}
