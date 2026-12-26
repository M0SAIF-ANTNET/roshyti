'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { EmptyState, ErrorState, PageHeader } from '@/components/common/states';
import { Money } from '@/components/common/money';
import { Pagination } from '@/components/common/pagination';
import { StatusBadge } from '@/components/common/status-badge';
import { SkeletonList } from '@/components/ui/skeleton';
import { ALLOCATION_STATUSES } from '@/lib/constants';
import { usePortalOrders } from '@/lib/queries';
import { useI18n } from '@/lib/i18n';
import { formatDate } from '@/lib/format/date';
import type { AllocationStatus } from '@/lib/api/types';
import { cn } from '@/lib/utils';

export default function PortalOrdersPage() {
  const { t, locale } = useI18n();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<string>('');
  const query = usePortalOrders({
    page,
    allocationStatus: status === '' ? undefined : (status as AllocationStatus),
  });

  const filters = [
    { value: '', label: t('actions.all') },
    ...ALLOCATION_STATUSES.map((value) => ({ value, label: t(`status.ALLOCATION.${value}` as const) })),
  ];

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={t('portal.title')}
        titleClassName="title-2"
        title={t('portal.orders')}
        subtitle={t('portal.subtitle')}
      />

      <div
        role="group"
        aria-label={t('orders.status')}
        className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:-mx-6 sm:px-6 [&::-webkit-scrollbar]:hidden"
      >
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
                'shrink-0 whitespace-nowrap rounded-pill px-3.5 py-2 text-[12.5px] transition-colors duration-150',
                active
                  ? 'bg-primary font-medium text-primary-foreground'
                  : 'bg-card text-muted-foreground shadow-sm hover:text-foreground',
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
          <ul className="space-y-2">
            {query.data.data.map((allocation) => (
              <li key={allocation.id}>
                <Link
                  href={`/portal/orders/${allocation.order.id}`}
                  className="group block rounded-lg bg-card px-4 py-4 shadow-sm transition-shadow hover:shadow-md"
                >
                  <div className="flex items-start justify-between gap-3">
                    <p className="whitespace-nowrap text-[14px] font-medium" dir="ltr">
                      {allocation.order.orderNumber}
                    </p>
                    <StatusBadge kind="ALLOCATION" status={allocation.status} />
                  </div>
                  <div className="mt-1 min-w-0">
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
                  <div className="mt-2 flex items-center gap-3">
                    <Money value={allocation.subtotal} strong />
                    <span className="hidden sm:inline">
                      <StatusBadge kind="ORDER" status={allocation.order.status} />
                    </span>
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
