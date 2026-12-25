'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { ErrorState, Labeled, PageHeader } from '@/components/common/states';
import { Money } from '@/components/common/money';
import { StatusBadge } from '@/components/common/status-badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError } from '@/lib/api/base';
import { useAdminAnalytics, useAdminConfig, useAdminSetConfig } from '@/lib/queries';
import { useI18n } from '@/lib/i18n';
import { formatDate } from '@/lib/format/date';
import { cn } from '@/lib/utils';

export default function AdminAnalyticsPage() {
  const { t, locale } = useI18n();
  const query = useAdminAnalytics();

  if (query.isLoading) {
    return (
      <div className="space-y-8">
        <div className="space-y-3">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-8 w-1/3" />
        </div>
        <Skeleton className="h-24 w-full" />
        <div className="grid gap-6 lg:grid-cols-2">
          <Skeleton className="h-56" />
          <Skeleton className="h-56" />
        </div>
      </div>
    );
  }
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  if (!query.data) return null;

  const data = query.data;
  const totalUsers = data.users.reduce((sum, row) => sum + row.count, 0);
  const statusTotal = data.orders.byStatus.reduce((sum, row) => sum + row.count, 0) || 1;
  const maxDay = Math.max(...data.ordersPerDay.map((row) => row.orders), 1);

  const stats = [
    { label: t('admin.revenue'), value: <Money value={data.orders.completedRevenue} strong />, hint: data.orders.currency },
    { label: t('admin.last24h'), value: <span className="numeric">{data.orders.last24h}</span> },
    { label: t('admin.plans'), value: <span className="numeric">{data.optimizationPlans}</span> },
    { label: t('admin.lowStock'), value: <span className="numeric">{data.lowStockRows}</span> },
  ];

  const panelTitle = 'border-b border-border pb-2.5 text-[13px] font-semibold';
  const emptyRow = <li className="py-3 text-[12.5px] text-muted-foreground">{t('admin.noData')}</li>;

  return (
    <div className="space-y-10">
      <PageHeader eyebrow={t('nav.admin')} title={t('admin.title')} subtitle={t('admin.subtitle')} />

      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border bg-border lg:grid-cols-4">
        {stats.map((stat) => (
          <div key={stat.label} className="bg-card p-5">
            <p className="micro-label">{stat.label}</p>
            <p className="mt-2 text-[1.5rem] font-semibold leading-none tracking-tight">{stat.value}</p>
            {stat.hint && <p className="mt-1.5 text-[11px] uppercase text-muted-foreground">{stat.hint}</p>}
          </div>
        ))}
      </div>

      <div className="grid gap-x-10 gap-y-8 lg:grid-cols-2">
        <section aria-labelledby="orders-status">
          <h2 id="orders-status" className={panelTitle}>
            {t('admin.ordersByStatus')}
          </h2>
          <ul className="mt-1">
            {data.orders.byStatus.length === 0 && emptyRow}
            {data.orders.byStatus.map((row) => (
              <li key={row.status} className="flex items-center gap-3 border-b border-border/70 py-2.5 last:border-b-0">
                <span className="w-32 shrink-0">
                  <StatusBadge kind="ORDER" status={row.status} />
                </span>
                <span className="relative h-1.5 flex-1 overflow-hidden rounded-pill bg-foreground/[0.06]">
                  <span
                    className="absolute inset-y-0 start-0 rounded-pill bg-primary/70"
                    style={{ width: `${Math.max(4, Math.round((row.count / statusTotal) * 100))}%` }}
                  />
                </span>
                <span className="numeric w-10 text-end text-[12.5px] font-medium">{row.count}</span>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="users-role">
          <h2 id="users-role" className={panelTitle}>
            {t('admin.usersByRole')}
          </h2>
          <ul className="mt-1">
            {data.users.map((row) => (
              <li key={row.role} className="flex items-center justify-between gap-3 border-b border-border/70 py-2.5 text-[13px] last:border-b-0">
                <span>{t(`role.${row.role}` as const)}</span>
                <span className="numeric text-muted-foreground">{row.count}</span>
              </li>
            ))}
            <li className="flex items-center justify-between gap-3 pt-3 text-[13px] font-medium">
              <span>{t('admin.total')}</span>
              <span className="numeric">{totalUsers}</span>
            </li>
          </ul>
        </section>

        <section aria-labelledby="pharmacies-status">
          <h2 id="pharmacies-status" className={panelTitle}>
            {t('admin.pharmaciesByStatus')}
          </h2>
          <ul className="mt-1">
            {data.pharmacies.length === 0 && emptyRow}
            {data.pharmacies.map((row) => (
              <li key={row.status} className="flex items-center justify-between gap-3 border-b border-border/70 py-2.5 last:border-b-0">
                <StatusBadge kind="PHARMACY" status={row.status} />
                <span className="numeric text-[12.5px]">{row.count}</span>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="top-pharmacies">
          <h2 id="top-pharmacies" className={panelTitle}>
            {t('admin.topPharmacies')}
          </h2>
          <ol className="mt-1">
            {data.topPharmacies.length === 0 && emptyRow}
            {data.topPharmacies.map((row, index) => (
              <li key={row.pharmacyId} className="flex items-center gap-3 border-b border-border/70 py-2.5 text-[13px] last:border-b-0">
                <span className="numeric w-5 shrink-0 text-[11px] text-muted-foreground">{index + 1}</span>
                <span className="min-w-0 flex-1 truncate">{row.name}</span>
                <span className="numeric shrink-0 text-[11px] text-muted-foreground">{row.orders}</span>
                <Money value={row.subtotal ?? '0.00'} />
              </li>
            ))}
          </ol>
        </section>
      </div>

      <section aria-labelledby="orders-per-day">
        <div className="flex items-end justify-between gap-4 border-b border-border pb-2.5">
          <h2 id="orders-per-day" className="text-[13px] font-semibold">
            {t('admin.ordersPerDay')}
          </h2>
        </div>
        {data.ordersPerDay.length === 0 ? (
          <p className="mt-3 text-[12.5px] text-muted-foreground">{t('admin.noData')}</p>
        ) : (
          <>
            <div className="mt-5 flex items-end gap-2 overflow-x-auto pb-1" role="img" aria-label={t('admin.ordersPerDay')}>
              {data.ordersPerDay.map((row) => (
                <div key={row.day} className="flex min-w-9 flex-1 flex-col items-center gap-2">
                  <span className="numeric text-[10.5px] text-muted-foreground">{row.orders}</span>
                  <span
                    className={cn('w-full rounded-t-xs bg-primary/15 transition-[height] duration-300')}
                    style={{ height: `${Math.max(6, Math.round((row.orders / maxDay) * 96))}px` }}
                  />
                </div>
              ))}
            </div>
            <div className="mt-2 flex gap-2 overflow-x-auto border-t border-border pt-2">
              {data.ordersPerDay.map((row) => (
                <span key={row.day} className="min-w-9 flex-1 text-center text-[10px] text-muted-foreground">
                  {formatDate(row.day, locale)}
                </span>
              ))}
            </div>
          </>
        )}
      </section>

      <TransferSettings />
    </div>
  );
}

/**
 * The wallet / InstaPay destination lives here, not in code: he has not picked a
 * number yet and may want several. With no number saved the method stays hidden
 * for patients, because an empty destination is not an offer.
 */
function TransferSettings() {
  const { t } = useI18n();
  const config = useAdminConfig();
  const save = useAdminSetConfig();

  const stored = config.data?.stored ?? [];
  const savedNumbers = String(stored.find((row) => row.key === 'transferNumbers')?.value ?? '');
  const savedName = String(stored.find((row) => row.key === 'transferName')?.value ?? '');

  const [numbers, setNumbers] = useState<string | null>(null);
  const [name, setName] = useState<string | null>(null);

  const numberValue = numbers ?? savedNumbers;
  const nameValue = name ?? savedName;

  const persist = async () => {
    try {
      await save.mutateAsync({
        key: 'transferNumbers',
        value: numberValue.trim(),
        description: 'أرقام محفظة/إنستاباي اللي المرضى يحولوا عليها، مفصولة بفاصلة',
      });
      await save.mutateAsync({
        key: 'transferName',
        value: nameValue.trim(),
        description: 'اسم المستلم اللي يظهر للمريض مع رقم التحويل',
      });
      toast.success(t('admin.saved'));
    } catch (error) {
      toast.error(error instanceof ApiError ? error.messages.join(' · ') : t('errors.unknown'));
    }
  };

  return (
    <section className="rounded-lg border border-border bg-card p-5">
      <h2 className="title-3">{t('admin.transferTitle')}</h2>
      <p className="mt-1 text-[12.5px] leading-relaxed text-muted-foreground">{t('admin.transferHint')}</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <Labeled label={t('admin.transferNumbers')} htmlFor="transfer-numbers">
          <Input
            id="transfer-numbers"
            dir="ltr"
            value={numberValue}
            onChange={(event) => setNumbers(event.target.value)}
            placeholder="01000000000, 01100000000"
          />
        </Labeled>
        <Labeled label={t('admin.transferName')} htmlFor="transfer-name">
          <Input id="transfer-name" value={nameValue} onChange={(event) => setName(event.target.value)} />
        </Labeled>
      </div>
      <Button className="mt-4" loading={save.isPending} onClick={() => void persist()}>
        {t('actions.save')}
      </Button>
    </section>
  );
}
