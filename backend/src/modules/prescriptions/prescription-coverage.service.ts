import { Injectable } from '@nestjs/common';
import { PrescriptionStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { PrescriptionVerificationService } from './prescription-verification.service';

const COVERING_STATUSES: PrescriptionStatus[] = [
  PrescriptionStatus.CONFIRMED,
  PrescriptionStatus.OPTIMIZING,
  PrescriptionStatus.OPTIMIZED,
  PrescriptionStatus.ORDERED,
];

export interface PrescriptionCoverage {
  /** Medicine ids on the confirmed prescription, or null when none qualifies. */
  coveredMedicineIds: Set<string> | null;
  prescriptionId: string | null;
  reason: 'CONFIRMED' | 'MISSING' | 'NOT_CONFIRMED' | 'BAD_SIGNATURE' | 'EMPTY';
}

/**
 * One definition of "this patient has a confirmed prescription covering these
 * medicines", used by both the optimizer and the order path. An electronic
 * prescription only counts while its signature still verifies.
 */
@Injectable()
export class PrescriptionCoverageService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly verification: PrescriptionVerificationService,
  ) {}

  async coverageFor(patientId: string, prescriptionId: string | null): Promise<PrescriptionCoverage> {
    const prescription = await this.prisma.prescription.findFirst({
      where: prescriptionId ? { id: prescriptionId, patientId } : { patientId, status: { in: COVERING_STATUSES } },
      orderBy: { confirmedAt: 'desc' },
      include: {
        doctor: { select: { id: true, fullName: true, licenseNumber: true } },
        items: { orderBy: { position: 'asc' } },
      },
    });
    if (!prescription) {
      return { coveredMedicineIds: null, prescriptionId: null, reason: 'MISSING' };
    }
    if (!COVERING_STATUSES.includes(prescription.status)) {
      return { coveredMedicineIds: null, prescriptionId: prescription.id, reason: 'NOT_CONFIRMED' };
    }
    if (prescription.origin === 'ELECTRONIC' && !this.verification.checkSignature(prescription).valid) {
      return { coveredMedicineIds: null, prescriptionId: prescription.id, reason: 'BAD_SIGNATURE' };
    }
    const coveredMedicineIds = new Set(
      prescription.items.map((item) => item.medicineId).filter((id): id is string => Boolean(id)),
    );
    if (coveredMedicineIds.size === 0) {
      return { coveredMedicineIds: null, prescriptionId: prescription.id, reason: 'EMPTY' };
    }
    return { coveredMedicineIds, prescriptionId: prescription.id, reason: 'CONFIRMED' };
  }
}
