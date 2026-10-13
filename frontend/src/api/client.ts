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
  /** Which request failed, e.g. "GET /api/profiles/me". Always set. */
  readonly request: string;
  /** Extra context: an unparseable body, a status text. Null when there was none. */
  readonly details: string | null;
  /** A machine-readable reason when the server sends one, e.g. "use_42". */
  readonly code: string | null;

  constructor(
    message: string,
    status: number,
    request: string,
    fieldErrors: Record<string, string> | null = null,
    details: string | null = null,
    code: string | null = null
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.request = request;
    this.fieldErrors = fieldErrors;
    this.details = details;
    this.code = code;
  }

  /** True when the request failed before reaching the server at all. */
  get isNetworkError(): boolean {
    return this.status === 0;
  }

  /** True when the token is missing, expired or rejected. */
  get isUnauthorized(): boolean {
    return this.status === 401;
  }

  /**
   * The full story, for logs and developer-facing surfaces: message, the request
   * that produced it, and any raw body we couldn't parse.
   */
  get verbose(): string {
    const parts = [`${this.message} [${this.request}`];
    parts.push(this.status === 0 ? ', no response' : `, HTTP ${this.status}`);
    parts.push(']');
    if (this.details) parts.push(` Response body: ${this.details}`);
    return parts.join('');
  }
}

/**
 * Called when the server rejects our token (401) on a request we sent one with.
 * AuthContext registers itself here so an expired token logs the user out once,
 * centrally, instead of every page discovering it separately.
 *
 * Lives here as a plain variable rather than an import so that client.ts never has
 * to know AuthContext exists - that would be a circular import.
 */
let onUnauthorized: (() => void) | null = null;

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  onUnauthorized = handler;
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

/**
 * What an HTTP status means in this app, in words the user can act on.
 * Used only as a last resort, when the server sent no message of its own.
 */
function describeStatus(status: number, statusText: string): string {
  switch (status) {
    case 400:
      return 'The server rejected the request as invalid, but gave no reason.';
    case 401:
      return 'Your session has expired. Please log in again.';
    case 403:
      return 'You are not allowed to perform this action.';
    case 404:
      return 'That resource does not exist.';
    case 413:
      return 'The file is too large. The limit is 5 MB.';
    case 429:
      return 'Too many requests. Please wait a moment and try again.';
    case 500:
      return 'The server failed to handle the request. It either crashed while processing it, or it is not running at all.';
    case 502:
    case 503:
    case 504:
      return 'The server is unreachable or restarting. Try again in a few seconds.';
    default:
      return statusText
        ? `The server answered "${statusText}".`
        : 'The server answered with an unexpected status.';
  }
}

/** Truncates a raw body so an error stays readable when a proxy returns an HTML page. */
function snippet(text: string, max = 200): string {
  const collapsed = text.replace(/\s+/g, ' ').trim();
  return collapsed.length > max ? `${collapsed.slice(0, max)}…` : collapsed;
}

/**
 * Turns whatever the server sent into a specific, actionable error.
 * Never produces a bare "request failed" - there is always a status meaning,
 * the request that caused it, and the raw body when it could not be parsed.
 */
function extractError(
  payload: unknown,
  status: number,
  statusText: string,
  request: string,
  hasBody: boolean
): ApiError {
  // An error status with a completely empty body is the signature of something in
  // front of the backend answering for it - in development, Vite's proxy turns
  // "connection refused" into exactly this. The backend itself always sends JSON.
  if (!hasBody && status >= 500) {
    return new ApiError(
      'No response from the backend. It is probably not running, or the dev-server proxy is pointing at the wrong address.',
      status,
      request,
      null,
      `HTTP ${status} with an empty body. Expected JSON from the API.`
    );
  }

  if (payload && typeof payload === 'object') {
    const body = payload as { error?: unknown; errors?: unknown; code?: unknown };

    // Shape 1: { error: "message", code? } - the backend's own wording, already specific.
    if (typeof body.error === 'string' && body.error.trim()) {
      const code = typeof body.code === 'string' && body.code.trim() ? body.code : null;
      return new ApiError(body.error, status, request, null, null, code);
    }

    // Shape 2: { errors: { field: "message" } } - register and login only.
    if (body.errors && typeof body.errors === 'object') {
      const fieldErrors: Record<string, string> = {};
      for (const [field, message] of Object.entries(body.errors as Record<string, unknown>)) {
        if (typeof message === 'string') fieldErrors[field] = message;
      }

      const entries = Object.entries(fieldErrors);
      if (entries.length > 0) {
        // Names every failing field rather than surfacing one and hiding the rest.
        const summary = entries.map(([field, message]) => `${field} - ${message}`).join('; ');
        return new ApiError(`Validation failed: ${summary}`, status, request, fieldErrors);
      }
    }
  }

  return new ApiError(describeStatus(status, statusText), status, request);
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

  // Named up front so every error below can say exactly which call failed.
  const requestLabel = `${method} ${path}`;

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

    // No response at all: backend down, wrong proxy target, DNS, offline.
    const cause = err instanceof Error && err.message ? err.message : 'no further detail available';
    throw new ApiError(
      'Cannot reach the server. Check that the backend is running and that you are online.',
      0,
      requestLabel,
      null,
      cause
    );
  }

  // 204, and any empty body, carry nothing to parse.
  const text = await response.text();
  let payload: unknown = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      // Not JSON: usually a proxy error page or an HTML stack trace. Keep a
      // snippet of it - that snippet is normally what identifies the real cause.
      throw new ApiError(
        response.ok
          ? 'The server replied successfully but the body was not valid JSON.'
          : `${describeStatus(response.status, response.statusText)} The response was not valid JSON either.`,
        response.status,
        requestLabel,
        null,
        snippet(text)
      );
    }
  }

  if (!response.ok) {
    // A 401 on a request that carried a token means the token is dead: expired,
    // or the account was invalidated. Log out once, centrally.
    //
    // This stays a blanket rule on purpose. Anything that refuses a valid session
    // for its own reasons answers 403, never 401 - including the password change,
    // where a wrong current password is a typo in a form and not a dead token.
    // Only /api/auth/* is excluded, because login answers 401 for bad credentials
    // and a failed sign-in must not wipe a session that is already open.
    if (response.status === 401 && token && !path.startsWith('/api/auth/')) {
      onUnauthorized?.();
    }
    throw extractError(payload, response.status, response.statusText, requestLabel, text.length > 0);
  }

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
