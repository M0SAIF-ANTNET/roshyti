import { getAccessToken, refreshSession } from '@/lib/auth/token-store';
import { toQueryString } from '@/lib/utils';
import { ApiError, networkError, resolveApiBase, toApiError } from './base';

export type HttpMethod = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';

export interface RequestOptions {
  method?: HttpMethod;
  body?: unknown;
  formData?: FormData;
  query?: Record<string, string | number | boolean | undefined | null>;
  /** Send the bearer token (default true). Public endpoints pass false. */
  auth?: boolean;
  signal?: AbortSignal;
}

async function send(path: string, options: RequestOptions, accessToken: string | null): Promise<Response> {
  const url = `${resolveApiBase()}${path}${toQueryString(options.query ?? {})}`;
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

  let body: BodyInit | undefined;
  if (options.formData) {
    body = options.formData;
  } else if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(options.body);
  }

  try {
    return await fetch(url, { method: options.method ?? 'GET', headers, body, signal: options.signal, cache: 'no-store' });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw networkError();
  }
}

/**
 * Single entry point for the API.
 *
 * On a 401 the access token is rotated once (single-flight, so concurrent
 * requests share one rotation) and the request is replayed. A failed rotation
 * clears the session, which the auth provider turns into a redirect to sign-in.
 */
export async function apiFetch<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const wantsAuth = options.auth !== false;
  let token: string | null = null;
  if (wantsAuth) {
    token = await getAccessToken();
    if (!token) throw new ApiError(401, null, 'Not signed in');
  }

  let response = await send(path, options, token);

  if (response.status === 401 && wantsAuth) {
    const session = await refreshSession();
    if (!session) throw new ApiError(401, null, 'Session expired');
    response = await send(path, options, session.accessToken);
  }

  if (!response.ok) throw await toApiError(response);
  if (response.status === 204) return undefined as T;

  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.includes('application/json')) return (await response.text()) as unknown as T;
  return (await response.json()) as T;
}

export { ApiError, networkError, resolveApiBase, resolveApiOrigin } from './base';
