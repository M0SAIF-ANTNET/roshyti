import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthResponse } from '@/lib/api/types';

const STORAGE_KEY = 'roshyti.session.v1';

function authResponse(overrides: Partial<AuthResponse> = {}): AuthResponse {
  return {
    user: { id: 'u1', email: 'patient@roshyti.demo', phone: '+201012345678', fullName: 'Test', role: 'PATIENT', status: 'ACTIVE' },
    accessToken: 'access-1',
    refreshToken: 'refresh-1',
    accessTokenExpiresIn: '15m',
    refreshTokenExpiresAt: '2027-01-01T00:00:00.000Z',
    ...overrides,
  };
}

async function loadStore() {
  vi.resetModules();
  return import('@/lib/auth/token-store');
}

describe('token store', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('stores the pair returned in the response body', async () => {
    const store = await loadStore();
    store.setSession(authResponse());

    const raw = window.localStorage.getItem(STORAGE_KEY);
    expect(raw).toBeTruthy();
    expect(JSON.parse(raw as string).refreshToken).toBe('refresh-1');
    expect(store.getSession()?.accessToken).toBe('access-1');
  });

  it('parses the API access token lifetime', async () => {
    const store = await loadStore();
    expect(store.parseDuration('15m', 0)).toBe(900_000);
    expect(store.parseDuration('900', 0)).toBe(900_000);
    expect(store.parseDuration('30d', 0)).toBe(2_592_000_000);
    expect(store.parseDuration(undefined, 42)).toBe(42);
  });

  it('rotates once for concurrent callers', async () => {
    const store = await loadStore();
    store.setSession(authResponse());

    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify(authResponse({ accessToken: 'access-2', refreshToken: 'refresh-2' })),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    const [a, b] = await Promise.all([store.refreshSession(), store.refreshSession()]);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(a?.refreshToken).toBe('refresh-2');
    expect(b?.refreshToken).toBe('refresh-2');
    expect(store.getSession()?.refreshToken).toBe('refresh-2');
  });

  it('clears the session when the refresh token is rejected', async () => {
    const store = await loadStore();
    store.setSession(authResponse());

    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ message: 'invalid' }), { status: 401 })));

    const result = await store.refreshSession();
    expect(result).toBeNull();
    expect(store.getSession()).toBeNull();
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it('does not spend a refresh token another tab already rotated', async () => {
    const store = await loadStore();
    store.setSession(authResponse());

    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    // Simulate the other tab writing a fresh pair while this one is refreshing.
    setTimeout(() => {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ ...store.getSession(), accessToken: 'access-tab-2', refreshToken: 'refresh-tab-2', accessExpiresAt: Date.now() + 600_000 }),
      );
    }, 10);

    const session = await store.refreshSession();
    expect(session?.refreshToken).toBe('refresh-tab-2');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
