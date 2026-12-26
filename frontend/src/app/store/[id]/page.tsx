'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Clock, MapPin, Minus, Phone, Plus, Search, Share2, ShoppingBag, Store, Truck } from 'lucide-react';
import { toast } from 'sonner';
import { Money } from '@/components/common/money';
import { EmptyState, ErrorState, Labeled } from '@/components/common/states';
import { PatientChrome } from '@/components/layout/patient-chrome';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { ApiError } from '@/lib/api/base';
import type { StoreCatalogueRow } from '@/lib/api/types';
import { useAuth } from '@/lib/auth/auth-context';
import { medicinesApi, pharmaciesApi } from '@/lib/api/endpoints';
import { useAddresses, usePaymentsConfig, usePharmacyStore, useStoreOrder } from '@/lib/queries';
import { useI18n } from '@/lib/i18n';
import { formatMoney } from '@/lib/format/money';

const PAYMENT_METHODS = [
  { value: 'CASH_ON_DELIVERY', labelKey: 'checkout.cod', hintKey: 'checkout.codHint' },
  { value: 'MOCK_CARD', labelKey: 'checkout.card', hintKey: 'checkout.cardTestHint' },
  { value: 'MOCK_WALLET', labelKey: 'checkout.wallet', hintKey: 'checkout.walletTestHint' },
] as const;

