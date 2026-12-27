'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { Plus, Search, ShoppingBasket, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { EmptyState, Labeled, PageHeader } from '@/components/common/states';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ApiError } from '@/lib/api/base';
import type { BlockingMedicine, Medicine } from '@/lib/api/types';
import { useAddresses, useCreateOptimization, useMedicines } from '@/lib/queries';
import { useI18n } from '@/lib/i18n';
import { formatPackSize } from '@/lib/format/pack';

const STORAGE_KEY = 'roshyti.basket';

interface BasketItem {
  medicineId: string;
  quantity: number;
  label: string;
  requiresPrescription: boolean;
}

function readBasket(): BasketItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as BasketItem[]) : [];
  } catch {
    return [];
  }
}

/**
 * Over-the-counter purchase: a basket straight from the catalogue, then the
 * same optimizer and the same checkout a prescription uses.
 *
 * A prescription-only medicine is allowed into the basket, because hiding the
 * refusal would be a lie about what the platform does: the server names the
 * blocking medicines, and the patient can drop them in one action.
 */
export default function BasketPage() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const [items, setItems] = useState<BasketItem[]>([]);
  const [ready, setReady] = useState(false);
  const [term, setTerm] = useState('');
  const [fulfillment, setFulfillment] = useState<'DELIVERY' | 'PICKUP'>('PICKUP');
  const [addressId, setAddressId] = useState('');
  const [priority, setPriority] = useState('LOWEST_COST');
  const [blocking, setBlocking] = useState<BlockingMedicine[]>([]);
  const [error, setError] = useState<string | null>(null);

  const addresses = useAddresses();
  const params = useMemo(() => ({ q: term.trim(), limit: 6, page: 1 }), [term]);
  const search = useMedicines(params);
  const results = term.trim().length >= 2 ? (search.data?.data ?? []) : [];
  const create = useCreateOptimization();

  useEffect(() => {
    setItems(readBasket());
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  }, [items, ready]);

  const add = (medicine: Medicine) => {
    setBlocking([]);
    setItems((current) => {
      const existing = current.find((item) => item.medicineId === medicine.id);
      if (existing) {
        return current.map((item) =>
          item.medicineId === medicine.id ? { ...item, quantity: Math.min(99, item.quantity + 1) } : item,
        );
      }
      return [
        ...current,
        {
          medicineId: medicine.id,
          quantity: 1,
          label: `${medicine.brandName} ${medicine.strength}`.trim(),
          requiresPrescription: medicine.requiresPrescription,
        },
      ];
    });
    toast.success(t('basket.added'));
  };

  const remove = (medicineId: string) => setItems((current) => current.filter((item) => item.medicineId !== medicineId));

  const setQuantity = (medicineId: string, quantity: number) =>
    setItems((current) =>
      current.map((item) => (item.medicineId === medicineId ? { ...item, quantity: Math.max(1, Math.min(99, quantity)) } : item)),
    );

  const compare = async () => {
    setError(null);
    setBlocking([]);
    if (items.length === 0) {
      setError(t('basket.needItems'));
      return;
    }
    if (fulfillment === 'DELIVERY' && !addressId) {
      setError(t('checkout.addressRequired'));
      return;
    }
    try {
      const result = await create.mutateAsync({
        items: items.map((item) => ({ medicineId: item.medicineId, quantity: item.quantity })),
        fulfillmentMethod: fulfillment,
        addressId: addressId || undefined,
        priority,
      });
      router.push(`/optimization/${result.requestId}`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 400) {
        const medicines = err.body?.blockingMedicines ?? [];
        if (medicines.length > 0) {
          setBlocking(medicines);
          return;
        }
      }
      setError(err instanceof ApiError ? err.messages.join(' · ') : t('errors.unknown'));
    }
  };

  return (
    <div className="space-y-8 pb-20 lg:pb-0">
      <PageHeader
        eyebrow={t('basket.direct')}
        title={t('basket.title')}
        subtitle={t('basket.subtitle')}
        actions={
          items.length > 0 ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setItems([]);
                setBlocking([]);
                toast.success(t('basket.cleared'));
              }}
            >
              <Trash2 />
              {t('basket.clear')}
            </Button>
          ) : undefined
        }
      />

      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,19rem)]">
        <div className="space-y-8">
          <section aria-labelledby="catalogue-heading">
            <h2 id="catalogue-heading" className="title-3">
              {t('nav.medicines')}
            </h2>
            <div className="relative mt-4">
              <Search className="pointer-events-none absolute inset-y-0 start-3 my-auto size-4 text-muted-foreground" aria-hidden />
              <Input
                value={term}
                onChange={(event) => setTerm(event.target.value)}
                placeholder={t('medicines.searchPlaceholder')}
                className="ps-9"
                aria-label={t('nav.medicines')}
              />
            </div>

            {results.length > 0 && (
              <ul className="mt-3 space-y-2">
                {results.map((medicine) => (
                  <li key={medicine.id} className="flex flex-wrap items-center gap-3 rounded-lg bg-card px-4 py-3.5 shadow-sm">
                    <span className="min-w-0 flex-1">
                      {/* Two lines, not one: in an RTL page a Latin name cut to one
                          line loses its beginning, which is the brand. */}
                      <span className="line-clamp-2 text-[13.5px] font-medium" dir="auto">
                        {medicine.brandName} · {medicine.strength}
                      </span>
                      <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11.5px] text-muted-foreground">
                        {medicine.genericName} · {formatPackSize(medicine.packSize, locale)}
                        {medicine.requiresPrescription && <Badge variant="warning">{t('ocr.needsRx')}</Badge>}
                      </span>
                    </span>
                    <Button size="sm" variant="outline" onClick={() => add(medicine)}>
                      <Plus />
                      {t('basket.add')}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-2 text-[11.5px] leading-relaxed text-muted-foreground">{t('basket.otcOnly')}</p>
          </section>

          <section aria-labelledby="basket-heading">
            <div className="flex items-end justify-between gap-3">
              <h2 id="basket-heading" className="title-3">
                {t('basket.items')}
              </h2>
              <p className="numeric text-[11.5px] text-muted-foreground">{items.length}</p>
            </div>

            {items.length === 0 ? (
              <EmptyState
                className="mt-4"
                title={t('basket.empty')}
                body={t('basket.emptyHint')}
                icon={<ShoppingBasket className="size-5" aria-hidden />}
              />
            ) : (
              <ul className="mt-3 space-y-2">
                {items.map((item) => (
                  <li key={item.medicineId} className="flex flex-wrap items-center gap-3 rounded-lg bg-card px-4 py-3.5 shadow-sm">
                    <span className="min-w-0 flex-1">
                      <span className="block line-clamp-2 text-[13.5px] font-medium leading-snug">{item.label}</span>
                      {item.requiresPrescription && (
                        <Badge variant="warning" className="mt-1">
                          {t('ocr.needsRx')}
                        </Badge>
                      )}
                    </span>
                    <Input
                      type="number"
                      min={1}
                      max={99}
                      dir="ltr"
                      className="numeric w-20"
                      value={item.quantity}
                      aria-label={t('basket.quantity')}
                      onChange={(event) => setQuantity(item.medicineId, Number(event.target.value))}
                    />
                    <Button variant="ghost" size="icon" aria-label={t('basket.remove')} onClick={() => remove(item.medicineId)}>
                      <Trash2 />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {blocking.length > 0 && (
            <div className="rounded-lg border border-destructive/30 bg-destructive-soft p-4" role="alert">
              <p className="text-[13px] font-semibold text-destructive">{t('basket.rxBlocked')}</p>
              <p className="mt-1 text-[12px] leading-relaxed text-foreground/80">{t('basket.rxBlockedBody')}</p>
              <ul className="mt-2 space-y-1 text-[12.5px]">
                {blocking.map((medicine) => (
                  <li key={medicine.medicineId} className="flex items-center justify-between gap-3">
                    <span className="min-w-0 truncate">{medicine.name}</span>
                    <span className="shrink-0 text-[11px] text-muted-foreground">
                      {medicine.reason === 'PRESCRIPTION_REQUIRED' ? t('ocr.needsRx') : t('basket.rxBlocked')}
                    </span>
                  </li>
                ))}
              </ul>
              <Button
                size="sm"
                variant="outline"
                className="mt-3"
                onClick={() => {
                  const ids = new Set(blocking.map((medicine) => medicine.medicineId));
                  setItems((current) => current.filter((item) => !ids.has(item.medicineId)));
                  setBlocking([]);
                }}
              >
                {t('basket.removeBlocked')}
              </Button>
            </div>
          )}

          {error && (
            <p className="rounded-md border border-destructive/30 bg-destructive-soft p-3 text-[13px] text-destructive" role="alert">
              {error}
            </p>
          )}
        </div>

        <aside className="h-fit lg:sticky lg:top-[84px]">
          <div className="rounded-lg bg-card p-5 shadow-sm">
            <h2 className="title-3">{t('basket.compare')}</h2>

            <div className="mt-4 space-y-4">
              <Labeled label={t('optimization.fulfillment')} htmlFor="fulfillment">
                <Select value={fulfillment} onValueChange={(value) => setFulfillment(value as 'DELIVERY' | 'PICKUP')}>
                  <SelectTrigger id="fulfillment">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="PICKUP">{t('status.FULFILLMENT.PICKUP')}</SelectItem>
                    <SelectItem value="DELIVERY">{t('status.FULFILLMENT.DELIVERY')}</SelectItem>
                  </SelectContent>
                </Select>
              </Labeled>

              {fulfillment === 'DELIVERY' && (
                <Labeled label={t('optimization.address')} htmlFor="address">
                  <Select value={addressId} onValueChange={setAddressId}>
                    <SelectTrigger id="address">
                      <SelectValue placeholder={t('checkout.addressRequired')} />
                    </SelectTrigger>
                    <SelectContent>
                      {(addresses.data ?? []).map((address) => (
                        <SelectItem key={address.id} value={address.id}>
                          {address.label} — {address.line1}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {addresses.data && addresses.data.length === 0 && (
                    <p className="text-[12px] text-destructive">{t('checkout.needAddress')}</p>
                  )}
                </Labeled>
              )}

              <Labeled label={t('optimization.priority')} htmlFor="priority">
                <Select value={priority} onValueChange={setPriority}>
                  <SelectTrigger id="priority">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="LOWEST_COST">{t('optimization.priority.LOWEST_COST')}</SelectItem>
                    <SelectItem value="FASTEST">{t('optimization.priority.FASTEST')}</SelectItem>
                    <SelectItem value="MINIMUM_PHARMACIES">{t('optimization.priority.MINIMUM_PHARMACIES')}</SelectItem>
                    <SelectItem value="BALANCED">{t('optimization.priority.BALANCED')}</SelectItem>
                  </SelectContent>
                </Select>
              </Labeled>
            </div>

            <Button className="mt-5 hidden w-full lg:flex" size="lg" loading={create.isPending} onClick={() => void compare()}>
              {t('basket.compare')}
            </Button>
            <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">{t('basket.otcOnly')}</p>
          </div>
        </aside>
      </div>

      {items.length > 0 && (
        <div className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-30 border-t border-border bg-background px-4 py-3 shadow-[0_-8px_24px_-18px_rgba(6,17,13,0.45)] lg:hidden">
          <div className="mx-auto flex max-w-[560px] items-center gap-3">
            <p className="min-w-0 shrink-0 text-[12.5px] text-muted-foreground">
              <span className="numeric font-medium text-foreground">{items.length}</span> {t('basket.items')}
            </p>
            <Button className="w-full" size="lg" loading={create.isPending} onClick={() => void compare()}>
              {t('basket.compare')}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
