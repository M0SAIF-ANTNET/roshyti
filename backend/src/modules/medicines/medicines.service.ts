import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { buildMeta, pageArgs } from '../../common/dto/pagination.dto';
import { CreateMedicineDto, MedicineSearchQueryDto, UpdateMedicineDto } from './dto/medicine.dto';
import { brandNamesForTerm } from './medicine-aliases';
import { InventoryService } from '../inventory/inventory.service';

@Injectable()
export class MedicinesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly inventory: InventoryService,
  ) {}

  async search(query: MedicineSearchQueryDto) {
    const { skip, take, page, limit } = pageArgs(query);
    const where: Prisma.MedicineWhereInput = { isActive: true };
    if (query.dosageForm) where.dosageForm = query.dosageForm;
    if (query.requiresPrescription !== undefined) where.requiresPrescription = query.requiresPrescription;

    const term = query.q?.trim();
    if (term) {
      where.OR = [
        { brandName: { contains: term, mode: 'insensitive' } },
        { genericName: { contains: term, mode: 'insensitive' } },
        { activeIngredient: { contains: term, mode: 'insensitive' } },
        { manufacturer: { contains: term, mode: 'insensitive' } },
        { identifiers: { some: { value: { contains: term } } } },
        // A patient types "بنادول"; the catalogue holds "Panadol". The alias
        // map only ever points at a brand that has its own row.
        ...brandNamesForTerm(term).map((brand) => ({ brandName: { contains: brand, mode: 'insensitive' as const } })),
      ];
    }

    const [data, total] = await this.prisma.$transaction([
      this.prisma.medicine.findMany({
        where,
        skip,
        take,
        orderBy: [{ brandName: 'asc' }],
        include: { identifiers: true },
      }),
      this.prisma.medicine.count({ where }),
    ]);
    return { data, meta: buildMeta(total, page, limit) };
  }

  async findOne(id: string) {
    const medicine = await this.prisma.medicine.findUnique({ where: { id }, include: { identifiers: true } });
    if (!medicine || !medicine.isActive) throw new NotFoundException('Medicine not found in the catalog');
    return medicine;
  }

  /**
   * Availability is derived only from inventory rows of approved pharmacies with
   * unreserved stock. Nothing is guessed: a medicine with no supporting row
   * simply does not appear as available.
   */
  async availability(id: string) {
    // reservedQuantity only falls when an expired hold is released, and the
    // release sweep lives on the inventory path. Without this, an abandoned
    // hold would keep a medicine looking sold out to patients until a
    // pharmacist happened to open their inventory screen.
    await this.inventory.sweepExpiredIfDue();
    await this.findOne(id);
    const rows = await this.prisma.inventory.findMany({
      where: { medicineId: id, pharmacy: { status: 'APPROVED' } },
      select: {
        id: true,
        quantity: true,
        reservedQuantity: true,
        price: true,
        currency: true,
        updatedAt: true,
        pharmacy: {
          select: {
            id: true,
            name: true,
            city: true,
            district: true,
            latitude: true,
            longitude: true,
            deliveryFee: true,
            supportsDelivery: true,
            supportsPickup: true,
            isSimulated: true,
          },
        },
      },
    });

    const offers = rows
      .map((row) => ({
        inventoryId: row.id,
        pharmacy: row.pharmacy,
        price: row.price,
        availableQuantity: row.quantity - row.reservedQuantity,
        updatedAt: row.updatedAt,
      }))
      .filter((row) => row.availableQuantity > 0)
      .sort((a, b) => Number(a.price) - Number(b.price));

    return {
      medicineId: id,
      offerCount: offers.length,
      totalAvailable: offers.reduce((sum, offer) => sum + offer.availableQuantity, 0),
      offers,
      disclaimer: 'Availability comes from pharmacy-reported inventory and can change before checkout.',
    };
  }

  async create(dto: CreateMedicineDto) {
    const identifiers = dto.identifiers ?? [];
    if (identifiers.length > 0) {
      const clash = await this.prisma.medicineIdentifier.findFirst({
        where: { OR: identifiers.map((i) => ({ type: i.type, value: i.value })) },
      });
      if (clash) {
        throw new ConflictException(`Identifier ${clash.type}:${clash.value} is already used by another medicine`);
      }
    }
    return this.prisma.medicine.create({
      data: {
        genericName: dto.genericName,
        brandName: dto.brandName,
        activeIngredient: dto.activeIngredient,
        strength: dto.strength,
        dosageForm: dto.dosageForm,
        packSize: dto.packSize,
        manufacturer: dto.manufacturer,
        requiresPrescription: dto.requiresPrescription ?? true,
        isControlled: dto.isControlled ?? false,
        description: dto.description ?? null,
        isSimulated: false,
        identifiers: identifiers.length ? { create: identifiers } : undefined,
      },
      include: { identifiers: true },
    });
  }

  async update(id: string, dto: UpdateMedicineDto) {
    await this.findOne(id);
    return this.prisma.medicine.update({
      where: { id },
      data: {
        genericName: dto.genericName,
        brandName: dto.brandName,
        activeIngredient: dto.activeIngredient,
        strength: dto.strength,
        dosageForm: dto.dosageForm,
        packSize: dto.packSize,
        manufacturer: dto.manufacturer,
        requiresPrescription: dto.requiresPrescription,
        isControlled: dto.isControlled,
        description: dto.description,
        isActive: dto.isActive,
      },
      include: { identifiers: true },
    });
  }

  /** Soft delete keeps historical prescriptions and order items readable. */
  async deactivate(id: string) {
    await this.findOne(id);
    return this.prisma.medicine.update({ where: { id }, data: { isActive: false } });
  }
}
