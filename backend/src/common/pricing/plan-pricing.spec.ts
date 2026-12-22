import { FulfillmentMethod } from '@prisma/client';
import { pricePlan, PricedLine } from './plan-pricing';

const lines: PricedLine[] = [
  { pharmacyId: 'p1', medicineId: 'm1', quantity: 2, unitPrice: 47.5 },
  { pharmacyId: 'p1', medicineId: 'm2', quantity: 1, unitPrice: 30 },
];

const baseOptions = {
  fulfillmentMethod: FulfillmentMethod.DELIVERY,
  deliveryFeeByPharmacy: { p1: 25, p2: 30 },
  distanceKmByPharmacy: { p1: 2, p2: 5 },
  splitPenaltyPerExtraPharmacy: 20,
  timePenaltyPerMinute: 0.5,
  estimatedDeliveryMinutes: 45,
  transportationCostPerKm: 6,
};

describe('pricePlan', () => {
  it('adds medicine cost, delivery and the time penalty for a single pharmacy', () => {
    const priced = pricePlan(lines, baseOptions);
    expect(priced.medicineCost.toFixed(2)).toBe('125.00');
    expect(priced.deliveryCost.toFixed(2)).toBe('25.00');
    expect(priced.transportationCost.toFixed(2)).toBe('0.00');
    expect(priced.splitPenalty.toFixed(2)).toBe('0.00');
    expect(priced.timePenalty.toFixed(2)).toBe('22.50');
    expect(priced.totalCost.toFixed(2)).toBe('172.50');
    expect(priced.pharmacyCount).toBe(1);
  });

  it('charges the split penalty once per extra pharmacy and one delivery fee each', () => {
    const priced = pricePlan([...lines, { pharmacyId: 'p2', medicineId: 'm3', quantity: 1, unitPrice: 20 }], baseOptions);
    expect(priced.pharmacyCount).toBe(2);
    expect(priced.deliveryCost.toFixed(2)).toBe('55.00');
    expect(priced.splitPenalty.toFixed(2)).toBe('20.00');
    // 145 medicine + 55 delivery + 20 split penalty + 22.50 time penalty
    expect(priced.totalCost.toFixed(2)).toBe('242.50');
  });

  it('prices pickup as a round-trip travel cost and never adds delivery fees', () => {
    const priced = pricePlan(lines, { ...baseOptions, fulfillmentMethod: FulfillmentMethod.PICKUP });
    expect(priced.deliveryCost.toFixed(2)).toBe('0.00');
    // 2 km * 2 (round trip) * 6 EGP/km
    expect(priced.transportationCost.toFixed(2)).toBe('24.00');
    expect(priced.totalCost.toFixed(2)).toBe('171.50');
  });

  it('adds the uncertainty penalty for stock the optimizer could not confirm', () => {
    const priced = pricePlan(lines, { ...baseOptions, uncertaintyPenalty: 15, uncertainUnits: 3 });
    expect(priced.uncertaintyPenalty.toFixed(2)).toBe('15.00');
    expect(priced.uncertainUnits).toBe(3);
    expect(priced.totalCost.toFixed(2)).toBe('187.50');
  });

  it('rounds half up to piastres instead of drifting on floats', () => {
    const priced = pricePlan([{ pharmacyId: 'p1', medicineId: 'm1', quantity: 3, unitPrice: 0.335 }], {
      ...baseOptions,
      timePenaltyPerMinute: 0,
      estimatedDeliveryMinutes: 0,
    });
    expect(priced.lineTotals[0].unitPrice.toFixed(2)).toBe('0.34');
    expect(priced.lineTotals[0].lineTotal.toFixed(2)).toBe('1.02');
  });
});
