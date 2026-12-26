import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { DoctorProfile, DoctorStatus, PrescriptionStatus, Prisma, RoleName, UserStatus } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { AuditService } from '../../common/audit/audit.service';
import { buildMeta, pageArgs } from '../../common/dto/pagination.dto';
import {
  canonicalPayload,
  formatCode,
  generateClaimCode,
  generateVerificationCode,
  payloadHash,
  signPayload,
  type SignedItem,
} from '../../common/prescriptions/signing';
import { AuthenticatedUser } from '../../common/types';
import { normalizeEgyptianPhone } from '../../common/utils/phone';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import {
  CreateElectronicPrescriptionDto,
  DoctorPrescriptionListQueryDto,
} from './dto/doctor.dto';

const CLAIM_CODE_TTL_DAYS = 14;
const MAX_CODE_ATTEMPTS = 6;

/**
 * Resolves the verified doctor behind an account. Every doctor route goes
 * through here, so an unapproved, rejected or suspended account cannot sign a
 * prescription even if it holds a valid access token.
 */
@Injectable()
export class DoctorContextService {
  constructor(private readonly prisma: PrismaService) {}

  async profileFor(userId: string): Promise<DoctorProfile> {
    const profile = await this.prisma.doctorProfile.findUnique({ where: { userId } });
    if (!profile) throw new ForbiddenException('This account has no doctor profile');
    return profile;
  }

  async requireApproved(userId: string): Promise<DoctorProfile> {
    const profile = await this.profileFor(userId);
    if (profile.status !== DoctorStatus.APPROVED) {
      throw new ForbiddenException(
        `Doctor account is ${profile.status}. An administrator must approve it before prescriptions can be issued.`,
      );
    }
    return profile;
  }
}

