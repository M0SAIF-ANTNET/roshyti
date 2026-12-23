import type { ApiErrorBody } from './types';

declare global {
  interface Window {
    __ROSHYTI_ENV__?: { apiUrl?: string };
  }
}

export const API_PREFIX = '/api';

/**
 * The API origin is resolved at call time, not at build time: the server layout
 * injects `window.__ROSHYTI_ENV__` from the container environment, so one image can
 * be pointed at any API without a rebuild. The build-time value is the fallback.
 */
export function resolveApiOrigin(): string {
  const fromWindow = typeof window !== 'undefined' ? window.__ROSHYTI_ENV__?.apiUrl : undefined;
  const fromEnv = typeof process !== 'undefined' ? process.env.NEXT_PUBLIC_API_URL : undefined;
  const raw = (fromWindow || fromEnv || '').trim().replace(/\/+$/, '');
  // Empty means same origin: the browser calls /api on whatever host served the
  // page, and Vercel's rewrite sends it to the backend service.

  return raw.endsWith(API_PREFIX) ? raw.slice(0, -API_PREFIX.length) : raw;
}

export function resolveApiBase(): string {
  return `${resolveApiOrigin()}${API_PREFIX}`;
}

export class ApiError extends Error {
  readonly status: number;
  readonly body: ApiErrorBody | null;
  readonly messages: string[];

  constructor(status: number, body: ApiErrorBody | null, fallback: string) {
    const messages = body ? (Array.isArray(body.message) ? body.message : [body.message]) : [];
    super(messages[0] ?? fallback);
    this.name = 'ApiError';
    this.status = status;
    this.body = body;
    this.messages = messages.length ? messages : [fallback];
  }

  /** Network failure or CORS rejection: the API was never reached. */
  get isNetworkError(): boolean {
    return this.status === 0;
  }
}

export function networkError(): ApiError {
  return new ApiError(0, null, 'Network request failed');
}

export async function toApiError(response: Response): Promise<ApiError> {
  let body: ApiErrorBody | null = null;
  try {
    body = (await response.json()) as ApiErrorBody;
  } catch {
    body = null;
  }
  return new ApiError(response.status, body, response.statusText || 'Request failed');
}
