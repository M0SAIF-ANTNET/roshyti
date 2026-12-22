import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService, JwtSignOptions } from '@nestjs/jwt';
import { RoleName } from '@prisma/client';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { appConfig } from '../../config/env';
import { PrismaService } from '../../prisma/prisma.service';
import { JwtPayload } from '../../common/types';

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  accessTokenExpiresIn: string;
  refreshTokenExpiresAt: Date;
}

interface IssuedUser {
  id: string;
  email: string;
  role: RoleName;
}

const hashToken = (raw: string): string => createHash('sha256').update(raw).digest('hex');

/**
 * Access tokens are short-lived JWTs. Refresh tokens are opaque 384-bit random
 * strings stored only as SHA-256 hashes, rotated on every use and grouped into
 * a family so that replay of a rotated token revokes the whole family.
 */
@Injectable()
export class TokenService {
  constructor(
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async issuePair(user: IssuedUser, meta: { ipAddress?: string | null; userAgent?: string | null }, familyId?: string): Promise<TokenPair> {
    const payload: JwtPayload = { sub: user.id, email: user.email, role: user.role, type: 'access' };
    const accessToken = await this.jwt.signAsync(payload, {
      secret: appConfig.jwtAccessSecret,
      expiresIn: appConfig.jwtAccessTtl as JwtSignOptions['expiresIn'],
    });

    const rawRefresh = randomBytes(48).toString('hex');
    const expiresAt = new Date(Date.now() + appConfig.jwtRefreshTtlDays * 24 * 60 * 60 * 1000);
    const created = await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(rawRefresh),
        familyId: familyId ?? randomUUID(),
        expiresAt,
        ipAddress: meta.ipAddress ?? null,
        userAgent: meta.userAgent ?? null,
      },
    });

    return {
      accessToken,
      refreshToken: `${created.id}.${rawRefresh}`,
      accessTokenExpiresIn: appConfig.jwtAccessTtl,
      refreshTokenExpiresAt: expiresAt,
    };
  }

  async rotate(rawToken: string, meta: { ipAddress?: string | null; userAgent?: string | null }): Promise<TokenPair> {
    const { id, secret } = this.splitToken(rawToken);
    const record = await this.prisma.refreshToken.findUnique({
      where: { id },
      include: { user: { include: { role: true } } },
    });
    if (!record) throw new UnauthorizedException('Refresh token is not recognised');
    if (record.tokenHash !== hashToken(secret)) {
      await this.revokeFamily(record.familyId);
      throw new UnauthorizedException('Refresh token is invalid');
    }
    if (record.revokedAt) {
      // A rotated token was replayed: assume theft and kill the whole family.
      await this.revokeFamily(record.familyId);
      throw new UnauthorizedException('Refresh token has already been used. Please sign in again.');
    }
    if (record.expiresAt.getTime() <= Date.now()) {
      throw new UnauthorizedException('Refresh token has expired. Please sign in again.');
    }
    if (record.user.status !== 'ACTIVE') {
      throw new UnauthorizedException('This account is not active');
    }

    const pair = await this.issuePair(
      { id: record.userId, email: record.user.email, role: record.user.role.name },
      meta,
      record.familyId,
    );
    const newId = this.splitToken(pair.refreshToken).id;
    await this.prisma.refreshToken.update({
      where: { id: record.id },
      data: { revokedAt: new Date(), replacedByTokenId: newId },
    });
    return pair;
  }

  async revoke(rawToken: string): Promise<void> {
    try {
      const { id } = this.splitToken(rawToken);
      await this.prisma.refreshToken.updateMany({
        where: { id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    } catch {
      // Logging out with a malformed token is a no-op, never an error.
    }
  }

  async revokeAllForUser(userId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  private async revokeFamily(familyId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  private splitToken(rawToken: string): { id: string; secret: string } {
    const separator = rawToken.indexOf('.');
    if (separator <= 0) throw new UnauthorizedException('Refresh token is malformed');
    return { id: rawToken.slice(0, separator), secret: rawToken.slice(separator + 1) };
  }
}
