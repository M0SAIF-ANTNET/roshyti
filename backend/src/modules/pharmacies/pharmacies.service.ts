import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { FulfillmentMethod, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { haversineKm } from '../../common/utils/geo';
import { PharmacyContextService } from './pharmacy-context.service';
import { OperatingHourDto, PharmacyListQueryDto, PharmacyStoreQueryDto, UpdatePharmacyDto } from './dto/pharmacy.dto';
import { buildMeta, pageArgs } from '../../common/dto/pagination.dto';
import { defaultOperatingHours, isOpenAt, minutesUntilOpen } from './operating-hours';
import { brandNamesForTerm } from '../medicines/medicine-aliases';

@Injectable()
export class PharmaciesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly context: PharmacyContextService,
  ) {}

  /** Public directory: approved pharmacies only, optionally filtered by distance. */
  async list(query: PharmacyListQueryDto) {
    const where: Prisma.PharmacyWhereInput = { status: 'APPROVED' };
    if (query.city) where.city = { equals: query.city, mode: 'insensitive' };
    if (query.fulfillmentMethod === FulfillmentMethod.DELIVERY) where.supportsDelivery = true;
    if (query.fulfillmentMethod === FulfillmentMethod.PICKUP) where.supportsPickup = true;
    if (query.q) {
      where.OR = [
        { name: { contains: query.q, mode: 'insensitive' } },
        { city: { contains: query.q, mode: 'insensitive' } },
        { district: { contains: query.q, mode: 'insensitive' } },
      ];
    }

    const pharmacies = await this.prisma.pharmacy.findMany({
      where,
      include: { operatingHours: true, _count: { select: { inventory: true } } },
      orderBy: { name: 'asc' },
    });

    const now = new Date();
    const withDerived = pharmacies.map((pharmacy) => {
      const distanceKm =
        query.latitude !== undefined && query.longitude !== undefined
          ? haversineKm(
              { latitude: query.latitude, longitude: query.longitude },
              { latitude: pharmacy.latitude, longitude: pharmacy.longitude },
            )
          : null;
      return {
        id: pharmacy.id,
        name: pharmacy.name,
        city: pharmacy.city,
        district: pharmacy.district,
        addressLine: pharmacy.addressLine,
        latitude: pharmacy.latitude,
        longitude: pharmacy.longitude,
        phone: pharmacy.phone,
        deliveryFee: pharmacy.deliveryFee,
        deliveryRadiusKm: pharmacy.deliveryRadiusKm,
        supportsDelivery: pharmacy.supportsDelivery,
        supportsPickup: pharmacy.supportsPickup,
        avgPreparationMinutes: pharmacy.avgPreparationMinutes,
        rating: pharmacy.rating,
        isSimulated: pharmacy.isSimulated,
        medicineCount: pharmacy._count.inventory,
        isOpenNow: isOpenAt(pharmacy.operatingHours, now),
        opensInMinutes: minutesUntilOpen(pharmacy.operatingHours, now),
        distanceKm,
      };
    });

    const filtered = withDerived.filter((pharmacy) => {
      if (query.radiusKm !== undefined && pharmacy.distanceKm !== null && pharmacy.distanceKm > query.radiusKm) {
        return false;
      }
      if (query.openNow && !pharmacy.isOpenNow) return false;
      return true;
    });

    if (query.latitude !== undefined && query.longitude !== undefined) {
      filtered.sort((a, b) => (a.distanceKm ?? 0) - (b.distanceKm ?? 0));
    }
    return { data: filtered, meta: { total: filtered.length } };
  }

  async findOne(id: string) {
    const pharmacy = await this.prisma.pharmacy.findFirst({
      where: { id, status: 'APPROVED' },
      include: { operatingHours: { orderBy: [{ dayOfWeek: 'asc' }, { openMinute: 'asc' }] } },
    });
    if (!pharmacy) throw new NotFoundException('Pharmacy not found');
    const now = new Date();
    return {
      ...pharmacy,
      isOpenNow: isOpenAt(pharmacy.operatingHours, now),
      opensInMinutes: minutesUntilOpen(pharmacy.operatingHours, now),
    };
  }

  /**
   * Public storefront for one pharmacy: its profile plus the catalogue it can
   * actually hand over today. No account and no prescription needed to look, so a
   * pharmacy can share one link with its own customers.
   */
  async store(id: string, query: PharmacyStoreQueryDto) {
    const pharmacy = await this.prisma.pharmacy.findFirst({
      where: { id, status: 'APPROVED' },
      include: { operatingHours: { orderBy: [{ dayOfWeek: 'asc' }, { openMinute: 'asc' }] } },
    });
    if (!pharmacy) throw new NotFoundException('Pharmacy not found');

    const { skip, take, page, limit } = pageArgs(query);
    const term = query.q?.trim();
    const medicineWhere: Prisma.MedicineWhereInput = { isActive: true };
    if (query.otcOnly) medicineWhere.requiresPrescription = false;
    if (term) {
      medicineWhere.OR = [
        { brandName: { contains: term, mode: 'insensitive' } },
        { genericName: { contains: term, mode: 'insensitive' } },
        { activeIngredient: { contains: term, mode: 'insensitive' } },
        { manufacturer: { contains: term, mode: 'insensitive' } },
        ...brandNamesForTerm(term).map((brand) => ({ brandName: { contains: brand, mode: 'insensitive' as const } })),
      ];
    }

    const where: Prisma.InventoryWhereInput = {
      pharmacyId: pharmacy.id,
      quantity: { gt: 0 },
      medicine: medicineWhere,
    };

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.inventory.findMany({
        where,
        skip,
        take,
        orderBy: [{ medicine: { brandName: 'asc' } }],
        include: { medicine: true },
      }),
      this.prisma.inventory.count({ where }),
    ]);

    const now = new Date();
    return {
      pharmacy: {
        id: pharmacy.id,
        name: pharmacy.name,
        city: pharmacy.city,
        district: pharmacy.district,
        addressLine: pharmacy.addressLine,
        phone: pharmacy.phone,
        latitude: pharmacy.latitude,
        longitude: pharmacy.longitude,
        deliveryFee: pharmacy.deliveryFee,
        deliveryRadiusKm: pharmacy.deliveryRadiusKm,
        supportsDelivery: pharmacy.supportsDelivery,
        supportsPickup: pharmacy.supportsPickup,
        avgPreparationMinutes: pharmacy.avgPreparationMinutes,
        rating: pharmacy.rating,
        isSimulated: pharmacy.isSimulated,
        isOpenNow: isOpenAt(pharmacy.operatingHours, now),
        opensInMinutes: minutesUntilOpen(pharmacy.operatingHours, now),
        operatingHours: pharmacy.operatingHours,
      },
      data: rows.map((row) => ({
        inventoryId: row.id,
        medicineId: row.medicineId,
        brandName: row.medicine.brandName,
        genericName: row.medicine.genericName,
        activeIngredient: row.medicine.activeIngredient,
        strength: row.medicine.strength,
        dosageForm: row.medicine.dosageForm,
        packSize: row.medicine.packSize,
        manufacturer: row.medicine.manufacturer,
        requiresPrescription: row.medicine.requiresPrescription,
        price: row.price,
        available: Math.max(0, row.quantity - row.reservedQuantity),
        isSimulated: row.medicine.isSimulated,
      })),
      meta: buildMeta(total, page, limit),
    };
  }

  async getMine(userId: string) {
    const pharmacy = await this.context.requirePharmacy(userId, { allowPending: true });
    const [hours, inventoryCount, lowStock] = await this.prisma.$transaction([
      this.prisma.pharmacyOperatingHours.findMany({
        where: { pharmacyId: pharmacy.id },
        orderBy: [{ dayOfWeek: 'asc' }, { openMinute: 'asc' }],
      }),
      this.prisma.inventory.count({ where: { pharmacyId: pharmacy.id } }),
      this.prisma.inventory.count({ where: { pharmacyId: pharmacy.id, quantity: { lte: 5 } } }),
    ]);
    const now = new Date();
    return {
      ...pharmacy,
      operatingHours: hours.length ? hours : defaultOperatingHours(pharmacy.id),
      isOpenNow: isOpenAt(hours, now),
      opensInMinutes: minutesUntilOpen(hours, now),
      inventoryCount,
      lowStockCount: lowStock,
    };
  }

  async updateMine(userId: string, dto: UpdatePharmacyDto) {
    const pharmacy = await this.context.requirePharmacy(userId, { allowPending: true });
    return this.prisma.pharmacy.update({
      where: { id: pharmacy.id },
      data: {
        name: dto.name,
        addressLine: dto.addressLine,
        district: dto.district,
        city: dto.city,
        governorate: dto.governorate,
        latitude: dto.latitude === undefined ? undefined : new Prisma.Decimal(dto.latitude),
        longitude: dto.longitude === undefined ? undefined : new Prisma.Decimal(dto.longitude),
        phone: dto.phone,
        email: dto.email,
        deliveryFee: dto.deliveryFee === undefined ? undefined : new Prisma.Decimal(dto.deliveryFee),
        deliveryRadiusKm: dto.deliveryRadiusKm === undefined ? undefined : new Prisma.Decimal(dto.deliveryRadiusKm),
        supportsDelivery: dto.supportsDelivery,
        supportsPickup: dto.supportsPickup,
        avgPreparationMinutes: dto.avgPreparationMinutes,
      },
    });
  }

  async getHours(userId: string) {
    const pharmacy = await this.context.requirePharmacy(userId, { allowPending: true });
    const hours = await this.prisma.pharmacyOperatingHours.findMany({
      where: { pharmacyId: pharmacy.id },
      orderBy: [{ dayOfWeek: 'asc' }, { openMinute: 'asc' }],
    });
    return hours.length ? hours : defaultOperatingHours(pharmacy.id);
  }

  async replaceHours(userId: string, hours: OperatingHourDto[]) {
    const pharmacy = await this.context.requirePharmacy(userId, { allowPending: true });
    for (const hour of hours) {
      if (!hour.isClosed && hour.closeMinute === hour.openMinute) {
        throw new BadRequestException(`Day ${hour.dayOfWeek}: opening and closing minute cannot be equal`);
      }
    }
    await this.prisma.$transaction([
      this.prisma.pharmacyOperatingHours.deleteMany({ where: { pharmacyId: pharmacy.id } }),
      this.prisma.pharmacyOperatingHours.createMany({
        data: hours.map((hour) => ({
          pharmacyId: pharmacy.id,
          dayOfWeek: hour.dayOfWeek,
          openMinute: hour.openMinute,
          closeMinute: hour.closeMinute,
          isClosed: hour.isClosed ?? false,
        })),
      }),
    ]);
    return this.getHours(userId);
  }
}
