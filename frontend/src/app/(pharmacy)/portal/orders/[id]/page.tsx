'use client';

import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { ArrowLeft, Clock, Phone, User } from 'lucide-react';
import { toast } from 'sonner';
import { ErrorState, Labeled, PageHeader } from '@/components/common/states';
import { Money } from '@/components/common/money';
import { StatusBadge } from '@/components/common/status-badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { ApiError } from '@/lib/api/base';
import type { OrderStatus } from '@/lib/api/types';
import { usePortalOrder, usePortalOrderActions } from '@/lib/queries';
import { useI18n } from '@/lib/i18n';
import { formatDateTime } from '@/lib/format/date';
import { formatEgyptianPhone } from '@/lib/format/phone';

const NEXT_STATUSES: OrderStatus[] = ['PROCESSING', 'READY_FOR_PICKUP', 'OUT_FOR_DELIVERY', 'COMPLETED'];

export default function PortalOrderDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const { t, locale } = useI18n();
  const router = useRouter();
  const query = usePortalOrder(id);
  const actions = usePortalOrderActions(id);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [nextStatus, setNextStatus] = useState<string>('PROCESSING');

  if (query.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-9 w-1/2" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  if (!query.data) return null;

  const { allocation, order, myItems, patientContact } = query.data;
  const canConfirm = allocation.status === 'PENDING_CONFIRMATION';

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={t('portal.allocation')}
        title={order.orderNumber}
        subtitle={`${formatDateTime(order.placedAt, locale)} · ${t(`status.FULFILLMENT.${order.fulfillmentMethod}` as const)}`}
        actions={
          <>
            <StatusBadge kind="ALLOCATION" status={allocation.status} />
            <StatusBadge kind="ORDER" status={order.status} />
            <Button variant="ghost" onClick={() => router.push('/portal/orders')}>
              <ArrowLeft className="rtl:rotate-180" />
              {t('portal.orders')}
            </Button>
          </>
        }
      />

      <div className="grid gap-5 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="space-y-5">
          <section className="rounded-lg border border-border bg-card p-5">
            <h2 className="border-b border-border pb-2.5 text-[13px] font-semibold">{t('portal.myItems')}</h2>
            <ul className="mt-3 divide-y divide-border">
              {myItems.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-3 py-2.5 text-[13px]">
                  <span>
                    <span className="block font-medium">{item.nameSnapshot}</span>
                    <span className="text-xs text-muted-foreground">
                      {item.quantity} × <Money value={item.unitPrice} />
                    </span>
                  </span>
                  <Money value={item.lineTotal} strong />
                </li>
              ))}
              {myItems.length === 0 && <li className="py-2 text-sm text-muted-foreground">{t('states.empty')}</li>}
            </ul>
            <div className="mt-4 flex items-center justify-between border-t border-border pt-3 text-sm">
              <span className="text-muted-foreground">{t('checkout.items')}</span>
              <Money value={allocation.subtotal} strong />
            </div>
          </section>

          <section className="rounded-lg border border-border bg-card p-5">
            <h2 className="border-b border-border pb-2.5 text-[13px] font-semibold">{t('orders.timeline')}</h2>
            <ol className="mt-3.5 space-y-3 border-s border-border ps-4">
              {order.statusEvents.map((event) => (
                <li key={event.id} className="relative flex flex-wrap items-center justify-between gap-2 text-[12.5px] before:absolute before:-start-[21px] before:top-1.5 before:size-1.5 before:rounded-full before:bg-border">
                  <span>
                    {t(`status.ORDER.${event.toStatus}` as const)}
                    {event.note ? <span className="text-muted-foreground"> — {event.note}</span> : null}
                  </span>
                  <span className="text-[11px] text-muted-foreground">{formatDateTime(event.createdAt, locale)}</span>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <aside className="space-y-4">
          <section className="space-y-3 rounded-lg border border-border bg-card p-5">
            <h2 className="border-b border-border pb-2.5 text-[13px] font-semibold">{t('portal.patientContact')}</h2>
            <p className="flex items-center gap-2 text-sm">
              <User className="size-4 text-muted-foreground" />
              {patientContact.name ?? t('misc.unknown')}
            </p>
            {patientContact.phone && (
              <p className="flex items-center gap-2 text-sm" dir="ltr">
                <Phone className="size-4 text-muted-foreground" />
                {formatEgyptianPhone(patientContact.phone)}
              </p>
            )}
            {order.address && (
              <p className="text-xs text-muted-foreground">
                {order.address.line1}, {order.address.district ? `${order.address.district}, ` : ''}
                {order.address.city}
              </p>
            )}
          </section>

          {allocation.reservations && allocation.reservations.length > 0 && (
            <section className="space-y-2 rounded-lg border border-border bg-card p-5">
              <h2 className="border-b border-border pb-2.5 text-[13px] font-semibold">{t('portal.reservations')}</h2>
              <ul className="space-y-1.5 text-sm">
                {allocation.reservations.map((reservation) => (
                  <li key={reservation.id} className="flex items-center justify-between gap-2">
                    <span className="numeric">{reservation.quantity}</span>
                    <span className="flex items-center gap-1 text-xs text-muted-foreground">
                      <Clock className="size-3.5" />
                      {formatDateTime(reservation.expiresAt, locale)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="space-y-3 rounded-lg border border-border bg-card p-5">
            <h2 className="border-b border-border pb-2.5 text-[13px] font-semibold">{t('portal.advance')}</h2>
            {canConfirm && (
              <Button
                className="w-full"
                loading={actions.confirm.isPending}
                onClick={async () => {
                  try {
                    await actions.confirm.mutateAsync();
                    toast.success(t('portal.confirmed'));
                  } catch (error) {
                    toast.error(error instanceof ApiError ? error.messages.join(' · ') : t('errors.unknown'));
                  }
                }}
              >
                {t('portal.confirm')}
              </Button>
            )}
            <Labeled label={t('portal.newStatus')} htmlFor="nextStatus">
              <Select value={nextStatus} onValueChange={setNextStatus}>
                <SelectTrigger id="nextStatus">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {NEXT_STATUSES.map((value) => (
                    <SelectItem key={value} value={value}>
                      {t(`status.ORDER.${value}` as const)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Labeled>
            <Button
              variant="outline"
              className="w-full"
              loading={actions.updateStatus.isPending}
              onClick={async () => {
                try {
                  await actions.updateStatus.mutateAsync({ status: nextStatus as OrderStatus });
                  toast.success(t('portal.statusUpdated'));
                } catch (error) {
                  toast.error(error instanceof ApiError ? error.messages.join(' · ') : t('errors.unknown'));
                }
              }}
            >
              {t('portal.advance')}
            </Button>

            {allocation.status !== 'REJECTED' && (
              <Dialog open={rejectOpen} onOpenChange={setRejectOpen}>
                <DialogTrigger asChild>
                  <Button variant="ghost" className="w-full text-destructive">
                    {t('portal.reject')}
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>{t('portal.reject')}</DialogTitle>
                  </DialogHeader>
                  <Labeled label={t('portal.rejectReason')} htmlFor="reason" hint={t('portal.rejectHint')}>
                    <Textarea id="reason" value={reason} onChange={(event) => setReason(event.target.value)} maxLength={300} rows={3} />
                  </Labeled>
                  <DialogFooter>
                    <Button variant="ghost" onClick={() => setRejectOpen(false)}>
                      {t('actions.cancel')}
                    </Button>
                    <Button
                      variant="destructive"
                      loading={actions.reject.isPending}
                      disabled={reason.trim().length < 3}
                      onClick={async () => {
                        try {
                          await actions.reject.mutateAsync(reason.trim());
                          toast.success(t('portal.rejected'));
                          setRejectOpen(false);
                        } catch (error) {
                          toast.error(error instanceof ApiError ? error.messages.join(' · ') : t('errors.unknown'));
                        }
                      }}
                    >
                      {t('portal.reject')}
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            )}
          </section>

          <p className="text-xs text-muted-foreground" dir="ltr">
            {t('orders.number')}: {order.orderNumber}
          </p>
        </aside>
      </div>
    </div>
  );
}
