import { Injectable } from '@nestjs/common';
import { PrescriptionStatus } from '@prisma/client';
import { canonicalPayload, formatCode, normalizeCode, verifySignature } from '../../common/prescriptions/signing';
import { PrismaService } from '../../prisma/prisma.service';

export interface SignatureCheck {
  valid: boolean;
  reason: 'OK' | 'NOT_ELECTRONIC' | 'UNSIGNED' | 'SIGNATURE_MISMATCH' | 'NO_DOCTOR';
}

type SignablePrescription = {
  id: string;
  origin: string;
  issuedAt: Date | null;
  signature: string | null;
  doctor: { id: string; fullName: string; licenseNumber: string } | null;
  items: Array<{
    medicineId: string | null;
    rawName: string;
    quantity: number;
    dosage: string | null;
    instructions: string | null;
  }>;
};

/**
 * Recomputes an electronic prescription's signature from the rows as they are
 * stored now. If any item, the issue date or the doctor changed after signing,
 * the check fails: the signature is over the clinical content, not a label.
 */
@Injectable()
export class PrescriptionVerificationService {
  constructor(private readonly prisma: PrismaService) {}

  checkSignature(prescription: SignablePrescription): SignatureCheck {
    if (prescription.origin !== 'ELECTRONIC') return { valid: false, reason: 'NOT_ELECTRONIC' };
    if (!prescription.signature) return { valid: false, reason: 'UNSIGNED' };
    if (!prescription.doctor) return { valid: false, reason: 'NO_DOCTOR' };
    const payload = canonicalPayload({
      prescriptionId: prescription.id,
      doctorId: prescription.doctor.id,
      doctorName: prescription.doctor.fullName,
      doctorLicenseNumber: prescription.doctor.licenseNumber,
      issuedAt: (prescription.issuedAt ?? new Date(0)).toISOString().slice(0, 10),
      items: prescription.items.map((item) => ({
        medicineId: item.medicineId,
        medicineName: item.rawName,
        quantity: item.quantity,
        dosage: item.dosage,
        instructions: item.instructions,
      })),
    });
    return verifySignature(payload, prescription.signature)
      ? { valid: true, reason: 'OK' }
      : { valid: false, reason: 'SIGNATURE_MISMATCH' };
  }

  /**
   * What an anonymous pharmacy caller is allowed to see: whether the code is
   * valid, who signed it, when, how many items, and whether it was dispensed.
   * Never the patient, never the medicines, never the dosage.
   */
  async verifyByCode(rawCode: string) {
    const code = normalizeCode(rawCode);
    const displayed = formatCode(code);

    const prescription = await this.prisma.prescription.findFirst({
      where: { verificationCode: code },
      include: {
        doctor: { select: { id: true, fullName: true, licenseNumber: true, specialty: true } },
        items: { orderBy: { position: 'asc' }, select: { medicineId: true, rawName: true, quantity: true, dosage: true, instructions: true } },
        dispensingChecks: { select: { checkedAt: true }, orderBy: { checkedAt: 'asc' } },
      },
    });

    if (!prescription) {
      return {
        valid: false,
        status: 'UNKNOWN' as const,
        code: displayed,
        note: 'No electronic prescription carries this code. Check the code and ask the patient for the original document.',
      };
    }

    const signature = this.checkSignature(prescription);

    if (!signature.valid) {
      return {
        valid: false,
        status: 'INVALID_SIGNATURE' as const,
        code: displayed,
        note: 'The stored clinical content does not match this prescription\'s signature. Do not dispense on the strength of this code.',
      };
    }

    const dispensed = prescription.status === PrescriptionStatus.FULFILLED;

    return {
      valid: true,
      status: 'VALID' as const,
      code: displayed,
      doctor: {
        name: prescription.doctor?.fullName ?? null,
        licenseNumber: prescription.doctor?.licenseNumber ?? null,
        specialty: prescription.doctor?.specialty ?? null,
      },
      issuedAt: prescription.issuedAt ? prescription.issuedAt.toISOString().slice(0, 10) : null,
      itemCount: prescription.items.length,
      dispensed,
      pharmacistChecked: prescription.dispensingChecks.length > 0,
      firstCheckedAt: prescription.dispensingChecks[0]?.checkedAt ?? null,
      algorithm: 'HMAC-SHA256',
      note: 'Valid means the clinical content matches the signature of the doctor named above. It is not a dispensing decision; the pharmacist still checks the original document.',
    };
  }
}
