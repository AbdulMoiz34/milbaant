import type { ApiErrorBody } from '@milbaant/shared';

/** Empty when the web app and API share one address, which is the recommended set-up. */
const BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ?? '';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fields: Record<string, string> = {},
  ) {
    super(message);
  }
}

type Params = Record<string, string | number | boolean | string[] | null | undefined>;

export function toQuery(params: Params = {}): string {
  const q = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0)) continue;
    q.set(key, Array.isArray(value) ? value.join(',') : String(value));
  }
  const text = q.toString();
  return text ? `?${text}` : '';
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const form = body instanceof FormData;
  let response: Response;
  try {
    response = await fetch(`${BASE}/api${path}`, {
      method,
      credentials: 'include',
      ...(body === undefined ? {} : { body: form ? body : JSON.stringify(body) }),
      headers: body === undefined || form ? {} : { 'Content-Type': 'application/json' },
    });
  } catch {
    throw new ApiError(0, 'offline', navigator.onLine ? 'The server cannot be reached. Try again in a moment.' : 'You are offline. Check your connection and try again.');
  }
  if (response.status === 204) return undefined as T;
  const text = await response.text();
  let data: unknown;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = undefined;
  }
  const error = (data as ApiErrorBody | null | undefined)?.error;
  // Our own errors always explain themselves. Anything else comes from a proxy in front of a server that is not up.
  if (data === undefined || (response.status >= 500 && !error)) {
    throw new ApiError(response.status, 'bad_response', 'The server is starting or unavailable.');
  }
  if (!response.ok) {
    throw new ApiError(response.status, error?.code ?? 'error', error?.message ?? 'Something went wrong. Try again.', error?.fields);
  }
  return data as T;
}

export const api = {
  get: <T>(path: string, params?: Params) => request<T>('GET', `${path}${toQuery(params)}`),
  post: <T = void>(path: string, body?: unknown) => request<T>('POST', path, body ?? {}),
  patch: <T = void>(path: string, body: unknown) => request<T>('PATCH', path, body),
  put: <T = void>(path: string, body: unknown) => request<T>('PUT', path, body),
  delete: <T = void>(path: string) => request<T>('DELETE', path),
  upload: <T>(path: string, files: File[], field = 'photos', extra: Record<string, string> = {}) => {
    const form = new FormData();
    for (const [k, v] of Object.entries(extra)) form.append(k, v);
    for (const f of files) form.append(field, f);
    return request<T>('POST', path, form);
  },
};

export const mediaUrl = (path: string) => (path.startsWith('/api') ? `${BASE}${path}` : path);
export const socketUrl = BASE || undefined;
export const errorMessage = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong. Try again.');
/** The server is starting, restarting or out of reach. Trying again is worth it. */
export const isUnreachable = (e: unknown) => e instanceof ApiError && (e.code === 'offline' || e.code === 'bad_response');
export const errorFields = (e: unknown) => (e instanceof ApiError ? e.fields : {});
