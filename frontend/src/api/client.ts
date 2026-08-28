/**
 * The single place every HTTP request goes through.
 *
 * Responsibilities:
 *   - prefix the base URL and build query strings
 *   - attach the JWT
 *   - turn the backend's two different error shapes into one ApiError
 *   - never leave a rejected promise unexplained (the subject forbids unhandled
 *     errors in the console, and a raw fetch failure is exactly that)
 */

import { getToken } from './token';

/**
 * Empty by default: requests go to the same origin and Vite's dev proxy forwards
 * /api, /uploads and /ws to the backend. Set VITE_API_URL only if you need to point
 * at a backend on a different host.
 */
const API_BASE = import.meta.env.VITE_API_URL ?? '';

/**
 * Every failed request throws one of these, so callers only handle one type.
 *
 * The backend answers with `{ error: "..." }` almost everywhere, but register and
 * login answer with `{ errors: { field: "..." } }`. `fieldErrors` is populated only
 * in the second case, which is what form components bind to.
 */
export class ApiError extends Error {
  readonly status: number;
  readonly fieldErrors: Record<string, string> | null;

  constructor(message: string, status: number, fieldErrors: Record<string, string> | null = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.fieldErrors = fieldErrors;
  }

  /** True when the request failed before reaching the server at all. */
  get isNetworkError(): boolean {
    return this.status === 0;
  }

  /** True when the token is missing, expired or rejected. */
  get isUnauthorized(): boolean {
    return this.status === 401;
  }
}

export type QueryValue = string | number | boolean | string[] | undefined | null;

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /** Serialised as JSON, unless it is FormData, which is sent as-is. */
  body?: unknown;
  query?: Record<string, QueryValue>;
  signal?: AbortSignal;
}

/**
 * Builds `?a=1&b=x,y`, skipping undefined, null and empty values so that an
 * untouched filter never ends up in the URL. Arrays are comma-joined because
 * that is what the backend's tag filter splits on.
 */
function buildQueryString(query: Record<string, QueryValue> | undefined): string {
  if (!query) return '';

  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === '') continue;
    if (Array.isArray(value)) {
      if (value.length === 0) continue;
      params.set(key, value.join(','));
    } else {
      params.set(key, String(value));
    }
  }

  const queryString = params.toString();
  return queryString ? `?${queryString}` : '';
}

/** Pulls a human-readable message out of whatever the server sent back. */
function extractError(payload: unknown, status: number): ApiError {
  if (payload && typeof payload === 'object') {
    const body = payload as { error?: unknown; errors?: unknown };

    // Shape 1: { error: "message" }
    if (typeof body.error === 'string') {
      return new ApiError(body.error, status);
    }

    // Shape 2: { errors: { field: "message" } } — register and login only.
    if (body.errors && typeof body.errors === 'object') {
      const fieldErrors: Record<string, string> = {};
      for (const [field, message] of Object.entries(body.errors as Record<string, unknown>)) {
        if (typeof message === 'string') fieldErrors[field] = message;
      }
      const first = Object.values(fieldErrors)[0] ?? 'Please check the form and try again.';
      return new ApiError(first, status, fieldErrors);
    }
  }

  return new ApiError(`Request failed (${status})`, status);
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, query, signal } = options;

  const isFormData = body instanceof FormData;
  const headers: Record<string, string> = {};

  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  // Content-Type must NOT be set for FormData: the browser has to add its own
  // multipart boundary, and setting it manually breaks the upload.
  if (body !== undefined && !isFormData) headers['Content-Type'] = 'application/json';

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}${buildQueryString(query)}`, {
      method,
      headers,
      signal,
      body: isFormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (err) {
    // An aborted request is a normal part of React cleanup, not a failure.
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
    throw new ApiError('Cannot reach the server. Check your connection and try again.', 0);
  }

  // 204, and any empty body, carry nothing to parse.
  const text = await response.text();
  let payload: unknown = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      // A non-JSON body from a broken route or a proxy error page.
      if (!response.ok) throw new ApiError(`Request failed (${response.status})`, response.status);
      throw new ApiError('The server returned an unreadable response.', response.status);
    }
  }

  if (!response.ok) throw extractError(payload, response.status);

  return payload as T;
}

export const api = {
  get: <T>(path: string, query?: Record<string, QueryValue>, signal?: AbortSignal) =>
    request<T>(path, { method: 'GET', query, signal }),

  post: <T>(path: string, body?: unknown, signal?: AbortSignal) =>
    request<T>(path, { method: 'POST', body, signal }),

  put: <T>(path: string, body?: unknown, signal?: AbortSignal) =>
    request<T>(path, { method: 'PUT', body, signal }),

  patch: <T>(path: string, body?: unknown, signal?: AbortSignal) =>
    request<T>(path, { method: 'PATCH', body, signal }),

  delete: <T>(path: string, signal?: AbortSignal) => request<T>(path, { method: 'DELETE', signal }),
};
