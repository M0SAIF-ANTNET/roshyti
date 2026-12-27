import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InventoryChangeReason, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { appConfig } from '../../config/env';
import { parseCsv } from '../../common/utils/csv';
import { pageArgs, buildMeta } from '../../common/dto/pagination.dto';
import { PharmacyContextService } from '../pharmacies/pharmacy-context.service';
import { CreateInventoryDto, ImportInventoryCsvDto, InventoryListQueryDto, UpdateInventoryDto } from './dto/inventory.dto';

export type TxClient = Prisma.TransactionClient;

export interface LockedInventoryRow {
  id: string;
  pharmacyId: string;
  quantity: number;
  reservedQuantity: number;
  price: string | number;
}

export interface ReservationLine {
  inventoryId: string;
  quantity: number;
  prescriptionItemId?: string | null;
}

export interface ReservationContext {
  orderId: string;
  allocationIdByPharmacy?: Map<string, string>;
  actorUserId?: string | null;
  ttlMinutes?: number;
}

export interface CreatedReservation {
  id: string;
  inventoryId: string;
  pharmacyId: string;
  quantity: number;
}

/** Units a customer can actually buy right now. */
export function availableQuantity(row: { quantity: number; reservedQuantity: number }): number {
  return row.quantity - row.reservedQuantity;
}

/** How often an instance will look for expired holds while serving requests. */
const SWEEP_INTERVAL_MS = 3 * 60_000;
/** Advisory-lock key so two instances never sweep at the same time. */
const SWEEP_LOCK_KEY = 918_273_645;

@Injectable()
export class InventoryService {
  private readonly logger = new Logger(InventoryService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly context: PharmacyContextService,
  ) {}

  /**
   * Expired reservations are released from the request path, not from a timer:
   * a resident interval would keep an instance alive around the clock, and the
   * deployment has to be free to scale to zero. The throttle below keeps it to
   * one sweep every few minutes per instance, and the advisory lock keeps two
   * instances from sweeping at the same time.
   */
  private lastSweepAt = 0;
  private sweeping = false;

  private maybeSweepExpiredReservations(): void {
    const now = Date.now();
    if (this.sweeping || now - this.lastSweepAt < SWEEP_INTERVAL_MS) return;
    this.sweeping = true;
    this.lastSweepAt = now;
    void this.sweepExpiredReservations().finally(() => {
      this.sweeping = false;
    });
  }

