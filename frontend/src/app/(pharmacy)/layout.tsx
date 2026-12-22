'use client';

import { AppShell } from '@/components/layout/app-shell';
import { RoleGuard } from '@/components/auth/role-guard';

export default function PharmacyLayout({ children }: { children: React.ReactNode }) {
  return (
    <RoleGuard allow={['PHARMACY']}>
      <AppShell>{children}</AppShell>
    </RoleGuard>
  );
}
