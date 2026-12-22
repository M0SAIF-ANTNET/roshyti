import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

/**
 * Runtime-tunable business rules. Values live in the `platform_config` table so
 * an administrator can change them without a redeploy; the environment variable
 * is the fallback and the initial seed value.
 */
@Injectable()
export class PlatformConfigService {
  private cache = new Map<string, { value: Prisma.JsonValue; expiresAt: number }>();
  private readonly ttlMs = 60_000;

  constructor(private readonly prisma: PrismaService) {}

  async get<T = Prisma.JsonValue>(key: string, fallback: T): Promise<T> {
    const cached = this.cache.get(key);
    if (cached && cached.expiresAt > Date.now()) return cached.value as T;

    const row = await this.prisma.platformConfig.findUnique({ where: { key } });
    if (!row) return fallback;
    this.cache.set(key, { value: row.value, expiresAt: Date.now() + this.ttlMs });
    return row.value as T;
  }

  async getNumber(key: string, fallback: number): Promise<number> {
    const value = await this.get<Prisma.JsonValue>(key, fallback);
    const parsed = typeof value === 'number' ? value : Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
  }

  async set(key: string, value: Prisma.InputJsonValue, description?: string) {
    const row = await this.prisma.platformConfig.upsert({
      where: { key },
      create: { key, value, description: description ?? null },
      update: { value, description: description ?? undefined },
    });
    this.cache.delete(key);
    return row;
  }

  async all() {
    return this.prisma.platformConfig.findMany({ orderBy: { key: 'asc' } });
  }
}
