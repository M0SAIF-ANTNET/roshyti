'use client';

import { useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { authApi } from '@/lib/api/endpoints';
import type { AuthUser, Role } from '@/lib/api/types';
import { useI18n } from '@/lib/i18n';
import { toast } from 'sonner';
import {
  clearSession,
  getSession,
  isAccessTokenFresh,
  refreshSession,
  setSession,
  subscribe,
  subscribeReason,
  updateUser,
} from './token-store';

interface AuthValue {
  user: AuthUser | null;
  role: Role | null;
  status: 'loading' | 'authenticated' | 'anonymous';
  login: (identifier: string, password: string) => Promise<AuthUser>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  setUser: (user: AuthUser) => void;
}

const AuthContext = createContext<AuthValue | null>(null);

/** Home path for each role after sign-in. */
export function homeForRole(role: Role | null): string {
  if (role === 'PHARMACY') return '/portal';
  if (role === 'ADMIN') return '/admin';
  if (role === 'DOCTOR') return '/doctor';
  if (role === 'DELIVERY') return '/delivery';
  return '/dashboard';
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUserState] = useState<AuthUser | null>(null);
  const [status, setStatus] = useState<AuthValue['status']>('loading');
  const router = useRouter();
  const { t } = useI18n();
  const expiredNotice = useRef(false);

  // Boot: adopt the stored session, rotate if the access token is stale, then
  // confirm the account still exists and is usable.
  useEffect(() => {
    let cancelled = false;
    const stored = getSession();
    if (!stored) {
      setStatus('anonymous');
      return;
    }
    setUserState(stored.user);
    setStatus('authenticated');

    (async () => {
      try {
        // Only rotate when the stored access token is actually stale: a refresh
        // is a network round trip, and doing it on every page load provisioned
        // the API once per visit for nothing.
        const session = isAccessTokenFresh(stored) ? stored : await refreshSession().catch(() => getSession());
        if (cancelled || !session) return;
        const me = await authApi.me();
        if (cancelled) return;
        // The stored session may have been replaced while this ran: signing in or
        // registering swaps it in place, and writing this account back afterwards
        // would put the previous user's role back on the new session.
        const live = getSession();
        if (!live || live.accessToken !== session.accessToken) return;
        setUserState({ ...me });
        updateUser({ id: me.id, email: me.email, phone: me.phone, fullName: me.fullName, role: me.role, status: me.status });
      } catch {
        // A network failure must not sign the user out; the token store keeps the
        // session and the next request retries. A 401 already cleared it below.
        if (!cancelled && !getSession()) {
          setUserState(null);
          setStatus('anonymous');
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => subscribe((session) => {
    setUserState(session?.user ?? null);
    setStatus(session ? 'authenticated' : 'anonymous');
  }), []);

  useEffect(
    () =>
      subscribeReason((reason) => {
        if (reason !== 'expired') return;
        if (!expiredNotice.current) {
          expiredNotice.current = true;
          toast.error(t('errors.sessionExpired'));
        }
        // Read the current path at event time; useSearchParams() would force every
        // page under this provider into a Suspense boundary at build time.
        const current = `${window.location.pathname}${window.location.search}`;
        const target =
          window.location.pathname === '/login'
            ? '/login'
            : `/login?next=${encodeURIComponent(current)}`;
        router.replace(target);
      }),
    [router, t],
  );

  const login = useCallback(async (identifier: string, password: string) => {
    const result = await authApi.login(identifier, password);
    setSession(result);
    expiredNotice.current = false;
    return result.user;
  }, []);

  const logout = useCallback(async () => {
    const session = getSession();
    if (session) {
      // Best effort: a revoked token is already useless, so a failed call must
      // not keep the user signed in locally.
      await authApi.logout(session.refreshToken).catch(() => undefined);
    }
    clearSession('logout');
    setUserState(null);
    setStatus('anonymous');
    router.push('/login');
  }, [router]);

  const refreshUser = useCallback(async () => {
    const me = await authApi.me();
    setUserState({ ...me });
    updateUser({ id: me.id, email: me.email, phone: me.phone, fullName: me.fullName, role: me.role, status: me.status });
  }, []);

  const value = useMemo<AuthValue>(
    () => ({
      user,
      role: user?.role ?? null,
      status,
      login,
      logout,
      refreshUser,
      setUser: (next) => {
        setUserState(next);
        updateUser(next);
      },
    }),
    [user, status, login, logout, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
