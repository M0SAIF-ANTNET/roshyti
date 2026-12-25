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
import { usePharmacyTransfer, usePortalOrder, usePortalOrderActions, useProofUrl } from '@/lib/queries';
import { useI18n } from '@/lib/i18n';
import { formatDateTime } from '@/lib/format/date';
import { translateOrderNote } from '@/lib/format/order-note';
import { formatEgyptianPhone } from '@/lib/format/phone';

const NEXT_STATUSES: OrderStatus[] = ['PROCESSING', 'READY_FOR_PICKUP', 'OUT_FOR_DELIVERY', 'COMPLETED'];

export default function PortalOrderDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const { t, locale } = useI18n();
  const router = useRouter();
  const query = usePortalOrder(id);
  const actions = usePortalOrderActions(id);
  const transferActions = usePharmacyTransfer(id);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [nextStatus, setNextStatus] = useState<string>('PROCESSING');
  const [checkNote, setCheckNote] = useState('');
  const [verdict, setVerdict] = useState<{ valid: boolean; reason: string } | null>(null);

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

  const { allocation, order, myItems, patientContact, prescriptionCheck, prescriptionRequired } = query.data;
  const canConfirm = allocation.status === 'PENDING_CONFIRMATION';
  const electronic = order.prescription?.origin === 'ELECTRONIC';
  /** The API refuses these until this pharmacy has recorded its check. */
  const gated: OrderStatus[] = ['READY_FOR_PICKUP', 'OUT_FOR_DELIVERY', 'COMPLETED'];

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
                    {event.note ? (
                      <span className="text-muted-foreground"> — {translateOrderNote(event.note, locale)}</span>
                    ) : null}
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
            <h2 className="border-b border-border pb-2.5 text-[13px] font-semibold">{t('portal.prescriptionCheck')}</h2>

            {!prescriptionRequired ? (
              <p className="text-[12.5px] leading-relaxed text-muted-foreground">{t('portal.noPrescription')}</p>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                  <span className="text-muted-foreground">{electronic ? t('portal.electronicRx') : t('portal.manualRx')}</span>
                  {prescriptionCheck ? (
                    <span className="text-success">{t('portal.checkDoneAt')} · {formatDateTime(prescriptionCheck.checkedAt, locale)}</span>
                  ) : (
                    <span className="text-warning">{t('portal.checkPending')}</span>
                  )}
                </div>

                {verdict && (
                  <p
                    className={
                      verdict.valid
                        ? 'rounded-md border border-success/30 bg-success-soft p-2.5 text-[12px] font-medium text-success'
                        : 'rounded-md border border-destructive/30 bg-destructive-soft p-2.5 text-[12px] font-medium text-destructive'
                    }
                  >
                    {verdict.valid ? t('portal.signatureValid') : t('portal.signatureInvalid')}
                  </p>
                )}

                <p className="text-[11.5px] leading-relaxed text-muted-foreground">{t('portal.checkBody')}</p>

                {!prescriptionCheck && (
                  <Textarea
                    value={checkNote}
                    onChange={(event) => setCheckNote(event.target.value)}
                    placeholder={t('portal.checkNote')}
                    rows={2}
                    maxLength={300}
                  />
                )}

                <Button
                  className="w-full"
                  variant={prescriptionCheck ? 'ghost' : 'outline'}
                  loading={actions.prescriptionCheck.isPending}
                  onClick={async () => {
                    try {
                      const result = await actions.prescriptionCheck.mutateAsync(checkNote.trim() || undefined);
                      setVerdict({ valid: result.electronicSignatureValid, reason: result.signatureReason });
                      toast.success(t('portal.checked'));
                    } catch (error) {
                      toast.error(error instanceof ApiError ? error.messages.join(' · ') : t('errors.unknown'));
                    }
                  }}
                >
                  {t('portal.checkSubmit')}
                </Button>

                <p className="text-[11px] leading-relaxed text-muted-foreground">{t('portal.signatureNote')}</p>
              </>
            )}
          </section>

          {order.paymentMethod === 'MANUAL_TRANSFER' && (
            <TransferReview order={order} confirm={transferActions.confirm} reject={transferActions.reject} />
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
                if (prescriptionRequired && !prescriptionCheck && gated.includes(nextStatus as OrderStatus)) {
                  toast.error(t('portal.checkRequired'));
                  return;
                }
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

/**
 * The pharmacy's side of a manual transfer: the screenshot the patient sent, and
 * the two answers that matter. Only a confirm here turns the money into received.
 */
function TransferReview({
  order,
  confirm,
  reject,
}: {
  order: { payments: { id: string; status: string; amount: string; failureReason: string | null }[] };
  confirm: { isPending: boolean; mutateAsync: () => Promise<unknown> };
  reject: { isPending: boolean; mutateAsync: (reason: string) => Promise<unknown> };
}) {
  const { t } = useI18n();
  const payment = order.payments[0];
  const proofUrl = useProofUrl(payment?.id);
  const [reasonOpen, setReasonOpen] = useState(false);
  const [reason, setReason] = useState('');

  const paid = payment?.status === 'PAID';

  return (
    <section className="space-y-3 rounded-lg border-2 border-warning/35 bg-warning-soft/30 p-5">
      <h2 className="border-b border-border pb-2.5 text-[13px] font-semibold">{t('portal.transferTitle')}</h2>
      <p className="text-[11.5px] leading-relaxed text-muted-foreground">{t('portal.transferHint')}</p>

      {proofUrl.isLoading && <Skeleton className="h-40 w-full" />}
      {proofUrl.data && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={proofUrl.data}
          alt={t('orders.proofLabel')}
          className="max-h-80 w-full rounded-md border border-border object-contain"
        />
      )}
      {proofUrl.isError && <p className="text-[12px] text-muted-foreground">{t('orders.transferNeedProof')}</p>}

      <p className="text-[13px] font-medium">
        {paid ? t('orders.transferConfirmed') : t('orders.transferPending')} · <Money value={payment?.amount} />
      </p>

      {!paid && (
        <div className="flex flex-wrap gap-2">
          <Button
            loading={confirm.isPending}
            onClick={async () => {
              try {
                await confirm.mutateAsync();
                toast.success(t('portal.transferConfirmedToast'));
              } catch (error) {
                toast.error(error instanceof ApiError ? error.messages.join(' · ') : t('errors.unknown'));
              }
            }}
          >
            {t('portal.transferConfirm')}
          </Button>
          <Dialog open={reasonOpen} onOpenChange={setReasonOpen}>
            <DialogTrigger asChild>
              <Button variant="outline">{t('portal.transferReject')}</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{t('portal.transferReject')}</DialogTitle>
              </DialogHeader>
              <Labeled label={t('portal.transferReasonPrompt')} htmlFor="transfer-reason">
                <Textarea id="transfer-reason" rows={3} value={reason} onChange={(event) => setReason(event.target.value)} maxLength={300} />
              </Labeled>
              <DialogFooter>
                <Button variant="ghost" onClick={() => setReasonOpen(false)}>
                  {t('actions.cancel')}
                </Button>
                <Button
                  loading={reject.isPending}
                  onClick={async () => {
                    try {
                      await reject.mutateAsync(reason.trim());
                      toast.success(t('portal.transferRejectedToast'));
                      setReasonOpen(false);
                      setReason('');
                    } catch (error) {
                      toast.error(error instanceof ApiError ? error.messages.join(' · ') : t('errors.unknown'));
                    }
                  }}
                >
                  {t('actions.confirm')}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      )}
    </section>
  );
}
