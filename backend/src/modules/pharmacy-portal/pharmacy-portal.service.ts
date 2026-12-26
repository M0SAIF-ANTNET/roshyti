import { ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import {
  AllocationStatus,
  NotificationType,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  Prisma,
  RoleName,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthenticatedUser } from '../../common/types';
import { buildMeta, pageArgs } from '../../common/dto/pagination.dto';
import { InventoryService } from '../inventory/inventory.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PharmacyContextService } from '../pharmacies/pharmacy-context.service';
import { OrdersService } from '../orders/orders.service';
import { deriveStatusFromAllocations } from '../orders/order-state.machine';
import {
  CheckPrescriptionDto,
  PharmacyOrderListQueryDto,
  RejectAllocationDto,
  UpdatePharmacyOrderStatusDto,
} from '../orders/dto/order.dto';
import { PrescriptionVerificationService } from '../prescriptions/prescription-verification.service';

/** Hours a confirmed reservation is held before the expiry sweep may release it. */
const CONFIRMED_HOLD_HOURS = 24;

@Injectable()
export class PharmacyPortalService {
  private readonly logger = new Logger(PharmacyPortalService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly context: PharmacyContextService,
    private readonly inventory: InventoryService,
    private readonly orders: OrdersService,
    private readonly notifications: NotificationsService,
    private readonly verification: PrescriptionVerificationService,
  ) {}

  /** Only this pharmacy's slice of each order: other pharmacies' items never leak. */
  async listOrders(user: AuthenticatedUser, query: PharmacyOrderListQueryDto) {
    const pharmacy = await this.context.requirePharmacy(user.id);
    const { skip, take, page, limit } = pageArgs(query);
    const where: Prisma.PharmacyOrderAllocationWhereInput = { pharmacyId: pharmacy.id };
    if (query.status) where.order = { status: query.status };
    if (query.allocationStatus) where.status = query.allocationStatus;

    const [data, total] = await this.prisma.$transaction([
      this.prisma.pharmacyOrderAllocation.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
        include: {
          order: {
            select: {
              id: true,
              orderNumber: true,
              status: true,
              fulfillmentMethod: true,
              placedAt: true,
              totalAmount: true,
              patient: { select: { fullName: true, phone: true } },
              address: { select: { line1: true, district: true, city: true, phone: true } },
            },
          },
          reservations: { where: { status: 'ACTIVE' }, select: { id: true, quantity: true, expiresAt: true } },
        },
      }),
      this.prisma.pharmacyOrderAllocation.count({ where }),
    ]);
    return { data, meta: buildMeta(total, page, limit) };
  }

  async getOrder(user: AuthenticatedUser, orderId: string) {
    const pharmacy = await this.context.requirePharmacy(user.id);
    const allocation = await this.prisma.pharmacyOrderAllocation.findFirst({
      where: { orderId, pharmacyId: pharmacy.id },
      include: {
        order: {
          include: {
            statusEvents: { orderBy: { createdAt: 'asc' } },
            items: true,
            payments: true,
            address: true,
            patient: { select: { id: true, fullName: true, phone: true } },
            prescription: { select: { id: true, doctorName: true, status: true } },
          },
        },
        reservations: true,
      },
    });
    if (!allocation) throw new NotFoundException('Order not found for this pharmacy');

    // Scoped view: only the lines this pharmacy actually holds a reservation for.
    const reservedInventoryIds = allocation.reservations.map((reservation) => reservation.inventoryId);
    const reservedRows = await this.prisma.inventory.findMany({
      where: { id: { in: reservedInventoryIds } },
      select: { medicineId: true },
    });
    const myItems = await this.prisma.orderItem.findMany({
      where: { orderId, medicineId: { in: reservedRows.map((row) => row.medicineId) } },
      include: { medicine: { select: { id: true, brandName: true, genericName: true, strength: true, packSize: true } } },
    });

    const prescriptionCheck = allocation.order.prescriptionId
      ? await this.prisma.prescriptionDispensingCheck.findUnique({
          where: {
            prescriptionId_pharmacyId: { prescriptionId: allocation.order.prescriptionId, pharmacyId: pharmacy.id },
          },
          select: { id: true, checkedAt: true, checkedByUserId: true, note: true },
        })
      : null;

    return {
      allocation,
      order: allocation.order,
      myItems,
      prescriptionCheck,
      prescriptionRequired: Boolean(allocation.order.prescriptionId),
      patientContact: {
        name: allocation.order.patient?.fullName ?? null,
        phone: allocation.order.address?.phone ?? allocation.order.patient?.phone ?? null,
      },
    };
  }

  async confirm(user: AuthenticatedUser, orderId: string) {
    const pharmacy = await this.context.requirePharmacy(user.id);
    const result = await this.prisma.$transaction(async (tx) => {
      const { allocation, order } = await this.requireAllocation(tx, pharmacy.id, orderId);
      if (allocation.status !== AllocationStatus.PENDING_CONFIRMATION) {
        throw new ConflictException(`This allocation is already ${allocation.status}`);
      }

      const confirmed = await tx.pharmacyOrderAllocation.update({
        where: { id: allocation.id },
        data: { status: AllocationStatus.CONFIRMED, confirmedAt: new Date() },
      });

      // The hold now belongs to a confirmed order, so it must not be swept away.
      await tx.inventoryReservation.updateMany({
        where: { orderId, pharmacyOrderAllocationId: allocation.id, status: 'ACTIVE' },
        data: { expiresAt: new Date(Date.now() + CONFIRMED_HOLD_HOURS * 3_600_000) },
      });

      const allocations = await tx.pharmacyOrderAllocation.findMany({ where: { orderId } });
      let target = deriveStatusFromAllocations(allocations);

      const payment = await tx.payment.findFirst({ where: { orderId } });
      const paid = payment?.status === PaymentStatus.PAID || payment?.method === PaymentMethod.CASH_ON_DELIVERY;
      if (target === OrderStatus.RESERVED && !paid) target = OrderStatus.PAYMENT_PENDING;

      const status = await this.orders.applyStatusChange(tx, order, target, {
        userId: user.id,
        role: RoleName.PHARMACY,
        note: `Confirmed by ${pharmacy.name}`,
      });
      return { confirmed, status, orderId };
    });

    await this.notifyPatient(result.orderId, 'الصيدلية أكدت طلبك', 'الأدوية اتحجزت باسمك.', 'allocationConfirmed');
    return result;
  }

  async reject(user: AuthenticatedUser, orderId: string, dto: RejectAllocationDto) {
    const pharmacy = await this.context.requirePharmacy(user.id);
    const result = await this.prisma.$transaction(async (tx) => {
      const { allocation, order } = await this.requireAllocation(tx, pharmacy.id, orderId);
      if (allocation.status === AllocationStatus.REJECTED) throw new ConflictException('Already rejected');
      const finalised: AllocationStatus[] = [AllocationStatus.FULFILLED, AllocationStatus.READY];
      if (finalised.includes(allocation.status)) {
        throw new ConflictException(`This allocation is already ${allocation.status} and cannot be rejected`);
      }

      const rejected = await tx.pharmacyOrderAllocation.update({
        where: { id: allocation.id },
        data: { status: AllocationStatus.REJECTED, rejectedAt: new Date(), rejectionReason: dto.reason },
      });
      await this.inventory.releaseForOrder(tx, orderId, 'RELEASE', user.id, allocation.id);

      const allocations = await tx.pharmacyOrderAllocation.findMany({ where: { orderId } });
      const target = deriveStatusFromAllocations(allocations);
      const status = await this.orders.applyStatusChange(tx, order, target, {
        userId: user.id,
        role: RoleName.PHARMACY,
        note: `Rejected by ${pharmacy.name}: ${dto.reason}`,
      });
      return { rejected, status, orderId };
    });

    await this.notifyPatient(
      result.orderId,
      'جزء من طلبك اترفض',
      `${pharmacy.name} ماقدرتش توفّر الجزء بتاعها. افتح الطلب تشوف الإجمالي بعد التعديل.`,
      'allocationRejected',
      { pharmacy: pharmacy.name },
    );
    return result;
  }

  async updateStatus(user: AuthenticatedUser, orderId: string, dto: UpdatePharmacyOrderStatusDto) {
    const pharmacy = await this.context.requirePharmacy(user.id);
    const allowed: OrderStatus[] = [
      OrderStatus.PROCESSING,
      OrderStatus.READY_FOR_PICKUP,
      OrderStatus.OUT_FOR_DELIVERY,
      OrderStatus.COMPLETED,
    ];
    if (!allowed.includes(dto.status)) {
      throw new ConflictException(`A pharmacy may only move an order to ${allowed.join(', ')}`);
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const { allocation, order } = await this.requireAllocation(tx, pharmacy.id, orderId);
      if (allocation.status === AllocationStatus.REJECTED) {
        throw new ConflictException('This allocation was rejected');
      }

      const allocationTarget =
        dto.status === OrderStatus.PROCESSING
          ? AllocationStatus.CONFIRMED
          : dto.status === OrderStatus.COMPLETED
            ? AllocationStatus.FULFILLED
            : AllocationStatus.READY;

      // A pharmacy may not dispense a prescription it has not physically checked.
      // This is the only verification that matters; a signature code is not.
      const dispensing = allocationTarget === AllocationStatus.READY || allocationTarget === AllocationStatus.FULFILLED;
      if (dispensing && order.prescriptionId) {
        const check = await tx.prescriptionDispensingCheck.findUnique({
          where: { prescriptionId_pharmacyId: { prescriptionId: order.prescriptionId, pharmacyId: pharmacy.id } },
        });
        if (!check) {
          throw new ConflictException(
            'Check the prescription document first: POST /api/pharmacy/orders/:id/prescription-check. ' +
              'The order cannot move to ready or completed until this pharmacy has recorded that check.',
          );
        }
      }

      await tx.pharmacyOrderAllocation.update({
        where: { id: allocation.id },
        data: {
          status: allocationTarget,
          readyAt: allocationTarget === AllocationStatus.READY ? new Date() : undefined,
          completedAt: allocationTarget === AllocationStatus.FULFILLED ? new Date() : undefined,
        },
      });

      const status = await this.orders.applyStatusChange(tx, order, dto.status, {
        userId: user.id,
        role: RoleName.PHARMACY,
        note: dto.note ?? `Status set by ${pharmacy.name}`,
      });

      if (dto.status === OrderStatus.OUT_FOR_DELIVERY) {
        // Every pharmacy leg of a delivered order needs a delivery task, or the
        // courier has nothing to open. Idempotent: re-running adds only the legs
        // that are missing.
        const legs = await tx.pharmacyOrderAllocation.findMany({
          where: { orderId, status: { not: AllocationStatus.REJECTED } },
          select: { id: true, pharmacy: { select: { avgPreparationMinutes: true } } },
        });
        const existing = await tx.deliveryTask.findMany({ where: { orderId }, select: { allocationId: true } });
        const covered = new Set(existing.map((task) => task.allocationId));
        for (const leg of legs) {
          if (covered.has(leg.id)) continue;
          await tx.deliveryTask.create({
            data: {
              orderId,
              allocationId: leg.id,
              estimatedMinutes: leg.pharmacy?.avgPreparationMinutes ?? null,
            },
          });
        }
      }

      if (dto.status === OrderStatus.COMPLETED) {
        // Completing is the moment a hold becomes a sale.
        await this.inventory.consumeForOrder(tx, orderId, user.id);
        const payment = await tx.payment.findFirst({ where: { orderId } });
        if (payment && payment.status !== PaymentStatus.PAID) {
          await tx.payment.update({
            where: { id: payment.id },
            data: {
              status: PaymentStatus.PAID,
              paidAt: new Date(),
              provider: payment.method === PaymentMethod.CASH_ON_DELIVERY ? 'cash' : payment.provider,
            },
          });
        }
        await tx.order.update({ where: { id: orderId }, data: { completedAt: new Date() } });
      }

      return { status, orderId };
    });

    await this.notifyPatient(result.orderId, 'حالة الطلب اتغيرت', `طلبك بقى ${result.status}.`, 'orderStatus', {
      status: result.status,
    });
    return result;
  }


  /**
   * Records that a pharmacist at this pharmacy looked at the original document.
   * It stores who and when, and reports whether the electronic signature still
   * verifies, so the portal can show both facts side by side. It is not a
   * signature check on the platform's behalf: a human made the call.
   */
  async checkPrescription(user: AuthenticatedUser, orderId: string, dto: CheckPrescriptionDto) {
    const pharmacy = await this.context.requirePharmacy(user.id);
    const order = await this.prisma.order.findFirst({ where: { id: orderId } });
    if (!order) throw new NotFoundException('Order not found');
    const allocation = await this.prisma.pharmacyOrderAllocation.findFirst({
      where: { orderId, pharmacyId: pharmacy.id },
      select: { id: true },
    });
    if (!allocation) throw new ForbiddenException('This order has no allocation for your pharmacy');
    if (!order.prescriptionId) {
      throw new ConflictException('This order has no prescription to check; it is an over-the-counter purchase');
    }

    const prescription = await this.prisma.prescription.findUnique({
      where: { id: order.prescriptionId },
      include: {
        doctor: { select: { id: true, fullName: true, licenseNumber: true } },
        items: { orderBy: { position: 'asc' } },
      },
    });
    if (!prescription) throw new NotFoundException('Prescription not found');
    const signature = this.verification.checkSignature(prescription);

    const checkedAt = new Date();
    const check = await this.prisma.prescriptionDispensingCheck.upsert({
      where: { prescriptionId_pharmacyId: { prescriptionId: prescription.id, pharmacyId: pharmacy.id } },
      create: {
        prescriptionId: prescription.id,
        pharmacyId: pharmacy.id,
        orderId,
        checkedByUserId: user.id,
        note: dto.note ?? null,
        checkedAt,
      },
      update: { orderId, checkedByUserId: user.id, note: dto.note ?? null, checkedAt },
    });

    await this.notifyPatient(
      orderId,
      'الصيدلية راجعت الروشتة',
      `${pharmacy.name} سجلت إنها راجعت الروشتة للطلب ده.`,
      'prescriptionChecked',
      { pharmacy: pharmacy.name },
    );

    return {
      check,
      prescriptionId: prescription.id,
      orderId,
      pharmacyId: pharmacy.id,
      electronicSignatureValid: signature.valid,
      signatureReason: signature.reason,
      note:
        'The signature result is information for the pharmacist. The check itself is the pharmacist saying they looked at the original document.',
    };
  }

  private async requireAllocation(tx: Prisma.TransactionClient, pharmacyId: string, orderId: string) {
    const allocation = await tx.pharmacyOrderAllocation.findFirst({ where: { orderId, pharmacyId } });
    if (!allocation) throw new ForbiddenException('This order has no allocation for your pharmacy');
    const order = await tx.order.findUnique({ where: { id: orderId } });
    if (!order) throw new NotFoundException('Order not found');
    return { allocation, order };
  }

  private async notifyPatient(
    orderId: string,
    title: string,
    body: string,
    key: string,
    params: Record<string, string | number> = {},
  ): Promise<void> {
    const order = await this.prisma.order.findUnique({ where: { id: orderId }, select: { patientId: true } });
    if (!order) return;
    await this.notifications.notify(order.patientId, NotificationType.ORDER_UPDATE, title, body, {
      orderId,
      key,
      params: params as Prisma.InputJsonValue,
    });
  }
}
