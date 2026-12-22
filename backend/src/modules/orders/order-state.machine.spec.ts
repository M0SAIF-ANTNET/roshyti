import { AllocationStatus, OrderStatus } from '@prisma/client';
import {
  canPatientCancel,
  canTransition,
  deriveStatusFromAllocations,
  findTransitionPath,
  isTerminal,
} from './order-state.machine';

describe('order state machine', () => {
  it('allows the documented forward path', () => {
    expect(canTransition(OrderStatus.PENDING_CONFIRMATION, OrderStatus.RESERVED)).toBe(true);
    expect(canTransition(OrderStatus.RESERVED, OrderStatus.PROCESSING)).toBe(true);
    expect(canTransition(OrderStatus.PROCESSING, OrderStatus.OUT_FOR_DELIVERY)).toBe(true);
    expect(canTransition(OrderStatus.OUT_FOR_DELIVERY, OrderStatus.COMPLETED)).toBe(true);
  });

  it('rejects skipping ahead and any move out of a terminal state', () => {
    expect(canTransition(OrderStatus.PENDING_CONFIRMATION, OrderStatus.COMPLETED)).toBe(false);
    expect(canTransition(OrderStatus.PROCESSING, OrderStatus.COMPLETED)).toBe(false);
    expect(canTransition(OrderStatus.CANCELLED, OrderStatus.PROCESSING)).toBe(false);
    expect(canTransition(OrderStatus.COMPLETED, OrderStatus.CANCELLED)).toBe(false);
    expect(canTransition(OrderStatus.RESERVED, OrderStatus.RESERVED)).toBe(false);
    expect(isTerminal(OrderStatus.COMPLETED)).toBe(true);
    expect(isTerminal(OrderStatus.PARTIALLY_FULFILLED)).toBe(false);
  });

  it('finds a multi-step path when a pharmacy advances by more than one state', () => {
    expect(findTransitionPath(OrderStatus.RESERVED, OrderStatus.READY_FOR_PICKUP)).toEqual([
      OrderStatus.RESERVED,
      OrderStatus.PROCESSING,
      OrderStatus.READY_FOR_PICKUP,
    ]);
    expect(findTransitionPath(OrderStatus.CANCELLED, OrderStatus.PROCESSING)).toBeNull();
  });

  it('lets a patient cancel only before preparation starts and inside the window', () => {
    const placed = new Date('2026-12-22T10:00:00Z');
    const insideWindow = new Date('2026-12-22T10:10:00Z');
    const outsideWindow = new Date('2026-12-22T11:00:00Z');

    expect(canPatientCancel(OrderStatus.PENDING_CONFIRMATION, placed, 30, insideWindow).allowed).toBe(true);
    expect(canPatientCancel(OrderStatus.RESERVED, placed, 30, insideWindow).allowed).toBe(true);
    expect(canPatientCancel(OrderStatus.PENDING_CONFIRMATION, placed, 30, outsideWindow).allowed).toBe(false);
    const processing = canPatientCancel(OrderStatus.PROCESSING, placed, 30, insideWindow);
    expect(processing.allowed).toBe(false);
    expect(processing.reason).toMatch(/already started/);
  });

  it('derives the order status from its allocations', () => {
    expect(deriveStatusFromAllocations([])).toBe(OrderStatus.PENDING_CONFIRMATION);
    expect(
      deriveStatusFromAllocations([
        { status: AllocationStatus.CONFIRMED },
        { status: AllocationStatus.CONFIRMED },
      ]),
    ).toBe(OrderStatus.RESERVED);
    expect(
      deriveStatusFromAllocations([
        { status: AllocationStatus.CONFIRMED },
        { status: AllocationStatus.PENDING_CONFIRMATION },
      ]),
    ).toBe(OrderStatus.PHARMACY_CONFIRMATION);
    expect(
      deriveStatusFromAllocations([
        { status: AllocationStatus.CONFIRMED },
        { status: AllocationStatus.REJECTED },
      ]),
    ).toBe(OrderStatus.PARTIALLY_FULFILLED);
    expect(
      deriveStatusFromAllocations([{ status: AllocationStatus.REJECTED }, { status: AllocationStatus.REJECTED }]),
    ).toBe(OrderStatus.CANCELLED);
  });
});
