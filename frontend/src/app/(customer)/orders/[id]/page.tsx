'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { Copy, CreditCard, MapPin, RotateCcw, Store, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { ErrorState, PageHeader } from '@/components/common/states';
import { Money } from '@/components/common/money';
import { StatusBadge } from '@/components/common/status-badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError } from '@/lib/api/base';
import type { Order } from '@/lib/api/types';
import { addToBasket } from '@/lib/basket';
import { useOrder, useOrderActions, usePaymentsConfig, useProofUrl, useTransferProof } from '@/lib/queries';
import { ordersApi } from '@/lib/api/endpoints';
import { useI18n } from '@/lib/i18n';
import { translateOrderNote } from '@/lib/format/order-note';
import { formatDateTime } from '@/lib/format/date';
import { formatEgyptianPhone } from '@/lib/format/phone';
import { cn } from '@/lib/utils';

export default function OrderDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const { t, locale } = useI18n();
  const router = useRouter();
  const query = useOrder(id);
  const actions = useOrderActions(id);
  const payments = usePaymentsConfig();
  const [reason, setReason] = useState('');

  if (query.isLoading) {
    return (
      <div className="space-y-6">
        <div className="space-y-3">
          <Skeleton className="h-3 w-20" />
          <Skeleton className="h-8 w-1/3" />
        </div>
        <div className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
          <Skeleton className="h-72" />
          <Skeleton className="h-72" />
        </div>
      </div>
    );
  }
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  if (!query.data) return null;

  const order = query.data;
  const payment = order.payments[0];
  const payable = order.paymentMethod !== 'CASH_ON_DELIVERY' && payment?.status !== 'PAID';
  const cancellable = !['CANCELLED', 'COMPLETED', 'PARTIALLY_FULFILLED'].includes(order.status);
  const reorderable = !cancellable && order.items.length > 0;
  const testPayment =
    Boolean(payments.data?.testMode) &&
    (order.paymentMethod === 'MOCK_CARD' || order.paymentMethod === 'MOCK_WALLET');

  /**
   * One button, two worlds: with a live gateway the patient is sent to its own
   * page and the order only turns paid from the signed callback; with no gateway
   * keys yet the mock provider settles it here, and the screen says it is a test.
   */
  const payNow = async () => {
    try {
      const result = await ordersApi.startPayment(order.id);
      if (result.mode === 'live' && result.redirectUrl) {
        window.location.assign(result.redirectUrl);
        return;
      }
      if (result.mode === 'paid') {
        toast.success(t('orders.paySuccess'));
        await query.refetch();
        return;
      }
      const charged = await actions.pay.mutateAsync();
      if (charged.paid) toast.success(t('orders.paySuccess'));
      else toast.error(charged.error ?? t('orders.payFailed'));
    } catch (error) {
      toast.error(error instanceof ApiError ? error.messages.join(' · ') : t('errors.unknown'));
    }
  };

  /** One tap back into the basket: the same lines, the same quantities. */
  const reorder = () => {
    for (const item of order.items) {
      addToBasket(
        {
          medicineId: item.medicineId,
          label: item.nameSnapshot,
          requiresPrescription: item.medicine?.requiresPrescription ?? false,
        },
        item.quantity,
      );
    }
    toast.success(t('orders.reordered'));
    router.push('/basket');
  };
  const events = order.statusEvents;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={t('orders.detail')}
        title={order.orderNumber}
        subtitle={`${formatDateTime(order.placedAt, locale)} · ${t(`status.FULFILLMENT.${order.fulfillmentMethod}` as const)}`}
        actions={
          <>
            <StatusBadge kind="ORDER" status={order.status} />
            {reorderable && (
              <Button variant="outline" onClick={reorder}>
                <RotateCcw />
                {t('orders.reorder')}
              </Button>
            )}
            {payable && (
              <Button loading={actions.pay.isPending} onClick={() => void payNow()}>
                <CreditCard />
                {t('orders.payNow')}
              </Button>
            )}
            {cancellable && (
              <ConfirmDialog
                trigger={<Button variant="outline">{t('orders.cancel')}</Button>}
                title={t('orders.cancel')}
                description={t('orders.cancelWindowNote')}
                confirmLabel={t('orders.cancel')}
                pending={actions.cancel.isPending}
                onConfirm={async () => {
                  try {
                    await actions.cancel.mutateAsync(reason || undefined);
                    toast.success(t('orders.cancelled'));
                  } catch (error) {
                    toast.error(error instanceof ApiError ? error.messages.join(' · ') : t('errors.unknown'));
                  }
                }}
              />
            )}
            <Button variant="ghost" size="sm" onClick={() => router.push('/orders')}>
              {t('orders.back')}
            </Button>
          </>
        }
      />

      {order.status === 'CANCELLED' && order.cancellationReason && (
        <p className="rounded-md border border-border bg-muted/60 px-4 py-3 text-[13px]">
          {t('orders.cancelledReason')}: {order.cancellationReason}
        </p>
      )}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
        <div className="space-y-10">
          {/* ---- the timeline: one rail, newest event open at the top ---- */}
          <section aria-labelledby="timeline-heading">
            <h2 id="timeline-heading" className="title-3 border-b border-border pb-3">
              {t('orders.timeline')}
            </h2>

            {events.length === 0 ? (
              <p className="mt-4 text-[13px] text-muted-foreground">{t('orders.noEvents')}</p>
            ) : (
              <ol className="mt-5">
                {events.map((event, index) => {
                  const current = index === events.length - 1;
                  return (
                    <li key={event.id} className="relative flex gap-4 pb-6 last:pb-0">
                      {!current && <span aria-hidden className="absolute inset-y-0 start-[5px] top-4 w-px bg-border" />}
                      <span
                        aria-hidden
                        className={cn(
                          'mt-1.5 size-2.5 shrink-0 rounded-pill',
                          current ? 'bg-primary ring-4 ring-primary-soft' : 'bg-border',
                        )}
                      />
                      <div className="min-w-0">
                        <p className={cn('text-[13.5px]', current ? 'font-medium text-foreground' : 'text-foreground/80')}>
                          {t(`status.ORDER.${event.toStatus}` as const)}
                        </p>
                        <p className="mt-0.5 text-[11.5px] text-muted-foreground">
                          <span className="numeric">{formatDateTime(event.createdAt, locale)}</span>
                          {event.actorRole ? ` · ${t(`role.${event.actorRole}` as const)}` : ''}
                        </p>
                        {translateOrderNote(event.note, locale) && (
                          <p className="mt-1.5 text-[12px] leading-relaxed text-muted-foreground">
                            {translateOrderNote(event.note, locale)}
                          </p>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>

          <section aria-labelledby="items-heading">
            <h2 id="items-heading" className="title-3 border-b border-border pb-3">
              {t('orders.items')}
            </h2>
            <ul className="divide-y divide-border">
              {order.items.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-4 py-3">
                  <span className="min-w-0">
                    <span className="block truncate text-[13.5px] font-medium">{item.nameSnapshot}</span>
                    <span className="text-[11.5px] text-muted-foreground">
                      <span className="numeric">{item.quantity}</span> × <Money value={item.unitPrice} />
                    </span>
                  </span>
                  <Money value={item.lineTotal} strong />
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="allocations-heading">
            <h2 id="allocations-heading" className="title-3 border-b border-border pb-3">
              {t('orders.allocations')}
            </h2>
            <ul className="mt-4 space-y-3">
              {order.allocations.map((allocation) => (
                <li key={allocation.id} className="rounded-lg border border-border bg-card p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-2 text-[13.5px] font-medium">
                      <Store className="size-4 shrink-0 text-primary" aria-hidden />
                      <span className="truncate">{allocation.pharmacy?.name ?? allocation.pharmacyId}</span>
                    </span>
                    <StatusBadge kind="ALLOCATION" status={allocation.status} />
                  </div>
                  <p className="mt-1 text-[11.5px] text-muted-foreground">
                    {allocation.pharmacy?.city}
                    {allocation.pharmacy?.phone ? ` · ${formatEgyptianPhone(allocation.pharmacy.phone)}` : ''}
                  </p>
                  <div className="mt-3 flex items-center justify-between gap-4 border-t border-border pt-3 text-[12px]">
                    <span className="text-muted-foreground">
                      {t('checkout.items')} <Money value={allocation.subtotal} className="ms-1 text-foreground" />
                    </span>
                    <span className="text-muted-foreground">
                      {t('checkout.deliveryFee')} <Money value={allocation.deliveryFee} className="ms-1 text-foreground" />
                    </span>
                  </div>
                  {allocation.rejectionReason && (
                    <p className="mt-2 text-[12px] text-destructive">
                      {t('orders.rejectedReason')}: {allocation.rejectionReason}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </section>
        </div>

        <aside className="space-y-6">
          <section className="rounded-lg border border-border bg-card p-5">
            <h2 className="title-3">{t('checkout.summary')}</h2>
            <dl className="mt-4 space-y-1.5 border-t border-border pt-4 text-[12.5px]">
              <div className="flex justify-between gap-2">
                <dt className="text-muted-foreground">{t('checkout.items')}</dt>
                <dd><Money value={order.subtotal} /></dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-muted-foreground">{t('checkout.deliveryFee')}</dt>
                <dd><Money value={order.deliveryFees} /></dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-muted-foreground">{t('checkout.transport')}</dt>
                <dd><Money value={order.transportationCost} /></dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-muted-foreground">{t('checkout.penalties')}</dt>
                <dd><Money value={order.penalties} /></dd>
              </div>
            </dl>
            <div className="mt-4 flex items-baseline justify-between border-t border-border pt-4">
              <span className="text-[13px] font-medium">{t('orders.total')}</span>
              <Money value={order.totalAmount} strong className="text-[1.35rem]" />
            </div>
          </section>

          <section className="rounded-lg border border-border bg-card p-5">
            <h2 className="title-3">{t('orders.payment')}</h2>
            <div className="mt-3 flex items-center justify-between gap-2 text-[12.5px]">
              <span className="text-muted-foreground">
                {order.paymentMethod === 'CASH_ON_DELIVERY'
                  ? t('orders.cod')
                  : order.paymentMethod === 'MANUAL_TRANSFER'
                    ? t('orders.transfer')
                    : order.paymentMethod === 'MOCK_CARD'
                      ? t('orders.card')
                      : t('orders.wallet')}
              </span>
              {payment && <StatusBadge kind="PAYMENT" status={payment.status} />}
            </div>
            {payment?.providerReference && (
              <p className="mt-2 text-[11px] text-muted-foreground" dir="ltr">
                {payment.providerReference}
              </p>
            )}
            {order.paymentMethod === 'MANUAL_TRANSFER' && <TransferPanel order={order} />}

            {testPayment && (
              <p className="mt-3 rounded-md border border-warning/35 bg-warning-soft/60 px-3 py-2 text-[11.5px] leading-relaxed text-foreground/80">
                {locale === 'ar' && payments.data?.note ? (
                  payments.data.note
                ) : (
                  <>
                    <span className="font-medium">{t('checkout.testBadge')}</span> · {t('checkout.testNote')}
                  </>
                )}
              </p>
            )}
          </section>

          {order.address && (
            <section className="rounded-lg border border-border bg-card p-5">
              <h2 className="title-3 flex items-center gap-2">
                <MapPin className="size-4 text-primary" aria-hidden />
                {t('orders.address')}
              </h2>
              <p className="mt-3 text-[13px]">{order.address.line1}</p>
              <p className="text-[11.5px] text-muted-foreground">
                {[order.address.district, order.address.city, order.address.governorate].filter(Boolean).join(' · ')}
              </p>
              <p className="mt-1.5 text-[11.5px] text-muted-foreground">
                {order.address.recipientName} · <span dir="ltr">{formatEgyptianPhone(order.address.phone)}</span>
              </p>
            </section>
          )}

          <section className="rounded-lg border border-border bg-card p-5">
            <h2 className="title-3">{t('orders.cancelReason')}</h2>
            <div className="mt-3 space-y-2">
              <Input
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                maxLength={300}
                placeholder={t('orders.cancelReason')}
                aria-label={t('orders.cancelReason')}
              />
              <p className="text-[11px] leading-relaxed text-muted-foreground">{t('orders.cancelWindowNote')}</p>
              <Link href={`/prescriptions/${order.prescriptionId}`} className="link-brand inline-block text-[12px]">
                {t('prescriptions.title')}
              </Link>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}

/**
 * Manual transfer: the patient needs the destination, a way to send the proof,
 * and an honest state. Nothing here says paid until the pharmacy says so.
 */
function TransferPanel({ order }: { order: Order }) {
  const { t } = useI18n();
  const config = usePaymentsConfig();
  const payment = order.payments[0];
  const upload = useTransferProof(order.id);
  const proofUrl = useProofUrl(payment?.id);

  const state = payment?.status === 'PAID' ? 'confirmed' : payment?.status === 'FAILED' ? 'rejected' : 'pending';

  const copy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(t('orders.copied'));
    } catch {
      toast.error(t('errors.unknown'));
    }
  };

  return (
    <div className="mt-3 space-y-2.5 rounded-md border border-border bg-muted/30 p-3">
      <p className="text-[12px] font-medium">{t('orders.transferTo')}</p>
      <div className="flex flex-wrap gap-2">
        {(config.data?.transfer.numbers ?? []).map((number) => (
          <button
            key={number}
            type="button"
            onClick={() => void copy(number)}
            className="numeric inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-2.5 py-1.5 text-[12.5px] transition-colors hover:border-foreground/30"
            dir="ltr"
          >
            {number}
            <Copy className="size-3 text-muted-foreground" aria-hidden />
          </button>
        ))}
        {!config.data?.transfer.enabled && (
          <span className="text-[11.5px] text-muted-foreground">{t('orders.transferNoNumber')}</span>
        )}
      </div>
      {config.data?.transfer.name && (
        <p className="text-[11.5px] text-muted-foreground">
          {t('orders.transferName')}: {config.data.transfer.name}
        </p>
      )}

      <p
        className={
          state === 'confirmed'
            ? 'text-[12.5px] font-medium text-success'
            : state === 'rejected'
              ? 'text-[12.5px] font-medium text-destructive'
              : 'text-[12.5px] font-medium text-warning'
        }
        role="status"
      >
        {state === 'confirmed'
          ? t('orders.transferConfirmed')
          : state === 'rejected'
            ? `${t('orders.transferRejected')}${payment?.failureReason ? ` · ${payment.failureReason}` : ''}`
            : t('orders.transferPending')}
      </p>

      {state !== 'confirmed' && (
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-pill border border-input px-3 py-1.5 text-[12.5px] transition-colors hover:border-foreground/35">
            <Upload className="size-3.5" aria-hidden />
            {upload.isPending ? t('actions.uploading') : t('orders.transferUpload')}
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (!file) return;
                upload.mutate(file, {
                  onSuccess: () => toast.success(t('orders.transferUploaded')),
                  onError: (error) =>
                    toast.error(error instanceof ApiError ? error.messages.join(' · ') : t('errors.unknown')),
                });
                event.target.value = '';
              }}
            />
          </label>
          <span className="text-[11.5px] text-muted-foreground">{t('orders.transferNeedProof')}</span>
        </div>
      )}

      {proofUrl.data && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={proofUrl.data}
          alt={t('orders.proofLabel')}
          className="mt-1 max-h-56 w-auto rounded-md border border-border object-contain"
        />
      )}
    </div>
  );
}
