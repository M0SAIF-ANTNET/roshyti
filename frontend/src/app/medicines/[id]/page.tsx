'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMemo } from 'react';
import { ArrowLeft, MapPin, Plus, Store } from 'lucide-react';
import { toast } from 'sonner';
import { ErrorState } from '@/components/common/states';
import { Money } from '@/components/common/money';
import { PatientChrome } from '@/components/layout/patient-chrome';
import { LeafletMap, type MapMarker } from '@/components/map/leaflet-map';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { addToBasket } from '@/lib/basket';
import { useAvailability, useMedicine } from '@/lib/queries';
import { useI18n } from '@/lib/i18n';
import { formatMoney } from '@/lib/format/money';

export default function MedicineDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const { t, locale } = useI18n();
  const medicine = useMedicine(id);
  const availability = useAvailability(id);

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
        { label: t('medicines.form'), value: medicine.data.dosageForm },
        { label: t('medicines.packSize'), value: medicine.data.packSize },
        { label: t('medicines.manufacturer'), value: medicine.data.manufacturer },
      ]
    : [];

  return (
    <PatientChrome>
      <div className="border-b border-border">
          <div className="shell py-8 md:py-12">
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
                  <h1 className="title-1">
                    {medicine.data.brandName}
                    <span className="ms-2 font-normal text-muted-foreground">{medicine.data.strength}</span>
                  </h1>
                  <p className="mt-2 text-[13.5px] text-muted-foreground">
                    {medicine.data.genericName} · {medicine.data.manufacturer}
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

        <div className="shell grid gap-12 py-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] lg:gap-16">
          <div className="min-w-0 space-y-12">
            {specs.length > 0 && (
              <section aria-label={t('medicines.title')}>
                <dl className="grid gap-x-8 gap-y-5 border-t border-border pt-6 sm:grid-cols-2">
                  {specs.map((spec) => (
                    <div key={spec.label}>
                      <dt className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">{spec.label}</dt>
                      <dd className="mt-1.5 text-[14px]">{spec.value}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            )}

            <section aria-labelledby="availability-heading">
              <div className="flex items-end justify-between gap-4">
                <h2 id="availability-heading" className="title-2">
                  {t('medicines.availability')}
                </h2>
                {availability.data && (
                  <p className="text-[12px] text-muted-foreground">
                    <span className="numeric">{availability.data.offers.length}</span> {t('units.pharmacies')}
                  </p>
                )}
              </div>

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
                  <ul className="divide-y divide-border border-y border-border">
                    {availability.data.offers.map((offer) => (
                      <li key={offer.inventoryId} className="flex flex-wrap items-center justify-between gap-3 py-4">
                        <div className="min-w-0">
                          <p className="flex items-center gap-2 text-[14px] font-medium">
                            <Store className="size-4 shrink-0 text-primary" aria-hidden />
                            <span className="truncate">{offer.pharmacy.name}</span>
                          </p>
                          <p className="mt-0.5 flex items-center gap-1.5 text-[12px] text-muted-foreground">
                            <MapPin className="size-3 shrink-0" aria-hidden />
                            {[offer.pharmacy.district, offer.pharmacy.city].filter(Boolean).join(' · ')}
                          </p>
                        </div>
                        <div className="text-end">
                          <p className="text-[14px] font-semibold">
                            <Money value={offer.price} />
                          </p>
                          <p className="text-[11.5px] text-muted-foreground">
                            <span className="numeric">{offer.availableQuantity}</span> {t('medicines.unitsAvailable')}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}

                {availability.data && <p className="mt-4 text-[11.5px] leading-relaxed text-muted-foreground">{availability.data.disclaimer}</p>}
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
