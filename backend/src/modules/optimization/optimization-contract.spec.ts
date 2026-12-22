import { OptimizationPriority, PlanKind } from '@prisma/client';
import { PRIORITY_TO_SOLVER, STRATEGY_TO_PLAN_KIND, PLAN_KIND_ORDER } from './optimization-contract';

describe('optimization contract mapping', () => {
  it('maps every backend priority onto a solver priority', () => {
    expect(PRIORITY_TO_SOLVER[OptimizationPriority.LOWEST_COST]).toBe('cost');
    expect(PRIORITY_TO_SOLVER[OptimizationPriority.FASTEST]).toBe('speed');
    expect(PRIORITY_TO_SOLVER[OptimizationPriority.MINIMUM_PHARMACIES]).toBe('balanced');
    expect(PRIORITY_TO_SOLVER[OptimizationPriority.BALANCED]).toBe('balanced');
    expect(Object.keys(PRIORITY_TO_SOLVER)).toHaveLength(4);
  });

  it('maps every solver strategy onto a stored plan kind', () => {
    expect(STRATEGY_TO_PLAN_KIND.min_cost).toBe(PlanKind.LOWEST_COST);
    expect(STRATEGY_TO_PLAN_KIND.min_time).toBe(PlanKind.FASTEST);
    expect(STRATEGY_TO_PLAN_KIND.min_pharmacies).toBe(PlanKind.MINIMUM_PHARMACIES);
    expect(PLAN_KIND_ORDER).toEqual([PlanKind.LOWEST_COST, PlanKind.FASTEST, PlanKind.MINIMUM_PHARMACIES]);
  });
});
