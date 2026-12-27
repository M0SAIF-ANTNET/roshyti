'use client';

import Link from 'next/link';
import { AlertTriangle, ArrowRight, Check, Copy, Package, Pill, Store } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { ErrorState, PageHeader } from '@/components/common/states';
import { Money } from '@/components/common/money';
import { StatusBadge } from '@/components/common/status-badge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useMyPharmacy, usePortalOrders } from '@/lib/queries';
import { useI18n } from '@/lib/i18n';
import { formatDate } from '@/lib/format/date';

export default function PortalOverviewPage() {
  const { t, locale } = useI18n();
  const pharmacy = useMyPharmacy();
  const pending = usePortalOrders({ page: 1, allocationStatus: 'PENDING_CONFIRMATION' });
  const recent = usePortalOrders({ page: 1 });

  if (pharmacy.isLoading) {
    return (
      <div className="space-y-6">
        <div className="space-y-3">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-8 w-1/3" />
        </div>
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }
  if (pharmacy.isError) return <ErrorState error={pharmacy.error} onRetry={() => void pharmacy.refetch()} />;
  if (!pharmacy.data) return <p className="text-[13px] text-muted-foreground">{t('portal.noPharmacy')}</p>;

  const data = pharmacy.data;

  const notice =
    data.status === 'PENDING'
      ? { title: t('status.PHARMACY.PENDING'), body: t('portal.pendingNote'), tone: 'warning' as const }
      : data.status === 'SUSPENDED'
        ? { title: t('status.PHARMACY.SUSPENDED'), body: data.suspensionReason || t('portal.suspendedNote'), tone: 'danger' as const }
        : data.status === 'REJECTED'
          ? { title: t('status.PHARMACY.REJECTED'), body: data.suspensionReason || t('portal.rejectedNote'), tone: 'danger' as const }
          : null;

  const pendingTotal = pending.data?.meta.total ?? 0;

  const stats = [
    { label: t('portal.inventoryCount'), value: <span className="numeric">{data.inventoryCount}</span> },
    { label: t('portal.lowStock'), value: <span className="numeric">{data.lowStockCount}</span> },
    { label: t('portal.pendingOrders'), value: <span className="numeric">{pending.data?.meta.total ?? 0}</span> },
    {
      label: t('portal.deliveryFee'),
      value: <Money value={data.deliveryFee} />,
      hint: `${data.deliveryRadiusKm} ${t('units.km')}`,
    },
  ];

  return (
    <div className="space-y-10">
      <PageHeader
        eyebrow={t('portal.title')}
        titleClassName="title-2"
        title={data.name}
        subtitle={`${[data.district, data.city].filter(Boolean).join(' · ')} · ${t('portal.license')}: ${data.licenseNumber}`}
        actions={
          <>
            <StatusBadge kind="PHARMACY" status={data.status} />
            <Badge variant={data.isOpenNow ? 'success' : 'secondary'}>
              {data.isOpenNow ? t('portal.openNow') : t('portal.closedNow')}
            </Badge>
          </>
        }
      />

      {notice && (
        <div
          className={
            notice.tone === 'warning'
              ? 'flex items-start gap-3 rounded-lg border border-warning/35 bg-warning-soft/60 p-4'
              : 'flex items-start gap-3 rounded-lg border border-destructive/30 bg-destructive-soft/60 p-4'
          }
          role="status"
        >
          <AlertTriangle className={`mt-0.5 size-4 shrink-0 ${notice.tone === 'warning' ? 'text-warning' : 'text-destructive'}`} aria-hidden />
          <div>
            <p className="text-[13px] font-medium">{notice.title}</p>
            <p className="mt-1 text-[12.5px] leading-relaxed text-foreground/75">{notice.body}</p>
          </div>
        </div>
      )}

      {(pendingTotal > 0 || data.lowStockCount > 0) && (
        <section aria-labelledby="today-heading" className="rounded-lg bg-primary-soft/60 p-4 shadow-sm ring-1 ring-primary/20">
          <h2 id="today-heading" className="text-[13px] font-medium">
            {t('portal.todayTitle')}
          </h2>
          <ul className="mt-2 space-y-1 text-[12.5px] text-foreground/80">
            {pendingTotal > 0 && <li>{t('portal.pendingLine', { count: pendingTotal })}</li>}
            {data.lowStockCount > 0 && <li>{t('portal.lowStockLine', { count: data.lowStockCount })}</li>}
          </ul>
          <div className="mt-3 flex flex-wrap gap-2">
            {pendingTotal > 0 && (
              <Button asChild size="sm">
                <Link href="/portal/orders">{t('portal.reviewOrders')}</Link>
              </Button>
            )}
            {data.lowStockCount > 0 && (
              <Button asChild size="sm" variant="outline">
                <Link href="/portal/inventory?low=1">{t('portal.reviewStock')}</Link>
              </Button>
            )}
          </div>
        </section>
      )}

      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {stats.map((stat) => (
          <div key={stat.label} className="rounded-lg bg-card p-4 shadow-sm">
            <p className="micro-label">{stat.label}</p>
            <p className="mt-2 text-[1.5rem] font-semibold leading-none tracking-tight">{stat.value}</p>
            {stat.hint && <p className="mt-1.5 text-[11px] text-muted-foreground">{stat.hint}</p>}
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        {[
          { href: '/portal/orders', icon: Package, label: t('portal.orders') },
          { href: '/portal/inventory', icon: Pill, label: t('portal.inventory') },
          { href: '/portal/profile', icon: Store, label: t('portal.profile') },
        ].map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="group inline-flex items-center gap-2 text-[13px] text-foreground/80 transition-colors hover:text-primary"
          >
            <item.icon className="size-4 text-primary" aria-hidden />
            {item.label}
            <ArrowRight className="size-3.5 opacity-0 transition-opacity group-hover:opacity-100 rtl:rotate-180" aria-hidden />
          </Link>
        ))}
      </div>

      <StoreLinkCard pharmacyId={data.id} />

      <section aria-labelledby="recent-orders-heading">
        <div className="flex items-end justify-between gap-4">
          <h2 id="recent-orders-heading" className="title-2">
            {t('portal.orders')}
          </h2>
          <Link href="/portal/orders" className="link-quiet text-[12.5px] text-muted-foreground">
            {t('actions.view')}
          </Link>
        </div>

        <div className="mt-1">
          {recent.isLoading && <Skeleton className="mt-4 h-24 w-full" />}
          {recent.isError && (
            <div className="mt-4">
              <ErrorState error={recent.error} onRetry={() => void recent.refetch()} />
            </div>
          )}
          {recent.data && recent.data.data.length === 0 && (
            <p className="mt-4 rounded-lg border border-dashed border-border px-5 py-8 text-center text-[12.5px] text-muted-foreground">
              {t('portal.emptyOrders')}
            </p>
          )}
          {recent.data && recent.data.data.length > 0 && (
            <ul className="mt-3 space-y-2">
              {recent.data.data.map((allocation) => (
                <li key={allocation.id}>
                  <Link
                    href={`/portal/orders/${allocation.order.id}`}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-card px-4 py-3.5 shadow-sm transition-shadow hover:shadow-md"
                  >
                    <span className="min-w-0">
                      <span className="block text-[13.5px] font-medium" dir="ltr">
                        {allocation.order.orderNumber}
                      </span>
                      <span className="mt-0.5 block text-[11.5px] text-muted-foreground">
                        {formatDate(allocation.order.placedAt, locale)} · {allocation.order.patient.fullName}
                      </span>
                    </span>
                    <span className="flex items-center gap-3">
                      <Money value={allocation.subtotal} />
                      <StatusBadge kind="ALLOCATION" status={allocation.status} />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}

/**
 * The pharmacy's public storefront link.
 *
 * It is the same page a stranger lands on from a WhatsApp message, so the
 * pharmacy owns it: one tap copies the exact URL, one opens it as a patient
 * would see it.
 */
function StoreLinkCard({ pharmacyId }: { pharmacyId: string }) {
  const { t } = useI18n();
  const [url, setUrl] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setUrl(`${window.location.origin}/store/${pharmacyId}`);
  }, [pharmacyId]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast.success(t('store.linkCopied'));
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error(t('errors.unknown'));
    }
  };

  return (
    <section
      aria-labelledby="store-link-heading"
      className="rounded-lg border border-border bg-card p-5"
    >
      <div className="flex items-start gap-3">
        <span className="rounded-pill bg-primary-soft p-2 text-primary">
          <Store className="size-4" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="store-link-heading" className="title-3">
            {t('store.portalTitle')}
          </h2>
          <p className="mt-1 text-[12.5px] leading-relaxed text-muted-foreground">{t('store.portalHint')}</p>

          <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
            <code
              dir="ltr"
              className="min-w-0 flex-1 truncate rounded-md border border-border bg-muted/40 px-3 py-2 text-[12px] text-foreground/80"
            >
              {url || ' '}
            </code>
            <div className="flex shrink-0 items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => void copy()} disabled={!url}>
                {copied ? <Check /> : <Copy />}
                {t('store.portalCopy')}
              </Button>
              {url && (
                <Button asChild size="sm">
                  <a href={url} target="_blank" rel="noreferrer">
                    {t('store.portalOpen')}
                  </a>
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
