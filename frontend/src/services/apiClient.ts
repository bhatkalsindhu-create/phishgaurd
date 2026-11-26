export class ApiError extends Error {
  public readonly status?: number;
  public readonly code: string;

  constructor(options: { message: string; code: string; status?: number }) {
    super(options.message);
    this.name = 'ApiError';
    this.code = options.code;
    this.status = options.status;
  }
}

const RAW_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim() || '/api';
const REQUEST_TIMEOUT_MS = Number(import.meta.env.VITE_REQUEST_TIMEOUT_MS ?? 45000);

function normalizeBase(raw: string): string {
  const clean = raw.replace(/\/+$/, '');
  if (clean.endsWith('/api')) return clean;
  if (clean.endsWith('/api/v1')) return clean.replace(/\/v1$/, '');
  return `${clean}/api`;
}

export const apiConfig = {
  baseUrl: normalizeBase(RAW_BASE),
};

let inMemoryAccessToken: string | null = null;
let inMemoryCsrfToken: string | null = null;
let refreshHandler: (() => Promise<boolean>) | null = null;

export function setAuthMemoryTokens(access: string | null, csrf: string | null) {
  inMemoryAccessToken = access;
  inMemoryCsrfToken = csrf;
}

export function registerRefreshHandler(fn: (() => Promise<boolean>) | null) {
  refreshHandler = fn;
}

function getCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

function buildUrl(path: string, query?: Record<string, string | number | undefined>): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const full = `${apiConfig.baseUrl}${normalizedPath}`;
  if (!query) return full;
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v !== undefined && v !== '') {
      params.set(k, String(v));
    }
  }
  const qs = params.toString();
  return qs ? `${full}?${qs}` : full;
}

interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  query?: Record<string, string | number | undefined>;
  skipAuthRefresh?: boolean;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  const method = (options.method ?? 'GET').toUpperCase();
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...(options.headers as Record<string, string> | undefined),
  };

  if (inMemoryAccessToken) {
    headers.Authorization = `Bearer ${inMemoryAccessToken}`;
  }
  const csrf = inMemoryCsrfToken || getCookie('csrf_token');
  if (csrf && method !== 'GET' && method !== 'HEAD') {
    headers['X-CSRF-Token'] = csrf;
  }

  try {
    const res = await fetch(buildUrl(path, options.query), {
      method,
      credentials: 'include',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: options.signal ?? controller.signal,
    });

    if (res.status === 401 && !options.skipAuthRefresh && refreshHandler) {
      const refreshed = await refreshHandler();
      if (refreshed) {
        return apiRequest<T>(path, { ...options, skipAuthRefresh: true });
      }
    }

    if (!res.ok) {
      let detail = `Request failed (${res.status})`;
      try {
        const errJson = (await res.json()) as { detail?: string; message?: string };
        detail = errJson.detail || errJson.message || detail;
      } catch {
        // Fallback to HTTP status
      }
      throw new ApiError({ status: res.status, code: `HTTP_${res.status}`, message: detail });
    }

    if (res.status === 204) return undefined as T;
    return (await res.json()) as T;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ApiError({
        code: 'TIMEOUT_OR_ABORTED',
        message: 'Request was cancelled or timed out while waiting for backend.',
      });
    }
    throw new ApiError({
      code: 'NETWORK_ERROR',
      message: 'Unable to reach the FastAPI backend service. Verify the server is running.',
    });
  } finally {
    window.clearTimeout(timeout);
  }
}

export async function downloadApiFile(path: string, filename: string): Promise<void> {
  const headers: Record<string, string> = {};
  if (inMemoryAccessToken) headers.Authorization = `Bearer ${inMemoryAccessToken}`;

  const res = await fetch(buildUrl(path), {
    method: 'GET',
    credentials: 'include',
    headers,
  });
  if (!res.ok) {
    throw new ApiError({ status: res.status, code: `HTTP_${res.status}`, message: 'Download failed.' });
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
