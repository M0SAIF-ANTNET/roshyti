'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { Banknote, CreditCard, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { ErrorState, Labeled, PageHeader } from '@/components/common/states';
import { Money } from '@/components/common/money';
import { Button } from '@/components/ui/button';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { ApiError } from '@/lib/api/base';
import { useAddresses, useCreateOrder, usePaymentsConfig, usePlan } from '@/lib/queries';
import { useI18n } from '@/lib/i18n';
import { isZeroMoney } from '@/lib/format/money';

const METHODS = [
  { value: 'CASH_ON_DELIVERY', labelKey: 'checkout.cod', hintKey: 'checkout.codHint', icon: Banknote },
  { value: 'MOCK_CARD', labelKey: 'checkout.card', hintKey: 'checkout.cardTestHint', icon: CreditCard },
  { value: 'MOCK_WALLET', labelKey: 'checkout.wallet', hintKey: 'checkout.walletTestHint', icon: Wallet },
] as const;

export default function CheckoutPage() {
  const params = useParams<{ planId: string }>();
  const planId = params.planId;
  const { t } = useI18n();
  const router = useRouter();
  const plan = usePlan(planId);
  const addresses = useAddresses();
  const createOrder = useCreateOrder();
  const paymentConfig = usePaymentsConfig();
  const transfer = paymentConfig.data?.transfer;
  const [addressId, setAddressId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<string>('CASH_ON_DELIVERY');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (plan.isLoading) {
    return (
      <div className="space-y-6">
        <div className="space-y-3">
          <Skeleton className="h-8 w-1/3" />
          <Skeleton className="h-4 w-1/2" />
        </div>
        <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
          <Skeleton className="h-72" />
          <Skeleton className="h-72" />
        </div>
      </div>
    );
  }
  if (plan.isError) return <ErrorState error={plan.error} onRetry={() => void plan.refetch()} />;
  if (!plan.data) return null;

  const data = plan.data;
  const defaultAddress = addresses.data?.find((item) => item.isDefault) ?? addresses.data?.[0];
  const selectedAddress = addressId || defaultAddress?.id || '';
  const needsAddress = data.optimizationRequest?.fulfillmentMethod !== 'PICKUP';

  const rows = [
    { label: t('checkout.items'), value: data.totalMedicineCost },
    { label: t('checkout.deliveryFee'), value: data.totalDeliveryCost },
    { label: t('checkout.transport'), value: data.totalTransportationCost },
    { label: t('optimization.splitPenalty'), value: data.splitPenalty },
    { label: t('optimization.timePenalty'), value: data.timePenalty },
    { label: t('optimization.uncertaintyPenalty'), value: data.uncertaintyPenalty },
  ];

  const submit = async () => {
    setError(null);
    if (needsAddress && !selectedAddress) {
      setError(t('checkout.addressRequired'));
      return;
    }
    try {
      const order = await createOrder.mutateAsync({
        planId,
        addressId: selectedAddress || undefined,
        paymentMethod,
        notes: notes.trim() || undefined,
      });
      toast.success(t('checkout.success'));
      if (order.payment && !order.payment.paid && order.payment.error) toast.warning(order.payment.error);
      router.push(`/orders/${order.id}`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) setError(`${t('checkout.stockConflict')} ${err.messages.join(' · ')}`);
      else setError(err instanceof ApiError ? err.messages.join(' · ') : t('errors.unknown'));
    }
  };

  return (
    <div className="space-y-8 pb-24 lg:pb-0">
      <PageHeader
        title={t('checkout.title')}
        subtitle={t('checkout.subtitle')}
        actions={
          <Button variant="ghost" size="sm" onClick={() => router.back()}>
            {t('actions.back')}
          </Button>
        }
      />

      {/* On a phone the number you are about to pay comes first, not last. */}
      <div className="flex items-baseline justify-between gap-4 rounded-lg bg-card px-5 py-4 shadow-sm lg:hidden">
        <div className="min-w-0">
          <p className="text-[12px] text-muted-foreground">{t('checkout.total')}</p>
          <p className="mt-0.5 truncate text-[12px] text-muted-foreground">
            {t(`optimization.planKind.${data.kind}` as const)} · <span className="numeric">{data.pharmacyCount}</span>{' '}
            {t('units.pharmacies')}
          </p>
        </div>
        <Money value={data.totalCost} strong className="text-[1.35rem]" />
      </div>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)]">
        <div className="space-y-8">
          {needsAddress && (
            <section aria-labelledby="address-heading">
              <h2 id="address-heading" className="title-3">
                {t('checkout.address')}
              </h2>

              <div className="mt-3">
                {addresses.isLoading && <Skeleton className="h-10 w-full" />}

                {addresses.data && addresses.data.length === 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-warning/35 bg-warning-soft/60 px-4 py-3">
                    <span className="text-[13px] text-foreground/80">{t('checkout.needAddress')}</span>
                    <Button asChild size="sm" variant="outline">
                      <Link href="/addresses">{t('addresses.add')}</Link>
                    </Button>
                  </div>
                )}

                {addresses.data && addresses.data.length > 0 && (
                  <Select value={selectedAddress} onValueChange={setAddressId}>
                    <SelectTrigger aria-label={t('checkout.address')} className="h-11">
                      <SelectValue placeholder={t('checkout.addressRequired')} />
                    </SelectTrigger>
                    <SelectContent>
                      {addresses.data.map((address) => (
                        <SelectItem key={address.id} value={address.id}>
                          {address.label} — {address.line1}, {address.city}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>
            </section>
          )}

          <section aria-labelledby="payment-heading">
            <h2 id="payment-heading" className="title-3">
              {t('checkout.payment')}
            </h2>

            <RadioGroup value={paymentMethod} onValueChange={setPaymentMethod} className="mt-3 gap-2.5">
              {[
                ...METHODS,
                ...(transfer?.enabled
                  ? ([{ value: 'MANUAL_TRANSFER', labelKey: 'checkout.transfer', hintKey: 'checkout.transferHint', icon: Banknote }] as const)
                  : []),
              ].map((method) => (
                <label
                  key={method.value}
                  htmlFor={method.value}
                  className="flex cursor-pointer items-start gap-3 rounded-lg bg-card p-4 shadow-sm ring-1 ring-transparent transition-shadow hover:shadow-md has-[:checked]:bg-primary-soft/40 has-[:checked]:ring-2 has-[:checked]:ring-primary"
                >
                  <RadioGroupItem value={method.value} id={method.value} className="mt-0.5" />
                  <span className="min-w-0">
                    <span className="flex items-center gap-2 text-[13.5px] font-medium">
                      <method.icon className="size-4 text-primary" aria-hidden />
                      {t(method.labelKey)}
                    </span>
                    <span className="mt-1 block text-[12px] leading-relaxed text-muted-foreground">{t(method.hintKey)}</span>
                  </span>
                </label>
              ))}
            </RadioGroup>

            {paymentMethod === 'MANUAL_TRANSFER' && transfer?.enabled && (
              <div className="mt-3 rounded-md border border-border bg-muted/30 p-3">
                <p className="text-[11.5px] text-muted-foreground">{t('orders.transferTo')}</p>
                <p className="mt-1 flex flex-wrap gap-2">
                  {transfer.numbers.map((number) => (
                    <span key={number} className="numeric rounded-md border border-border bg-card px-2.5 py-1 text-[12.5px]" dir="ltr">
                      {number}
                    </span>
                  ))}
                </p>
                {transfer.name && (
                  <p className="mt-1.5 text-[11.5px] text-muted-foreground">
                    {t('orders.transferName')}: {transfer.name}
                  </p>
                )}
              </div>
            )}

            {(paymentMethod === 'MOCK_CARD' || paymentMethod === 'MOCK_WALLET') && (
              <p className="mt-3 rounded-md border border-warning/35 bg-warning-soft/60 px-3 py-2 text-[11.5px] leading-relaxed text-foreground/80">
                <span className="font-medium">{t('checkout.testBadge')}</span> · {t('checkout.testNote')}
              </p>
            )}

            <div className="mt-5">
              <Labeled label={t('checkout.notes')} htmlFor="notes">
                <Textarea
                  id="notes"
                  rows={2}
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  maxLength={500}
                  className="text-[13.5px]"
                />
              </Labeled>
            </div>
          </section>

          {error && (
            <p className="rounded-md border border-destructive/30 bg-destructive-soft p-3 text-[13px] leading-relaxed text-destructive" role="alert">
              {error}
            </p>
          )}
        </div>

        <aside className="h-fit lg:sticky lg:top-[84px]">
          <div className="rounded-lg bg-card p-5 shadow-sm">
            <h2 className="title-3">{t('checkout.summary')}</h2>
            <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted-foreground">
              {t(`optimization.planKind.${data.kind}` as const)} · <span className="numeric">{data.pharmacyCount}</span>{' '}
              {t('units.pharmacies')} · <span className="numeric">{data.estimatedDeliveryMinutes}</span> {t('units.minutes')}
            </p>

            <dl className="mt-4 space-y-1.5 border-t border-border pt-4 text-[12.5px]">
              {rows.map((row) => (
                <div key={row.label} className="flex items-center justify-between gap-2">
                  <dt className="text-muted-foreground">{row.label}</dt>
                  <dd>{isZeroMoney(row.value) ? <span className="text-muted-foreground/60">—</span> : <Money value={row.value} />}</dd>
                </div>
              ))}
            </dl>

            <div className="mt-4 flex items-baseline justify-between border-t border-border pt-4">
              <span className="text-[13px] font-medium">{t('checkout.total')}</span>
              <Money value={data.totalCost} strong className="text-[1.35rem]" />
            </div>

            <Button
              className="mt-5 hidden w-full lg:flex"
              size="lg"
              onClick={() => void submit()}
              loading={createOrder.isPending}
              disabled={needsAddress && !selectedAddress}
            >
              {createOrder.isPending ? t('checkout.placing') : t('checkout.placeOrder')}
            </Button>

            <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">{t('checkout.fulfillmentNote')}</p>
          </div>
        </aside>
      </div>

      <div className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-30 border-t border-border bg-background px-4 py-3 shadow-[0_-8px_24px_-18px_rgba(6,17,13,0.45)] lg:hidden">
        <div className="mx-auto flex max-w-[560px] items-center gap-3">
          <div className="min-w-0 shrink-0">
            <p className="text-[11px] text-muted-foreground">{t('checkout.total')}</p>
            <Money value={data.totalCost} strong className="text-[15px]" />
          </div>
          <Button
            className="w-full"
            size="lg"
            onClick={() => void submit()}
            loading={createOrder.isPending}
            disabled={needsAddress && !selectedAddress}
          >
            {createOrder.isPending ? t('checkout.placing') : t('checkout.placeOrder')}
          </Button>
        </div>
      </div>
    </div>
  );
}
