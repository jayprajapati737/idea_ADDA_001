const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api/v1';

let accessTokenMemory: string | null = localStorage.getItem('syi_access_token');

export function setAccessToken(token: string | null) {
  accessTokenMemory = token;
  if (token) {
    localStorage.setItem('syi_access_token', token);
  } else {
    localStorage.removeItem('syi_access_token');
  }
}

export function getAccessToken(): string | null {
  return accessTokenMemory;
}

function formatErrorMessage(
  baseMessage: string,
  details?: unknown
): string {
  if (!details || typeof details !== 'object') return baseMessage;
  const entries = Object.entries(details as Record<string, unknown>)
    .flatMap(([field, msgs]) =>
      Array.isArray(msgs) && msgs.length > 0 ? [`${field}: ${msgs.join(', ')}`] : []
    );
  if (entries.length === 0) return baseMessage;
  return `${baseMessage} — ${entries.join(' | ')}`;
}

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(formatErrorMessage(message, details));
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit & { skipAuthRefresh?: boolean } = {}
): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (accessTokenMemory) {
    headers.set('Authorization', `Bearer ${accessTokenMemory}`);
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    credentials: 'include',
  });

  if (res.status === 401 && !options.skipAuthRefresh && accessTokenMemory) {
    const refreshRes = await fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
    });
    if (refreshRes.ok) {
      const refreshJson = await refreshRes.json();
      if (refreshJson?.data?.accessToken) {
        setAccessToken(refreshJson.data.accessToken);
        headers.set('Authorization', `Bearer ${refreshJson.data.accessToken}`);
        const retry = await fetch(`${API_BASE}${path}`, {
          ...options,
          headers,
          credentials: 'include',
        });
        const retryJson = await retry.json();
        if (!retry.ok) {
          throw new ApiError(
            retry.status,
            retryJson?.error?.code || 'API_ERROR',
            retryJson?.error?.message || 'Request failed',
            retryJson?.error?.details
          );
        }
        return retryJson.data as T;
      }
    }
    setAccessToken(null);
  }

  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(
      res.status,
      json?.error?.code || 'API_ERROR',
      json?.error?.message || `Request failed (${res.status})`,
      json?.error?.details
    );
  }
  return (json.data !== undefined ? json.data : json) as T;
}
