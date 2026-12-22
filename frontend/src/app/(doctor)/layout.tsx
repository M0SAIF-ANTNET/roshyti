'use client';

import { RoleGuard } from '@/components/auth/role-guard';
import { DoctorShell } from '@/components/layout/doctor-shell';

export default function DoctorLayout({ children }: { children: React.ReactNode }) {
  return (
    <RoleGuard allow={['DOCTOR']}>
      <DoctorShell>{children}</DoctorShell>
    </RoleGuard>
  );
}
