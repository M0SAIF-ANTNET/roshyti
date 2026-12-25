'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ArrowRight, Package } from 'lucide-react';
import { EmptyState, ErrorState, PageHeader } from '@/components/common/states';
import { Money } from '@/components/common/money';
import { Pagination } from '@/components/common/pagination';
import { StatusBadge } from '@/components/common/status-badge';
import { SkeletonList } from '@/components/ui/skeleton';
import { ORDER_STATUSES } from '@/lib/constants';
import { useOrders } from '@/lib/queries';
import { useI18n } from '@/lib/i18n';
import { formatDate } from '@/lib/format/date';
import type { OrderStatus } from '@/lib/api/types';
import { cn } from '@/lib/utils';

export default function OrdersPage() {
  const { t, locale } = useI18n();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<string>('');
  const query = useOrders({ page, limit: 10, status: status === '' ? undefined : (status as OrderStatus) });

  const filters = [{ value: '', label: t('actions.all') }, ...ORDER_STATUSES.map((value) => ({ value, label: t(`status.ORDER.${value}` as const) }))];

  return (
    <div className="space-y-8">
      <PageHeader title={t('orders.title')} subtitle={t('orders.subtitle')} />

      {/* Thirteen statuses stacked into four rows was the loudest thing on the
          screen. One strip, scrolled sideways, keeps every filter and stops the
          list from starting below the fold. */}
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
      {query.data && query.data.data.length === 0 && (
        <EmptyState
          title={t('orders.empty')}
          body={t('orders.emptyHint')}
          icon={<Package aria-hidden />}
          action={{ label: t('nav.prescriptions'), href: '/prescriptions' }}
        />
      )}

      {query.data && query.data.data.length > 0 && (
        <>
          <ul className="space-y-2">
            {query.data.data.map((order) => (
              <li key={order.id}>
                {/* Two lines instead of two columns: at 390 the order number was
                    breaking across three lines to leave room for the total. */}
                <Link
                  href={`/orders/${order.id}`}
                  className="group block rounded-lg bg-card px-4 py-4 shadow-sm transition-shadow hover:shadow-md"
                >
                  <div className="flex items-start justify-between gap-3">
                    <p className="whitespace-nowrap text-[14px] font-medium" dir="ltr">
                      {order.orderNumber}
                    </p>
                    <StatusBadge kind="ORDER" status={order.status} />
                  </div>
                  <div className="mt-2 flex items-end justify-between gap-3">
                    <p className="min-w-0 text-[11.5px] leading-relaxed text-muted-foreground">
                      {formatDate(order.placedAt, locale)} · {order.items.length} {t('units.items')} ·{' '}
                      {t(`status.FULFILLMENT.${order.fulfillmentMethod}` as const)}
                    </p>
                    <span className="flex shrink-0 items-center gap-2">
                      <Money value={order.totalAmount} strong />
                      <ArrowRight
                        className="size-4 text-muted-foreground/60 transition-transform duration-200 ease-out group-hover:-translate-x-0.5 group-hover:text-foreground rtl:rotate-180"
                        aria-hidden
                      />
                    </span>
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
