import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PlanCard, cheapestPlanId, fastestPlanId } from '@/components/plans/plan-card';
import { I18nProvider } from '@/lib/i18n';
import type { FulfillmentPlan } from '@/lib/api/types';

function plan(overrides: Partial<FulfillmentPlan> = {}): FulfillmentPlan {
  return {
    id: 'p1',
    optimizationRequestId: 'r1',
    kind: 'LOWEST_COST',
    totalMedicineCost: '120.00',
    totalDeliveryCost: '20.00',
    totalTransportationCost: '0.00',
    splitPenalty: '0.00',
    timePenalty: '5.00',
    uncertaintyPenalty: '0.00',
    uncertainUnits: 0,
    totalCost: '145.00',
    pharmacyCount: 1,
    estimatedDeliveryMinutes: 35,
    isFeasible: true,
    unfulfilledItems: null,
    explanation: 'Cheapest single pharmacy covering every item.',
    rank: 0,
    createdAt: '2026-12-22T10:00:00.000Z',
    items: [
      {
        id: 'i1',
        planId: 'p1',
        pharmacyId: 'ph1',
        medicineId: 'm1',
        quantity: 2,
        unitPrice: '60.00',
        lineTotal: '120.00',
        pharmacy: { id: 'ph1', name: 'صيدلية النور', city: 'الجيزة' },
        medicine: { id: 'm1', brandName: 'روشيتي-باراسيتامول', genericName: 'Paracetamol', strength: '500 mg' },
      },
    ],
    ...overrides,
  };
}

function renderCard(overrides: Partial<FulfillmentPlan> = {}, cheapest = true) {
  return render(
    <I18nProvider>
      <PlanCard plan={plan(overrides)} cheapest={cheapest} fastest={false} onChoose={vi.fn()} />
    </I18nProvider>,
  );
}

describe('PlanCard', () => {
  it('shows the total from the API, formatted as EGP', () => {
    renderCard();
    expect(screen.getAllByText('145.00 ج.م').length).toBeGreaterThan(0);
  });

  it('shows the cost breakdown lines the backend priced', () => {
    renderCard();
    expect(screen.getByText('قيمة الأدوية')).toBeInTheDocument();
    expect(screen.getByText('رسوم التوصيل')).toBeInTheDocument();
    expect(screen.getByText('أثر الوقت')).toBeInTheDocument();
  });

  it('lists the pharmacy allocation with the medicine it covers', () => {
    renderCard();
    expect(screen.getByText('صيدلية النور')).toBeInTheDocument();
    expect(screen.getByText(/روشيتي-باراسيتامول/)).toBeInTheDocument();
  });

  it('renders the engine explanation instead of inventing one', () => {
    renderCard();
    expect(screen.getByText(/Cheapest single pharmacy/)).toBeInTheDocument();
  });

  it('warns when the plan leaves items unfulfilled', () => {
    renderCard({
      unfulfilledItems: [{ medicineId: 'm2', medicineName: 'روشيتي-أوميبرازول', missingQuantity: 1 }],
    });
    expect(screen.getByText('أصناف غير مغطاة في هذه الخطة')).toBeInTheDocument();
    expect(screen.getByText(/روشيتي-أوميبرازول/)).toBeInTheDocument();
  });

  it('picks the cheapest and fastest plans by value, not by array order', () => {
    const plans = [
      plan({ id: 'a', totalCost: '200.00', estimatedDeliveryMinutes: 20 }),
      plan({ id: 'b', totalCost: '150.00', estimatedDeliveryMinutes: 90 }),
      plan({ id: 'c', totalCost: '175.00', estimatedDeliveryMinutes: 40 }),
    ];
    expect(cheapestPlanId(plans)).toBe('b');
    expect(fastestPlanId(plans)).toBe('a');
  });
});
