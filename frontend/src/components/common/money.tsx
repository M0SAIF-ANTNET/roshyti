'use client';

import { formatMoney } from '@/lib/format/money';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';

/** Renders an EGP decimal string. Never converts through a float. */
export function Money({ value, className, strong }: { value: string | null | undefined; className?: string; strong?: boolean }) {
  const { locale } = useI18n();
  return (
    <span className={cn('numeric whitespace-nowrap', strong && 'font-semibold', className)} dir="ltr">
      {formatMoney(value ?? '0.00', locale)}
    </span>
  );
}
