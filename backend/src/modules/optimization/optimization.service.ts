import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import {
  FulfillmentMethod,
  OptimizationKind,
  OptimizationPriority,
  OptimizationStatus,
  PrescriptionStatus,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthenticatedUser } from '../../common/types';
import { appConfig } from '../../config/env';
import { haversineKm } from '../../common/utils/geo';
import { pricePlan, PricedLine } from '../../common/pricing/plan-pricing';
import { NotificationsService } from '../notifications/notifications.service';
import { isOpenAt, minutesUntilOpen } from '../pharmacies/operating-hours';
import {
  blockingMessage,
  blockingPrescriptionMedicines,
} from '../../common/prescriptions/prescription-rules';
import { PrescriptionCoverageService } from '../prescriptions/prescription-coverage.service';
import { CreateOptimizationRequestDto, DirectBasketItemDto } from './dto/optimization.dto';
import { OptimizationClient } from './optimization-client.service';
import {
  PLAN_KIND_ORDER,
  PRIORITY_TO_SOLVER,
  STRATEGY_TO_PLAN_KIND,
  SolverPharmacy,
  SolverPlan,
  SolverRequest,
  SolverResponse,
} from './optimization-contract';

const CITY_SPEED_KMH = 20;
const INVENTORY_FRESHNESS_HOURS = 24;

@Injectable()
export class OptimizationService {
  private readonly logger = new Logger(OptimizationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly client: OptimizationClient,
    private readonly notifications: NotificationsService,
    private readonly coverage: PrescriptionCoverageService,
  ) {}

