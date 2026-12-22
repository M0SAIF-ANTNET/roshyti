import { OptimizationPriority, PlanKind } from '@prisma/client';

/**
 * Wire contract with the Python optimization service.
 * See docs/optimization-contract.md - keep both in sync.
 */

export type SolverPriority = 'cost' | 'speed' | 'balanced';
export type SolverStrategy = 'min_cost' | 'min_time' | 'min_pharmacies';
export type SolverStatus = 'optimal' | 'infeasible';

export interface SolverItem {
  /** Absent for a direct over-the-counter basket, which has no prescription item. */
  prescriptionItemId?: string;
  medicineId: string;
  medicineName: string;
  quantity: number;
}

export interface SolverInventoryLine {
  medicineId: string;
  unitPrice: number;
  availableQuantity: number;
}

export interface SolverPharmacy {
  pharmacyId: string;
  name: string;
  lat: number;
  lon: number;
  deliveryFee: number;
  estimatedDeliveryMinutes: number;
  confirmed: boolean;
  openNow: boolean;
  inventory: SolverInventoryLine[];
}

export interface SolverWeights {
  splitPenalty?: number;
  timePenaltyPerMinute?: number;
  transportPerKm?: number;
  uncertaintyPerUnit?: number;
}

export interface SolverRequest {
  priority: SolverPriority;
  maxDeliveryMinutes?: number;
  deliveryAddress: { lat: number; lon: number };
  items: SolverItem[];
  pharmacies: SolverPharmacy[];
  weights?: SolverWeights;
  timeLimitSeconds?: number;
}

export interface SolverAllocationItem {
  medicineId: string;
  medicineName: string;
  quantity: number;
  unitPrice: number;
}

export interface SolverAllocation {
  pharmacyId: string;
  pharmacyName: string;
  lat: number;
  lon: number;
  medicineSubtotal: number;
  deliveryFee: number;
  distanceKm: number;
  confirmed: boolean;
  estimatedDeliveryMinutes: number;
  items: SolverAllocationItem[];
}

export interface SolverPlan {
  strategy: SolverStrategy;
  medicineCost: number;
  deliveryCost: number;
  transportationCost: number;
  splitPenalty: number;
  timePenalty: number;
  uncertaintyPenalty: number;
  totalCost: number;
  pharmaciesUsed: number;
  estimatedDeliveryMinutes: number;
  uncertainUnits: number;
  allocations: SolverAllocation[];
  unfulfilled: { medicineId: string; medicineName: string; missingQuantity: number }[];
  explanation: string;
}

export interface SolverMissingItem {
  medicineId: string;
  medicineName: string;
  required: number;
  available: number;
}

export interface SolverDiagnostics {
  eligiblePharmacies?: number;
  excluded?: { pharmacyId: string; reason: string }[];
  solverStatus?: string;
  provenOptimal?: boolean;
  solveTimeMs?: number;
  weights?: Record<string, number>;
}

export interface SolverResponse {
  status: SolverStatus;
  plans: SolverPlan[];
  missing: SolverMissingItem[];
  reason?: string;
  nextSteps?: unknown[];
  diagnostics?: SolverDiagnostics;
}

export const PRIORITY_TO_SOLVER: Record<OptimizationPriority, SolverPriority> = {
  LOWEST_COST: 'cost',
  FASTEST: 'speed',
  MINIMUM_PHARMACIES: 'balanced',
  BALANCED: 'balanced',
};

export const STRATEGY_TO_PLAN_KIND: Record<SolverStrategy, PlanKind> = {
  min_cost: PlanKind.LOWEST_COST,
  min_time: PlanKind.FASTEST,
  min_pharmacies: PlanKind.MINIMUM_PHARMACIES,
};

export const PLAN_KIND_ORDER: PlanKind[] = [
  PlanKind.LOWEST_COST,
  PlanKind.FASTEST,
  PlanKind.MINIMUM_PHARMACIES,
];
