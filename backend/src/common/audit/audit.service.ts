import { Injectable, Logger } from '@nestjs/common';
import { Prisma, RoleName } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

export interface AuditEntry {
  actorUserId?: string | null;
  actorRole?: RoleName | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  metadata?: Prisma.InputJsonValue;
}

/**
 * Append-only audit trail. Logging failures must never break the business
 * operation that triggered them, so they are swallowed and reported to the
 * application log instead.
 */
@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  async log(entry: AuditEntry): Promise<void> {
    try {
      await this.prisma.auditLog.create({
        data: {
          actorUserId: entry.actorUserId ?? null,
          actorRole: entry.actorRole ?? null,
          action: entry.action,
          entityType: entry.entityType,
          entityId: entry.entityId ?? null,
          ipAddress: entry.ipAddress ?? null,
          userAgent: entry.userAgent ?? null,
          metadata: entry.metadata ?? Prisma.JsonNull,
        },
      });
    } catch (error) {
      this.logger.warn(`Audit log write failed for ${entry.action}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  async list(params: { skip: number; take: number; entityType?: string; actorUserId?: string; action?: string }) {
    const where: Prisma.AuditLogWhereInput = {};
    if (params.entityType) where.entityType = params.entityType;
    if (params.actorUserId) where.actorUserId = params.actorUserId;
    if (params.action) where.action = params.action;
    const [data, total] = await this.prisma.$transaction([
      this.prisma.auditLog.findMany({ where, skip: params.skip, take: params.take, orderBy: { createdAt: 'desc' } }),
      this.prisma.auditLog.count({ where }),
    ]);
    return { data, total };
  }
}