  async create(user: AuthenticatedUser, dto: CreateOptimizationRequestDto) {
    const wantsPrescription = Boolean(dto.prescriptionId);
    const wantsBasket = Boolean(dto.items && dto.items.length > 0);
    if (wantsPrescription === wantsBasket) {
      throw new BadRequestException(
        'Send prescriptionId to plan a prescription, or items to buy over-the-counter medicines. Exactly one is required.',
      );
    }
    const kind = wantsPrescription ? OptimizationKind.PRESCRIPTION : OptimizationKind.DIRECT;
    const resolved = wantsPrescription
      ? await this.prescriptionLines(user, dto.prescriptionId as string)
      : { prescription: null, lines: await this.directLines(dto.items ?? []) };
    const prescription = resolved.prescription;
    const matched = resolved.lines;

    const address = dto.addressId
      ? await this.prisma.address.findFirst({
          where: { id: dto.addressId, customerProfile: { userId: user.id } },
        })
      : await this.prisma.address.findFirst({
          where: { customerProfile: { userId: user.id } },
          orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
        });
    if (!address) throw new BadRequestException('Add a delivery address before requesting a plan');

    const priority = dto.priority ?? OptimizationPriority.LOWEST_COST;
    const weights = this.weightsFor(priority);
    const now = new Date();
    const patientLocation = { lat: Number(address.latitude), lon: Number(address.longitude) };
    const medicineIds = matched.map((item) => item.medicineId as string);

    const pharmacies = await this.prisma.pharmacy.findMany({
      where: {
        status: 'APPROVED',
        ...(dto.fulfillmentMethod === FulfillmentMethod.DELIVERY
          ? { supportsDelivery: true }
          : { supportsPickup: true }),
        inventory: { some: { medicineId: { in: medicineIds }, quantity: { gt: 0 } } },
      },
      include: {
        operatingHours: true,
        inventory: { where: { medicineId: { in: medicineIds } } },
      },
    });

    const solverPharmacies: SolverPharmacy[] = [];
    const pharmacyMeta = new Map<
      string,
      { deliveryFee: number; distanceKm: number; openNow: boolean; estimatedDeliveryMinutes: number; inventoryByMedicine: Map<string, { inventoryId: string; unitPrice: number; available: number }> }
    >();

    for (const pharmacy of pharmacies) {
      const distanceKm = haversineKm({ latitude: patientLocation.lat, longitude: patientLocation.lon }, {
        latitude: pharmacy.latitude,
        longitude: pharmacy.longitude,
      });
      if (dto.fulfillmentMethod === FulfillmentMethod.DELIVERY && distanceKm > Number(pharmacy.deliveryRadiusKm)) {
        continue;
      }
      const openNow = isOpenAt(pharmacy.operatingHours, now);
      const opensIn = minutesUntilOpen(pharmacy.operatingHours, now);
      const travelMinutes = Math.ceil((distanceKm / CITY_SPEED_KMH) * 60);
      const estimatedDeliveryMinutes = pharmacy.avgPreparationMinutes + travelMinutes + (openNow ? 0 : opensIn);

      const inventoryByMedicine = new Map<string, { inventoryId: string; unitPrice: number; available: number }>();
      const solverInventory = pharmacy.inventory
        .map((row) => {
          const available = row.quantity - row.reservedQuantity;
          inventoryByMedicine.set(row.medicineId, {
            inventoryId: row.id,
            unitPrice: Number(row.price),
            available,
          });
          return { medicineId: row.medicineId, unitPrice: Number(row.price), availableQuantity: Math.max(0, available) };
        })
        .filter((row) => row.availableQuantity > 0);

      if (solverInventory.length === 0) continue;

      const freshest = Math.max(...pharmacy.inventory.map((row) => row.updatedAt.getTime()));
      const freshnessHours = (now.getTime() - freshest) / 3_600_000;
      const confirmed = freshnessHours <= INVENTORY_FRESHNESS_HOURS;

      const deliveryFee = dto.fulfillmentMethod === FulfillmentMethod.DELIVERY ? Number(pharmacy.deliveryFee) : 0;
      solverPharmacies.push({
        pharmacyId: pharmacy.id,
        name: pharmacy.name,
        lat: Number(pharmacy.latitude),
        lon: Number(pharmacy.longitude),
        deliveryFee,
        estimatedDeliveryMinutes,
        confirmed,
        openNow,
        inventory: solverInventory,
      });
      pharmacyMeta.set(pharmacy.id, {
        deliveryFee,
        distanceKm,
        openNow,
        estimatedDeliveryMinutes,
        inventoryByMedicine,
      });
    }

    if (solverPharmacies.length === 0) {
      throw new ConflictException(
        'No approved pharmacy currently stocks any of these medicines within your delivery area. Nothing was optimised.',
      );
    }

    const solverRequest: SolverRequest = {
      priority: PRIORITY_TO_SOLVER[priority],
      maxDeliveryMinutes: dto.maxDeliveryMinutes,
      deliveryAddress: patientLocation,
      items: matched.map((item) => ({
        prescriptionItemId: item.id ?? undefined,
        medicineId: item.medicineId,
        medicineName: [item.rawName, item.strength].filter(Boolean).join(' '),
        quantity: item.quantity,
      })),
      pharmacies: solverPharmacies,
      weights,
      timeLimitSeconds: 10,
    };

    const request = await this.prisma.optimizationRequest.create({
      data: {
        patientId: user.id,
        kind,
        prescriptionId: prescription?.id ?? null,
        directItems: dto.items ? (dto.items as unknown as Prisma.InputJsonValue) : undefined,
        addressId: address.id,
        fulfillmentMethod: dto.fulfillmentMethod,
        maxDeliveryMinutes: dto.maxDeliveryMinutes ?? null,
        priority,
        status: OptimizationStatus.PENDING,
        requestPayload: solverRequest as unknown as Prisma.InputJsonValue,
      },
    });

    let result: { response: SolverResponse; durationMs: number };
    try {
      result = await this.client.solve(solverRequest);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Optimization failed';
      await this.prisma.optimizationRequest.update({
        where: { id: request.id },
        data: { status: OptimizationStatus.FAILED, errorMessage: message.slice(0, 900), completedAt: new Date() },
      });
      throw error;
    }

    const { response, durationMs } = result;

    if (response.status === 'infeasible') {
      await this.prisma.optimizationRequest.update({
        where: { id: request.id },
        data: {
          status: OptimizationStatus.INFEASIBLE,
          responsePayload: response as unknown as Prisma.InputJsonValue,
          solverMeta: (response.diagnostics ?? {}) as Prisma.InputJsonValue,
          errorMessage: response.reason ?? 'No feasible plan',
          durationMs,
          completedAt: new Date(),
        },
      });
      await this.notifications.notify(
        user.id,
        'PRESCRIPTION_UPDATE',
        'مفيش خطة متاحة دلوقتي',
        'مفيش تشكيلة صيدليات تقدر توفّر كل الأصناف دلوقتي. جرّب تعدّل الكميات أو ابعت الروشتة تاني.',
        { optimizationRequestId: request.id, key: 'planInfeasible', params: {} },
      );
      return {
        requestId: request.id,
        status: 'INFEASIBLE',
        plans: [],
        missing: response.missing ?? [],
        reason: response.reason ?? null,
        nextSteps: response.nextSteps ?? [],
        diagnostics: response.diagnostics ?? null,
        durationMs,
      };
    }

    const stored = await this.persistPlans(request.id, response, pharmacyMeta, dto.fulfillmentMethod, weights, durationMs);

    if (prescription) {
      await this.prisma.prescription.update({
        where: { id: prescription.id },
        data: { status: PrescriptionStatus.OPTIMIZED },
      });
    }
    await this.notifications.notify(
      user.id,
      'PRESCRIPTION_UPDATE',
      'خطط الطلب جاهزة',
      `حسبنا ${stored.length} خطة لروشتتك.`,
      { optimizationRequestId: request.id, key: 'plansReady', params: { count: stored.length } },
    );

    return {
      requestId: request.id,
      status: 'SUCCEEDED',
      plans: stored,
      missing: response.missing ?? [],
      reason: null,
      nextSteps: response.nextSteps ?? [],
      diagnostics: response.diagnostics ?? null,
      durationMs,
    };
  }