  private async sweepExpiredReservations(): Promise<void> {
    try {
      await this.prisma.$transaction(async (tx) => {
        const rows = await tx.$queryRaw<{ locked: boolean }[]>`SELECT pg_try_advisory_lock(${SWEEP_LOCK_KEY}) AS locked`;
        if (!rows[0]?.locked) return;
        try {
          const stale = await tx.inventoryReservation.findMany({
            where: { status: 'ACTIVE', expiresAt: { lt: new Date() } },
            select: { orderId: true },
            take: 200,
          });
          const orderIds = [...new Set(stale.map((row) => row.orderId).filter((id): id is string => Boolean(id)))];
          let released = 0;
          for (const orderId of orderIds) {
            released += await this.releaseForOrder(tx, orderId, 'EXPIRY');
          }
          if (released > 0) this.logger.log(`Released ${released} expired reservation(s)`);
        } finally {
          await tx.$executeRaw`SELECT pg_advisory_unlock(${SWEEP_LOCK_KEY})`;
        }
      });
    } catch (error) {
      this.logger.warn(`Reservation expiry sweep failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  async list(userId: string, query: InventoryListQueryDto) {
    this.maybeSweepExpiredReservations();
    const pharmacy = await this.context.requirePharmacy(userId);
    const { skip, take, page, limit } = pageArgs(query as unknown as { page?: number; limit?: number });
    const where: Prisma.InventoryWhereInput = { pharmacyId: pharmacy.id };
    if (query.q) {
      where.medicine = {
        OR: [
          { brandName: { contains: query.q, mode: 'insensitive' } },
          { genericName: { contains: query.q, mode: 'insensitive' } },
        ],
      };
    }
    if (query.lowStock) where.quantity = { lte: 5 };

    const [data, total] = await this.prisma.$transaction([
      this.prisma.inventory.findMany({
        where,
        skip,
        take,
        orderBy: { updatedAt: 'desc' },
        include: { medicine: { select: { id: true, brandName: true, genericName: true, strength: true, dosageForm: true, packSize: true } } },
      }),
      this.prisma.inventory.count({ where }),
    ]);
    return {
      data: data.map((row) => ({ ...row, availableQuantity: availableQuantity(row) })),
      meta: buildMeta(total, page, limit),
    };
  }

  async create(userId: string, dto: CreateInventoryDto) {
    const pharmacy = await this.context.requirePharmacy(userId);
    const medicine = await this.prisma.medicine.findUnique({ where: { id: dto.medicineId } });
    if (!medicine) throw new NotFoundException('Medicine not found in the catalog');

    const existing = await this.prisma.inventory.findUnique({
      where: { pharmacyId_medicineId: { pharmacyId: pharmacy.id, medicineId: dto.medicineId } },
    });
    if (existing) {
      throw new ConflictException('This medicine is already in your inventory. Edit the existing row instead.');
    }

    return this.prisma.$transaction(async (tx) => {
      const created = await tx.inventory.create({
        data: {
          pharmacyId: pharmacy.id,
          medicineId: dto.medicineId,
          quantity: dto.quantity,
          price: new Prisma.Decimal(dto.price),
          batchNumber: dto.batchNumber ?? null,
          expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
          lastCountedAt: new Date(),
        },
      });
      await tx.inventoryHistory.create({
        data: {
          inventoryId: created.id,
          change: dto.quantity,
          quantityBefore: 0,
          quantityAfter: dto.quantity,
          reservedBefore: 0,
          reservedAfter: 0,
          reason: InventoryChangeReason.MANUAL_ADJUSTMENT,
          note: 'Initial stock record',
          actorUserId: userId,
        },
      });
      return created;
    });
  }

  async update(userId: string, inventoryId: string, dto: UpdateInventoryDto) {
    const pharmacy = await this.context.requirePharmacy(userId);
    const current = await this.prisma.inventory.findFirst({ where: { id: inventoryId, pharmacyId: pharmacy.id } });
    if (!current) throw new NotFoundException('Inventory row not found');
    if (dto.quantity !== undefined && dto.quantity < current.reservedQuantity) {
      throw new BadRequestException(
        `Cannot set stock below the ${current.reservedQuantity} units currently reserved for open orders`,
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.inventory.update({
        where: { id: current.id },
        data: {
          quantity: dto.quantity,
          price: dto.price === undefined ? undefined : new Prisma.Decimal(dto.price),
          batchNumber: dto.batchNumber,
          expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : undefined,
          lastCountedAt: dto.quantity === undefined ? undefined : new Date(),
        },
      });
      if (dto.quantity !== undefined && dto.quantity !== current.quantity) {
        await tx.inventoryHistory.create({
          data: {
            inventoryId: current.id,
            change: dto.quantity - current.quantity,
            quantityBefore: current.quantity,
            quantityAfter: dto.quantity,
            reservedBefore: current.reservedQuantity,
            reservedAfter: updated.reservedQuantity,
            reason: InventoryChangeReason.CORRECTION,
            note: 'Stock corrected from the pharmacy portal',
            actorUserId: userId,
          },
        });
      }
      return updated;
    });
  }

  async remove(userId: string, inventoryId: string) {
    const pharmacy = await this.context.requirePharmacy(userId);
    const current = await this.prisma.inventory.findFirst({
      where: { id: inventoryId, pharmacyId: pharmacy.id },
      include: { reservations: { where: { status: 'ACTIVE' } } },
    });
    if (!current) throw new NotFoundException('Inventory row not found');
    if (current.reservations.length > 0) {
      throw new ConflictException('This row has active reservations for open orders and cannot be removed');
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.inventoryHistory.create({
        data: {
          inventoryId: current.id,
          change: -current.quantity,
          quantityBefore: current.quantity,
          quantityAfter: 0,
          reservedBefore: current.reservedQuantity,
          reservedAfter: 0,
          reason: InventoryChangeReason.EXPIRY,
          note: 'Row removed from the pharmacy inventory',
          actorUserId: userId,
        },
      });
      await tx.inventory.delete({ where: { id: current.id } });
    });
    return { success: true };
  }

  async history(userId: string, inventoryId: string) {
    const pharmacy = await this.context.requirePharmacy(userId);
    const row = await this.prisma.inventory.findFirst({ where: { id: inventoryId, pharmacyId: pharmacy.id } });
    if (!row) throw new NotFoundException('Inventory row not found');
    return this.prisma.inventoryHistory.findMany({
      where: { inventoryId: row.id },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async listReservations(userId: string) {
    const pharmacy = await this.context.requirePharmacy(userId);
    return this.prisma.inventoryReservation.findMany({
      where: { inventory: { pharmacyId: pharmacy.id }, status: 'ACTIVE' },
      orderBy: { createdAt: 'desc' },
      include: {
        inventory: { include: { medicine: { select: { brandName: true, strength: true } } } },
      },
    });
  }

  /** CSV bulk import: upsert per medicine, collecting per-row errors instead of failing the batch. */
  async importCsv(userId: string, dto: ImportInventoryCsvDto) {
    const pharmacy = await this.context.requirePharmacy(userId);
    const { headers, rows } = parseCsv(dto.csv);
    const required = ['quantity', 'price'];
    const hasMedicineColumn = headers.includes('medicineid') || headers.includes('brandname');
    if (!hasMedicineColumn || !required.every((column) => headers.includes(column))) {
      throw new BadRequestException(
        'CSV must contain a header row with medicineId (or brandName), quantity and price columns',
      );
    }

    let created = 0;
    let updated = 0;
    const errors: { line: number; message: string }[] = [];

    for (let index = 0; index < rows.length; index += 1) {
      const row = rows[index];
      const line = index + 2; // header is line 1
      try {
        const quantity = Number.parseInt(row.quantity, 10);
        const price = Number.parseFloat(row.price);
        if (!Number.isFinite(quantity) || quantity < 0) throw new Error('quantity must be a non-negative integer');
        if (!Number.isFinite(price) || price < 0) throw new Error('price must be a non-negative number');

        let medicineId = row.medicineid?.trim();
        if (medicineId) {
          const exists = await this.prisma.medicine.findUnique({ where: { id: medicineId } });
          if (!exists) throw new Error(`unknown medicineId ${medicineId}`);
        } else {
          const brand = row.brandname?.trim();
          if (!brand) throw new Error('medicineId or brandName is required');
          const matches = await this.prisma.medicine.findMany({
            where: { brandName: { equals: brand, mode: 'insensitive' } },
            take: 2,
          });
          if (matches.length === 0) throw new Error(`no catalog medicine named "${brand}"`);
          if (matches.length > 1) throw new Error(`"${brand}" matches more than one medicine; use medicineId`);
          medicineId = matches[0].id;
        }

        const existing = await this.prisma.inventory.findUnique({
          where: { pharmacyId_medicineId: { pharmacyId: pharmacy.id, medicineId } },
        });

        await this.prisma.$transaction(async (tx) => {
          if (existing) {
            if (quantity < existing.reservedQuantity) {
              throw new Error(`quantity is below the ${existing.reservedQuantity} units already reserved`);
            }
            await tx.inventory.update({
              where: { id: existing.id },
              data: {
                quantity,
                price: new Prisma.Decimal(price),
                batchNumber: row.batchnumber || existing.batchNumber,
                expiresAt: row.expiresat ? new Date(row.expiresat) : existing.expiresAt,
                lastCountedAt: new Date(),
              },
            });
            await tx.inventoryHistory.create({
              data: {
                inventoryId: existing.id,
                change: quantity - existing.quantity,
                quantityBefore: existing.quantity,
                quantityAfter: quantity,
                reservedBefore: existing.reservedQuantity,
                reservedAfter: existing.reservedQuantity,
                reason: InventoryChangeReason.IMPORT,
                note: 'CSV import',
                actorUserId: userId,
              },
            });
          } else {
            const createdRow = await tx.inventory.create({
              data: {
                pharmacyId: pharmacy.id,
                medicineId,
                quantity,
                price: new Prisma.Decimal(price),
                batchNumber: row.batchnumber || null,
                expiresAt: row.expiresat ? new Date(row.expiresat) : null,
                lastCountedAt: new Date(),
              },
            });
            await tx.inventoryHistory.create({
              data: {
                inventoryId: createdRow.id,
                change: quantity,
                quantityBefore: 0,
                quantityAfter: quantity,
                reservedBefore: 0,
                reservedAfter: 0,
                reason: InventoryChangeReason.IMPORT,
                note: 'CSV import',
                actorUserId: userId,
              },
            });
          }
        });

        if (existing) updated += 1;
        else created += 1;
      } catch (error) {
        errors.push({ line, message: error instanceof Error ? error.message : 'unknown error' });
      }
    }

    return { created, updated, failed: errors.length, errors: errors.slice(0, 50) };
  }

  /**
   * Reserves stock for every line of an order inside one transaction.
   *
   * Each inventory row is locked with SELECT ... FOR UPDATE before it is read, so
   * two concurrent checkouts on the last unit serialise instead of overselling:
   * the second transaction blocks, then sees the incremented reservedQuantity
   * and fails with INSUFFICIENT_STOCK. Lines are locked in a stable order
   * (sorted by inventory id) to avoid deadlocks between two multi-line orders.
   */
  async reserveLines(tx: TxClient, lines: ReservationLine[], context: ReservationContext): Promise<CreatedReservation[]> {
    if (lines.length === 0) return [];
    const sorted = [...lines].sort((a, b) => a.inventoryId.localeCompare(b.inventoryId));
    const ttlMinutes = context.ttlMinutes ?? appConfig.reservationTtlMinutes;
    const expiresAt = new Date(Date.now() + ttlMinutes * 60_000);
    const created: CreatedReservation[] = [];

    for (const line of sorted) {
      if (!Number.isInteger(line.quantity) || line.quantity <= 0) {
        throw new BadRequestException('Every reserved line needs a positive whole quantity');
      }

      const rows = await tx.$queryRaw<LockedInventoryRow[]>`
        SELECT id, "pharmacyId", quantity, "reservedQuantity", price
        FROM inventory
        WHERE id = ${line.inventoryId}::uuid
        FOR UPDATE
      `;
      const row = rows[0];
      if (!row) throw new NotFoundException('An inventory row in this plan no longer exists');

      const available = availableQuantity(row);
      if (available < line.quantity) {
        throw new ConflictException({
          statusCode: 409,
          error: 'Insufficient stock',
          code: 'INSUFFICIENT_STOCK',
          message: `Only ${available} unit(s) remain for one of the medicines in this plan. Please request a new plan.`,
          details: { inventoryId: row.id, requested: line.quantity, available },
        });
      }

      const updated = await tx.inventory.update({
        where: { id: row.id },
        data: { reservedQuantity: { increment: line.quantity } },
      });

      await tx.inventoryHistory.create({
        data: {
          inventoryId: row.id,
          change: 0,
          quantityBefore: row.quantity,
          quantityAfter: updated.quantity,
          reservedBefore: row.reservedQuantity,
          reservedAfter: updated.reservedQuantity,
          reason: InventoryChangeReason.RESERVATION,
          referenceType: 'Order',
          referenceId: context.orderId,
          note: `Reserved ${line.quantity} unit(s) for order ${context.orderId}`,
          actorUserId: context.actorUserId ?? null,
        },
      });

      const reservation = await tx.inventoryReservation.create({
        data: {
          inventoryId: row.id,
          quantity: line.quantity,
          status: 'ACTIVE',
          orderId: context.orderId,
          pharmacyOrderAllocationId: context.allocationIdByPharmacy?.get(row.pharmacyId) ?? null,
          expiresAt,
        },
      });

      created.push({ id: reservation.id, inventoryId: row.id, pharmacyId: row.pharmacyId, quantity: line.quantity });
    }

    return created;
  }

  /** Marks reservations consumed and takes the units out of stock (order confirmed by the pharmacy). */
  async consumeForOrder(
    tx: TxClient,
    orderId: string,
    actorUserId?: string | null,
    allocationId?: string | null,
  ): Promise<void> {
    const reservations = await tx.inventoryReservation.findMany({
      where: { orderId, status: 'ACTIVE', ...(allocationId ? { pharmacyOrderAllocationId: allocationId } : {}) },
    });
    for (const reservation of reservations) {
      const inventory = await tx.inventory.findUnique({ where: { id: reservation.inventoryId } });
      if (!inventory) continue;
      const updated = await tx.inventory.update({
        where: { id: inventory.id },
        data: {
          quantity: { decrement: reservation.quantity },
          reservedQuantity: { decrement: reservation.quantity },
        },
      });
      await tx.inventoryHistory.create({
        data: {
          inventoryId: inventory.id,
          change: -reservation.quantity,
          quantityBefore: inventory.quantity,
          quantityAfter: updated.quantity,
          reservedBefore: inventory.reservedQuantity,
          reservedAfter: updated.reservedQuantity,
          reason: InventoryChangeReason.SALE,
          referenceType: 'Order',
          referenceId: orderId,
          note: 'Reservation converted into a sale',
          actorUserId: actorUserId ?? null,
        },
      });
      await tx.inventoryReservation.update({
        where: { id: reservation.id },
        data: { status: 'CONSUMED', consumedAt: new Date() },
      });
    }
  }

  /** Gives the reserved units back (cancellation, rejection, expiry). */
  async releaseForOrder(
    tx: TxClient,
    orderId: string,
    reason: 'RELEASE' | 'EXPIRY',
    actorUserId?: string | null,
    allocationId?: string | null,
  ): Promise<number> {
    const reservations = await tx.inventoryReservation.findMany({
      where: { orderId, status: 'ACTIVE', ...(allocationId ? { pharmacyOrderAllocationId: allocationId } : {}) },
    });
    for (const reservation of reservations) {
      const inventory = await tx.inventory.findUnique({ where: { id: reservation.inventoryId } });
      if (!inventory) continue;
      const updated = await tx.inventory.update({
        where: { id: inventory.id },
        data: { reservedQuantity: { decrement: reservation.quantity } },
      });
      await tx.inventoryHistory.create({
        data: {
          inventoryId: inventory.id,
          change: 0,
          quantityBefore: inventory.quantity,
          quantityAfter: updated.quantity,
          reservedBefore: inventory.reservedQuantity,
          reservedAfter: updated.reservedQuantity,
          reason: reason === 'EXPIRY' ? InventoryChangeReason.RELEASE : InventoryChangeReason.RELEASE,
          referenceType: 'Order',
          referenceId: orderId,
          note: reason === 'EXPIRY' ? 'Reservation expired and was released' : 'Reservation released',
          actorUserId: actorUserId ?? null,
        },
      });
      await tx.inventoryReservation.update({
        where: { id: reservation.id },
        data: { status: reason === 'EXPIRY' ? 'EXPIRED' : 'RELEASED', releasedAt: new Date() },
      });
    }
    return reservations.length;
  }

  /** Background sweep: release holds that were never confirmed in time. */
  async expireStaleReservations(): Promise<number> {
    const stale = await this.prisma.inventoryReservation.findMany({
      where: { status: 'ACTIVE', expiresAt: { lt: new Date() } },
      select: { orderId: true },
      take: 200,
    });
    const orderIds = [...new Set(stale.map((row) => row.orderId).filter((id): id is string => Boolean(id)))];
    let released = 0;
    for (const orderId of orderIds) {
      released += await this.prisma.$transaction((tx) => this.releaseForOrder(tx, orderId, 'EXPIRY'));
    }
    if (released > 0) this.logger.log(`Released ${released} expired reservation(s)`);
    return released;
  }
}
