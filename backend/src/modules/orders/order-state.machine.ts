import { AllocationStatus, OrderStatus } from '@prisma/client';

/**
 * Legal order transitions. Anything not listed is rejected, so a pharmacy can
 * never jump from PROCESSING straight to COMPLETED, and a cancelled order can
 * never be revived.
 */
export const ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PENDING_CONFIRMATION: [
    OrderStatus.PHARMACY_CONFIRMATION,
    OrderStatus.RESERVED,
    OrderStatus.CANCELLED,
    OrderStatus.PARTIALLY_FULFILLED,
  ],
  PHARMACY_CONFIRMATION: [OrderStatus.RESERVED, OrderStatus.PARTIALLY_FULFILLED, OrderStatus.CANCELLED],
  RESERVED: [OrderStatus.PAYMENT_PENDING, OrderStatus.PROCESSING, OrderStatus.CANCELLED, OrderStatus.PARTIALLY_FULFILLED],
  PAYMENT_PENDING: [OrderStatus.PROCESSING, OrderStatus.CANCELLED],
  PROCESSING: [OrderStatus.READY_FOR_PICKUP, OrderStatus.OUT_FOR_DELIVERY, OrderStatus.CANCELLED, OrderStatus.PARTIALLY_FULFILLED],
  READY_FOR_PICKUP: [OrderStatus.COMPLETED, OrderStatus.CANCELLED],
  OUT_FOR_DELIVERY: [OrderStatus.COMPLETED, OrderStatus.PARTIALLY_FULFILLED],
  COMPLETED: [],
  CANCELLED: [],
  PARTIALLY_FULFILLED: [OrderStatus.COMPLETED, OrderStatus.CANCELLED],
};

export const TERMINAL_ORDER_STATUSES: OrderStatus[] = [OrderStatus.COMPLETED, OrderStatus.CANCELLED];

/** Statuses from which a patient may still cancel without a pharmacy involved. */
export const PATIENT_CANCELLABLE_STATUSES: OrderStatus[] = [
  OrderStatus.PENDING_CONFIRMATION,
  OrderStatus.PHARMACY_CONFIRMATION,
  OrderStatus.RESERVED,
  OrderStatus.PAYMENT_PENDING,
];

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  if (from === to) return false;
  return (ORDER_TRANSITIONS[from] ?? []).includes(to);
}

export function isTerminal(status: OrderStatus): boolean {
  return TERMINAL_ORDER_STATUSES.includes(status);
}

export interface CancellationDecision {
  allowed: boolean;
  reason?: string;
}

/**
 * Patient cancellation rule: only before preparation starts, and only inside the
 * configured window after the order was placed. Once a pharmacy has begun
 * processing, cancellation needs the pharmacy's rejection instead.
 */
export function canPatientCancel(
  status: OrderStatus,
  placedAt: Date,
  windowMinutes: number,
  now: Date = new Date(),
): CancellationDecision {
  if (isTerminal(status)) return { allowed: false, reason: `The order is already ${status}` };
  if (!PATIENT_CANCELLABLE_STATUSES.includes(status)) {
    return {
      allowed: false,
      reason: `The pharmacy has already started preparing this order (${status}). Ask the pharmacy to reject it instead.`,
    };
  }
  const minutesSincePlaced = (now.getTime() - placedAt.getTime()) / 60_000;
  if (minutesSincePlaced > windowMinutes) {
    return {
      allowed: false,
      reason: `Orders can only be cancelled within ${windowMinutes} minutes of placing them.`,
    };
  }
  return { allowed: true };
}

/**
 * Derives the order status from its pharmacy allocations: all rejected means the
 * order is dead, some rejected means it is partially fulfilled, all confirmed
 * means the order is reserved.
 */
export function deriveStatusFromAllocations(allocations: { status: AllocationStatus }[]): OrderStatus {
  if (allocations.length === 0) return OrderStatus.PENDING_CONFIRMATION;
  const rejected = allocations.filter((a) => a.status === AllocationStatus.REJECTED).length;
  const confirmed = allocations.filter((a) => a.status !== AllocationStatus.REJECTED && a.status !== AllocationStatus.PENDING_CONFIRMATION).length;

  if (rejected === allocations.length) return OrderStatus.CANCELLED;
  if (confirmed === 0) return OrderStatus.PENDING_CONFIRMATION;
  if (rejected > 0) return OrderStatus.PARTIALLY_FULFILLED;
  if (confirmed === allocations.length) return OrderStatus.RESERVED;
  return OrderStatus.PHARMACY_CONFIRMATION;
}

/** Which order status a pharmacy status update maps to for a single allocation. */
export function allocationStatusForOrderStatus(status: OrderStatus): AllocationStatus | null {
  switch (status) {
    case OrderStatus.PROCESSING:
      return AllocationStatus.CONFIRMED;
    case OrderStatus.READY_FOR_PICKUP:
    case OrderStatus.OUT_FOR_DELIVERY:
      return AllocationStatus.READY;
    case OrderStatus.COMPLETED:
      return AllocationStatus.FULFILLED;
    case OrderStatus.CANCELLED:
      return AllocationStatus.CANCELLED;
    default:
      return null;
  }
}

/**
 * Shortest legal path between two order statuses, or null when the target is
 * unreachable. Used when a pharmacy advances an order by several steps at once
 * (for example "ready" straight from "reserved").
 */
export function findTransitionPath(from: OrderStatus, to: OrderStatus): OrderStatus[] | null {
  if (from === to) return [from];
  const queue: { status: OrderStatus; path: OrderStatus[] }[] = [{ status: from, path: [from] }];
  const visited = new Set<OrderStatus>([from]);

  while (queue.length > 0) {
    const current = queue.shift() as { status: OrderStatus; path: OrderStatus[] };
    for (const next of ORDER_TRANSITIONS[current.status] ?? []) {
      if (visited.has(next)) continue;
      const path = [...current.path, next];
      if (next === to) return path;
      visited.add(next);
      queue.push({ status: next, path });
    }
  }
  return null;
}
