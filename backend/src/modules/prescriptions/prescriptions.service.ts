import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrescriptionStatus, Prisma, RoleName } from '@prisma/client';
import { formatCode, normalizeCode } from '../../common/prescriptions/signing';
import { PrismaService } from '../../prisma/prisma.service';
import { buildMeta, pageArgs } from '../../common/dto/pagination.dto';
import { AuthenticatedUser } from '../../common/types';
import { PrescriptionVerificationService } from './prescription-verification.service';
import { ClaimPrescriptionDto } from '../doctors/dto/doctor.dto';
import {
  CreatePrescriptionDto,
  PrescriptionItemInputDto,
  PrescriptionListQueryDto,
  UpdatePrescriptionDto,
  UpdatePrescriptionItemDto,
} from './dto/prescription.dto';

@Injectable()
export class PrescriptionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly verification: PrescriptionVerificationService,
  ) {}

  async create(user: AuthenticatedUser, dto: CreatePrescriptionDto) {
    const medicineIds = dto.items.map((item) => item.medicineId).filter((id): id is string => Boolean(id));
    if (medicineIds.length > 0) {
      const found = await this.prisma.medicine.count({ where: { id: { in: medicineIds } } });
      if (found !== new Set(medicineIds).size) {
        throw new BadRequestException('One or more selected medicines do not exist in the catalog');
      }
    }

    return this.prisma.prescription.create({
      data: {
        patientId: user.id,
        doctorName: dto.doctorName ?? null,
        issuedAt: dto.issuedAt ? new Date(dto.issuedAt) : null,
        notes: dto.notes ?? null,
        items: {
          create: dto.items.map((item, index) => ({
            rawName: item.rawName.trim(),
            medicineId: item.medicineId ?? null,
            strength: item.strength ?? null,
            dosageForm: item.dosageForm ?? null,
            quantity: item.quantity,
            dosage: item.dosage ?? null,
            instructions: item.instructions ?? null,
            notes: item.notes ?? null,
            position: index,
          })),
        },
      },
      include: { items: { orderBy: { position: 'asc' } }, files: true },
    });
  }


  /**
   * Redeems a claim code issued by a doctor. The prescription was already
   * signed; claiming only says who it belongs to, so it becomes CONFIRMED in
   * the same step. The code is consumed and cannot be reused.
   */
  async claim(user: AuthenticatedUser, dto: ClaimPrescriptionDto) {
    const code = normalizeCode(dto.code);
    const prescription = await this.prisma.prescription.findFirst({
      where: { claimCode: code },
      include: {
        doctor: { select: { id: true, fullName: true, licenseNumber: true } },
        items: { orderBy: { position: 'asc' } },
      },
    });
    if (!prescription) throw new NotFoundException('No prescription matches that claim code');
    if (prescription.patientId) throw new ConflictException('This prescription has already been claimed');
    if (prescription.status === PrescriptionStatus.CANCELLED) {
      throw new ConflictException('This prescription was cancelled by the doctor');
    }
    if (prescription.claimCodeExpiresAt && prescription.claimCodeExpiresAt.getTime() < Date.now()) {
      throw new ConflictException('This claim code has expired. Ask the doctor to issue a new prescription.');
    }
    const signature = this.verification.checkSignature(prescription);
    if (!signature.valid) {
      throw new ConflictException(
        `This prescription's signature does not verify (${signature.reason}). Ask the doctor to reissue it.`,
      );
    }

    const claimedAt = new Date();
    const updated = await this.prisma.prescription.update({
      where: { id: prescription.id },
      data: {
        patientId: user.id,
        status: PrescriptionStatus.CONFIRMED,
        confirmedAt: claimedAt,
        claimedAt,
        claimCode: null,
      },
      include: { items: { orderBy: { position: 'asc' } }, doctor: true },
    });

    return {
      prescription: updated,
      claimedAt,
      verification: {
        code: updated.verificationCode ? formatCode(updated.verificationCode) : null,
        note: 'The prescription is signed by the doctor named on it and is now yours. You can request plans for it.',
      },
    };
  }

  async list(user: AuthenticatedUser, query: PrescriptionListQueryDto) {
    const { skip, take, page, limit } = pageArgs(query);
    const where: Prisma.PrescriptionWhereInput = { patientId: user.id };
    if (query.status) where.status = query.status as PrescriptionStatus;

    const [data, total] = await this.prisma.$transaction([
      this.prisma.prescription.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
        include: { items: { orderBy: { position: 'asc' } }, files: { select: { id: true, originalName: true, mimeType: true, sizeBytes: true, createdAt: true } } },
      }),
      this.prisma.prescription.count({ where }),
    ]);
    return { data, meta: buildMeta(total, page, limit) };
  }

  async findOne(user: AuthenticatedUser, id: string) {
    const prescription = await this.prisma.prescription.findFirst({
      where: user.role === RoleName.ADMIN ? { id } : { id, patientId: user.id },
      include: {
        items: { orderBy: { position: 'asc' }, include: { medicine: true } },
        files: { select: { id: true, originalName: true, mimeType: true, sizeBytes: true, kind: true, createdAt: true } },
        optimizationRequests: {
          orderBy: { createdAt: 'desc' },
          select: { id: true, status: true, priority: true, createdAt: true, fulfillmentMethod: true },
        },
        orders: { select: { id: true, orderNumber: true, status: true, totalAmount: true, placedAt: true } },
      },
    });
    if (!prescription) throw new NotFoundException('Prescription not found');
    return prescription;
  }

  async requireEditable(user: AuthenticatedUser, id: string) {
    const prescription = await this.prisma.prescription.findFirst({ where: { id, patientId: user.id } });
    if (!prescription) throw new NotFoundException('Prescription not found');
    if (prescription.status !== PrescriptionStatus.DRAFT) {
      throw new ConflictException(`A ${prescription.status} prescription can no longer be edited`);
    }
    return prescription;
  }

  async update(user: AuthenticatedUser, id: string, dto: UpdatePrescriptionDto) {
    await this.requireEditable(user, id);
    return this.prisma.prescription.update({
      where: { id },
      data: {
        doctorName: dto.doctorName,
        issuedAt: dto.issuedAt ? new Date(dto.issuedAt) : undefined,
        notes: dto.notes,
      },
      include: { items: { orderBy: { position: 'asc' } } },
    });
  }

  async addItem(user: AuthenticatedUser, id: string, dto: PrescriptionItemInputDto) {
    await this.requireEditable(user, id);
    if (dto.medicineId) {
      const medicine = await this.prisma.medicine.findUnique({ where: { id: dto.medicineId } });
      if (!medicine) throw new BadRequestException('Selected medicine does not exist in the catalog');
    }
    const count = await this.prisma.prescriptionItem.count({ where: { prescriptionId: id } });
    if (count >= 30) throw new BadRequestException('A prescription cannot hold more than 30 items');
    return this.prisma.prescriptionItem.create({
      data: {
        prescriptionId: id,
        rawName: dto.rawName.trim(),
        medicineId: dto.medicineId ?? null,
        strength: dto.strength ?? null,
        dosageForm: dto.dosageForm ?? null,
        quantity: dto.quantity,
        dosage: dto.dosage ?? null,
        instructions: dto.instructions ?? null,
        notes: dto.notes ?? null,
        position: count,
      },
    });
  }

  async updateItem(user: AuthenticatedUser, id: string, itemId: string, dto: UpdatePrescriptionItemDto) {
    await this.requireEditable(user, id);
    const item = await this.prisma.prescriptionItem.findFirst({ where: { id: itemId, prescriptionId: id } });
    if (!item) throw new NotFoundException('Prescription item not found');
    return this.prisma.prescriptionItem.update({
      where: { id: itemId },
      data: {
        rawName: dto.rawName,
        medicineId: dto.medicineId,
        strength: dto.strength,
        dosageForm: dto.dosageForm,
        quantity: dto.quantity,
        dosage: dto.dosage,
        instructions: dto.instructions,
        notes: dto.notes,
      },
    });
  }

  async removeItem(user: AuthenticatedUser, id: string, itemId: string) {
    await this.requireEditable(user, id);
    const item = await this.prisma.prescriptionItem.findFirst({ where: { id: itemId, prescriptionId: id } });
    if (!item) throw new NotFoundException('Prescription item not found');
    await this.prisma.prescriptionItem.delete({ where: { id: itemId } });
    return { success: true };
  }

  /**
   * Confirming locks the item list for optimization. Items that were never
   * matched to a catalog medicine are returned so the UI can ask the patient to
   * match them; the optimizer reports them as unfulfilled rather than guessing.
   */
  async confirm(user: AuthenticatedUser, id: string) {
    const prescription = await this.prisma.prescription.findFirst({
      where: { id, patientId: user.id },
      include: { items: { orderBy: { position: 'asc' } } },
    });
    if (!prescription) throw new NotFoundException('Prescription not found');
    if (prescription.status !== PrescriptionStatus.DRAFT) {
      throw new ConflictException(`Prescription is already ${prescription.status}`);
    }
    if (prescription.items.length === 0) {
      throw new BadRequestException('Add at least one medicine before confirming the prescription');
    }

    const updated = await this.prisma.prescription.update({
      where: { id },
      data: { status: PrescriptionStatus.CONFIRMED, confirmedAt: new Date() },
      include: { items: { orderBy: { position: 'asc' } }, files: true },
    });

    const unmatched = updated.items.filter((item) => !item.medicineId);
    return {
      prescription: updated,
      unmatchedItems: unmatched.map((item) => ({ id: item.id, rawName: item.rawName })),
      note:
        unmatched.length > 0
          ? 'Some items are not matched to a catalog medicine yet. They will be reported as unfulfilled when you request a plan.'
          : 'Every item is matched to a catalog medicine.',
      ocr: 'Manual entry only in V1: no prescription data was extracted automatically.',
    };
  }

  async cancel(user: AuthenticatedUser, id: string) {
    const prescription = await this.prisma.prescription.findFirst({
      where: { id, patientId: user.id },
      include: { orders: { where: { status: { notIn: ['CANCELLED', 'COMPLETED'] } } } },
    });
    if (!prescription) throw new NotFoundException('Prescription not found');
    if (prescription.orders.length > 0) {
      throw new ConflictException('This prescription has an open order. Cancel the order first.');
    }
    return this.prisma.prescription.update({
      where: { id },
      data: { status: PrescriptionStatus.CANCELLED, cancelledAt: new Date() },
    });
  }

  async requireOwnedForUpload(user: AuthenticatedUser, id: string) {
    const prescription = await this.prisma.prescription.findFirst({ where: { id, patientId: user.id } });
    if (!prescription) throw new NotFoundException('Prescription not found');
    if (prescription.status === PrescriptionStatus.CANCELLED || prescription.status === PrescriptionStatus.FULFILLED) {
      throw new ConflictException(`Cannot attach files to a ${prescription.status} prescription`);
    }
    return prescription;
  }
}
