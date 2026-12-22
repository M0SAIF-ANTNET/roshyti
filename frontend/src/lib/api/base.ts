import type { ApiErrorBody } from './types';

declare global {
  interface Window {
    __ROSHYTI_ENV__?: { apiUrl?: string };
  }
}

export const API_PREFIX = '/api';

const DEV_API_ORIGIN = 'http://localhost:4000';

/**
 * The API origin is resolved at call time, not at build time: the server layout
 * injects `window.__ROSHYTI_ENV__` from the container environment, so one image can
 * be pointed at any API without a rebuild. The build-time value is the fallback.
 *
 * When neither is set the origin is empty, so requests go to the page's own
 * origin under /api. That is the production case on Vercel Services, where the
 * frontend and the backend are two services behind one public domain: no
 * hostname is baked into the bundle and the browser never makes a cross-origin
 * call, so there is nothing for CORS to allow.
 *
 * Only a development build falls back to the separate local API port.
 */
export function resolveApiOrigin(): string {
  const fromWindow = typeof window !== 'undefined' ? window.__ROSHYTI_ENV__?.apiUrl : undefined;
  const fromEnv = typeof process !== 'undefined' ? process.env.NEXT_PUBLIC_API_URL : undefined;
  const fallback = process.env.NODE_ENV === 'development' ? DEV_API_ORIGIN : '';
  const raw = (fromWindow || fromEnv || fallback).trim().replace(/\/+$/, '');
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