export default function PharmacyStorePage() {
  const params = useParams<{ id: string }>();
  const pharmacyId = params.id;
  const router = useRouter();
  const { t, locale } = useI18n();
  const { status, role } = useAuth();
  const signedIn = status === 'authenticated' && role === 'PATIENT';

  const [term, setTerm] = useState('');
  const [debounced, setDebounced] = useState('');
  const [page, setPage] = useState(1);
  const [cart, setCart] = useState<Record<string, number>>({});
  const addedFromLink = useRef(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [fulfillment, setFulfillment] = useState<'PICKUP' | 'DELIVERY'>('PICKUP');
  const [addressId, setAddressId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<string>('CASH_ON_DELIVERY');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebounced(term.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [term]);

  const store = usePharmacyStore(pharmacyId, { q: debounced, page, limit: 20 });
  const addresses = useAddresses({ enabled: signedIn });
  const placeOrder = useStoreOrder();
  const paymentConfig = usePaymentsConfig();
  const transfer = paymentConfig.data?.transfer;

  // Rows the patient has already seen stay cached so the cart keeps its labels
  // when a search narrows the visible list.
  const [known, setKnown] = useState<Record<string, StoreCatalogueRow>>({});
  useEffect(() => {
    if (!store.data) return;
    setKnown((previous) => {
      const next = { ...previous };
      for (const row of store.data!.data) next[row.medicineId] = row;
      return next;
    });
  }, [store.data]);

  const cartLines = useMemo(
    () =>
      Object.entries(cart)
        .map(([medicineId, quantity]) => ({ row: known[medicineId], quantity }))
        .filter((line): line is { row: StoreCatalogueRow; quantity: number } => Boolean(line.row)),
    [cart, known],
  );
  const cartCount = cartLines.reduce((sum, line) => sum + line.quantity, 0);
  const cartTotal = cartLines
    .reduce((sum, line) => sum + Number(line.row.price) * line.quantity, 0)
    .toFixed(2);

  const pharmacy = store.data?.pharmacy;

  // "Order from this pharmacy" on a medicine page lands here with ?add=<medicineId>.
  // The row is looked up in this pharmacy's own catalogue so the price on screen is
  // the price the order is priced from, not one carried in a URL.
  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get('add');
    if (!wanted || addedFromLink.current) return;
    addedFromLink.current = true;
    void (async () => {
      try {
        const medicine = await medicinesApi.findOne(wanted);
        const catalogue = await pharmaciesApi.store(pharmacyId, { q: medicine.brandName, limit: 20 });
        const row = catalogue.data.find((entry) => entry.medicineId === wanted);
        if (!row) {
          toast.error(t('store.notInStore'));
          return;
        }
        setKnown((previous) => ({ ...previous, [row.medicineId]: row }));
        setCart((previous) => ({ ...previous, [row.medicineId]: Math.max(1, previous[row.medicineId] ?? 1) }));
        setCheckoutOpen(true);
      } catch {
        toast.error(t('store.notInStore'));
      }
    })();
  }, [pharmacyId, t]);
  const defaultAddress = addresses.data?.find((item) => item.isDefault) ?? addresses.data?.[0];
  const selectedAddress = addressId || defaultAddress?.id || '';
  const canDeliver = pharmacy?.supportsDelivery ?? false;

  const add = (row: StoreCatalogueRow) => {
    if (row.requiresPrescription || row.available <= 0) return;
    setCart((previous) => {
      const next = Math.min(row.available, (previous[row.medicineId] ?? 0) + 1);
      return { ...previous, [row.medicineId]: next };
    });
  };

  const decrease = (medicineId: string) => {
    setCart((previous) => {
      const current = previous[medicineId] ?? 0;
      if (current <= 1) {
        const next = { ...previous };
        delete next[medicineId];
        return next;
      }
      return { ...previous, [medicineId]: current - 1 };
    });
  };

  const share = async () => {
    const url = typeof window === 'undefined' ? '' : window.location.href;
    try {
      await navigator.clipboard.writeText(url);
      toast.success(t('store.linkCopied'));
    } catch {
      toast.error(t('errors.unknown'));
    }
  };

  const submit = async () => {
    setError(null);
    if (fulfillment === 'DELIVERY' && !selectedAddress) {
      setError(t('checkout.addressRequired'));
      return;
    }
    try {
      const order = await placeOrder.mutateAsync({
        pharmacyId,
        items: cartLines.map((line) => ({ medicineId: line.row.medicineId, quantity: line.quantity })),
        fulfillmentMethod: fulfillment,
        addressId: fulfillment === 'DELIVERY' ? selectedAddress : undefined,
        paymentMethod,
        notes: notes.trim() || undefined,
      });
      toast.success(t('store.placed'));
      setCart({});
      setCheckoutOpen(false);
      router.push(`/orders/${order.id}`);
    } catch (err) {
      setError(storeErrorText(err));
    }
  };

  if (store.isLoading) {
    return (
      <PatientChrome>
        <div className="shell space-y-6 py-10">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-9 w-2/3" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      </PatientChrome>
    );
  }

  if (store.isError) {
    return (
      <PatientChrome>
        <div className="shell py-12">
          <ErrorState error={store.error} onRetry={() => void store.refetch()} />
        </div>
      </PatientChrome>
    );
  }

  if (!pharmacy) return null;

  // A closing time the reader can plan around: "opens at 9:00 AM", not "opens in 556 minutes".
  const opensAt = new Date(Date.now() + pharmacy.opensInMinutes * 60_000);
  const opensClock = new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG-u-nu-latn' : 'en-EG', {
    hour: 'numeric',
    minute: '2-digit',
  }).format(opensAt);
  const opensLabel =
    pharmacy.opensInMinutes < 60
      ? t('store.opensIn', { minutes: pharmacy.opensInMinutes })
      : opensAt.getDate() !== new Date().getDate()
        ? t('store.opensTomorrow', { time: opensClock })
        : pharmacy.opensInMinutes < 240
          ? t('store.opensAt', { time: opensClock })
          : t('store.opensInHours', { hours: Math.round(pharmacy.opensInMinutes / 60) });

  return (
    <PatientChrome>
      <div className="border-b border-border">
        <div className="shell py-8 md:py-12">
          <p className="eyebrow flex items-center gap-2">
            <Store className="size-3.5" aria-hidden />
            {t('store.eyebrow')}
          </p>
          <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <h1 className="title-1">{pharmacy.name}</h1>
              <p className="lede mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13.5px]">
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="size-3.5" aria-hidden />
                  {[pharmacy.district, pharmacy.city].filter(Boolean).join(' · ')}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="size-3.5" aria-hidden />
                  {pharmacy.isOpenNow
                    ? t('store.openNow')
                    : pharmacy.opensInMinutes > 0
                      ? opensLabel
                      : t('store.closedNow')}
                </span>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={pharmacy.isOpenNow ? 'success' : 'secondary'}>
                {pharmacy.isOpenNow ? t('store.openNow') : t('store.closedNow')}
              </Badge>
              <Button variant="outline" size="sm" onClick={() => void share()}>
                <Share2 />
                {t('store.share')}
              </Button>
              <Button asChild variant="outline" size="sm">
                <a href={`tel:${pharmacy.phone}`}>
                  <Phone />
                  {t('store.call')}
                </a>
              </Button>
            </div>
          </div>

          <dl className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-4">
            {[
              {
                label: t('store.deliveryFee'),
                value: pharmacy.supportsDelivery ? <Money value={pharmacy.deliveryFee} /> : t('store.pickupOnly'),
              },
              {
                label: t('store.readyIn'),
                value: <span className="numeric">{pharmacy.avgPreparationMinutes} {t('units.minutes')}</span>,
              },
              {
                label: t('store.catalogueSize'),
                value: <span className="numeric">{store.data?.meta.total ?? 0}</span>,
              },
              {
                label: t('store.address'),
                value: <span className="block truncate text-[12.5px]">{pharmacy.addressLine}</span>,
              },
            ].map((item) => (
              <div key={item.label} className="bg-card p-4">
                <dt className="micro-label">{item.label}</dt>
                <dd className="mt-1.5 text-[13.5px] font-medium">{item.value}</dd>
              </div>
            ))}
          </dl>

          <div className="relative mt-6 w-full max-w-[34rem]">
            <label htmlFor="store-search" className="sr-only">
              {t('actions.search')}
            </label>
            <Search className="pointer-events-none absolute inset-y-0 start-3.5 my-auto size-4 text-muted-foreground" aria-hidden />
            <Input
              id="store-search"
              type="search"
              value={term}
              onChange={(event) => setTerm(event.target.value)}
              placeholder={t('store.searchPlaceholder')}
              className="h-11 rounded-pill ps-10 text-[14px]"
            />
          </div>
        </div>
      </div>

      <div className="shell py-8 pb-28">
        {store.data && store.data.data.length === 0 && (
          <EmptyState
            title={debounced ? t('medicines.empty') : t('store.empty')}
            body={debounced ? t('medicines.emptyHint') : t('store.emptyHint')}
            icon={<Search className="size-5" aria-hidden />}
            action={{ label: t('nav.medicines'), href: '/medicines' }}
          />
        )}

        {store.data && store.data.data.length > 0 && (
          <ul className="divide-y divide-border border-y border-border">
            {store.data.data.map((row) => {
              const quantity = cart[row.medicineId] ?? 0;
              const outOfStock = row.available <= 0;
              return (
                <li key={row.inventoryId} className="flex items-center gap-3 py-4 sm:px-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-medium" dir="auto">
                      {row.brandName}
                      <span className="ms-2 font-normal text-muted-foreground">{row.strength}</span>
                    </p>
                    <p className="mt-0.5 truncate text-[12.5px] text-muted-foreground" dir="auto">
                      {row.genericName} · {row.packSize}
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                      <Money value={row.price} className="text-[13.5px] font-medium" />
                      {row.requiresPrescription && <Badge variant="warning">{t('medicines.requiresRx')}</Badge>}
                      {!row.requiresPrescription && row.available > 0 && row.available <= 5 && (
                        <Badge variant="secondary">{t('store.lowStock', { count: row.available })}</Badge>
                      )}
                    </div>
                  </div>

                  {row.requiresPrescription ? (
                    <Button asChild variant="outline" size="sm" className="shrink-0">
                      <Link href="/prescriptions/new">{t('medicines.uploadPrescription')}</Link>
                    </Button>
                  ) : outOfStock ? (
                    <span className="shrink-0 text-[12px] text-muted-foreground">{t('store.outOfStock')}</span>
                  ) : quantity > 0 ? (
                    <div className="flex shrink-0 items-center gap-1.5">
                      <Button variant="outline" size="icon" aria-label={t('actions.remove')} onClick={() => decrease(row.medicineId)}>
                        <Minus />
                      </Button>
                      <span className="numeric w-6 text-center text-[13.5px] font-medium">{quantity}</span>
                      <Button
                        variant="outline"
                        size="icon"
                        aria-label={t('store.add')}
                        onClick={() => add(row)}
                        disabled={quantity >= row.available}
                      >
                        <Plus />
                      </Button>
                    </div>
                  ) : (
                    <Button
                      size="sm"
                      variant="outline"
                      className="shrink-0"
                      aria-label={`${t('store.add')}: ${row.brandName}`}
                      onClick={() => add(row)}
                    >
                      <Plus />
                      {t('store.add')}
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {store.data && store.data.meta.totalPages > 1 && (
          <div className="mt-6 flex items-center justify-between">
            <Button
              variant="outline"
              size="sm"
              disabled={!store.data.meta.hasPreviousPage}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
            >
              {t('actions.previous')}
            </Button>
            <span className="text-[12px] text-muted-foreground">
              {store.data.meta.page} {t('actions.of')} {store.data.meta.totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={!store.data.meta.hasNextPage}
              onClick={() => setPage((current) => current + 1)}
            >
              {t('actions.next')}
            </Button>
          </div>
        )}

        <p className="mt-8 text-[11.5px] leading-relaxed text-muted-foreground">{t('store.disclaimer')}</p>
      </div>

      {cartCount > 0 && (
        <div className="sticky bottom-0 z-20 border-t border-border bg-card/95 backdrop-blur">
          <div className="shell flex items-center gap-3 py-3">
            <ShoppingBag className="size-5 shrink-0 text-primary" aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="text-[12px] text-muted-foreground">{t('store.cartItems', { count: cartCount })}</p>
              <Money value={cartTotal} strong className="text-[15px]" />
            </div>
            {signedIn ? (
              <Button size="lg" onClick={() => setCheckoutOpen(true)}>
                {t('store.checkout')}
              </Button>
            ) : (
              <Button asChild size="lg">
                <Link href={`/login?next=/store/${pharmacyId}`}>{t('store.loginToOrder')}</Link>
              </Button>
            )}
          </div>
        </div>
      )}

      <Dialog open={checkoutOpen} onOpenChange={(open) => { setCheckoutOpen(open); if (!open) setError(null); }}>
        <DialogContent className="max-h-[92dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t('store.checkoutTitle')}</DialogTitle>
            <DialogDescription>{pharmacy.name}</DialogDescription>
          </DialogHeader>

          <div className="space-y-5">
            <section>
              <p className="micro-label">{t('store.fulfillment')}</p>
              <RadioGroup
                value={fulfillment}
                onValueChange={(value) => setFulfillment(value as 'PICKUP' | 'DELIVERY')}
                className="mt-2 grid gap-2 sm:grid-cols-2"
              >
                {pharmacy.supportsPickup && (
                  <label
                    htmlFor="pickup"
                    className="flex cursor-pointer items-start gap-3 rounded-lg border border-border bg-card p-3.5 has-[:checked]:border-primary has-[:checked]:bg-primary-soft/40"
                  >
                    <RadioGroupItem value="PICKUP" id="pickup" className="mt-0.5" />
                    <span className="min-w-0">
                      <span className="flex items-center gap-2 text-[13px] font-medium">
                        <Store className="size-4 text-primary" aria-hidden />
                        {t('store.pickup')}
                      </span>
                      <span className="mt-0.5 block text-[11.5px] text-muted-foreground">
                        {t('store.pickupHint', { minutes: pharmacy.avgPreparationMinutes })}
                      </span>
                    </span>
                  </label>
                )}
                {canDeliver && (
                  <label
                    htmlFor="delivery"
                    className="flex cursor-pointer items-start gap-3 rounded-lg border border-border bg-card p-3.5 has-[:checked]:border-primary has-[:checked]:bg-primary-soft/40"
                  >
                    <RadioGroupItem value="DELIVERY" id="delivery" className="mt-0.5" />
                    <span className="min-w-0">
                      <span className="flex items-center gap-2 text-[13px] font-medium">
                        <Truck className="size-4 text-primary" aria-hidden />
                        {t('store.delivery')}
                      </span>
                      <span className="mt-0.5 block text-[11.5px] text-muted-foreground">
                        {t('store.deliveryHint', { fee: formatMoney(pharmacy.deliveryFee, locale) })}
                      </span>
                    </span>
                  </label>
                )}
              </RadioGroup>
            </section>

            {fulfillment === 'DELIVERY' && (
              <Labeled label={t('checkout.address')} htmlFor="store-address">
                {addresses.data && addresses.data.length > 0 ? (
                  <Select value={selectedAddress} onValueChange={setAddressId}>
                    <SelectTrigger id="store-address" className="h-11">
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
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-warning/35 bg-warning-soft/60 px-3.5 py-3">
                    <span className="text-[12.5px]">{t('checkout.needAddress')}</span>
                    <Button asChild size="sm" variant="outline">
                      <Link href="/addresses">{t('addresses.add')}</Link>
                    </Button>
                  </div>
                )}
              </Labeled>
            )}

            <section>
              <p className="micro-label">{t('checkout.payment')}</p>
              <RadioGroup value={paymentMethod} onValueChange={setPaymentMethod} className="mt-2 gap-2">
                {[
                  ...PAYMENT_METHODS.filter(
                    (method) =>
                      method.value === 'CASH_ON_DELIVERY' ||
                      (method.value === 'MOCK_CARD'
                        ? Boolean(paymentConfig.data?.card)
                        : Boolean(paymentConfig.data?.wallet)),
                  ),
                  ...(transfer?.enabled
                    ? ([{ value: 'MANUAL_TRANSFER', labelKey: 'checkout.transfer', hintKey: 'checkout.transferHint' }] as const)
                    : []),
                ].map((method) => (
                  <label
                    key={method.value}
                    htmlFor={`store-${method.value}`}
                    className="flex cursor-pointer items-start gap-3 rounded-lg border border-border bg-card p-3.5 has-[:checked]:border-primary has-[:checked]:bg-primary-soft/40"
                  >
                    <RadioGroupItem value={method.value} id={`store-${method.value}`} className="mt-0.5" />
                    <span className="min-w-0">
                      <span className="text-[13px] font-medium">{t(method.labelKey)}</span>
                      <span className="mt-0.5 block text-[11.5px] leading-relaxed text-muted-foreground">{t(method.hintKey)}</span>
                    </span>
                  </label>
                ))}
              </RadioGroup>

              {paymentMethod === 'MANUAL_TRANSFER' && transfer?.enabled && (
                <div className="mt-2 rounded-md border border-border bg-muted/30 p-3">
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
            </section>

            <Labeled label={t('checkout.notes')} htmlFor="store-notes">
              <Textarea
                id="store-notes"
                rows={2}
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                maxLength={500}
                placeholder={t('store.notesPlaceholder')}
              />
            </Labeled>

            <dl className="space-y-1.5 rounded-lg border border-border bg-card p-4 text-[12.5px]">
              <div className="flex items-center justify-between">
                <dt className="text-muted-foreground">{t('checkout.items')}</dt>
                <dd><Money value={cartTotal} /></dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-muted-foreground">{t('checkout.deliveryFee')}</dt>
                <dd>{fulfillment === 'DELIVERY' ? <Money value={pharmacy.deliveryFee} /> : <span className="text-muted-foreground/60">—</span>}</dd>
              </div>
            </dl>

            {!pharmacy.isOpenNow && (
              <p className="rounded-md border border-warning/35 bg-warning-soft/60 px-3 py-2 text-[11.5px] leading-relaxed text-foreground/80">
                {t('store.closedWarning')}
              </p>
            )}

            {error && (
              <p className="rounded-md border border-destructive/30 bg-destructive-soft p-3 text-[12.5px] leading-relaxed text-destructive" role="alert">
                {error}
              </p>
            )}
          </div>

          <DialogFooter>
            <Button variant="ghost" onClick={() => setCheckoutOpen(false)}>
              {t('actions.cancel')}
            </Button>
            <Button onClick={() => void submit()} loading={placeOrder.isPending}>
              {placeOrder.isPending ? t('checkout.placing') : t('checkout.placeOrder')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PatientChrome>
  );
}

/** Backend refusals arrive in English; the store page answers in the patient's language. */
function storeErrorText(error: unknown): string {
  if (!(error instanceof ApiError)) return 'حصل خطأ غير متوقع. جرّب تاني.';
  const text = error.messages.join(' · ');
  if (/no longer listed/i.test(text)) return 'دوا في السلة خلص من الصيدلية. شيله وكمّل.';
  if (/delivery address is required/i.test(text)) return 'اختار عنوان توصيل الأول.';
  if (/does not deliver/i.test(text)) return 'الصيدلية دي مش بتوصل، اختار الاستلام من الصيدلية.';
  if (/does not take pickup/i.test(text)) return 'الصيدلية دي مش بتستقبل استلام، اختار التوصيل.';
  if (/prescription/i.test(text)) return 'في دوا محتاج روشتة في السلة. ارفع الروشتة الأول.';
  if (/Insufficient stock/i.test(text)) return 'الكمية المتاحة قلّت. جرّب كمية أقل.';
  return text;
}
