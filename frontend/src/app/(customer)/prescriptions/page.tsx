'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ArrowRight, ClipboardPlus, KeyRound } from 'lucide-react';
import { EmptyState, ErrorState, PageHeader } from '@/components/common/states';
import { Pagination } from '@/components/common/pagination';
import { StatusBadge } from '@/components/common/status-badge';
import { Button } from '@/components/ui/button';
import { SkeletonList } from '@/components/ui/skeleton';
import { PRESCRIPTION_STATUSES } from '@/lib/constants';
import { usePrescriptions } from '@/lib/queries';
import { useI18n } from '@/lib/i18n';
import { formatDate } from '@/lib/format/date';
import { cn } from '@/lib/utils';

export default function PrescriptionsPage() {
  const { t, locale } = useI18n();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<string>('');
  const query = usePrescriptions({
    page,
    limit: 10,
    status: status === '' ? undefined : (status as (typeof PRESCRIPTION_STATUSES)[number]),
  });

  const filters = [{ value: '', label: t('actions.all') }, ...PRESCRIPTION_STATUSES.map((value) => ({ value, label: t(`status.PRESCRIPTION.${value}` as const) }))];

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={t('nav.prescriptions')}
        title={t('prescriptions.title')}
        subtitle={t('prescriptions.subtitle')}
        actions={
          <>
            <Button asChild size="lg" variant="outline">
              <Link href="/prescriptions/claim">
                <KeyRound />
                {t('rx.claimLink')}
              </Link>
            </Button>
            <Button asChild size="lg">
              <Link href="/prescriptions/new">
                <ClipboardPlus />
                {t('prescriptions.new')}
              </Link>
            </Button>
          </>
        }
      />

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
      {query.data && query.data.data.length === 0 && (
        <EmptyState
          title={t('prescriptions.empty')}
          body={t('prescriptions.emptyHint')}
          action={{ label: t('prescriptions.new'), href: '/prescriptions/new' }}
          icon={<ClipboardPlus className="size-5" aria-hidden />}
        />
      )}

      {query.data && query.data.data.length > 0 && (
        <>
          <ul className="border-y border-border">
            {query.data.data.map((prescription) => (
              <li key={prescription.id} className="border-b border-border last:border-b-0">
                <Link
                  href={`/prescriptions/${prescription.id}`}
                  className="group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-2 py-5 transition-colors hover:bg-accent/40 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1.6fr)_auto] sm:px-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[14.5px] font-medium">{prescription.doctorName || t('prescriptions.details')}</p>
                    <p className="mt-0.5 text-[11.5px] text-muted-foreground">
                      {formatDate(prescription.createdAt, locale)} · <span className="numeric">{prescription.items.length}</span>{' '}
                      {t('units.items')}
                    </p>
                  </div>

                  <ul className="hidden min-w-0 gap-1 text-[12px] text-muted-foreground sm:block">
                    {prescription.items.slice(0, 2).map((item) => (
                      <li key={item.id} className="truncate">
                        {item.rawName} <span className="numeric text-muted-foreground/70">× {item.quantity}</span>
                      </li>
                    ))}
                    {prescription.items.length > 2 && (
                      <li className="numeric text-muted-foreground/70">+{prescription.items.length - 2}</li>
                    )}
                  </ul>

                  <div className="flex items-center justify-end gap-3">
                    <StatusBadge kind="PRESCRIPTION" status={prescription.status} />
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
