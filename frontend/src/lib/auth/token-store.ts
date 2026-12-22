import { ApiError, networkError, resolveApiBase, toApiError } from '@/lib/api/base';
import type { AuthResponse, AuthUser } from '@/lib/api/types';
import { sleep } from '@/lib/utils';

/**
 * Session storage for the JWT pair.
 *
 * The API returns both tokens in the body and uses no cookies, so the pair lives
 * in localStorage. Refresh rotation is single-use and a replayed token revokes
 * the whole family, so every rotation is coordinated: one in-flight refresh per
 * tab, a re-read of the stored token just before rotating (another tab may have
 * rotated it already), and a BroadcastChannel so tabs converge instead of
 * replaying.
 */
export interface Session {
  user: AuthUser;
  accessToken: string;
  refreshToken: string;
  accessExpiresAt: number;
  refreshExpiresAt: string;
}

const STORAGE_KEY = 'roshyti.session.v1';
const CHANNEL_NAME = 'roshyti.auth';
const EXPIRY_SKEW_MS = 30_000;

type Listener = (session: Session | null) => void;
type Reason = 'login' | 'refresh' | 'logout' | 'expired' | 'external';

let cache: Session | null = null;
let hydrated = false;
let refreshInFlight: Promise<Session | null> | null = null;
const listeners = new Set<Listener>();
const reasonListeners = new Set<(reason: Reason) => void>();
let channel: BroadcastChannel | null = null;

function safeChannel(): BroadcastChannel | null {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return null;
  if (!channel) {
    channel = new BroadcastChannel(CHANNEL_NAME);
    channel.onmessage = (event: MessageEvent<{ type: string }>) => {
      if (event.data?.type === 'session') {
        hydrated = false;
        const next = readStored();
        cache = next;
        hydrated = true;
        notify('external');
      }
    };
  }
  return channel;
}

/** "15m" | "900" | "900s" | "1h" | "30d" -> milliseconds. */
export function parseDuration(value: string | undefined, fallbackMs: number): number {
  if (!value) return fallbackMs;
  const match = /^(\d+)\s*(ms|s|m|h|d)?$/i.exec(value.trim());
  if (!match) return fallbackMs;
  const amount = Number(match[1]);
  if (!Number.isFinite(amount)) return fallbackMs;
  switch ((match[2] ?? 's').toLowerCase()) {
    case 'ms':
      return amount;
    case 'm':
      return amount * 60_000;
    case 'h':
      return amount * 3_600_000;
    case 'd':
      return amount * 86_400_000;
    default:
      return amount * 1_000;
  }
}

function readStored(): Session | null {
  if (typeof window === 'undefined') return null;
  const raw = window.localStorage.getItem(STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Session;
    if (!parsed?.accessToken || !parsed?.refreshToken || !parsed?.user) return null;
    return parsed;
  } catch {
    return null;
  }
}

function notify(reason: Reason): void {
  for (const listener of listeners) listener(cache);
  for (const listener of reasonListeners) listener(reason);
}

function persist(session: Session | null, reason: Reason): void {
  cache = session;
  hydrated = true;
  if (typeof window !== 'undefined') {
    if (session) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    else window.localStorage.removeItem(STORAGE_KEY);
  }
  safeChannel()?.postMessage({ type: 'session' });
  notify(reason);
}

export function toSession(auth: AuthResponse): Session {
  return {
    user: auth.user,
    accessToken: auth.accessToken,
    refreshToken: auth.refreshToken,
    accessExpiresAt: Date.now() + parseDuration(auth.accessTokenExpiresIn, 15 * 60_000),
    refreshExpiresAt: auth.refreshTokenExpiresAt,
  };
}

export function getSession(): Session | null {
  if (!hydrated) {
    cache = readStored();
    hydrated = true;
  }
  return cache;
}

export function setSession(auth: AuthResponse): Session {
  const session = toSession(auth);
  persist(session, 'login');
  return session;
}

export function updateUser(user: AuthUser): void {
  const current = getSession();
  if (!current) return;
  persist({ ...current, user }, 'refresh');
}

export function clearSession(reason: Reason = 'logout'): void {
  refreshInFlight = null;
  persist(null, reason);
}

export function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function subscribeReason(listener: (reason: Reason) => void): () => void {
  reasonListeners.add(listener);
  return () => reasonListeners.delete(listener);
}

export function isAccessTokenFresh(session: Session | null = getSession()): boolean {
  return Boolean(session && session.accessExpiresAt - EXPIRY_SKEW_MS > Date.now());
}

/**
 * Rotates the refresh token exactly once per tab at a time.
 * Returns the new session, or null when the session is gone for good.
 */
export async function refreshSession(): Promise<Session | null> {
  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = (async () => {
    const initial = getSession();
    if (!initial) return null;

    // Another tab may have rotated a moment ago; rotation is single-use, so
    // re-read the persisted pair (not just the in-memory cache) before spending
    // this token. If it changed, adopt it instead of replaying.
    await sleep(60);
    const persisted = readStored();
    if (persisted && persisted.refreshToken !== initial.refreshToken) {
      cache = persisted;
      hydrated = true;
      notify('external');
      return persisted;
    }
    const current = getSession() ?? initial;
    if (current.refreshToken !== initial.refreshToken) {
      return current;
    }

    let response: Response;
    try {
      response = await fetch(`${resolveApiBase()}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: current.refreshToken }),
      });
    } catch {
      // Offline: keep the session so a later attempt can still rotate.
      throw networkError();
    }

    if (response.status === 401 || response.status === 403) {
      clearSession('expired');
      return null;
    }
    if (!response.ok) throw await toApiError(response);

    const auth = (await response.json()) as AuthResponse;
    const session = toSession(auth);
    persist(session, 'refresh');
    return session;
  })();

  try {
    return await refreshInFlight;
  } finally {
    refreshInFlight = null;
  }
}

/** A usable access token, refreshing first when it is about to expire. */
export async function getAccessToken(): Promise<string | null> {
  const session = getSession();
  if (!session) return null;
  if (isAccessTokenFresh(session)) return session.accessToken;
  const refreshed = await refreshSession();
  return refreshed?.accessToken ?? null;
}

export function isApiAuthError(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 401 || error.status === 403);
}
