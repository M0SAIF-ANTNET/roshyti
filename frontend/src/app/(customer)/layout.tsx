'use client';

import { AppShell } from '@/components/layout/app-shell';
import { RoleGuard } from '@/components/auth/role-guard';

export default function CustomerLayout({ children }: { children: React.ReactNode }) {
  return (
    <RoleGuard allow={['PATIENT']}>
      <AppShell>{children}</AppShell>
    </RoleGuard>
  );
}
