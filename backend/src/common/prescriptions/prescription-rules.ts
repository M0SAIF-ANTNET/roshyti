/**
 * One rule, used by both the optimizer and the order path: a medicine that
 * requires a prescription can only be bought against a prescription that is
 * confirmed for this patient and actually contains it. Both paths call this so
 * a patient is never offered, or allowed to buy, a plan for a prescription-only
 * medicine without one behind it.
 */
export interface CatalogueLine {
  medicineId: string;
  name: string;
  requiresPrescription: boolean;
}

export type BlockingReason = 'PRESCRIPTION_REQUIRED' | 'NOT_ON_CONFIRMED_PRESCRIPTION';

export interface BlockingMedicine {
  medicineId: string;
  name: string;
  reason: BlockingReason;
}

/**
 * @param coveredMedicineIds medicine ids on the patient's confirmed prescription,
 *   or null when there is no confirmed prescription for this patient at all.
 */
export function blockingPrescriptionMedicines(
  lines: readonly CatalogueLine[],
  coveredMedicineIds: ReadonlySet<string> | null,
): BlockingMedicine[] {
  const blocking: BlockingMedicine[] = [];
  const seen = new Set<string>();
  for (const line of lines) {
    if (!line.requiresPrescription || seen.has(line.medicineId)) continue;
    seen.add(line.medicineId);
    if (!coveredMedicineIds) {
      blocking.push({ medicineId: line.medicineId, name: line.name, reason: 'PRESCRIPTION_REQUIRED' });
    } else if (!coveredMedicineIds.has(line.medicineId)) {
      blocking.push({ medicineId: line.medicineId, name: line.name, reason: 'NOT_ON_CONFIRMED_PRESCRIPTION' });
    }
  }
  return blocking;
}

export function blockingMessage(blocking: readonly BlockingMedicine[]): string {
  const names = blocking.map((item) => item.name).join('، ');
  return `These medicines require a prescription and no confirmed prescription covers them for this patient: ${names}`;
}
