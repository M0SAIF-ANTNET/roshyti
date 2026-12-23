import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

const URL_KEYS = [
  'DATABASE_URL',
  'POSTGRES_PRISMA_URL',
  'POSTGRES_URL',
  'DATABASE_URL_UNPOOLED',
  'POSTGRES_URL_NON_POOLING',
];

/** The platform may inject the connection string under any of several names. */
export function resolveDatabaseUrl(): { url?: string; source?: string } {
  for (const key of URL_KEYS) {
    const value = process.env[key];
    if (typeof value === 'string' && value.trim().length > 0) {
      return { url: value.trim(), source: key };
    }
  }
  return {};
}

/**
 * A pooled Postgres endpoint (Neon's `-pooler` host runs PgBouncer in
 * transaction mode) needs `pgbouncer=true`, or Prisma's engine can reuse a
 * prepared-statement name and fail with "prepared statement already exists".
 */
export function withPoolerFlag(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.hostname.includes('-pooler') && !parsed.searchParams.has('pgbouncer')) {
      parsed.searchParams.set('pgbouncer', 'true');
    }
    return parsed.toString();
  } catch {
    return rawUrl;
  }
}

function hostOf(rawUrl: string | undefined): string | undefined {
  if (!rawUrl) return undefined;
  try {
    return new URL(rawUrl).hostname;
  } catch {
    return undefined;
  }
}

/** Never let credentials reach a log line or an HTTP response. */
function scrub(message: string): string {
  return message.replace(/postgres(?:ql)?:\/\/[^\s"']+/gi, 'postgres://[redacted]');
}

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);
  private readonly urlSource?: string;
  private readonly urlHost?: string;
  private lastError?: string;

  constructor() {
    const resolved = resolveDatabaseUrl();
    const url = resolved.url ? withPoolerFlag(resolved.url) : undefined;
    super({
      log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
      ...(url ? { datasources: { db: { url } } } : {}),
    });
    this.urlSource = resolved.source;
    this.urlHost = hostOf(url);
    if (!url) {
      this.logger.error('No database connection string found in the environment');
    } else {
      this.logger.log(`Database connection: ${this.urlHost} (from ${this.urlSource})`);
    }
  }

  async onModuleInit(): Promise<void> {
    try {
      await this.$connect();
      this.logger.log('Connected to PostgreSQL');
    } catch (error) {
      this.lastError = scrub(error instanceof Error ? error.message : String(error));
      this.logger.error(`Could not connect to PostgreSQL at startup: ${this.lastError}`);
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
    } catch (error) {
      this.lastError = scrub(error instanceof Error ? error.message : String(error));
      return false;
    }
  }

  diagnostics(): { urlSource?: string; host?: string; error?: string } {
    return { urlSource: this.urlSource, host: this.urlHost, error: this.lastError };
  }
}
