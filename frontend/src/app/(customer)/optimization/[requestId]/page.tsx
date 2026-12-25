'use client';

import { useParams, useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { AlertTriangle, ArrowRight, Clock, Store } from 'lucide-react';
import { ErrorState, PageHeader } from '@/components/common/states';
import { PlanCard, cheapestPlanId, fastestPlanId } from '@/components/plans/plan-card';
import { LeafletMap, type MapMarker } from '@/components/map/leaflet-map';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useAddresses, useOptimizationRequest, usePlan } from '@/lib/queries';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { FulfillmentPlan } from '@/lib/api/types';
import type { MissingItem } from '@/lib/api/types';

export default function OptimizationPage() {
  const params = useParams<{ requestId: string }>();
  const requestId = params.requestId;
  const { t } = useI18n();
  const router = useRouter();
  const query = useOptimizationRequest(requestId);
  const addresses = useAddresses();
  const [focusPlanId, setFocusPlanId] = useState<string | null>(null);
  const focusedPlan = usePlan(focusPlanId);

  const plans = query.data?.plans ?? [];
  const cheapest = cheapestPlanId(plans);
  const fastest = fastestPlanId(plans);
  const activePlan = focusPlanId ?? plans[0]?.id ?? null;

  const markers = useMemo<MapMarker[]>(() => {
    const items = focusedPlan.data?.items ?? [];
    const byPharmacy = new Map<string, MapMarker>();
    for (const item of items) {
      const pharmacy = item.pharmacy;
      if (!pharmacy?.latitude || !pharmacy?.longitude) continue;
      if (byPharmacy.has(pharmacy.id)) continue;
      byPharmacy.set(pharmacy.id, {
        id: pharmacy.id,
        lat: Number(pharmacy.latitude),
        lng: Number(pharmacy.longitude),
        label: pharmacy.name,
        description: pharmacy.city,
        tone: 'primary',
      });
    }
    return [...byPharmacy.values()];
  }, [focusedPlan.data]);

  const address = addresses.data?.find((item) => item.id === query.data?.addressId);
  const addressMarker = address ? { lat: Number(address.latitude), lng: Number(address.longitude) } : null;

  if (query.isLoading) {
    return (
      <div className="space-y-6">
        <div className="space-y-3">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-8 w-1/3" />
          <Skeleton className="h-4 w-1/2" />
        </div>
        <div className="grid gap-4 lg:grid-cols-3">
          <Skeleton className="h-96" />
          <Skeleton className="h-96" />
          <Skeleton className="h-96" />
        </div>
      </div>
    );
  }
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  if (!query.data) return null;

  const request = query.data;
  const missing = (request.responsePayload as { missing?: MissingItem[] } | null)?.missing ?? [];

  /**
   * Two numbers, kept apart on purpose: the solver's own compute time, and how
   * much of the round trip was the container waking up. Showing only the round
   * trip made a 30 ms solve read as "computed in 3.6 s".
   */
  const computeMs = request.solverMeta?.solveTimeMs ?? null;
  const roundTripMs = request.durationMs ?? null;
  const startupMs =
    computeMs != null && roundTripMs != null && roundTripMs - computeMs > 1000
      ? roundTripMs - computeMs
      : null;

  /**
   * The three priorities can land on the same allocation (one pharmacy is
   * cheapest, fastest and fewest at once). Three identical cards would look like
   * three choices, so they collapse into one with a line saying why.
   */
  const sameAllocation = (a: FulfillmentPlan, b: FulfillmentPlan) =>
    a.totalCost === b.totalCost &&
    a.estimatedDeliveryMinutes === b.estimatedDeliveryMinutes &&
    a.pharmacyCount === b.pharmacyCount;
  const firstPlan: FulfillmentPlan | undefined = plans[0];
  const identicalPlans =
    plans.length > 1 && firstPlan !== undefined && plans.every((plan) => sameAllocation(plan, firstPlan));
  const shownPlans = identicalPlans ? plans.slice(0, 1) : plans;

  return (
    <div className="space-y-10">
      <PageHeader
        eyebrow={request.prescriptionId ? t('prescriptions.title') : t('nav.basket')}
        title={t('optimization.title')}
        subtitle={t('optimization.subtitle')}
        actions={
          request.prescriptionId ? (
            <Button variant="outline" size="sm" onClick={() => router.push(`/prescriptions/${request.prescriptionId}`)}>
              {request.prescriptionId ? t('prescriptions.title') : t('nav.basket')}
              <ArrowRight className="rtl:rotate-180" aria-hidden />
            </Button>
          ) : (
            <Button variant="outline" size="sm" onClick={() => router.push('/basket')}>
              {t('basket.title')}
              <ArrowRight className="rtl:rotate-180" aria-hidden />
            </Button>
          )
        }
      />

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[12px] text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <Store className="size-3.5" aria-hidden />
          {t(`status.FULFILLMENT.${request.fulfillmentMethod}` as const)}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Clock className="size-3.5" aria-hidden />
          {t(`optimization.priority.${request.priority}` as const)}
        </span>
        {computeMs != null ? (
          <span className="inline-flex items-center gap-1.5">
            {t('optimization.duration')}{' '}
            <span className="numeric" dir="ltr">
              {computeMs} ms
            </span>
            {startupMs != null && (
              <span className="text-[11px] text-muted-foreground">
                ({t('optimization.startupNote', { ms: startupMs })})
              </span>
            )}
          </span>
        ) : (
          roundTripMs != null && (
            <span className="inline-flex items-center gap-1.5">
              {t('optimization.totalTime')}{' '}
              <span className="numeric" dir="ltr">
                {roundTripMs} ms
              </span>
            </span>
          )
        )}
      </div>

      {(request.status === 'INFEASIBLE' || request.status === 'FAILED') && (
        <section className="rounded-lg border border-warning/35 bg-warning-soft/60 p-6" role="status">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
            <div className="min-w-0 flex-1">
              <h2 className="text-[14px] font-semibold text-foreground">{t('optimization.infeasibleTitle')}</h2>
              <p className="mt-1.5 text-[13px] leading-relaxed text-foreground/75">
                {request.errorMessage || t('optimization.infeasibleBody')}
              </p>

              {missing.length > 0 && (
                <div className="mt-4">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                    {t('optimization.missing')}
                  </p>
                  <ul className="mt-2 divide-y divide-border/70 border-t border-border/70">
                    {missing.map((item) => (
                      <li key={item.medicineId} className="flex items-center justify-between gap-3 py-2 text-[12.5px]">
                        <span className="truncate">{item.medicineName}</span>
                        <span className="numeric shrink-0 text-muted-foreground">
                          {item.available} / {item.required}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <Button
                variant="outline"
                size="sm"
                className="mt-5"
                onClick={() => router.push(request.prescriptionId ? `/prescriptions/${request.prescriptionId}` : '/basket')}
              >
                {t('optimization.requestNew')}
              </Button>
            </div>
          </div>
        </section>
      )}

      {request.status === 'SUCCEEDED' && plans.length === 0 && (
        <p className="rounded-lg border border-dashed border-border px-6 py-10 text-center text-[13px] text-muted-foreground">
          {t('optimization.noPlansBody')}
        </p>
      )}

      {plans.length > 0 && (
        <section aria-labelledby="plans-heading">
          <div className="flex items-center justify-between gap-4 border-b border-border pb-3">
            <p id="plans-heading" className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              {t('optimization.plansTitle')}
            </p>
            <p className="hidden text-[12px] text-muted-foreground sm:block">{t('optimization.plansHint')}</p>
          </div>
          {identicalPlans && (
            <p className="mt-4 rounded-md border border-info/30 bg-info-soft px-3.5 py-2.5 text-[12.5px] leading-relaxed text-foreground/80">
              {t('optimization.plansIdentical')}
            </p>
          )}
          <div className={cn('mt-6 grid items-stretch gap-5', shownPlans.length > 1 && 'lg:grid-cols-3')}>
            {shownPlans.map((plan) => (
              <PlanCard
                key={plan.id}
                plan={plan}
                cheapest={plan.id === cheapest}
                fastest={plan.id === fastest}
                onFocus={() => setFocusPlanId(plan.id)}
                onChoose={() => router.push(`/checkout/${plan.id}`)}
              />
            ))}
          </div>
        </section>
      )}

      {activePlan && (
        <section aria-labelledby="map-heading">
          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border pb-3">
            <h2 id="map-heading" className="title-2">
              {t('optimization.mapTitle')}
            </h2>
            <p className="text-[12px] text-muted-foreground">{t('optimization.mapHint')}</p>
          </div>

          <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]">
            <div className="overflow-hidden rounded-lg border border-border">
              {markers.length === 0 && !focusedPlan.isLoading ? (
                <p className="px-6 py-16 text-center text-[13px] text-muted-foreground">{t('medicines.noOffers')}</p>
              ) : (
                <LeafletMap
                  height={400}
                  className="rounded-none border-0"
                  markers={markers}
                  selected={addressMarker}
                  center={addressMarker ?? (markers[0] ? { lat: markers[0].lat, lng: markers[0].lng } : undefined)}
                />
              )}
            </div>

            <aside className="rounded-lg border border-border bg-card p-5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                {t('optimization.pharmacies')}
              </p>
              {focusedPlan.isLoading && <Skeleton className="mt-3 h-16 w-full" />}
              <ul className="mt-3 space-y-3">
                {markers.map((marker, index) => (
                  <li key={marker.id} className="flex items-start gap-3">
                    <span className="numeric mt-0.5 grid size-5 shrink-0 place-items-center rounded-pill bg-primary-soft text-[10px] font-semibold text-primary">
                      {index + 1}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-[13px] font-medium">{marker.label}</span>
                      {marker.description && <span className="block text-[11.5px] text-muted-foreground">{marker.description}</span>}
                    </span>
                  </li>
                ))}
              </ul>
              {address && (
                <div className="mt-5 border-t border-border pt-3">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                    {t('map.yourAddress')}
                  </p>
                  <p className="mt-1.5 text-[12.5px] leading-relaxed">{address.label}</p>
                  <p className="text-[11.5px] text-muted-foreground">
                    {address.line1}, {address.city}
                  </p>
                </div>
              )}
            </aside>
          </div>
        </section>
      )}
    </div>
  );
}
