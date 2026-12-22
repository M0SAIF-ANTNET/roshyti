import { FulfillmentMethod } from '@prisma/client';
import { Money, ZERO, dec, round2, sumMoney } from '../utils/money';

export interface PricedLine {
  pharmacyId: string;
  medicineId: string;
  prescriptionItemId?: string | null;
  inventoryId?: string | null;
  quantity: number;
  unitPrice: number | string | Money;
}

export interface PricingOptions {
  fulfillmentMethod: FulfillmentMethod;
  /** Delivery fee charged by each pharmacy in the plan. */
  deliveryFeeByPharmacy: Record<string, number>;
  /** Distance from the patient to each pharmacy, in kilometres. */
  distanceKmByPharmacy: Record<string, number>;
  splitPenaltyPerExtraPharmacy: number;
  timePenaltyPerMinute: number;
  estimatedDeliveryMinutes: number;
  transportationCostPerKm: number;
  /** Penalty for stock the optimizer could not verify as confirmed. */
  uncertaintyPenalty?: number;
  uncertainUnits?: number;
}

export interface PricedPlan {
  lineTotals: { pharmacyId: string; medicineId: string; quantity: number; unitPrice: Money; lineTotal: Money }[];
  medicineCost: Money;
  deliveryCost: Money;
  transportationCost: Money;
  splitPenalty: Money;
  timePenalty: Money;
  uncertaintyPenalty: Money;
  uncertainUnits: number;
  totalCost: Money;
  pharmacyCount: number;
}

/**
 * The single source of truth for plan money in the backend.
 *
 * total = medicine cost
 *       + delivery fees (delivery orders only)
 *       + transportation cost (pickup orders: the patient travels, priced per km)
 *       + split penalty for every pharmacy beyond the first
 *       + time penalty for the estimated fulfilment minutes
 *
 * The optimization service optimises a comparable objective, but every number
 * that reaches a customer or an order is recomputed here from database prices.
 */
export function pricePlan(lines: PricedLine[], options: PricingOptions): PricedPlan {
  const lineTotals = lines.map((line) => {
    const unitPrice = round2(line.unitPrice);
    return {
      pharmacyId: line.pharmacyId,
      medicineId: line.medicineId,
      quantity: line.quantity,
      unitPrice,
      lineTotal: round2(unitPrice.times(line.quantity)),
    };
  });

  const medicineCost = sumMoney(lineTotals.map((line) => line.lineTotal));
  const pharmacyIds = [...new Set(lines.map((line) => line.pharmacyId))];
  const pharmacyCount = pharmacyIds.length;

  const deliveryCost =
    options.fulfillmentMethod === FulfillmentMethod.DELIVERY
      ? sumMoney(pharmacyIds.map((id) => options.deliveryFeeByPharmacy[id] ?? 0))
      : ZERO;

  const transportationCost =
    options.fulfillmentMethod === FulfillmentMethod.PICKUP
      ? round2(
          pharmacyIds.reduce((sum, id) => sum + (options.distanceKmByPharmacy[id] ?? 0) * 2 * options.transportationCostPerKm, 0),
        )
      : ZERO;

  const splitPenalty = round2(Math.max(0, pharmacyCount - 1) * options.splitPenaltyPerExtraPharmacy);
  const timePenalty = round2(options.timePenaltyPerMinute * Math.max(0, options.estimatedDeliveryMinutes));
  const uncertaintyPenalty = round2(options.uncertaintyPenalty ?? 0);
  const uncertainUnits = Math.max(0, Math.trunc(options.uncertainUnits ?? 0));

  const totalCost = round2(
    dec(medicineCost)
      .plus(deliveryCost)
      .plus(transportationCost)
      .plus(splitPenalty)
      .plus(timePenalty)
      .plus(uncertaintyPenalty),
  );

  return {
    lineTotals,
    medicineCost,
    deliveryCost,
    transportationCost,
    splitPenalty,
    timePenalty,
    uncertaintyPenalty,
    uncertainUnits,
    totalCost,
    pharmacyCount,
  };
}