  async getRequest(user: AuthenticatedUser, id: string) {
    const request = await this.prisma.optimizationRequest.findFirst({
      where: { id, patientId: user.id },
      include: {
        plans: {
          orderBy: { rank: 'asc' },
          include: { items: { include: { pharmacy: { select: { id: true, name: true, city: true } }, medicine: { select: { id: true, brandName: true, strength: true } } } } },
        },
      },
    });
    if (!request) throw new NotFoundException('Optimization request not found');
    return request;
  }

  async listPlans(user: AuthenticatedUser, requestId: string) {
    const request = await this.getRequest(user, requestId);
    return { requestId: request.id, status: request.status, plans: request.plans };
  }

  async getPlan(user: AuthenticatedUser, planId: string) {
    const plan = await this.prisma.fulfillmentPlan.findFirst({
      where: { id: planId, optimizationRequest: { patientId: user.id } },
      include: {
        optimizationRequest: { select: { id: true, priority: true, fulfillmentMethod: true, status: true, prescriptionId: true } },
        items: {
          include: {
            pharmacy: { select: { id: true, name: true, city: true, district: true, phone: true, latitude: true, longitude: true } },
            medicine: { select: { id: true, brandName: true, genericName: true, strength: true, packSize: true } },
          },
        },
      },
    });
    if (!plan) throw new NotFoundException('Plan not found');
    return plan;
  }

