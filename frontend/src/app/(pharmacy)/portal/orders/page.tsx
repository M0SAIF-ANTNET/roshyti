'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { EmptyState, ErrorState, PageHeader } from '@/components/common/states';
import { Money } from '@/components/common/money';
import { Pagination } from '@/components/common/pagination';
import { StatusBadge } from '@/components/common/status-badge';
import { SkeletonList } from '@/components/ui/skeleton';
import { ORDER_STATUSES } from '@/lib/constants';
import { usePortalOrders } from '@/lib/queries';
import { useI18n } from '@/lib/i18n';
import { formatDate } from '@/lib/format/date';
import type { OrderStatus } from '@/lib/api/types';
import { cn } from '@/lib/utils';

export default function PortalOrdersPage() {
  const { t, locale } = useI18n();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<string>('');
  const query = usePortalOrders({ page, status: status === '' ? undefined : (status as OrderStatus) });

  const filters = [{ value: '', label: t('actions.all') }, ...ORDER_STATUSES.map((value) => ({ value, label: t(`status.ORDER.${value}` as const) }))];

  return (
    <div className="space-y-8">
      <PageHeader eyebrow={t('portal.title')} title={t('portal.orders')} subtitle={t('portal.subtitle')} />

      <div role="group" aria-label={t('orders.status')} className="flex flex-wrap gap-1.5">
        {filters.map((filter) => {
          const active = status === filter.value;
          return (
            <button
              key={filter.value || 'all'}
              type="button"
              aria-pressed={active}
              onClick={() => {
                setStatus(filter.value);
                setPage(1);
              }}
              className={cn(
                'rounded-pill border px-3 py-1.5 text-[12px] transition-colors duration-150',
                active
                  ? 'border-primary bg-primary-soft font-medium text-primary'
                  : 'border-border text-muted-foreground hover:border-foreground/25 hover:text-foreground',
              )}
            >
              {filter.label}
            </button>
          );
        })}
      </div>

      {query.isLoading && <SkeletonList rows={4} />}
      {query.isError && <ErrorState error={query.error} onRetry={() => void query.refetch()} />}
      {query.data && query.data.data.length === 0 && <EmptyState title={t('portal.emptyOrders')} body={t('portal.emptyOrdersHint')} />}

      {query.data && query.data.data.length > 0 && (
        <>
          <ul className="border-y border-border">
            {query.data.data.map((allocation) => (
              <li key={allocation.id} className="border-b border-border last:border-b-0">
                <Link
                  href={`/portal/orders/${allocation.order.id}`}
                  className="group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-2 py-5 transition-colors hover:bg-accent/40 sm:px-2"
                >
                  <div className="min-w-0">
                    <p className="text-[14px] font-medium" dir="ltr">
                      {allocation.order.orderNumber}
                    </p>
                    <p className="mt-0.5 text-[11.5px] text-muted-foreground">
                      {formatDate(allocation.order.placedAt, locale)} · {allocation.order.patient.fullName} ·{' '}
                      {t(`status.FULFILLMENT.${allocation.order.fulfillmentMethod}` as const)}
                    </p>
                    {allocation.order.address && (
                      <p className="text-[11.5px] text-muted-foreground">
                        {allocation.order.address.line1}, {allocation.order.address.city}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    <Money value={allocation.subtotal} strong />
                    <span className="hidden sm:inline">
                      <StatusBadge kind="ORDER" status={allocation.order.status} />
                    </span>
                    <StatusBadge kind="ALLOCATION" status={allocation.status} />
                    <ArrowRight
                      className="size-4 text-muted-foreground/60 transition-transform duration-200 ease-out group-hover:-translate-x-0.5 group-hover:text-foreground rtl:rotate-180"
                      aria-hidden
                    />
                  </div>
                </Link>
              </li>
            ))}
          </ul>
          <Pagination meta={query.data.meta} onPage={setPage} />
        </>
      )}
    </div>
  );
}
