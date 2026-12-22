import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  constructor() {
    super({
      log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
    });
    this.checkPooledConnection();
  }

  /**
   * A pooled Postgres endpoint (Neon's `-pooler` host runs PgBouncer in
   * transaction mode) needs `pgbouncer=true` on the URL, or Prisma's engine can
   * reuse a prepared-statement name and fail with "prepared statement already
   * exists". Warn once at boot; only the host is logged, never the credentials.
   */
  private checkPooledConnection(): void {
    const url = process.env.DATABASE_URL;
    if (!url) return;
    try {
      const parsed = new URL(url);
      if (parsed.hostname.includes('-pooler') && !parsed.searchParams.has('pgbouncer')) {
        this.logger.warn(
          `DATABASE_URL uses the pooled host ${parsed.hostname} without pgbouncer=true. ` +
            'Append &pgbouncer=true to the URL if queries fail with a prepared-statement error.',
        );
      }
    } catch {
      // Not a parseable URL: Prisma reports the real problem when it connects.
    }
  }

  async onModuleInit(): Promise<void> {
    try {
      await this.$connect();
      this.logger.log('Connected to PostgreSQL');
    } catch (error) {
      // The API still boots so /api/health can report the failure instead of the
      // process dying before the database container finishes starting.
      this.logger.error(
        `Could not connect to PostgreSQL at startup: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }

  /** Lightweight liveness probe used by the health endpoint. */
  async ping(): Promise<boolean> {
    try {
      await this.$queryRaw`SELECT 1`;
      return true;
    } catch {
      return false;
    }
  }
}
