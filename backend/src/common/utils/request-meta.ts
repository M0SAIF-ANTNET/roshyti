import type { Request } from 'express';

export interface ClientMeta {
  ipAddress: string | null;
  userAgent: string | null;
}

export function clientMeta(req: Request): ClientMeta {
  const forwarded = req.headers['x-forwarded-for'];
  const ip = Array.isArray(forwarded)
    ? forwarded[0]
    : typeof forwarded === 'string'
      ? forwarded.split(',')[0].trim()
      : req.ip ?? null;
  const userAgent = typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : null;
  return { ipAddress: ip, userAgent };
}