@Injectable()
export class DoctorsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly context: DoctorContextService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  async me(userId: string) {
    const profile = await this.context.profileFor(userId);
    const counts = await this.prisma.prescription.groupBy({
      by: ['status'],
      where: { doctorId: profile.id },
      _count: { _all: true },
    });
    return {
      ...profile,
      prescriptionsByStatus: counts.map((row) => ({ status: row.status, count: row._count._all })),
      canIssuePrescriptions: profile.status === DoctorStatus.APPROVED,
    };
  }

  /**
   * Issues and signs an electronic prescription.
   *
   * The signature is computed from the rows this method is about to store, so
   * the stored signature is always the signature of the stored content. A
   * prescription issued against a claim code has no patient yet and stays a
   * draft until the patient redeems the code.
   */
  async createPrescription(user: AuthenticatedUser, dto: CreateElectronicPrescriptionDto) {
    const doctor = await this.context.requireApproved(user.id);

    const medicineIds = [...new Set(dto.items.map((item) => item.medicineId))];
    const medicines = await this.prisma.medicine.findMany({
      where: { id: { in: medicineIds }, isActive: true },
      select: { id: true, brandName: true, strength: true },
    });
    if (medicines.length !== medicineIds.length) {
      throw new BadRequestException('One or more selected medicines are not in the active catalogue');
    }
    const medicineById = new Map(medicines.map((medicine) => [medicine.id, medicine]));

    const targets = [dto.patientPhone, dto.patientEmail].filter(Boolean).length + (dto.issueClaimCode ? 1 : 0);
    if (targets !== 1) {
      throw new BadRequestException(
        "Name the patient with patientPhone or patientEmail, or set issueClaimCode for a claim code. Exactly one is required.",
      );
    }

    let patientId: string | null = null;
    let claimCode: string | null = null;
    let claimCodeExpiresAt: Date | null = null;

    if (dto.issueClaimCode) {
      claimCode = generateClaimCode();
      claimCodeExpiresAt = new Date(Date.now() + CLAIM_CODE_TTL_DAYS * 24 * 3_600_000);
    } else {
      const phone = dto.patientPhone ? normalizeEgyptianPhone(dto.patientPhone) : undefined;
      const email = dto.patientEmail ? dto.patientEmail.toLowerCase().trim() : undefined;
      const patient = await this.prisma.user.findFirst({
        where: phone ? { phone } : { email: email as string },
        include: { role: true },
      });
      if (!patient || patient.role.name !== RoleName.PATIENT) {
        throw new NotFoundException('No patient account matches that phone number or email address');
      }
      if (patient.status !== UserStatus.ACTIVE) {
        throw new ConflictException(`That patient account is ${patient.status} and cannot receive a prescription`);
      }
      patientId = patient.id;
    }

    const issuedAt = dto.issuedAt ? new Date(dto.issuedAt) : new Date();
    const issuedDay = issuedAt.toISOString().slice(0, 10);
    const prescriptionId = randomUUID();

    const signedItems: SignedItem[] = dto.items.map((item) => {
      const medicine = medicineById.get(item.medicineId)!;
      return {
        medicineId: item.medicineId,
        medicineName: `${medicine.brandName} ${medicine.strength}`.trim(),
        quantity: item.quantity,
        dosage: item.dosage ?? null,
        instructions: item.instructions ?? null,
      };
    });

    const payload = canonicalPayload({
      prescriptionId,
      doctorId: doctor.id,
      doctorName: doctor.fullName,
      doctorLicenseNumber: doctor.licenseNumber,
      issuedAt: issuedDay,
      items: signedItems,
    });
    const signature = signPayload(payload);
    const signedAt = new Date();

    const verificationCode = await this.uniqueCode('verificationCode', generateVerificationCode);
    if (claimCode) claimCode = await this.uniqueCode('claimCode', () => claimCode as string);

    const created = await this.prisma.$transaction(async (tx) => {
      const prescription = await tx.prescription.create({
        data: {
          id: prescriptionId,
          patientId,
          status: patientId ? PrescriptionStatus.CONFIRMED : PrescriptionStatus.DRAFT,
          origin: 'ELECTRONIC',
          doctorId: doctor.id,
          doctorName: doctor.fullName,
          issuedAt,
          notes: dto.notes ?? null,
          signature,
          signaturePayloadHash: payloadHash(payload),
          signedAt,
          verificationCode,
          claimCode,
          claimCodeExpiresAt,
          confirmedAt: patientId ? signedAt : null,
          items: {
            create: dto.items.map((item, index) => ({
              medicineId: item.medicineId,
              rawName: signedItems[index].medicineName,
              strength: medicineById.get(item.medicineId)!.strength,
              quantity: item.quantity,
              dosage: item.dosage ?? null,
              instructions: item.instructions ?? null,
              position: index,
            })),
          },
        },
        include: { items: { orderBy: { position: 'asc' } }, doctor: true },
      });
      return prescription;
    });

    await this.audit.log({
      actorUserId: user.id,
      actorRole: RoleName.DOCTOR,
      action: 'prescription.signed',
      entityType: 'Prescription',
      entityId: created.id,
      metadata: {
        verificationCode,
        itemCount: created.items.length,
        patientId,
        claimCodeIssued: Boolean(claimCode),
        doctorLicenseNumber: doctor.licenseNumber,
      },
    });

    if (patientId) {
      await this.notifications.notify(
        patientId,
        'PRESCRIPTION_UPDATE',
        'روشتة إلكترونية جديدة',
        `${doctor.fullName} كتب روشتة إلكترونية فيها ${created.items.length} دواء.`,
        { prescriptionId: created.id, key: 'prescriptionIssued', params: { doctor: doctor.fullName, count: created.items.length } },
      );
    }

    return {
      prescription: created,
      signature: {
        algorithm: 'HMAC-SHA256',
        value: signature,
        payloadHash: payloadHash(payload),
        signedAt,
      },
      verification: {
        code: formatCode(verificationCode),
        checkAt: `/api/prescriptions/verify/${formatCode(verificationCode)}`,
        note: 'Anyone can check this code. It reports validity, the doctor and the item count, never the patient or the clinical detail.',
      },
      claimCode: claimCode
        ? {
            code: formatCode(claimCode),
            expiresAt: claimCodeExpiresAt,
            note: 'Give this code to the patient. They redeem it from their account and the prescription becomes theirs.',
          }
        : null,
    };
  }

  async listPrescriptions(user: AuthenticatedUser, query: DoctorPrescriptionListQueryDto) {
    const doctor = await this.context.requireApproved(user.id);
    const { skip, take, page, limit } = pageArgs(query);
    const where: Prisma.PrescriptionWhereInput = { doctorId: doctor.id };
    const [data, total] = await this.prisma.$transaction([
      this.prisma.prescription.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
        include: {
          items: { orderBy: { position: 'asc' } },
          patient: { select: { id: true, fullName: true, phone: true } },
        },
      }),
      this.prisma.prescription.count({ where }),
    ]);
    return { data, meta: buildMeta(total, page, limit) };
  }

  async getPrescription(user: AuthenticatedUser, id: string) {
    const doctor = await this.context.requireApproved(user.id);
    const prescription = await this.prisma.prescription.findFirst({
      where: { id, doctorId: doctor.id },
      include: {
        items: { orderBy: { position: 'asc' }, include: { medicine: true } },
        patient: { select: { id: true, fullName: true, phone: true, email: true } },
        dispensingChecks: { include: { pharmacy: { select: { id: true, name: true } } } },
      },
    });
    if (!prescription) throw new NotFoundException('Prescription not found for this doctor');
    return prescription;
  }

  /** Retries on the (very unlikely) unique-code collision instead of failing the request. */
  private async uniqueCode(
    field: 'verificationCode' | 'claimCode',
    generate: () => string,
  ): Promise<string> {
    for (let attempt = 0; attempt < MAX_CODE_ATTEMPTS; attempt += 1) {
      const candidate = generate();
      const clash = await this.prisma.prescription.findFirst({
        where: { [field]: candidate } as Prisma.PrescriptionWhereInput,
        select: { id: true },
      });
      if (!clash) return candidate;
    }
    throw new ConflictException('Could not allocate a unique code; try again');
  }
}
