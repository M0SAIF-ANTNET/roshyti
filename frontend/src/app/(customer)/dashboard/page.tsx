'use client';

import Link from 'next/link';
import { ArrowRight, ClipboardPlus, Package, Plus, Search, ShoppingBasket, Truck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { EmptyState, ErrorState, PageHeader } from '@/components/common/states';
import { Money } from '@/components/common/money';
import { StatusBadge } from '@/components/common/status-badge';
import { SkeletonList } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/lib/auth/auth-context';
import { addToBasket, useBasketCount } from '@/lib/basket';
import { useMedicines, useOrders, usePrescriptions } from '@/lib/queries';
import { useI18n } from '@/lib/i18n';
import { formatDate } from '@/lib/format/date';
import type { Order, Prescription } from '@/lib/api/types';

/** Orders that are still moving: everything except the two settled states. */
const SETTLED_ORDER: Order['status'][] = ['COMPLETED', 'CANCELLED'];
/** Prescriptions the patient can still turn into an order. */
const ACTIONABLE_PRESCRIPTION: Prescription['status'][] = ['DRAFT', 'CONFIRMED'];

export default function DashboardPage() {
  const { t, locale } = useI18n();
  const { user } = useAuth();
  const prescriptions = usePrescriptions({ page: 1, limit: 5 });
  const orders = useOrders({ page: 1, limit: 5 });
  const basketCount = useBasketCount();

  const [term, setTerm] = useState('');
  const [debounced, setDebounced] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(term.trim()), 300);
    return () => clearTimeout(timer);
  }, [term]);

  const search = useMedicines({ q: debounced, page: 1, limit: 4 });
  const results = debounced.length >= 2 ? (search.data?.data ?? []) : [];

  const activeOrders = (orders.data?.data ?? []).filter((order) => !SETTLED_ORDER.includes(order.status));
  const recentOrders = (orders.data?.data ?? []).filter((order) => SETTLED_ORDER.includes(order.status)).slice(0, 3);
  const actionable = (prescriptions.data?.data ?? []).filter((item) => ACTIONABLE_PRESCRIPTION.includes(item.status));

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={t('nav.dashboard')}
        titleClassName="title-2"
        title={`${t('dashboard.welcome')}${user ? `، ${user.fullName}` : ''}`}
        subtitle={t('dashboard.subtitle')}
        actions={
          <Button asChild variant="outline" size="lg">
            <Link href="/prescriptions/new">
              <ClipboardPlus />
              {t('dashboard.newPrescription')}
            </Link>
          </Button>
        }
      />

      {/* The fastest way to a plan is a medicine name, not a prescription form. */}
      <section
        aria-labelledby="order-otc"
        className="rounded-lg bg-card p-5 shadow-sm sm:p-6"
      >
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="order-otc" className="title-2">
              {t('dashboard.orderWithoutRx')}
            </h2>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted-foreground">{t('dashboard.orderWithoutRxHint')}</p>
          </div>
          {basketCount > 0 && (
            <Button asChild variant="outline" size="sm">
              <Link href="/basket">
                <ShoppingBasket />
                {t('dashboard.openBasket', { count: basketCount })}
              </Link>
            </Button>
          )}
        </div>

        <div className="relative mt-4">
          <label htmlFor="dashboard-medicine-search" className="sr-only">
            {t('actions.search')}
          </label>
          <Search className="pointer-events-none absolute inset-y-0 start-3.5 my-auto size-4 text-muted-foreground" aria-hidden />
          <Input
            id="dashboard-medicine-search"
            type="search"
            value={term}
            onChange={(event) => setTerm(event.target.value)}
            placeholder={t('dashboard.searchMedicinePlaceholder')}
            className="h-11 rounded-pill ps-10 text-[14px]"
          />
        </div>

        {search.isLoading && debounced.length >= 2 && <SkeletonList rows={2} className="mt-4" />}

        {!search.isLoading && results.length > 0 && (
          <ul className="mt-4 space-y-1">
            {results.map((medicine) => (
              <li key={medicine.id} className="flex items-center gap-3 py-3">
                <Link href={`/medicines/${medicine.id}`} className="min-w-0 flex-1 transition-colors hover:text-primary">
                  <p className="truncate text-[13.5px] font-medium">
                    {medicine.brandName}
                    <span className="ms-2 font-normal text-muted-foreground">{medicine.strength}</span>
                  </p>
                  <p className="mt-0.5 truncate text-[12px] text-muted-foreground">{medicine.genericName}</p>
                </Link>
                {medicine.requiresPrescription ? (
                  <Button asChild variant="outline" size="sm" className="shrink-0">
                    <Link href="/prescriptions/new">{t('medicines.uploadPrescription')}</Link>
                  </Button>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="shrink-0"
                    aria-label={`${t('medicines.addToBasket')}: ${medicine.brandName}`}
                    onClick={() => {
                      addToBasket({
                        medicineId: medicine.id,
                        label: `${medicine.brandName} ${medicine.strength}`.trim(),
                        requiresPrescription: false,
                      });
                      toast.success(t('medicines.addedToBasket', { name: medicine.brandName }));
                    }}
                  >
                    <Plus />
                    <span className="hidden sm:inline">{t('medicines.addToBasket')}</span>
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}

        {!search.isLoading && debounced.length >= 2 && results.length === 0 && (
          <p className="mt-4 text-[12.5px] text-muted-foreground">{t('medicines.empty')}</p>
        )}
      </section>

      {orders.isLoading && <SkeletonList rows={2} />}
      {orders.isError && <ErrorState error={orders.error} onRetry={() => void orders.refetch()} />}

      {activeOrders.length > 0 && (
        <section aria-labelledby="active-orders">
          <h2 id="active-orders" className="title-2">
            {t('dashboard.activeOrder')}
          </h2>
          <ul className="mt-3 space-y-3">
            {activeOrders.map((order) => (
              <li key={order.id} className="rounded-lg bg-primary-soft/60 p-4 shadow-sm ring-1 ring-primary/20 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 text-[13.5px] font-semibold">
                      <Truck className="size-4 shrink-0 text-primary" aria-hidden />
                      <span dir="ltr">{order.orderNumber}</span>
                    </p>
                    <p className="mt-1 text-[12px] text-muted-foreground">
                      {formatDate(order.placedAt, locale)} · <Money value={order.totalAmount} />
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <StatusBadge kind="ORDER" status={order.status} />
                    <Button asChild size="sm">
                      <Link href={`/orders/${order.id}`}>
                        {t('dashboard.trackOrder')}
                        <ArrowRight className="rtl:rotate-180" aria-hidden />
                      </Link>
                    </Button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="needs-action">
        <div className="flex items-end justify-between gap-4">
          <h2 id="needs-action" className="title-2">
            {t('dashboard.needsAction')}
          </h2>
          <Link href="/prescriptions" className="link-quiet text-[12.5px] text-muted-foreground">
            {t('actions.view')}
          </Link>
        </div>

        {prescriptions.isLoading && <SkeletonList rows={2} className="mt-4" />}
        {prescriptions.isError && (
          <div className="mt-4">
            <ErrorState error={prescriptions.error} onRetry={() => void prescriptions.refetch()} />
          </div>
        )}

        {prescriptions.data && actionable.length === 0 && (
          <p className="mt-4 rounded-lg border border-dashed border-border px-5 py-6 text-center text-[12.5px] text-muted-foreground">
            {t('dashboard.noActionNeeded')}
          </p>
        )}

        {actionable.length > 0 && (
          <ul className="mt-3 space-y-2">
            {actionable.map((prescription) => {
              const empty = prescription.items.length === 0;
              return (
                <li
                  key={prescription.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-card px-4 py-3.5 shadow-sm"
                >
                  <Link href={`/prescriptions/${prescription.id}`} className="min-w-0 transition-colors hover:text-primary">
                    <span className="block truncate text-[13.5px] font-medium">
                      {prescription.doctorName || t('prescriptions.details')}
                    </span>
                    <span className="mt-0.5 block text-[12px] text-muted-foreground">
                      {formatDate(prescription.createdAt, locale)} ·{' '}
                      {empty ? t('dashboard.prescriptionEmpty') : `${prescription.items.length} ${t('units.items')}`}
                    </span>
                  </Link>
                  <div className="flex items-center gap-2.5">
                    <StatusBadge kind="PRESCRIPTION" status={prescription.status} />
                    <Button asChild size="sm" variant={empty ? 'outline' : 'default'}>
                      <Link href={`/prescriptions/${prescription.id}`}>
                        {empty ? t('dashboard.finishPrescription') : t('dashboard.getPlans')}
                      </Link>
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="recent-orders">
        <div className="flex items-end justify-between gap-4">
          <h2 id="recent-orders" className="title-2">
            {t('dashboard.recentOrders')}
          </h2>
          <Link href="/orders" className="link-quiet text-[12.5px] text-muted-foreground">
            {t('actions.view')}
          </Link>
        </div>

        <div className="mt-1">
          {orders.isLoading && <SkeletonList rows={2} className="mt-4" />}
          {orders.data && recentOrders.length === 0 && activeOrders.length === 0 && (
            <EmptyState
              className="mt-4"
              title={t('dashboard.emptyOrders')}
              body={t('dashboard.emptyOrdersHint')}
              icon={<Package className="size-5" aria-hidden />}
              action={{ label: t('medicines.title'), href: '/medicines' }}
            />
          )}
          {recentOrders.length > 0 && (
            <ul className="mt-3 space-y-2">
              {recentOrders.map((order) => (
                <li key={order.id}>
                  <Link
                    href={`/orders/${order.id}`}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-card px-4 py-3.5 shadow-sm transition-shadow hover:shadow-md"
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
