'use client';

import { Clock, MapPin, Store } from 'lucide-react';
import { Money } from '@/components/common/money';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n';
import type { FulfillmentPlan, PlanItem } from '@/lib/api/types';
import { compareMoney, isZeroMoney } from '@/lib/format/money';
import { cn } from '@/lib/utils';

function groupByPharmacy(items: PlanItem[]): { pharmacyId: string; name: string; city?: string; items: PlanItem[]; subtotal: string }[] {
  const groups = new Map<string, { pharmacyId: string; name: string; city?: string; items: PlanItem[] }>();
  for (const item of items) {
    const key = item.pharmacyId;
    if (!groups.has(key)) {
      groups.set(key, {
        pharmacyId: key,
        name: item.pharmacy?.name ?? key,
        city: item.pharmacy?.city,
        items: [],
      });
    }
    groups.get(key)?.items.push(item);
  }
  return [...groups.values()].map((group) => ({
    ...group,
    subtotal: group.items.reduce<string>((sum, item) => {
      // Line totals are decimal strings; add them through the BigInt helper.
      const [whole = '0', fraction = '00'] = sum.split('.');
      const [iWhole = '0', iFraction = '00'] = item.lineTotal.split('.');
      const total = BigInt(whole) * 100n + BigInt(fraction) + BigInt(iWhole) * 100n + BigInt(iFraction);
      return `${total / 100n}.${(total % 100n).toString().padStart(2, '0')}`;
    }, '0.00'),
  }));
}

/**
 * One plan, as a column you can compare against its neighbours.
 *
 * The total is the only large number on the card; the cost lines beneath it are
 * the backend's own arithmetic, printed as they arrive. The recommended column
 * is marked with a hairline and a word, not a filled badge, so the three columns
 * stay visually equal.
 */