  /**
   * Persists the optimizer's plans with backend-computed money.
   *
   * The engine's allocation decides *what* to buy and *where*; the prices, fees
   * and totals stored here come from the database, so a stale or manipulated
   * solver response can never set the amount a patient is charged.
   */
  private async persistPlans(
    requestId: string,
    response: SolverResponse,
    pharmacyMeta: Map<
      string,
      { deliveryFee: number; distanceKm: number; openNow: boolean; estimatedDeliveryMinutes: number; inventoryByMedicine: Map<string, { inventoryId: string; unitPrice: number; available: number }> }
    >,
    fulfillmentMethod: FulfillmentMethod,
    weights: Required<{ splitPenalty: number; timePenaltyPerMinute: number; transportPerKm: number; uncertaintyPerUnit: number }>,
    durationMs: number,
  ) {
    const ordered = [...response.plans].sort(
      (a, b) => PLAN_KIND_ORDER.indexOf(STRATEGY_TO_PLAN_KIND[a.strategy]) - PLAN_KIND_ORDER.indexOf(STRATEGY_TO_PLAN_KIND[b.strategy]),
    );

    const created = await this.prisma.$transaction(async (tx) => {
      const rows = [];
      for (let index = 0; index < ordered.length; index += 1) {
        const plan = ordered[index];
        const kind = STRATEGY_TO_PLAN_KIND[plan.strategy];
        const lines: PricedLine[] = [];
        const prescriptionItemLookup = await this.buildPrescriptionItemLookup(tx, requestId);

        for (const allocation of plan.allocations ?? []) {
          const meta = pharmacyMeta.get(allocation.pharmacyId);
          for (const item of allocation.items ?? []) {
            const inventory = meta?.inventoryByMedicine.get(item.medicineId);
            if (!inventory) {
              this.logger.warn(
                `Solver allocated medicine ${item.medicineId} at pharmacy ${allocation.pharmacyId} with no matching inventory row; skipping that line`,
              );
              continue;
            }
            lines.push({
              pharmacyId: allocation.pharmacyId,
              medicineId: item.medicineId,
              prescriptionItemId: prescriptionItemLookup.get(item.medicineId) ?? null,
              inventoryId: inventory.inventoryId,
              quantity: item.quantity,
              unitPrice: inventory.unitPrice,
            });
          }
        }

        const priced = pricePlan(lines, {
          fulfillmentMethod,
          deliveryFeeByPharmacy: Object.fromEntries([...pharmacyMeta].map(([id, meta]) => [id, meta.deliveryFee])),
          distanceKmByPharmacy: Object.fromEntries([...pharmacyMeta].map(([id, meta]) => [id, meta.distanceKm])),
          splitPenaltyPerExtraPharmacy: weights.splitPenalty,
          timePenaltyPerMinute: weights.timePenaltyPerMinute,
          transportationCostPerKm: weights.transportPerKm,
          estimatedDeliveryMinutes: plan.estimatedDeliveryMinutes ?? 0,
          uncertaintyPenalty: (plan.uncertainUnits ?? 0) * weights.uncertaintyPerUnit,
          uncertainUnits: plan.uncertainUnits ?? 0,
        });

        const record = await tx.fulfillmentPlan.create({
          data: {
            optimizationRequestId: requestId,
            kind,
            totalMedicineCost: priced.medicineCost,
            totalDeliveryCost: priced.deliveryCost,
            totalTransportationCost: priced.transportationCost,
            splitPenalty: priced.splitPenalty,
            timePenalty: priced.timePenalty,
            uncertaintyPenalty: priced.uncertaintyPenalty,
            uncertainUnits: priced.uncertainUnits,
            totalCost: priced.totalCost,
            pharmacyCount: priced.pharmacyCount,
            estimatedDeliveryMinutes: plan.estimatedDeliveryMinutes ?? 0,
            isFeasible: true,
            unfulfilledItems: (plan.unfulfilled ?? []) as unknown as Prisma.InputJsonValue,
            explanation: plan.explanation ?? null,
            rank: index,
            items: {
              create: priced.lineTotals.map((line, lineIndex) => ({
                pharmacyId: line.pharmacyId,
                medicineId: line.medicineId,
                prescriptionItemId: lines[lineIndex].prescriptionItemId ?? null,
                inventoryId: lines[lineIndex].inventoryId ?? null,
                quantity: line.quantity,
                unitPrice: line.unitPrice,
                lineTotal: line.lineTotal,
              })),
            },
          },
          include: { items: true },
        });
        rows.push(record);
      }

      await tx.optimizationRequest.update({
        where: { id: requestId },
        data: {
          status: OptimizationStatus.SUCCEEDED,
          responsePayload: response as unknown as Prisma.InputJsonValue,
          solverMeta: (response.diagnostics ?? {}) as Prisma.InputJsonValue,
          durationMs,
          completedAt: new Date(),
          errorMessage: null,
        },
      });
      return rows;
    });

    return created;
  }

  private async buildPrescriptionItemLookup(
    tx: Prisma.TransactionClient,
    requestId: string,
  ): Promise<Map<string, string>> {
    const request = await tx.optimizationRequest.findUnique({
      where: { id: requestId },
      include: { prescription: { include: { items: true } } },
    });
    const lookup = new Map<string, string>();
    for (const item of request?.prescription?.items ?? []) {
      if (item.medicineId && !lookup.has(item.medicineId)) lookup.set(item.medicineId, item.id);
    }
    return lookup;
  }


