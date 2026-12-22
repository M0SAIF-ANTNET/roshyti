'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import type { Role } from '@/lib/api/types';
import { useAuth } from '@/lib/auth/auth-context';
import { useI18n } from '@/lib/i18n';
import { Skeleton } from '@/components/ui/skeleton';

/**
 * Client-side role gate.
 *
 * The API issues tokens in the response body (no cookies), so a server
 * middleware cannot read the session. Every protected route group wraps its
 * content in this guard: anonymous visitors go to sign-in with a return path,
 * authenticated users on the wrong role go to /forbidden.
 */
export function RoleGuard({ allow, children }: { allow: Role[]; children: React.ReactNode }) {
  const { status, role } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const { t } = useI18n();

  useEffect(() => {
    if (status === 'anonymous') {
      router.replace(`/login?next=${encodeURIComponent(pathname)}`);
      return;
    }
    if (status === 'authenticated' && role && !allow.includes(role)) {
      router.replace('/forbidden');
    }
  }, [status, role, allow, router, pathname]);

  if (status !== 'authenticated' || !role || !allow.includes(role)) {
    return (
      <div className="mx-auto w-full max-w-5xl px-4 py-16">
        <p className="mb-6 text-sm text-muted-foreground">{t('misc.roleGuard')}</p>
        <div className="space-y-4">
          <Skeleton className="h-8 w-1/3" />
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