export function PlanCard({
  plan,
  cheapest,
  fastest,
  onChoose,
  onFocus,
  disabled,
}: {
  plan: FulfillmentPlan;
  cheapest: boolean;
  fastest: boolean;
  onChoose: () => void;
  onFocus?: () => void;
  disabled?: boolean;
}) {
  const { t } = useI18n();
  const groups = groupByPharmacy(plan.items);
  const unfulfilled = plan.unfulfilledItems ?? [];

  const rows: { label: string; value: string }[] = [
    { label: t('optimization.medicineCost'), value: plan.totalMedicineCost },
    { label: t('optimization.deliveryCost'), value: plan.totalDeliveryCost },
    { label: t('optimization.transportationCost'), value: plan.totalTransportationCost },
    { label: t('optimization.splitPenalty'), value: plan.splitPenalty },
    { label: t('optimization.timePenalty'), value: plan.timePenalty },
  ];
  if (!isZeroMoney(plan.uncertaintyPenalty)) {
    rows.push({ label: t('optimization.uncertaintyPenalty'), value: plan.uncertaintyPenalty });
  }

  const label = cheapest
    ? t('optimization.planKind.LOWEST_COST')
    : fastest
      ? t('optimization.planKind.FASTEST')
      : t(`optimization.planKind.${plan.kind}` as const);

  return (
    <article
      className={cn(
        'flex h-full flex-col rounded-lg border bg-card p-6 transition-colors duration-200',
        cheapest ? 'border-primary/45 ring-1 ring-primary/15' : 'border-border',
      )}
      onMouseEnter={onFocus}
      onFocus={onFocus}
    >
      <header className="flex items-start justify-between gap-3">
        <h3 className="text-[12px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">{label}</h3>
        {cheapest && (
          <span className="shrink-0 rounded-pill bg-primary-soft px-2 py-0.5 text-[10.5px] font-medium text-primary">
            {t('optimization.bestFit')}
          </span>
        )}
      </header>

      <p className="mt-4 text-[2rem] font-semibold leading-none tracking-tight">
        <Money value={plan.totalCost} />
      </p>
      <p className="mt-1.5 text-[11.5px] text-muted-foreground">{t('optimization.total')}</p>

      <dl className="mt-5 grid grid-cols-2 gap-3 border-y border-border py-3">
        <div>
          <dt className="flex items-center gap-1.5 text-[10.5px] uppercase tracking-[0.1em] text-muted-foreground">
            <Store className="size-3" aria-hidden />
            {t('optimization.pharmacies')}
          </dt>
          <dd className="numeric mt-1 text-[15px] font-medium">{plan.pharmacyCount}</dd>
        </div>
        <div>
          <dt className="flex items-center gap-1.5 text-[10.5px] uppercase tracking-[0.1em] text-muted-foreground">
            <Clock className="size-3" aria-hidden />
            {t('optimization.deliveryEstimate')}
          </dt>
          <dd className="mt-1 text-[15px] font-medium">
            <span className="numeric">{plan.estimatedDeliveryMinutes}</span>{' '}
            <span className="text-[11px] font-normal text-muted-foreground">{t('units.minutes')}</span>
          </dd>
        </div>
      </dl>

      <dl className="mt-3 space-y-1.5 text-[12.5px]">
        {rows.map((row) => (
          <div key={row.label} className="flex items-center justify-between gap-2">
            <dt className="text-muted-foreground">{row.label}</dt>
            <dd>
              <Money value={row.value} className={isZeroMoney(row.value) ? 'text-muted-foreground/70' : undefined} />
            </dd>
          </div>
        ))}
      </dl>

      <div className="mt-5 space-y-2.5">
        <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
          {t('optimization.pharmacies')}
        </p>
        <ul className="space-y-3">
          {groups.map((group) => (
            <li key={group.pharmacyId}>
              <div className="flex items-baseline justify-between gap-2">
                <p className="flex min-w-0 items-center gap-1.5 text-[13px] font-medium">
                  <MapPin className="size-3.5 shrink-0 text-primary" aria-hidden />
                  <span className="truncate">{group.name}</span>
                </p>
                <Money value={group.subtotal} className="shrink-0 text-[11.5px] text-muted-foreground" />
              </div>
              {group.city && <p className="ms-5 text-[11px] text-muted-foreground">{group.city}</p>}
              <ul className="ms-5 mt-1 space-y-0.5">
                {group.items.map((item) => (
                  <li key={item.id} className="flex items-baseline justify-between gap-2 text-[11.5px] text-muted-foreground">
                    <span className="truncate">
                      {item.medicine ? `${item.medicine.brandName} ${item.medicine.strength}` : item.medicineId} ×{' '}
                      <span className="numeric">{item.quantity}</span>
                    </span>
                    <Money value={item.lineTotal} className="shrink-0" />
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </div>

      {unfulfilled.length > 0 && (
        <div className="mt-4 rounded-md border border-warning/30 bg-warning-soft p-3 text-[11.5px]">
          <p className="font-medium text-warning">{t('optimization.unfulfilled')}</p>
          <ul className="mt-1 space-y-0.5 text-foreground/80">
            {unfulfilled.map((item) => (
              <li key={item.medicineId} className="flex items-baseline justify-between gap-2">
                <span className="truncate">{item.medicineName}</span>
                <span className="numeric shrink-0">{item.missingQuantity}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {plan.explanation && (
        <blockquote className="mt-4 border-s-2 border-primary/25 ps-3 text-[11.5px] leading-relaxed text-muted-foreground">
          <span className="mb-1 block text-[10.5px] font-semibold uppercase tracking-[0.1em] text-foreground/70">
            {t('optimization.explanation')}
          </span>
          {plan.explanation}
        </blockquote>
      )}

      <div className="mt-auto pt-5">
        <Button className="w-full" onClick={onChoose} disabled={disabled || !plan.isFeasible}>
          {t('optimization.choosePlan')}
        </Button>
      </div>
    </article>
  );
}

export function cheapestPlanId(plans: FulfillmentPlan[]): string | null {
  if (plans.length === 0) return null;
  return plans.reduce((best, plan) => (compareMoney(plan.totalCost, best.totalCost) < 0 ? plan : best), plans[0] as FulfillmentPlan).id;
}

export function fastestPlanId(plans: FulfillmentPlan[]): string | null {
  if (plans.length === 0) return null;
  return plans.reduce(
    (best, plan) => (plan.estimatedDeliveryMinutes < best.estimatedDeliveryMinutes ? plan : best),
    plans[0] as FulfillmentPlan,
  ).id;
}
