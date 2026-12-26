import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  AllocationStatus,
  FulfillmentMethod,
  NotificationType,
  OrderOrigin,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  PrescriptionStatus,
  Prisma,
  RoleName,
} from '@prisma/client';
import { randomInt } from 'node:crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../../common/audit/audit.service';
import { AuthenticatedUser } from '../../common/types';
import { buildMeta, pageArgs } from '../../common/dto/pagination.dto';
import { appConfig } from '../../config/env';
import { haversineKm } from '../../common/utils/geo';
import { pricePlan, PricedLine } from '../../common/pricing/plan-pricing';
import { blockingMessage, blockingPrescriptionMedicines } from '../../common/prescriptions/prescription-rules';
import { InventoryService } from '../inventory/inventory.service';
import { PrescriptionCoverageService } from '../prescriptions/prescription-coverage.service';
import { PlatformConfigService } from '../platform/platform-config.service';
import { NotificationsService } from '../notifications/notifications.service';
import { CancelOrderDto, CreateOrderDto, CreateStoreOrderDto, OrderListQueryDto } from './dto/order.dto';
import { PaymentsService } from '../payments/payments.service';
import { canPatientCancel, canTransition, findTransitionPath, isTerminal } from './order-state.machine';

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly inventory: InventoryService,
    private readonly notifications: NotificationsService,
    private readonly payments: PaymentsService,
    private readonly audit: AuditService,
    private readonly platformConfig: PlatformConfigService,
    private readonly coverage: PrescriptionCoverageService,
  ) {}

  /**
   * Creates an order from a chosen plan.
   *
   * Everything that can be rejected is checked before any write, and the whole
   * write (order, items, allocations, payment, reservations) is one transaction:
   * if the last unit was taken by someone else the reserve step throws and no
   * partial order is left behind.
   */
  async create(user: AuthenticatedUser, dto: CreateOrderDto) {
    const plan = await this.prisma.fulfillmentPlan.findFirst({
      where: { id: dto.planId, optimizationRequest: { patientId: user.id } },
      include: {
        items: { include: { pharmacy: true, medicine: true } },
        optimizationRequest: { include: { prescription: { include: { items: true } } } },
      },
    });
    if (!plan) throw new NotFoundException('Plan not found');
    if (!plan.isFeasible) throw new ConflictException('This plan is not feasible');

    const request = plan.optimizationRequest;
    const prescription = request.prescription;
    if (prescription) {
      if (prescription.patientId !== user.id) {
        throw new ForbiddenException('This prescription belongs to another account');
      }
      const lockedStatuses: PrescriptionStatus[] = [
        PrescriptionStatus.ORDERED,
        PrescriptionStatus.FULFILLED,
        PrescriptionStatus.CANCELLED,
      ];
      if (lockedStatuses.includes(prescription.status)) {
        throw new ConflictException(`This prescription is already ${prescription.status}`);
      }
    }
    if (plan.items.length === 0) throw new ConflictException('This plan has no items to order');

    const addressId = dto.addressId ?? request.addressId ?? null;
    const address = addressId
      ? await this.prisma.address.findFirst({ where: { id: addressId, customerProfile: { userId: user.id } } })
      : null;
    if (addressId && !address) throw new NotFoundException('Delivery address not found');
    if (!address && request.fulfillmentMethod === FulfillmentMethod.DELIVERY) {
      throw new BadRequestException('A delivery address is required for a delivery order');
    }

    const inventoryIds = plan.items.map((item) => item.inventoryId).filter((id): id is string => Boolean(id));
    const inventoryRows = await this.prisma.inventory.findMany({
      where: { id: { in: inventoryIds }, pharmacy: { status: 'APPROVED' } },
      include: { pharmacy: true },
    });
    const inventoryById = new Map(inventoryRows.map((row) => [row.id, row]));
    if (inventoryById.size !== new Set(inventoryIds).size) {
      throw new ConflictException(
        'Some medicines in this plan are no longer listed by their pharmacy. Request a new plan.',
      );
    }

    const lines: PricedLine[] = [];
    for (const item of plan.items) {
      const row = item.inventoryId ? inventoryById.get(item.inventoryId) : undefined;
      if (!row) throw new ConflictException('An inventory row in this plan disappeared. Request a new plan.');
      if (row.medicineId !== item.medicineId) {
        throw new ConflictException('This plan no longer matches the pharmacy inventory. Request a new plan.');
      }
      lines.push({
        pharmacyId: row.pharmacyId,
        medicineId: row.medicineId,
        prescriptionItemId: item.prescriptionItemId,
        inventoryId: row.id,
        quantity: item.quantity,
        unitPrice: Number(row.price),
      });
    }

    // Prescription-required rule, enforced again at the point of purchase: a plan
    // can outlive the prescription that justified it, and a direct basket never
    // has one at all.
    const catalogue = await this.prisma.medicine.findMany({
      where: { id: { in: [...new Set(lines.map((line) => line.medicineId))] } },
      select: { id: true, brandName: true, strength: true, requiresPrescription: true },
    });
    const rxLines = catalogue
      .filter((medicine) => medicine.requiresPrescription)
      .map((medicine) => ({
        medicineId: medicine.id,
        name: `${medicine.brandName} ${medicine.strength}`.trim(),
        requiresPrescription: true,
      }));
    if (rxLines.length > 0) {
      const coverage = request.prescriptionId
        ? await this.coverage.coverageFor(user.id, request.prescriptionId)
        : { coveredMedicineIds: null as Set<string> | null, reason: 'MISSING' as const };
      const blocking = blockingPrescriptionMedicines(rxLines, coverage.coveredMedicineIds);
      if (blocking.length > 0) {
        throw new BadRequestException({
          message: blockingMessage(blocking),
          blockingMedicines: blocking,
          prescriptionCheck: coverage.reason,
        });
      }
    }

    const pharmacyIds = [...new Set(lines.map((line) => line.pharmacyId))];
    const pharmacies = new Map(
      pharmacyIds.map((id) => [id, inventoryRows.find((row) => row.pharmacyId === id)!.pharmacy]),
    );
    const deliveryFeeByPharmacy = Object.fromEntries(
      pharmacyIds.map((id) => [
        id,
        request.fulfillmentMethod === FulfillmentMethod.DELIVERY ? Number(pharmacies.get(id)!.deliveryFee) : 0,
      ]),
    );
    const distanceKmByPharmacy = Object.fromEntries(
      pharmacyIds.map((id) => {
        const pharmacy = pharmacies.get(id)!;
        const distance = address
          ? haversineKm(
              { latitude: address.latitude, longitude: address.longitude },
              { latitude: pharmacy.latitude, longitude: pharmacy.longitude },
            )
          : 0;
        return [id, distance];
      }),
    );

    const priced = pricePlan(lines, {
      fulfillmentMethod: request.fulfillmentMethod,
      deliveryFeeByPharmacy,
      distanceKmByPharmacy,
      splitPenaltyPerExtraPharmacy: appConfig.pharmacySplitPenalty,
      timePenaltyPerMinute: appConfig.timePenaltyPerMinute,
      transportationCostPerKm: appConfig.transportationCostPerKm,
      estimatedDeliveryMinutes: plan.estimatedDeliveryMinutes,
      uncertaintyPenalty: Number(plan.uncertaintyPenalty),
      uncertainUnits: plan.uncertainUnits,
    });
    const penalties = priced.splitPenalty.plus(priced.timePenalty).plus(priced.uncertaintyPenalty);

    const order = await this.prisma.$transaction(async (tx) => {
      const orderNumber = await this.nextOrderNumber(tx);
      const created = await tx.order.create({
        data: {
          orderNumber,
          patientId: user.id,
          origin: request.prescriptionId ? OrderOrigin.PRESCRIPTION_PLAN : OrderOrigin.DIRECT_PURCHASE,
          prescriptionId: request.prescriptionId ?? null,
          planId: plan.id,
          status: OrderStatus.PENDING_CONFIRMATION,
          fulfillmentMethod: request.fulfillmentMethod,
          paymentMethod: dto.paymentMethod,
          addressId: address?.id ?? null,
          subtotal: priced.medicineCost,
          deliveryFees: priced.deliveryCost,
          transportationCost: priced.transportationCost,
          penalties,
          totalAmount: priced.totalCost,
          estimatedDeliveryMinutes: plan.estimatedDeliveryMinutes,
          notes: dto.notes ?? null,
        },
      });

      await tx.orderItem.createMany({
        data: plan.items.map((item, index) => ({
          orderId: created.id,
          medicineId: item.medicineId,
          prescriptionItemId: item.prescriptionItemId,
          nameSnapshot: `${item.medicine.brandName} ${item.medicine.strength} (${item.medicine.packSize})`,
          quantity: item.quantity,
          unitPrice: lines[index].unitPrice,
          lineTotal: priced.lineTotals[index].lineTotal,
        })),
      });

      const allocations = new Map<string, string>();
      for (const pharmacyId of pharmacyIds) {
        const allocation = await tx.pharmacyOrderAllocation.create({
          data: {
            orderId: created.id,
            pharmacyId,
            status: AllocationStatus.PENDING_CONFIRMATION,
            subtotal: priced.lineTotals
              .filter((line) => line.pharmacyId === pharmacyId)
              .reduce((sum, line) => sum.plus(line.lineTotal), new Prisma.Decimal(0)),
            deliveryFee: new Prisma.Decimal(deliveryFeeByPharmacy[pharmacyId] ?? 0),
            estimatedReadyMinutes: pharmacies.get(pharmacyId)!.avgPreparationMinutes,
          },
        });
        allocations.set(pharmacyId, allocation.id);
      }

      await tx.payment.create({
        data: {
          orderId: created.id,
          method: dto.paymentMethod,
          status: PaymentStatus.PENDING,
          amount: priced.totalCost,
          provider:
            dto.paymentMethod === PaymentMethod.CASH_ON_DELIVERY
              ? 'cash'
              : dto.paymentMethod === PaymentMethod.MANUAL_TRANSFER
                ? 'manual'
                : 'mock',
        },
      });

      await tx.orderStatusEvent.create({
        data: {
          orderId: created.id,
          fromStatus: null,
          toStatus: OrderStatus.PENDING_CONFIRMATION,
          actorUserId: user.id,
          actorRole: RoleName.PATIENT,
          note: request.prescriptionId
            ? 'Order placed from an optimized plan'
            : 'Order placed from a direct over-the-counter basket',
        },
      });

      await this.inventory.reserveLines(
        tx,
        lines.map((line) => ({
          inventoryId: line.inventoryId as string,
          quantity: line.quantity,
          prescriptionItemId: line.prescriptionItemId ?? null,
        })),
        { orderId: created.id, allocationIdByPharmacy: allocations, actorUserId: user.id },
      );

      if (request.prescriptionId) {
        await tx.prescription.update({
          where: { id: request.prescriptionId },
          data: { status: PrescriptionStatus.ORDERED },
        });
      }

      return created;
    });

    // Card and wallet payments are charged only after the reservation is safely
    // committed. With a live gateway the order stays unpaid here and is settled
    // by the gateway's signed callback, never by this method.
    let paymentResult: { paid: boolean; reference?: string; error?: string; pending?: boolean } = { paid: false };
    const chargedOnline =
      dto.paymentMethod === PaymentMethod.MOCK_CARD || dto.paymentMethod === PaymentMethod.MOCK_WALLET;
    if (chargedOnline) {
      paymentResult = this.payments.testMode
        ? await this.chargeMock(order.id)
        : { paid: false, pending: true };
    }

    await this.notifications.notify(
      user.id,
      NotificationType.ORDER_UPDATE,
      'طلبك اتعمل',
      `طلب ${order.orderNumber} مستني تأكيد الصيدلية.`,
      { orderId: order.id, key: 'orderPlaced', params: { orderNumber: order.orderNumber } },
    );
    for (const pharmacyId of pharmacyIds) {
      const staff = await this.prisma.pharmacyStaff.findMany({ where: { pharmacyId }, select: { userId: true } });
      for (const member of staff) {
        await this.notifications.notify(
          member.userId,
          NotificationType.ORDER_UPDATE,
          'فيه طلب محتاج تأكيدك',
          `الطلب ${order.orderNumber} محتاج تأكيدك.`,
          { orderId: order.id, key: 'orderToConfirm', params: { orderNumber: order.orderNumber } },
        );
      }
    }

    await this.audit.log({
      actorUserId: user.id,
      actorRole: RoleName.PATIENT,
      action: 'order.created',
      entityType: 'Order',
      entityId: order.id,
      metadata: { orderNumber: order.orderNumber, total: priced.totalCost.toFixed(2), planId: plan.id },
    });

    return { ...(await this.findOne(user, order.id)), payment: paymentResult };
  }

  /**
   * An order placed straight from a pharmacy's public store page.
   *
   * Same guarantees as the plan path - one transaction, reserved stock, the
   * prescription rule re-checked - but there is no optimizer and no plan: the
   * patient picked this pharmacy and these lines, so the order carries exactly
   * one allocation.
   */
  async createFromStore(user: AuthenticatedUser, dto: CreateStoreOrderDto) {
    const pharmacy = await this.prisma.pharmacy.findFirst({ where: { id: dto.pharmacyId, status: 'APPROVED' } });
    if (!pharmacy) throw new NotFoundException('Pharmacy not found');

    if (dto.fulfillmentMethod === FulfillmentMethod.DELIVERY && !pharmacy.supportsDelivery) {
      throw new ConflictException('This pharmacy does not deliver; choose pickup');
    }
    if (dto.fulfillmentMethod === FulfillmentMethod.PICKUP && !pharmacy.supportsPickup) {
      throw new ConflictException('This pharmacy does not take pickup orders; choose delivery');
    }

    const address = dto.addressId
      ? await this.prisma.address.findFirst({ where: { id: dto.addressId, customerProfile: { userId: user.id } } })
      : null;
    if (dto.addressId && !address) throw new NotFoundException('Delivery address not found');
    if (dto.fulfillmentMethod === FulfillmentMethod.DELIVERY && !address) {
      throw new BadRequestException('A delivery address is required for a delivery order');
    }

    // One line per medicine: a patient who taps add twice gets two units, not two lines.
    const wanted = new Map<string, number>();
    for (const item of dto.items) {
      wanted.set(item.medicineId, Math.min(99, (wanted.get(item.medicineId) ?? 0) + item.quantity));
    }

    const rows = await this.prisma.inventory.findMany({
      where: { pharmacyId: pharmacy.id, medicineId: { in: [...wanted.keys()] } },
      include: { medicine: true },
    });
    const byMedicine = new Map(rows.map((row) => [row.medicineId, row]));
    const missing = [...wanted.keys()].filter((medicineId) => !byMedicine.has(medicineId));
    if (missing.length > 0) {
      throw new ConflictException({
        message: 'Some medicines in this basket are no longer listed by this pharmacy',
        missingMedicineIds: missing,
      });
    }

    const lines: PricedLine[] = [];
    const rxLines: { medicineId: string; name: string; requiresPrescription: true }[] = [];
    for (const [medicineId, quantity] of wanted) {
      const row = byMedicine.get(medicineId)!;
      if (!row.medicine.isActive) {
        throw new ConflictException(`${row.medicine.brandName} is no longer available in the catalogue`);
      }
      lines.push({
        pharmacyId: pharmacy.id,
        medicineId,
        inventoryId: row.id,
        quantity,
        unitPrice: Number(row.price),
      });
      if (row.medicine.requiresPrescription) {
        rxLines.push({
          medicineId,
          name: `${row.medicine.brandName} ${row.medicine.strength}`.trim(),
          requiresPrescription: true,
        });
      }
    }

    // A store basket never carries a prescription, so every prescription-only
    // line blocks here with the same message the plan checkout uses.
    const blocking = blockingPrescriptionMedicines(rxLines, null);
    if (blocking.length > 0) {
      throw new BadRequestException({
        message: blockingMessage(blocking),
        blockingMedicines: blocking,
        prescriptionCheck: 'MISSING',
      });
    }

    const distanceKm = address
      ? haversineKm(
          { latitude: address.latitude, longitude: address.longitude },
          { latitude: pharmacy.latitude, longitude: pharmacy.longitude },
        )
      : 0;

    const priced = pricePlan(lines, {
      fulfillmentMethod: dto.fulfillmentMethod,
      deliveryFeeByPharmacy: {
        [pharmacy.id]: dto.fulfillmentMethod === FulfillmentMethod.DELIVERY ? Number(pharmacy.deliveryFee) : 0,
      },
      distanceKmByPharmacy: { [pharmacy.id]: distanceKm },
      splitPenaltyPerExtraPharmacy: 0,
      timePenaltyPerMinute: 0,
      transportationCostPerKm: appConfig.transportationCostPerKm,
      estimatedDeliveryMinutes: pharmacy.avgPreparationMinutes,
    });

    const order = await this.prisma.$transaction(async (tx) => {
      const orderNumber = await this.nextOrderNumber(tx);
      const created = await tx.order.create({
        data: {
          orderNumber,
          patientId: user.id,
          origin: OrderOrigin.DIRECT_PURCHASE,
          prescriptionId: null,
          planId: null,
          status: OrderStatus.PENDING_CONFIRMATION,
          fulfillmentMethod: dto.fulfillmentMethod,
          paymentMethod: dto.paymentMethod,
          addressId: address?.id ?? null,
          subtotal: priced.medicineCost,
          deliveryFees: priced.deliveryCost,
          transportationCost: priced.transportationCost,
          penalties: new Prisma.Decimal(0),
          totalAmount: priced.totalCost,
          estimatedDeliveryMinutes: pharmacy.avgPreparationMinutes,
          notes: dto.notes ?? null,
        },
      });

      await tx.orderItem.createMany({
        data: lines.map((line, index) => ({
          orderId: created.id,
          medicineId: line.medicineId,
          nameSnapshot: (() => {
            const medicine = byMedicine.get(line.medicineId)!.medicine;
            return `${medicine.brandName} ${medicine.strength} (${medicine.packSize})`;
          })(),
          quantity: line.quantity,
          unitPrice: line.unitPrice,
          lineTotal: priced.lineTotals[index].lineTotal,
        })),
      });

      const allocation = await tx.pharmacyOrderAllocation.create({
        data: {
          orderId: created.id,
          pharmacyId: pharmacy.id,
          status: AllocationStatus.PENDING_CONFIRMATION,
          subtotal: priced.medicineCost,
          deliveryFee: priced.deliveryCost,
          estimatedReadyMinutes: pharmacy.avgPreparationMinutes,
        },
      });

      await tx.payment.create({
        data: {
          orderId: created.id,
          method: dto.paymentMethod,
          status: PaymentStatus.PENDING,
          amount: priced.totalCost,
          provider:
            dto.paymentMethod === PaymentMethod.CASH_ON_DELIVERY
              ? 'cash'
              : dto.paymentMethod === PaymentMethod.MANUAL_TRANSFER
                ? 'manual'
                : 'mock',
        },
      });

      await tx.orderStatusEvent.create({
        data: {
          orderId: created.id,
          fromStatus: null,
          toStatus: OrderStatus.PENDING_CONFIRMATION,
          actorUserId: user.id,
          actorRole: RoleName.PATIENT,
          note: 'Order placed from the pharmacy store page',
        },
      });

      await this.inventory.reserveLines(
        tx,
        lines.map((line) => ({
          inventoryId: line.inventoryId as string,
          quantity: line.quantity,
          prescriptionItemId: null,
        })),
        { orderId: created.id, allocationIdByPharmacy: new Map([[pharmacy.id, allocation.id]]), actorUserId: user.id },
      );

      return created;
    });

    let paymentResult: { paid: boolean; reference?: string; error?: string; pending?: boolean } = { paid: false };
    const chargedOnline =
      dto.paymentMethod === PaymentMethod.MOCK_CARD || dto.paymentMethod === PaymentMethod.MOCK_WALLET;
    if (chargedOnline) {
      paymentResult = this.payments.testMode
        ? await this.chargeMock(order.id)
        : { paid: false, pending: true };
    }

    await this.notifications.notify(
      user.id,
      NotificationType.ORDER_UPDATE,
      'طلبك اتعمل',
      `طلب ${order.orderNumber} مستني تأكيد الصيدلية.`,
      { orderId: order.id, key: 'orderPlaced', params: { orderNumber: order.orderNumber } },
    );
    const staff = await this.prisma.pharmacyStaff.findMany({ where: { pharmacyId: pharmacy.id }, select: { userId: true } });
    for (const member of staff) {
      await this.notifications.notify(
        member.userId,
        NotificationType.ORDER_UPDATE,
        'فيه طلب محتاج تأكيدك',
        `الطلب ${order.orderNumber} محتاج تأكيدك.`,
        { orderId: order.id, key: 'orderToConfirm', params: { orderNumber: order.orderNumber } },
      );
    }

    await this.audit.log({
      actorUserId: user.id,
      actorRole: RoleName.PATIENT,
      action: 'order.created',
      entityType: 'Order',
      entityId: order.id,
      metadata: {
        orderNumber: order.orderNumber,
        total: priced.totalCost.toFixed(2),
        source: 'store',
        pharmacyId: pharmacy.id,
      },
    });

    return { ...(await this.findOne(user, order.id)), payment: paymentResult };
  }

  async list(user: AuthenticatedUser, query: OrderListQueryDto) {
    const { skip, take, page, limit } = pageArgs(query);
    const where: Prisma.OrderWhereInput = { patientId: user.id };
    if (query.status) where.status = query.status;
    const [data, total] = await this.prisma.$transaction([
      this.prisma.order.findMany({
        where,
        skip,
        take,
        orderBy: { placedAt: 'desc' },
        include: {
          items: true,
          allocations: { include: { pharmacy: { select: { id: true, name: true, city: true } } } },
          prescription: { select: { id: true, status: true } },
        },
      }),
      this.prisma.order.count({ where }),
    ]);
    return { data, meta: buildMeta(total, page, limit) };
  }

  async findOne(user: AuthenticatedUser, id: string) {
    const order = await this.prisma.order.findFirst({
      where: user.role === RoleName.ADMIN ? { id } : { id, patientId: user.id },
      include: {
        items: {
          include: {
            medicine: {
              select: {
                id: true,
                brandName: true,
                genericName: true,
                strength: true,
                packSize: true,
                requiresPrescription: true,
              },
            },
          },
        },
        allocations: {
          include: {
            pharmacy: {
              select: {
                id: true,
                name: true,
                phone: true,
                city: true,
                district: true,
                addressLine: true,
                latitude: true,
                longitude: true,
              },
            },
          },
        },
        payments: true,
        deliveryTasks: true,
        statusEvents: { orderBy: { createdAt: 'asc' } },
        address: true,
        prescription: { select: { id: true, status: true, doctorName: true } },
      },
    });
    if (!order) throw new NotFoundException('Order not found');
    return order;
  }

  async timeline(user: AuthenticatedUser, id: string) {
    await this.findOne(user, id);
    return this.prisma.orderStatusEvent.findMany({ where: { orderId: id }, orderBy: { createdAt: 'asc' } });
  }

  async cancel(user: AuthenticatedUser, id: string, dto: CancelOrderDto) {
    const order = await this.prisma.order.findFirst({ where: { id, patientId: user.id } });
    if (!order) throw new NotFoundException('Order not found');

    const windowMinutes = await this.platformConfig.getNumber(
      'cancellationWindowMinutes',
      appConfig.cancellationWindowMinutes,
    );
    const decision = canPatientCancel(order.status, order.placedAt, windowMinutes);
    if (!decision.allowed) throw new ConflictException(decision.reason ?? 'This order can no longer be cancelled');

    const cancelled = await this.prisma.$transaction(async (tx) => {
      await this.inventory.releaseForOrder(tx, order.id, 'RELEASE', user.id);
      await tx.pharmacyOrderAllocation.updateMany({
        where: {
          orderId: order.id,
          status: { in: [AllocationStatus.PENDING_CONFIRMATION, AllocationStatus.CONFIRMED] },
        },
        data: { status: AllocationStatus.CANCELLED },
      });
      await tx.order.update({
        where: { id: order.id },
        data: {
          status: OrderStatus.CANCELLED,
          cancelledAt: new Date(),
          cancellationReason: dto.reason ?? 'Cancelled by the patient',
        },
      });
      await tx.orderStatusEvent.create({
        data: {
          orderId: order.id,
          fromStatus: order.status,
          toStatus: OrderStatus.CANCELLED,
          actorUserId: user.id,
          actorRole: RoleName.PATIENT,
          note: dto.reason ?? 'Cancelled by the patient',
        },
      });
      if (order.prescriptionId) {
        await tx.prescription.update({
          where: { id: order.prescriptionId },
          data: { status: PrescriptionStatus.OPTIMIZED },
        });
      }
      return tx.order.findUniqueOrThrow({ where: { id: order.id } });
    });

    const paid = await this.prisma.payment.findMany({ where: { orderId: order.id, status: PaymentStatus.PAID } });
    for (const payment of paid) {
      const refund = await this.payments.refund(
        payment.provider,
        payment.providerReference ?? payment.id,
        payment.amount.toFixed(2),
      );
      if (refund.success) {
        await this.prisma.payment.update({ where: { id: payment.id }, data: { status: PaymentStatus.REFUNDED } });
      }
    }

    await this.notifications.notify(
      user.id,
      NotificationType.ORDER_UPDATE,
      'الطلب اتلغى',
      `الطلب ${order.orderNumber} اتلغى.`,
      { orderId: order.id, key: 'orderCancelled', params: { orderNumber: order.orderNumber } },
    );
    await this.audit.log({
      actorUserId: user.id,
      actorRole: RoleName.PATIENT,
      action: 'order.cancelled',
      entityType: 'Order',
      entityId: order.id,
      metadata: { reason: dto.reason ?? null },
    });
    return cancelled;
  }

  /** Mock card charge, retryable from the order page. */
  async chargeMock(orderId: string) {
    const order = await this.prisma.order.findUnique({ where: { id: orderId }, include: { payments: true } });
    if (!order) throw new NotFoundException('Order not found');
    const payment = order.payments.find((p) => p.status !== PaymentStatus.PAID) ?? order.payments[0];
    if (!payment) throw new ConflictException('This order has no payment record');
    if (payment.status === PaymentStatus.PAID) return { paid: true, reference: payment.providerReference ?? undefined };

    const result = await this.payments.charge({
      orderId: order.id,
      amount: payment.amount.toFixed(2),
      currency: payment.currency,
      method: payment.method,
    });
    await this.prisma.payment.update({
      where: { id: payment.id },
      data: result.success
        ? { status: PaymentStatus.PAID, providerReference: result.reference, paidAt: new Date() }
        : { status: PaymentStatus.FAILED, failureReason: result.failureReason ?? 'Charge failed' },
    });
    return { paid: result.success, reference: result.reference, error: result.failureReason };
  }

  async pay(user: AuthenticatedUser, id: string) {
    const order = await this.prisma.order.findFirst({ where: { id, patientId: user.id } });
    if (!order) throw new NotFoundException('Order not found');
    if (order.paymentMethod === PaymentMethod.CASH_ON_DELIVERY) {
      throw new ConflictException('This order is cash on delivery; nothing is charged online');
    }
    if (isTerminal(order.status)) throw new ConflictException(`Order is ${order.status}`);
    if (!this.payments.testMode) {
      throw new ConflictException('This order is settled on the payment gateway; start the checkout from the order page');
    }
    const result = await this.chargeMock(order.id);
    if (result.paid && order.status === OrderStatus.PAYMENT_PENDING) {
      await this.prisma.order.update({ where: { id: order.id }, data: { status: OrderStatus.PROCESSING } });
    }
    return result;
  }

  /** One transition path for every actor, so patient, pharmacy and admin views agree. */
  async applyStatusChange(
    tx: Prisma.TransactionClient,
    order: { id: string; status: OrderStatus },
    toStatus: OrderStatus,
    actor: { userId?: string | null; role?: RoleName | null; note?: string | null },
  ): Promise<OrderStatus> {
    if (order.status === toStatus) return toStatus;

    const path = canTransition(order.status, toStatus) ? [order.status, toStatus] : findTransitionPath(order.status, toStatus);
    if (!path) throw new ConflictException(`An order cannot move from ${order.status} to ${toStatus}`);

    let previous = order.status;
    for (const step of path.slice(1)) {
      await tx.orderStatusEvent.create({
        data: {
          orderId: order.id,
          fromStatus: previous,
          toStatus: step,
          actorUserId: actor.userId ?? null,
          actorRole: actor.role ?? null,
          note: actor.note ?? null,
        },
      });
      previous = step;
    }
    await tx.order.update({ where: { id: order.id }, data: { status: toStatus } });
    return toStatus;
  }

  private async nextOrderNumber(tx: Prisma.TransactionClient): Promise<string> {
    const stamp = new Date().toISOString().slice(2, 10).replace(/-/g, '');
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const candidate = `RSH-${stamp}-${randomInt(1000, 10000)}`;
      const clash = await tx.order.findUnique({ where: { orderNumber: candidate }, select: { id: true } });
      if (!clash) return candidate;
    }
    return `RSH-${stamp}-${Date.now().toString().slice(-6)}`;
  }
}
