'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, LocateFixed, MapPin, Plus, Store } from 'lucide-react';
import { toast } from 'sonner';
import { ErrorState } from '@/components/common/states';
import { Money } from '@/components/common/money';
import { PatientChrome } from '@/components/layout/patient-chrome';
import { LeafletMap, type MapMarker } from '@/components/map/leaflet-map';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { addToBasket } from '@/lib/basket';
import { haversineKm, useDeviceLocation, type Coords } from '@/lib/geo';
import { useAddresses, useAvailability, useMedicine } from '@/lib/queries';
import { useI18n } from '@/lib/i18n';
import { formatPackSize } from '@/lib/format/pack';
import type { DictKey } from '@/lib/i18n';
import { formatMoney } from '@/lib/format/money';

export default function MedicineDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const { t, locale } = useI18n();
  const medicine = useMedicine(id);
  const availability = useAvailability(id);
  const addresses = useAddresses();
  const device = useDeviceLocation();

  /**
   * The distance reference: the device fix when the patient asks for it, and
   * otherwise the address they already saved. Without either, the list keeps the
   * server's order and shows no distances rather than inventing them.
   */
  const [origin, setOrigin] = useState<Coords | null>(null);
  useEffect(() => {
    if (device.coords) {
      setOrigin(device.coords);
      return;
    }
    const saved = (addresses.data ?? []).find((address) => address.isDefault) ?? addresses.data?.[0];
    if (saved) setOrigin({ lat: Number(saved.latitude), lng: Number(saved.longitude) });
  }, [device.coords, addresses.data]);

  const offers = useMemo(() => {
    const rows = (availability.data?.offers ?? []).map((offer) => {
      const lat = offer.pharmacy.latitude == null ? null : Number(offer.pharmacy.latitude);
      const lng = offer.pharmacy.longitude == null ? null : Number(offer.pharmacy.longitude);
      const km = origin && lat != null && lng != null && !Number.isNaN(lat) && !Number.isNaN(lng)
        ? haversineKm(origin, { lat, lng })
        : null;
      return { offer, km };
    });
    if (!origin) return rows;
    return rows.slice().sort((a, b) => {
      if (a.km == null && b.km == null) return 0;
      if (a.km == null) return 1;
      if (b.km == null) return -1;
      return a.km - b.km;
    });
  }, [availability.data, origin]);

  const nearestKm = offers.find((row) => row.km != null)?.km ?? null;

  const markers = useMemo<MapMarker[]>(
    () =>
      (availability.data?.offers ?? []).map((offer) => ({
        id: offer.inventoryId,
        lat: Number(offer.pharmacy.latitude),
        lng: Number(offer.pharmacy.longitude),
        label: offer.pharmacy.name,
        description: `${formatMoney(offer.price, locale)} · ${offer.availableQuantity} ${t('medicines.unitsAvailable')}`,
        tone: 'info',
      })),
    [availability.data, locale, t],
  );

  const specs = medicine.data
    ? [
        { label: t('medicines.ingredient'), value: medicine.data.activeIngredient },
        { label: t('medicines.form'), value: t(`form.${medicine.data.dosageForm}` as DictKey) },
        { label: t('medicines.packSize'), value: formatPackSize(medicine.data.packSize, locale) },
        { label: t('medicines.manufacturer'), value: medicine.data.manufacturer },
      ]
    : [];

  return (
    <PatientChrome>
      <div className="border-b border-border">
          <div className="shell py-6 md:py-10">
            <Link
              href="/medicines"
              className="inline-flex items-center gap-1.5 text-[12.5px] text-muted-foreground transition-colors hover:text-foreground"
            >
              <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden />
              {t('medicines.backToSearch')}
            </Link>

            {medicine.isLoading && (
              <div className="mt-6 space-y-3" aria-hidden="true">
                <Skeleton className="h-8 w-2/5" />
                <Skeleton className="h-4 w-1/3" />
              </div>
            )}

            {medicine.isError && (
              <div className="mt-6">
                <ErrorState error={medicine.error} onRetry={() => void medicine.refetch()} />
              </div>
            )}

            {medicine.data && (
              <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <h1 className="title-1" dir="auto">
                    {medicine.data.brandName}
                  </h1>
                  <p className="mt-2 text-[14px] text-muted-foreground" dir="auto">
                    <span className="font-medium text-foreground">{medicine.data.strength}</span>
                    {' · '}
                    {medicine.data.genericName}
                    {' · '}
                    {medicine.data.manufacturer}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <Badge variant={medicine.data.requiresPrescription ? 'warning' : 'secondary'}>
                    {medicine.data.requiresPrescription ? t('medicines.requiresRx') : t('medicines.otc')}
                  </Badge>
                  {medicine.data.requiresPrescription ? (
                    <Button asChild size="sm" variant="outline">
                      <Link href="/prescriptions/new">{t('medicines.uploadPrescription')}</Link>
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => {
                        addToBasket({
                          medicineId: medicine.data!.id,
                          label: `${medicine.data!.brandName} ${medicine.data!.strength}`.trim(),
                          requiresPrescription: false,
                        });
                        toast.success(t('medicines.addedToBasket', { name: medicine.data!.brandName }));
                      }}
                    >
                      <Plus />
                      {t('medicines.addToBasket')}
                    </Button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="shell grid gap-8 py-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] lg:gap-16">
          <div className="min-w-0 space-y-8">
            {specs.length > 0 && (
              <section aria-label={t('medicines.title')}>
                <dl className="grid gap-x-8 gap-y-4 rounded-lg bg-card px-5 py-5 shadow-sm sm:grid-cols-2">
                  {specs.map((spec) => (
                    <div key={spec.label} className="flex items-baseline justify-between gap-4 sm:block">
                      <dt className="text-[12px] text-muted-foreground">{spec.label}</dt>
                      <dd className="text-[14px] font-medium" dir="auto">
                        {spec.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>
            )}

            <section aria-labelledby="availability-heading">
              {/* The heading gets the row to itself; the count and the location
                  button sit under it, so nothing has to wrap to stay readable. */}
              <h2 id="availability-heading" className="title-2">
                {t('medicines.availability')}
              </h2>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                {availability.data ? (
                  <p className="text-[13px] text-muted-foreground">
                    <span className="numeric font-medium text-foreground">{availability.data.offers.length}</span>{' '}
                    {t('units.pharmacies')}
                  </p>
                ) : (
                  <span />
                )}
                <Button type="button" variant="outline" size="sm" onClick={device.request} loading={device.status === 'asking'}>
                  <LocateFixed />
                  {t('addresses.useMyLocation')}
                </Button>
              </div>

              {origin && (
                <p className="mt-3 text-[11.5px] text-muted-foreground">
                  {device.coords ? t('medicines.sortedByDevice') : t('medicines.sortedByAddress')}
                </p>
              )}
              {device.status === 'denied' && (
                <p className="mt-3 rounded-md border border-warning/30 bg-warning-soft px-3 py-2 text-[12px]">{t('addresses.locationBlocked')}</p>
              )}
              {(device.status === 'unavailable' || device.status === 'unsupported') && (
                <p className="mt-3 rounded-md border border-warning/30 bg-warning-soft px-3 py-2 text-[12px]">{t('addresses.locationUnavailable')}</p>
              )}
              {origin && nearestKm != null && nearestKm > 150 && (
                <p className="mt-3 rounded-md border border-warning/30 bg-warning-soft px-3 py-2 text-[12px]">{t('medicines.outsideArea')}</p>
              )}

              <div className="mt-5">
                {availability.isLoading && (
                  <div className="divide-y divide-border rounded-lg border border-border" aria-hidden="true">
                    {Array.from({ length: 3 }).map((_, index) => (
                      <div key={index} className="flex items-center justify-between gap-4 p-4">
                        <div className="space-y-2">
                          <Skeleton className="h-3.5 w-40" />
                          <Skeleton className="h-3 w-24" />
                        </div>
                        <Skeleton className="h-4 w-16" />
                      </div>
                    ))}
                  </div>
                )}

                {availability.isError && <ErrorState error={availability.error} onRetry={() => void availability.refetch()} />}

                {availability.data && availability.data.offers.length === 0 && (
                  <p className="rounded-lg border border-dashed border-border px-5 py-8 text-center text-[13px] text-muted-foreground">
                    {t('medicines.noOffers')}
                  </p>
                )}

                {availability.data && availability.data.offers.length > 0 && (
                  <ul className="space-y-2">
                    {offers.map(({ offer, km }) => (
                      <li
                        key={offer.inventoryId}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-card px-4 py-4 shadow-sm"
                      >
                        <div className="min-w-0">
                          <p className="flex items-center gap-2 text-[14px] font-medium">
                            <Store className="size-4 shrink-0 text-primary" aria-hidden />
                            <span className="truncate">{offer.pharmacy.name}</span>
                          </p>
                          <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[12px] text-muted-foreground">
                            <MapPin className="size-3 shrink-0" aria-hidden />
                            {[offer.pharmacy.district, offer.pharmacy.city].filter(Boolean).join(' · ')}
                            {km != null && (
                              <span className="numeric rounded-pill bg-primary-soft px-1.5 py-0.5 text-[11px] text-primary" dir="rtl">
                                {km < 1 ? t('medicines.distanceMeters', { m: Math.round(km * 1000) }) : t('medicines.distanceKm', { km: km.toFixed(1) })}
                              </span>
                            )}
                          </p>
                        </div>
                        <div className="flex items-center gap-3 text-end">
                          <div>
                            <p className="text-[14px] font-semibold">
                              <Money value={offer.price} />
                            </p>
                            <p className="text-[11.5px] text-muted-foreground">
                              <span className="numeric">{offer.availableQuantity}</span> {t('medicines.unitsAvailable')}
                            </p>
                          </div>
                          {/* The shortest honest path to a placed order: the pharmacy
                              that has it, with this medicine already in its basket. */}
                          {!medicine.data?.requiresPrescription && (
                            <Button asChild size="sm" variant="outline" className="shrink-0">
                              <Link href={`/store/${offer.pharmacy.id}?add=${id}`}>{t('medicines.orderFrom')}</Link>
                            </Button>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}

                {availability.data && (
                  <p className="mt-4 text-[11.5px] leading-relaxed text-muted-foreground">{t('medicines.disclaimer')}</p>
                )}
              </div>
            </section>
          </div>

          <aside className="min-w-0">
            <div className="sticky top-[84px]">
              <LeafletMap height={360} markers={markers} className="rounded-lg border border-border" />
              <p className="mt-3 text-[11.5px] leading-relaxed text-muted-foreground">{t('map.pharmacies')}</p>
            </div>
          </aside>
        </div>
    </PatientChrome>
  );
}
