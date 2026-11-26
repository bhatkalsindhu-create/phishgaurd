import { apiRequest, downloadApiFile } from './apiClient';
import type {
  AuthResponse,
  AuthUser,
  BlockchainRecordItem,
  BlockchainStatsResponse,
  BlockchainStatusResponse,
  BulkScanResponse,
  DashboardActivityResponse,
  DashboardStatsResponse,
  EmailAnalyzeResponse,
  IntegrityVerificationResponse,
  MlMetricsResponse,
  NotificationItem,
  ScanHistoryResponse,
  ScanResult,
  SystemHealthResponse,
  ThreatDistributionResponse,
  ThreatReportItem,
  UserPreferences,
} from '@/types/api';

export const authApi = {
  register: (payload: {
    full_name: string;
    email: string;
    password: string;
    confirm_password: string;
    accept_terms: boolean;
  }) => apiRequest<AuthResponse>('/auth/register', { method: 'POST', body: payload, skipAuthRefresh: true }),

  login: (payload: { email: string; password: string }) =>
    apiRequest<AuthResponse>('/auth/login', { method: 'POST', body: payload, skipAuthRefresh: true }),

  refresh: () =>
    apiRequest<AuthResponse>('/auth/refresh', { method: 'POST', skipAuthRefresh: true }),

  logout: () => apiRequest<{ message: string }>('/auth/logout', { method: 'POST', skipAuthRefresh: true }),

  me: () => apiRequest<{ user: AuthUser; csrfToken?: string }>('/auth/me'),

  forgotPassword: (email: string) =>
    apiRequest<{ emailDeliveryAvailable: boolean; message: string; developmentResetToken?: string }>(
      '/auth/forgot-password',
      { method: 'POST', body: { email }, skipAuthRefresh: true },
    ),

  resetPassword: (payload: { token: string; new_password: string; confirm_password: string }) =>
    apiRequest<{ message: string }>('/auth/reset-password', {
      method: 'POST',
      body: payload,
      skipAuthRefresh: true,
    }),
};

