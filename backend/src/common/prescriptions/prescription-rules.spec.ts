import { blockingMessage, blockingPrescriptionMedicines, type CatalogueLine } from './prescription-rules';

const otc: CatalogueLine = { medicineId: 'med-otc', name: 'Vitamin D3', requiresPrescription: false };
const rx: CatalogueLine = { medicineId: 'med-rx', name: 'Augmentin 1g', requiresPrescription: true };
const rx2: CatalogueLine = { medicineId: 'med-rx-2', name: 'Concor 5 mg', requiresPrescription: true };

describe('prescription-required rule', () => {
  it('lets an over-the-counter basket through with no prescription at all', () => {
    expect(blockingPrescriptionMedicines([otc], null)).toEqual([]);
  });

  it('blocks a prescription-only medicine when there is no confirmed prescription', () => {
    expect(blockingPrescriptionMedicines([rx, otc], null)).toEqual([
      { medicineId: 'med-rx', name: 'Augmentin 1g', reason: 'PRESCRIPTION_REQUIRED' },
    ]);
  });

  it('blocks a prescription-only medicine that is not on the confirmed prescription', () => {
    expect(blockingPrescriptionMedicines([rx, rx2], new Set(['med-rx-2']))).toEqual([
      { medicineId: 'med-rx', name: 'Augmentin 1g', reason: 'NOT_ON_CONFIRMED_PRESCRIPTION' },
    ]);
  });

  it('allows a prescription-only medicine that the confirmed prescription covers', () => {
    expect(blockingPrescriptionMedicines([rx, rx2], new Set(['med-rx', 'med-rx-2']))).toEqual([]);
  });

  it('names each blocking medicine once, in the order given', () => {
    const blocking = blockingPrescriptionMedicines([rx, rx2, rx], null);
    expect(blocking.map((item) => item.name)).toEqual(['Augmentin 1g', 'Concor 5 mg']);
    expect(blockingMessage(blocking)).toContain('Augmentin 1g');
    expect(blockingMessage(blocking)).toContain('Concor 5 mg');
  });
});
