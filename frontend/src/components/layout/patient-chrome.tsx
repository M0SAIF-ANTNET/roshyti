'use client';

import { AppShell } from '@/components/layout/app-shell';
import { SiteFooter } from '@/components/layout/site-footer';
import { SiteHeader } from '@/components/layout/site-header';
import { PatientTabBar } from '@/components/layout/patient-tab-bar';
import { useAuth } from '@/lib/auth/auth-context';

/**
 * Chrome for pages that are open to everyone but also belong to a signed-in
 * patient.
 *
 * The catalogue has to work signed out (that is how people find a medicine
 * before they have an account), so it cannot live inside the patient route
 * group. But a patient who opens it from the rail must keep the rail: swapping
 * to the marketing header made the app's navigation vanish. This picks the
 * right chrome from the session instead of from the folder.
 */
export function PatientChrome({ children }: { children: React.ReactNode }) {
  const { status, role } = useAuth();

  if (status === 'authenticated' && role === 'PATIENT') {
    return <AppShell>{children}</AppShell>;
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <main id="main" className="flex-1 pb-[calc(4.5rem+env(safe-area-inset-bottom))] lg:pb-0">
        {children}
      </main>
      <SiteFooter />
      <PatientTabBar />
    </div>
  );
}