export const scansApi = {
  analyzeUrl: (payload: { url: string; record_on_blockchain?: boolean; scan_type?: 'url' | 'qr' }) =>
    apiRequest<ScanResult>('/scans/url', { method: 'POST', body: payload }),

  analyzeBulk: (payload: { urls: string[]; batch_limit?: number; record_on_blockchain?: boolean }, signal?: AbortSignal) =>
    apiRequest<BulkScanResponse>('/scans/bulk', { method: 'POST', body: payload, signal }),

  analyzeEmail: (payload: {
    sender_email?: string;
    reply_to_email?: string;
    subject: string;
    body: string;
  }) => apiRequest<EmailAnalyzeResponse>('/scans/email', { method: 'POST', body: payload }),

  list: (query: Record<string, string | number | undefined>) =>
    apiRequest<ScanHistoryResponse>('/scans', { query }),

  getById: (id: string) => apiRequest<ScanResult>(`/scans/${encodeURIComponent(id)}`),

  deleteById: (id: string) =>
    apiRequest<{ deleted: boolean; onChainNote: string }>(`/scans/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  exportCsv: () => downloadApiFile('/scans/export', 'phishguard-scan-history.csv'),
};

export const dashboardApi = {
  stats: () => apiRequest<DashboardStatsResponse>('/dashboard/stats'),
  activity: () => apiRequest<DashboardActivityResponse>('/dashboard/activity'),
  threatDistribution: () => apiRequest<ThreatDistributionResponse>('/dashboard/threat-distribution'),
};

export const blockchainApi = {
  status: () => apiRequest<BlockchainStatusResponse>('/blockchain/status'),
  stats: () => apiRequest<BlockchainStatsResponse>('/blockchain/stats'),
  record: (scanId: string) =>
    apiRequest<BlockchainRecordItem>(`/blockchain/record/${encodeURIComponent(scanId)}`, {
      method: 'POST',
    }),
  records: (query: { page?: number; page_size?: number; search?: string }) =>
    apiRequest<{
      items: BlockchainRecordItem[];
      total: number;
      page: number;
      pageSize: number;
      totalPages: number;
    }>('/blockchain/records', { query }),
  verifyScan: (scanId: string) =>
    apiRequest<IntegrityVerificationResponse>(`/blockchain/verify/${encodeURIComponent(scanId)}`),
  verifyTamperDemo: (payload: {
    scan_id: string;
    modified_prediction: 'Phishing' | 'Legitimate';
    modified_risk_score: number;
  }) =>
    apiRequest<IntegrityVerificationResponse>('/blockchain/verify-demo', {
      method: 'POST',
      body: payload,
    }),
};

export const mlApi = {
  metrics: () => apiRequest<MlMetricsResponse>('/ml/metrics'),
  experiments: () => apiRequest<{ metrics: MlMetricsResponse; experiments: unknown; chartUrls: string[] }>('/ml/experiments'),
};

export const threatsApi = {
  report: (payload: { url: string; category: string; description: string; scan_id?: string }) =>
    apiRequest<ThreatReportItem>('/threats/report', { method: 'POST', body: payload }),
  list: (query: Record<string, string | number | undefined>) =>
    apiRequest<{ items: ThreatReportItem[]; total: number; page: number; pageSize: number; totalPages: number }>(
      '/threats',
      { query },
    ),
  stats: () =>
    apiRequest<{
      totalReports: number;
      statusBreakdown: { pending: number; reviewed: number; rejected: number };
      topReportedDomains: Array<{ domain: string; count: number }>;
      categoryTrends: Array<{ category: string; count: number }>;
    }>('/threats/stats'),
};

export const reportsApi = {
  list: (query?: { search?: string; classification?: string }) =>
    apiRequest<{ items: Array<Record<string, unknown>> }>('/reports', { query }),
  detail: (scanId: string) =>
    apiRequest<ScanResult & { reportId: string; disclaimer: string }>(`/reports/${encodeURIComponent(scanId)}`),
  download: (scanId: string, format: 'json' | 'csv') =>
    downloadApiFile(`/reports/${encodeURIComponent(scanId)}/download?format=${format}`, `phishguard-report-${scanId}.${format}`),
};

export const notificationsApi = {
  list: () => apiRequest<{ unreadCount: number; items: NotificationItem[] }>('/notifications'),
  markRead: (id: string) =>
    apiRequest<{ id: string; isRead: boolean }>(`/notifications/${encodeURIComponent(id)}/read`, {
      method: 'PATCH',
    }),
  markAllRead: () =>
    apiRequest<{ markedCount: number }>('/notifications/read-all', { method: 'PATCH' }),
  delete: (id: string) =>
    apiRequest<{ deleted: boolean }>(`/notifications/${encodeURIComponent(id)}`, { method: 'DELETE' }),
};

export const profileApi = {
  get: () =>
    apiRequest<{
      user: AuthUser;
      stats: { totalScans: number; phishingDetected: number; blockchainRecords: number };
      quizHistory: Array<{ id: string; score: number; totalQuestions: number; completedAt: string }>;
    }>('/profile'),
  update: (full_name: string) =>
    apiRequest<{ fullName: string }>('/profile', { method: 'PATCH', body: { full_name } }),
  changePassword: (payload: { current_password: string; new_password: string; confirm_password: string }) =>
    apiRequest<{ message: string }>('/profile/change-password', { method: 'POST', body: payload }),
  getPreferences: () => apiRequest<UserPreferences>('/profile/preferences'),
  updatePreferences: (payload: Partial<Record<string, unknown>>) =>
    apiRequest<UserPreferences>('/profile/preferences', { method: 'PATCH', body: payload }),
  exportData: () => downloadApiFile('/profile/export-data', 'phishguard-personal-data.json'),
  deleteAccount: (payload: { current_password: string; confirmation_text: string }) =>
    apiRequest<{ deleted: boolean; message: string }>('/profile/delete-account', {
      method: 'POST',
      body: payload,
    }),
  saveQuizResult: (payload: { score: number; total_questions: number }) =>
    apiRequest<{ id: string }>('/profile/quiz-results', { method: 'POST', body: payload }),
};

export const adminApi = {
  stats: () =>
    apiRequest<{
      totalUsers: number;
      activeUsers: number;
      totalScans: number;
      phishingPredictions: number;
      blockchainRecords: number;
      communityReports: number;
      pendingModeration: number;
      systemHealth: Record<string, string | null>;
    }>('/admin/stats'),
  users: (query?: { search?: string; role?: string }) =>
    apiRequest<{
      items: Array<{
        id: string;
        fullName: string;
        email: string;
        role: 'user' | 'admin';
        isActive: boolean;
        scanCount: number;
        createdAt: string;
      }>;
    }>('/admin/users', { query }),
  updateUserStatus: (id: string, payload: { is_active?: boolean; role?: 'user' | 'admin' }) =>
    apiRequest<{ id: string; role: string; isActive: boolean }>(
      `/admin/users/${encodeURIComponent(id)}/status`,
      { method: 'PATCH', body: payload },
    ),
  threats: (status_filter?: string) =>
    apiRequest<{ items: ThreatReportItem[] }>('/admin/threats', {
      query: status_filter ? { status_filter } : undefined,
    }),
  moderateThreat: (id: string, payload: { status: 'pending' | 'reviewed' | 'rejected'; moderation_notes: string }) =>
    apiRequest<ThreatReportItem>(`/admin/threats/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: payload,
    }),
  auditLogs: () =>
    apiRequest<{
      items: Array<{
        id: string;
        adminId: string;
        action: string;
        targetType: string;
        targetId: string;
        details: string;
        createdAt: string;
      }>;
    }>('/admin/audit-logs'),
};

export const healthApi = {
  get: () => apiRequest<SystemHealthResponse>('/health', { skipAuthRefresh: true }),
};
