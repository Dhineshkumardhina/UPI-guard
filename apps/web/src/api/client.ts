export const API_BASE_URL =
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/+$/, '') ||
  'http://localhost:8000/api/v1';

export const MERCHANT_TOKEN_KEY = 'upi_guard_v2_merchant_jwt';
export const ADMIN_TOKEN_KEY = 'upi_guard_v2_admin_jwt';

export class ApiError extends Error {
  status: number;
  requestId?: string;

  constructor(message: string, status: number, requestId?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.requestId = requestId;
  }
}

export type AuthScope = 'none' | 'merchant' | 'admin';

export function getStoredToken(scope: AuthScope): string | null {
  if (scope === 'merchant') return sessionStorage.getItem(MERCHANT_TOKEN_KEY);
  if (scope === 'admin') return sessionStorage.getItem(ADMIN_TOKEN_KEY);
  return null;
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
    scope?: AuthScope;
    body?: unknown;
    idempotencyKey?: string;
    tokenOverride?: string;
  } = {},
): Promise<T> {
  const { method = 'GET', scope = 'none', body, idempotencyKey, tokenOverride } = options;
  const headers: Record<string, string> = {
    'X-Request-ID': crypto.randomUUID(),
  };

  const token = tokenOverride ?? getStoredToken(scope);
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  if (idempotencyKey) {
    headers['Idempotency-Key'] = idempotencyKey;
  }
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError('Unable to reach UPI Guard API server. Verify backend is running.', 0);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  const text = await res.text();
  let parsed: Record<string, unknown> | null = null;
  if (text) {
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      if (!res.ok) {
        throw new ApiError(`Request failed with status ${res.status}`, res.status);
      }
      throw new ApiError('Server returned an unexpected non-JSON response.', res.status);
    }
  }

  if (!res.ok) {
    const detail =
      (parsed && typeof parsed.detail === 'string' && parsed.detail) ||
      `Request failed with status ${res.status}`;
    const reqId = parsed && typeof parsed.request_id === 'string' ? parsed.request_id : undefined;
    throw new ApiError(detail, res.status, reqId);
  }

  return parsed as T;
}