  /** Lines for a prescription plan, with the prescription-required rule applied. */
  private async prescriptionLines(user: AuthenticatedUser, prescriptionId: string) {
    const prescription = await this.prisma.prescription.findFirst({
      where: { id: prescriptionId, patientId: user.id },
      include: { items: { include: { medicine: true }, orderBy: { position: 'asc' } } },
    });
    if (!prescription) throw new NotFoundException('Prescription not found');
    if (
      prescription.status !== PrescriptionStatus.CONFIRMED &&
      prescription.status !== PrescriptionStatus.OPTIMIZED
    ) {
      throw new ConflictException(`Prescription is ${prescription.status}. Confirm it before requesting a plan.`);
    }

    const lines = prescription.items
      .filter((item) => item.medicineId && item.medicine)
      .map((item) => ({
        id: item.id as string | null,
        medicineId: item.medicineId as string,
        quantity: item.quantity,
        rawName: item.rawName,
        strength: item.strength,
        requiresPrescription: item.medicine!.requiresPrescription,
        name: `${item.medicine!.brandName} ${item.medicine!.strength}`.trim(),
      }));
    if (lines.length === 0) {
      throw new BadRequestException('No prescription item is matched to a catalog medicine yet');
    }

    const coverage = await this.coverage.coverageFor(user.id, prescription.id);
    const blocking = blockingPrescriptionMedicines(lines, coverage.coveredMedicineIds);
    if (blocking.length > 0) {
      throw new BadRequestException({ message: blockingMessage(blocking), blockingMedicines: blocking });
    }
    return { prescription, lines };
  }

  /**
   * Lines for a direct over-the-counter basket. It reuses the same solver and
   * the same stored money; the only difference is that no prescription is
   * involved, so any prescription-required medicine is refused here.
   */
  private async directLines(items: DirectBasketItemDto[]) {
    const quantities = new Map<string, number>();
    for (const item of items) {
      quantities.set(item.medicineId, Math.min(99, (quantities.get(item.medicineId) ?? 0) + item.quantity));
    }
    const ids = [...quantities.keys()];
    const medicines = await this.prisma.medicine.findMany({ where: { id: { in: ids }, isActive: true } });
    if (medicines.length !== ids.length) {
      throw new BadRequestException('One or more selected medicines are not in the active catalogue');
    }
    const lines = medicines.map((medicine) => ({
      id: null as string | null,
      medicineId: medicine.id,
      quantity: quantities.get(medicine.id) as number,
      rawName: `${medicine.brandName} ${medicine.strength}`.trim(),
      strength: medicine.strength,
      requiresPrescription: medicine.requiresPrescription,
      name: `${medicine.brandName} ${medicine.strength}`.trim(),
    }));

    const blocking = blockingPrescriptionMedicines(lines, null);
    if (blocking.length > 0) {
      throw new BadRequestException({
        message: `These medicines require a prescription and cannot be bought directly: ${blocking
          .map((item) => item.name)
          .join('، ')}`,
        blockingMedicines: blocking,
      });
    }
    return lines;
  }

  private weightsFor(priority: OptimizationPriority): Required<{
    splitPenalty: number;
    timePenaltyPerMinute: number;
    transportPerKm: number;
    uncertaintyPerUnit: number;
  }> {
    const base = {
      splitPenalty: appConfig.pharmacySplitPenalty,
      timePenaltyPerMinute: appConfig.timePenaltyPerMinute,
      transportPerKm: appConfig.transportationCostPerKm,
      uncertaintyPerUnit: 5,
    };
    if (priority === OptimizationPriority.MINIMUM_PHARMACIES) {
      return { ...base, splitPenalty: base.splitPenalty * 3 };
    }
    if (priority === OptimizationPriority.FASTEST) {
      return { ...base, timePenaltyPerMinute: base.timePenaltyPerMinute * 3 };
    }
    return base;
  }
}
