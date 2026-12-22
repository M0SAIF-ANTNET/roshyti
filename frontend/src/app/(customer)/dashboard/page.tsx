'use client';

import Link from 'next/link';
import { ArrowRight, ClipboardPlus, MapPin, Package, Search } from 'lucide-react';
import { EmptyState, ErrorState, PageHeader } from '@/components/common/states';
import { Money } from '@/components/common/money';
import { StatusBadge } from '@/components/common/status-badge';
import { SkeletonList } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/lib/auth/auth-context';
import { useAddresses, useOrders, usePrescriptions } from '@/lib/queries';
import { useI18n } from '@/lib/i18n';
import { formatDate } from '@/lib/format/date';

export default function DashboardPage() {
  const { t, locale } = useI18n();
  const { user } = useAuth();
  const prescriptions = usePrescriptions({ page: 1, limit: 4 });
  const orders = useOrders({ page: 1, limit: 4 });
  const addresses = useAddresses();

  const shortcuts = [
    { href: '/prescriptions/new', icon: ClipboardPlus, title: t('dashboard.newPrescription'), hint: t('prescriptions.ocrNote') },
    { href: '/medicines', icon: Search, title: t('dashboard.searchMedicine'), hint: t('medicines.subtitle') },
    {
      href: '/addresses',
      icon: MapPin,
      title: t('dashboard.addresses'),
      hint: addresses.isLoading
        ? t('actions.loading')
        : addresses.data?.length
          ? `${addresses.data.length}`
          : t('dashboard.emptyAddresses'),
    },
  ];

  return (
    <div className="space-y-10">
      <PageHeader
        eyebrow={t('nav.dashboard')}
        title={`${t('dashboard.welcome')}${user ? `، ${user.fullName}` : ''}`}
        subtitle={t('dashboard.subtitle')}
        actions={
          <Button asChild size="lg">
            <Link href="/prescriptions/new">
              <ClipboardPlus />
              {t('dashboard.newPrescription')}
            </Link>
          </Button>
        }
      />

      <div className="grid gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-3">
        {shortcuts.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="group flex items-start gap-3.5 bg-card p-5 transition-colors hover:bg-accent/50"
          >
            <span className="grid size-9 shrink-0 place-items-center rounded-pill bg-primary-soft text-primary">
              <item.icon className="size-4" aria-hidden />
            </span>
            <span className="min-w-0">
              <span className="block text-[13.5px] font-medium">{item.title}</span>
              <span className="mt-1 block text-[12px] leading-relaxed text-muted-foreground">{item.hint}</span>
            </span>
            <ArrowRight
              className="ms-auto mt-1 size-3.5 shrink-0 text-muted-foreground/50 transition-transform duration-200 ease-out group-hover:-translate-x-0.5 rtl:rotate-180"
              aria-hidden
            />
          </Link>
        ))}
      </div>

      <section aria-labelledby="recent-prescriptions">
        <div className="flex items-end justify-between gap-4 border-b border-border pb-3">
          <h2 id="recent-prescriptions" className="title-2">
            {t('dashboard.recentPrescriptions')}
          </h2>
          <Link href="/prescriptions" className="link-quiet text-[12.5px] text-muted-foreground">
            {t('actions.view')}
          </Link>
        </div>

        <div className="mt-1">
          {prescriptions.isLoading && <SkeletonList rows={2} className="mt-4" />}
          {prescriptions.isError && (
            <div className="mt-4">
              <ErrorState error={prescriptions.error} onRetry={() => void prescriptions.refetch()} />
            </div>
          )}
          {prescriptions.data && prescriptions.data.data.length === 0 && (
            <EmptyState
              className="mt-4"
              title={t('dashboard.emptyPrescriptions')}
              body={t('dashboard.emptyPrescriptionsHint')}
              action={{ label: t('prescriptions.new'), href: '/prescriptions/new' }}
            />
          )}
          {prescriptions.data && prescriptions.data.data.length > 0 && (
            <ul className="divide-y divide-border">
              {prescriptions.data.data.map((prescription) => (
                <li key={prescription.id}>
                  <Link
                    href={`/prescriptions/${prescription.id}`}
                    className="flex flex-wrap items-center justify-between gap-3 py-3.5 transition-colors hover:text-primary"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-[13.5px] font-medium">
                        {prescription.doctorName || t('prescriptions.details')}
                      </span>
                      <span className="mt-0.5 block text-[12px] text-muted-foreground">
                        {formatDate(prescription.createdAt, locale)} ·{' '}
                        <span className="numeric">{prescription.items.length}</span> {t('units.items')}
                      </span>
                    </span>
                    <StatusBadge kind="PRESCRIPTION" status={prescription.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section aria-labelledby="recent-orders">
        <div className="flex items-end justify-between gap-4 border-b border-border pb-3">
          <h2 id="recent-orders" className="title-2">
            {t('dashboard.recentOrders')}
          </h2>
          <Link href="/orders" className="link-quiet text-[12.5px] text-muted-foreground">
            {t('actions.view')}
          </Link>
        </div>

        <div className="mt-1">
          {orders.isLoading && <SkeletonList rows={2} className="mt-4" />}
          {orders.isError && (
            <div className="mt-4">
              <ErrorState error={orders.error} onRetry={() => void orders.refetch()} />
            </div>
          )}
          {orders.data && orders.data.data.length === 0 && (
            <EmptyState
              className="mt-4"
              title={t('dashboard.emptyOrders')}
              body={t('dashboard.emptyOrdersHint')}
              icon={<Package className="size-5" aria-hidden />}
            />
          )}
          {orders.data && orders.data.data.length > 0 && (
            <ul className="divide-y divide-border">
              {orders.data.data.map((order) => (
                <li key={order.id}>
                  <Link
                    href={`/orders/${order.id}`}
                    className="flex flex-wrap items-center justify-between gap-3 py-3.5 transition-colors hover:text-primary"
                  >
                    <span className="min-w-0">
                      <span className="block text-[13.5px] font-medium" dir="ltr">
                        {order.orderNumber}
                      </span>
                      <span className="mt-0.5 block text-[12px] text-muted-foreground">{formatDate(order.placedAt, locale)}</span>
                    </span>
                    <span className="flex items-center gap-3">
                      <Money value={order.totalAmount} strong />
                      <StatusBadge kind="ORDER" status={order.status} />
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
