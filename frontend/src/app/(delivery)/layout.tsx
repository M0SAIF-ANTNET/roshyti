'use client';

import { AppShell } from '@/components/layout/app-shell';
import { RoleGuard } from '@/components/auth/role-guard';

export default function DeliveryLayout({ children }: { children: React.ReactNode }) {
  return (
    <RoleGuard allow={['DELIVERY']}>
      <AppShell>{children}</AppShell>
    </RoleGuard>
  );
}
