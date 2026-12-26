import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DoctorStatus, OrderStatus, PharmacyStatus, Prisma, RoleName, UserStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../../common/audit/audit.service';
import { buildMeta, pageArgs } from '../../common/dto/pagination.dto';
import { PlatformConfigService } from '../platform/platform-config.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AdminDoctorQueryDto } from '../doctors/dto/doctor.dto';
import {
  AdminInventoryQueryDto,
  AdminOrderQueryDto,
  AdminPharmacyQueryDto,
  AdminUpdateUserDto,
  AdminUserQueryDto,
  AuditLogQueryDto,
  ConfigUpsertDto,
} from './dto/admin.dto';

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly config: PlatformConfigService,
    private readonly notifications: NotificationsService,
  ) {}

  async analytics() {
    const since = new Date(Date.now() - 7 * 24 * 3_600_000);

    const [roles, ordersByStatus, revenue, pharmaciesByStatus, plans, orders24h, lowStock, topPharmacies, daily, prescriptions] =
      await Promise.all([
        this.prisma.role.findMany({ include: { _count: { select: { users: true } } } }),
        this.prisma.order.groupBy({ by: ['status'], _count: { _all: true } }),
        this.prisma.order.aggregate({ _sum: { totalAmount: true }, where: { status: OrderStatus.COMPLETED } }),
        this.prisma.pharmacy.groupBy({ by: ['status'], _count: { _all: true } }),
        this.prisma.fulfillmentPlan.count(),
        this.prisma.order.count({ where: { placedAt: { gte: new Date(Date.now() - 24 * 3_600_000) } } }),
        this.prisma.inventory.count({ where: { quantity: { lte: 5 } } }),
        this.prisma.pharmacyOrderAllocation.groupBy({
          by: ['pharmacyId'],
          _sum: { subtotal: true },
          _count: { _all: true },
          orderBy: { _sum: { subtotal: 'desc' } },
          take: 5,
        }),
        this.prisma.$queryRaw<{ day: Date; orders: number; revenue: string }[]>`
          SELECT date_trunc('day', "placedAt") AS day,
                 count(*)::int AS orders,
                 coalesce(sum("totalAmount"), 0)::text AS revenue
          FROM orders
          WHERE "placedAt" >= ${since}
          GROUP BY 1
          ORDER BY 1
        `,
        this.prisma.prescription.groupBy({ by: ['status'], _count: { _all: true } }),
      ]);

    const pharmacyNames = await this.prisma.pharmacy.findMany({
      where: { id: { in: topPharmacies.map((row) => row.pharmacyId) } },
      select: { id: true, name: true },
    });

    return {
      users: roles.map((role) => ({ role: role.name, count: role._count.users })),
      orders: {
        byStatus: ordersByStatus.map((row) => ({ status: row.status, count: row._count._all })),
        last24h: orders24h,
        completedRevenue: revenue._sum.totalAmount ?? '0.00',
        currency: 'EGP',
      },
      prescriptions: prescriptions.map((row) => ({ status: row.status, count: row._count._all })),
      pharmacies: pharmaciesByStatus.map((row) => ({ status: row.status, count: row._count._all })),
      optimizationPlans: plans,
      lowStockRows: lowStock,
      topPharmacies: topPharmacies.map((row) => ({
        pharmacyId: row.pharmacyId,
        name: pharmacyNames.find((p) => p.id === row.pharmacyId)?.name ?? 'unknown',
        orders: row._count._all,
        subtotal: row._sum.subtotal,
      })),
      ordersPerDay: daily.map((row) => ({ day: row.day, orders: row.orders, revenue: row.revenue })),
    };
  }

  async listUsers(query: AdminUserQueryDto) {
    const { skip, take, page, limit } = pageArgs(query);
    const where: Prisma.UserWhereInput = {};
    if (query.status) where.status = query.status;
    if (query.role) where.role = { name: query.role as RoleName };
    if (query.q) {
      where.OR = [
        { fullName: { contains: query.q, mode: 'insensitive' } },
        { email: { contains: query.q, mode: 'insensitive' } },
        { phone: { contains: query.q } },
      ];
    }
    const [data, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          email: true,
          phone: true,
          fullName: true,
          status: true,
          createdAt: true,
          lastLoginAt: true,
          role: { select: { name: true } },
          _count: { select: { orders: true, prescriptions: true } },
        },
      }),
      this.prisma.user.count({ where }),
    ]);
    return { data, meta: buildMeta(total, page, limit) };
  }

  async updateUser(adminId: string, userId: string, dto: AdminUpdateUserDto) {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, include: { role: true } });
    if (!user) throw new NotFoundException('User not found');
    if (user.id === adminId && dto.status && dto.status !== UserStatus.ACTIVE) {
      throw new BadRequestException('An administrator cannot suspend their own account');
    }

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: {
        status: dto.status,
        fullName: dto.fullName,
        // Suspension must invalidate live sessions immediately.
        ...(dto.status && dto.status !== UserStatus.ACTIVE
          ? { refreshTokens: { updateMany: { where: {}, data: { revokedAt: new Date() } } } }
          : {}),
      },
      select: { id: true, email: true, fullName: true, status: true, role: { select: { name: true } } },
    });

    await this.audit.log({
      actorUserId: adminId,
      actorRole: RoleName.ADMIN,
      action: dto.status ? `admin.user.status.${dto.status.toLowerCase()}` : 'admin.user.updated',
      entityType: 'User',
      entityId: userId,
      metadata: { reason: dto.reason ?? null, fullName: dto.fullName ?? null },
    });
    await this.notifications.notify(
      userId,
      'ACCOUNT',
      'بيانات الحساب اتحدثت',
      dto.status ? `حالة حسابك بقت ${dto.status}.` : 'فريق الدعم حدّث بيانات حسابك.',
      dto.status ? { key: 'accountStatus', params: { status: dto.status } } : { key: 'accountUpdated', params: {} },
    );
    return updated;
  }

  async listPharmacies(query: AdminPharmacyQueryDto) {
    const { skip, take, page, limit } = pageArgs(query);
    const where: Prisma.PharmacyWhereInput = {};
    if (query.status) where.status = query.status;
    if (query.q) {
      where.OR = [
        { name: { contains: query.q, mode: 'insensitive' } },
        { licenseNumber: { contains: query.q, mode: 'insensitive' } },
        { city: { contains: query.q, mode: 'insensitive' } },
      ];
    }
    const [data, total] = await this.prisma.$transaction([
      this.prisma.pharmacy.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
        include: {
          owner: { select: { id: true, fullName: true, email: true, phone: true } },
          _count: { select: { inventory: true, allocations: true } },
        },
      }),
      this.prisma.pharmacy.count({ where }),
    ]);
    return { data, meta: buildMeta(total, page, limit) };
  }

  async setPharmacyStatus(adminId: string, pharmacyId: string, status: PharmacyStatus, reason?: string) {
    const pharmacy = await this.prisma.pharmacy.findUnique({ where: { id: pharmacyId } });
    if (!pharmacy) throw new NotFoundException('Pharmacy not found');

    const updated = await this.prisma.pharmacy.update({
      where: { id: pharmacyId },
      data: {
        status,
        approvedAt: status === PharmacyStatus.APPROVED ? new Date() : pharmacy.approvedAt,
        suspendedAt: status === PharmacyStatus.SUSPENDED ? new Date() : null,
        suspensionReason: status === PharmacyStatus.SUSPENDED ? (reason ?? 'Suspended by an administrator') : null,
      },
    });

    await this.audit.log({
      actorUserId: adminId,
      actorRole: RoleName.ADMIN,
      action: `admin.pharmacy.${status.toLowerCase()}`,
      entityType: 'Pharmacy',
      entityId: pharmacyId,
      metadata: { reason: reason ?? null, previousStatus: pharmacy.status },
    });

    const staff = await this.prisma.pharmacyStaff.findMany({ where: { pharmacyId }, select: { userId: true } });
    for (const member of staff) {
      await this.notifications.notify(
        member.userId,
        'ACCOUNT',
        status === PharmacyStatus.APPROVED ? 'صيدليتك اتقبلت' : 'حالة صيدليتك اتغيرت',
        status === PharmacyStatus.APPROVED
          ? 'صيدليتك اتقبلت. تقدر تدير المخزون وتستقبل طلبات.'
          : `حالة صيدليتك بقت ${status}.${reason ? ` السبب: ${reason}` : ''}`,
        {
          pharmacyId,
          key: status === PharmacyStatus.APPROVED ? 'pharmacyApproved' : 'pharmacyStatus',
          params: status === PharmacyStatus.APPROVED ? {} : { status, reason: reason ?? '' },
        },
      );
    }
    return updated;
  }


  async listDoctors(query: AdminDoctorQueryDto) {
    const { skip, take, page, limit } = pageArgs(query);
    const where: Prisma.DoctorProfileWhereInput = {};
    if (query.status) where.status = query.status as DoctorStatus;
    if (query.q) {
      where.OR = [
        { fullName: { contains: query.q, mode: 'insensitive' } },
        { licenseNumber: { contains: query.q, mode: 'insensitive' } },
        { specialty: { contains: query.q, mode: 'insensitive' } },
        { clinicName: { contains: query.q, mode: 'insensitive' } },
      ];
    }
    const [data, total] = await this.prisma.$transaction([
      this.prisma.doctorProfile.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
        include: {
          user: { select: { id: true, email: true, phone: true, status: true } },
          _count: { select: { prescriptions: true } },
        },
      }),
      this.prisma.doctorProfile.count({ where }),
    ]);
    return { data, meta: buildMeta(total, page, limit) };
  }

  /**
   * Approving a doctor also activates the account, because login refuses
   * PENDING users. Rejecting and suspending deactivate it and revoke live
   * sessions, so a doctor who lost verification cannot keep signing.
   */
  async setDoctorStatus(adminId: string, doctorId: string, status: DoctorStatus, reason?: string) {
    const doctor = await this.prisma.doctorProfile.findUnique({ where: { id: doctorId } });
    if (!doctor) throw new NotFoundException('Doctor not found');

    const updated = await this.prisma.$transaction(async (tx) => {
      const profile = await tx.doctorProfile.update({
        where: { id: doctorId },
        data: {
          status,
          approvedAt: status === DoctorStatus.APPROVED ? new Date() : doctor.approvedAt,
          rejectedAt: status === DoctorStatus.REJECTED ? new Date() : null,
          rejectionReason: status === DoctorStatus.REJECTED ? (reason ?? 'Rejected by an administrator') : null,
        },
      });
      await tx.user.update({
        where: { id: doctor.userId },
        data: {
          status: status === DoctorStatus.APPROVED ? UserStatus.ACTIVE : UserStatus.SUSPENDED,
          ...(status === DoctorStatus.APPROVED
            ? {}
            : { refreshTokens: { updateMany: { where: {}, data: { revokedAt: new Date() } } } }),
        },
      });
      return profile;
    });

    await this.audit.log({
      actorUserId: adminId,
      actorRole: RoleName.ADMIN,
      action: `admin.doctor.${status.toLowerCase()}`,
      entityType: 'DoctorProfile',
      entityId: doctorId,
      metadata: { reason: reason ?? null, previousStatus: doctor.status, licenseNumber: doctor.licenseNumber },
    });

    await this.notifications.notify(
      doctor.userId,
      'ACCOUNT',
      status === DoctorStatus.APPROVED ? 'حساب الطبيب اتقبل' : 'حالة حساب الطبيب اتغيرت',
      status === DoctorStatus.APPROVED
        ? 'حسابك كطبيب اتقبل. تقدر تكتب روشتات إلكترونية.'
        : `حالة حسابك بقت ${status}.${reason ? ` السبب: ${reason}` : ''}`,
      {
        key: status === DoctorStatus.APPROVED ? 'doctorApproved' : 'doctorStatus',
        params: status === DoctorStatus.APPROVED ? {} : { status, reason: reason ?? '' },
      },
    );
    return updated;
  }

  async listOrders(query: AdminOrderQueryDto) {
    const { skip, take, page, limit } = pageArgs(query);
    const where: Prisma.OrderWhereInput = {};
    if (query.status) where.status = query.status as OrderStatus;
    if (query.q) where.orderNumber = { contains: query.q, mode: 'insensitive' };
    const [data, total] = await this.prisma.$transaction([
      this.prisma.order.findMany({
        where,
        skip,
        take,
        orderBy: { placedAt: 'desc' },
        include: {
          patient: { select: { id: true, fullName: true, phone: true } },
          allocations: { include: { pharmacy: { select: { id: true, name: true } } } },
          _count: { select: { items: true } },
        },
      }),
      this.prisma.order.count({ where }),
    ]);
    return { data, meta: buildMeta(total, page, limit) };
  }

  async listInventory(query: AdminInventoryQueryDto) {
    const { skip, take, page, limit } = pageArgs(query);
    const where: Prisma.InventoryWhereInput = {};
    if (query.lowStock === 'true') where.quantity = { lte: 5 };
    if (query.q) {
      where.OR = [
        { medicine: { brandName: { contains: query.q, mode: 'insensitive' } } },
        { pharmacy: { name: { contains: query.q, mode: 'insensitive' } } },
      ];
    }
    const [data, total] = await this.prisma.$transaction([
      this.prisma.inventory.findMany({
        where,
        skip,
        take,
        orderBy: { updatedAt: 'desc' },
        include: {
          medicine: { select: { id: true, brandName: true, strength: true } },
          pharmacy: { select: { id: true, name: true, city: true, status: true } },
        },
      }),
      this.prisma.inventory.count({ where }),
    ]);
    return { data, meta: buildMeta(total, page, limit) };
  }

  async auditLogs(query: AuditLogQueryDto) {
    const { skip, take, page, limit } = pageArgs(query);
    const { data, total } = await this.audit.list({
      skip,
      take,
      entityType: query.entityType,
      action: query.action,
      actorUserId: query.actorUserId,
    });
    return { data, meta: buildMeta(total, page, limit) };
  }

  async getConfig() {
    const effective = {
      cancellationWindowMinutes: await this.config.getNumber('cancellationWindowMinutes', 30),
      reservationTtlMinutes: await this.config.getNumber('reservationTtlMinutes', 30),
      pharmacySplitPenalty: await this.config.getNumber('pharmacySplitPenalty', 20),
      timePenaltyPerMinute: await this.config.getNumber('timePenaltyPerMinute', 0.5),
      transportationCostPerKm: await this.config.getNumber('transportationCostPerKm', 6),
    };
    return { effective, stored: await this.config.all() };
  }

  async setConfig(adminId: string, dto: ConfigUpsertDto) {
    if (dto.value === undefined || dto.value === null) {
      throw new BadRequestException('A configuration value is required');
    }
    const row = await this.config.set(dto.key, dto.value as Prisma.InputJsonValue, dto.description);
    await this.audit.log({
      actorUserId: adminId,
      actorRole: RoleName.ADMIN,
      action: 'admin.config.updated',
      entityType: 'PlatformConfig',
      entityId: row.key,
      metadata: { value: dto.value as Prisma.InputJsonValue },
    });
    return row;
  }
}
