'use client';

import { Badge } from '@/components/ui/badge';
import { useI18n } from '@/lib/i18n';
import type { DictKey } from '@/lib/i18n';
import type { AllocationStatus, OrderStatus, PharmacyStatus, PrescriptionStatus, UserStatus } from '@/lib/api/types';

type Kind = 'ORDER' | 'PRESCRIPTION' | 'ALLOCATION' | 'PHARMACY' | 'USER' | 'PAYMENT' | 'OPTIMIZATION' | 'PLAN' | 'DOCTOR';

const TONE: Record<string, 'default' | 'success' | 'warning' | 'destructive' | 'info' | 'secondary'> = {
  DRAFT: 'secondary',
  CONFIRMED: 'info',
  OPTIMIZING: 'info',
  OPTIMIZED: 'default',
  ORDERED: 'info',
  FULFILLED: 'success',
  CANCELLED: 'secondary',
  PENDING_CONFIRMATION: 'warning',
  PHARMACY_CONFIRMATION: 'warning',
  RESERVED: 'info',
  PAYMENT_PENDING: 'warning',
  PROCESSING: 'info',
  READY_FOR_PICKUP: 'default',
  OUT_FOR_DELIVERY: 'info',
  COMPLETED: 'success',
  PARTIALLY_FULFILLED: 'warning',
  REJECTED: 'destructive',
  READY: 'default',
  PENDING: 'warning',
  APPROVED: 'success',
  SUSPENDED: 'destructive',
  ACTIVE: 'success',
  PAID: 'success',
  FAILED: 'destructive',
  REFUNDED: 'secondary',
  SUCCEEDED: 'success',
  INFEASIBLE: 'warning',
  LOWEST_COST: 'default',
  FASTEST: 'info',
  MINIMUM_PHARMACIES: 'success',
  BALANCED: 'secondary',
};

export function StatusBadge({
  kind,
  status,
}: {
  kind: Kind;
  status: OrderStatus | PrescriptionStatus | AllocationStatus | PharmacyStatus | UserStatus | string;
}) {
  const { t } = useI18n();
  const key = `status.${kind}.${status}` as DictKey;
  const label = t(key);
  return <Badge variant={TONE[status] ?? 'secondary'}>{label === key ? status : label}</Badge>;
}
