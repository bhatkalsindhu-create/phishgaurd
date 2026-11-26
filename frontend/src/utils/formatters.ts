import type { ScanResult } from '@/types/api';

export function formatNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return new Intl.NumberFormat('en-US').format(value);
}

export function formatPercent(value: number | null | undefined, decimals = 1): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  const normalized = value <= 1 && value >= 0 ? value * 100 : value;
  return `${normalized.toFixed(decimals)}%`;
}

export function formatTimestamp(isoString: string | null | undefined): string {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

export function truncateMiddle(text: string, startChars = 10, endChars = 6): string {
  if (!text || text.length <= startChars + endChars + 3) return text;
  return `${text.slice(0, startChars)}...${text.slice(-endChars)}`;
}

function escapeCsv(value: string | number | null | undefined): string {
  const str = value === undefined || value === null ? '' : String(value);
  return /[",\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

export function exportScansToCsv(scans: ScanResult[], filename = 'phishguard-scans.csv'): void {
  const headers = [
    'Scan ID',
    'Scan Type',
    'Hostname',
    'Redacted URL',
    'Prediction',
    'Risk Score',
    'Risk Level',
    'Phishing Probability (%)',
    'Model Name',
    'Model Version',
    'Created At',
    'Blockchain Status',
    'Transaction Hash',
    'URL Hash',
  ];
  const rows = scans.map((s) => [
    s.scanId,
    s.scanType,
    s.hostname,
    s.redactedUrl,
    s.prediction,
    s.riskScore,
    s.riskLevel,
    (s.phishingProbability * 100).toFixed(2),
    s.modelName,
    s.modelVersion,
    s.createdAt,
    s.blockchainStatus,
    s.transactionHash ?? '',
    s.urlHash,
  ]);
  const csv = [headers.map(escapeCsv).join(','), ...rows.map((r) => r.map(escapeCsv).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
