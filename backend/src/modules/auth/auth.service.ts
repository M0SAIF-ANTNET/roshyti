import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { Prisma, RoleName, UserStatus } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { createHash } from 'node:crypto';
import { AuditService } from '../../common/audit/audit.service';
import { ClientMeta } from '../../common/utils/request-meta';
import { normalizeEgyptianPhone } from '../../common/utils/phone';
import { appConfig, isProduction } from '../../config/env';
import { PrismaService } from '../../prisma/prisma.service';
import { ConfirmPasswordResetDto, RequestPasswordResetDto } from './dto/password-reset.dto';
import { LoginDto } from './dto/login.dto';
import { RegisterCourierDto, RegisterDoctorDto, RegisterPatientDto, RegisterPharmacyDto } from './dto/register.dto';
import { TokenService } from './token.service';

const BCRYPT_ROUNDS = 10;
const MAX_FAILED_ATTEMPTS = 5;
const LOCK_MINUTES = 15;

export interface AuthResult {
  user: {
    id: string;
    email: string;
    phone: string;
    fullName: string;
    role: RoleName;
    status: UserStatus;
  };
  accessToken: string;
  refreshToken: string;
  accessTokenExpiresIn: string;
  refreshTokenExpiresAt: Date;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokenService,
    private readonly audit: AuditService,
  ) {}

  async registerPatient(dto: RegisterPatientDto, meta: ClientMeta): Promise<AuthResult> {
    const phone = normalizeEgyptianPhone(dto.phone);
    const email = dto.email.toLowerCase().trim();

    const existing = await this.prisma.user.findFirst({
      where: { OR: [{ email }, { phone }] },
      select: { email: true, phone: true },
    });
    if (existing) {
      throw new ConflictException(
        existing.email === email ? 'An account with this email already exists' : 'An account with this phone already exists',
      );
    }

    const role = await this.ensureRole(RoleName.PATIENT);
    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);

    const user = await this.prisma.user.create({
      data: {
        email,
        phone,
        passwordHash,
        fullName: dto.fullName.trim(),
        status: UserStatus.ACTIVE,
        roleId: role.id,
        customerProfile: { create: {} },
      },
      include: { role: true },
    });

    await this.audit.log({
      actorUserId: user.id,
      actorRole: RoleName.PATIENT,
      action: 'auth.register.patient',
      entityType: 'User',
      entityId: user.id,
      ...meta,
    });

    const pair = await this.tokens.issuePair({ id: user.id, email: user.email, role: user.role.name }, meta);
    return this.toAuthResult(user, pair);
  }

  /** A courier account: role DELIVERY, active at once — the board then has work for it. */
  async registerCourier(dto: RegisterCourierDto, meta: ClientMeta): Promise<AuthResult> {
    const phone = normalizeEgyptianPhone(dto.phone);
    const email = dto.email.toLowerCase().trim();

    const existing = await this.prisma.user.findFirst({
      where: { OR: [{ email }, { phone }] },
      select: { email: true },
    });
    if (existing) {
      throw new ConflictException(
        existing.email === email ? 'An account with this email already exists' : 'An account with this phone already exists',
      );
    }

    const role = await this.ensureRole(RoleName.DELIVERY);
    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);

    const user = await this.prisma.user.create({
      data: {
        email,
        phone,
        passwordHash,
        fullName: dto.fullName.trim(),
        status: UserStatus.ACTIVE,
        roleId: role.id,
      },
      include: { role: true },
    });

    await this.audit.log({
      actorUserId: user.id,
      actorRole: RoleName.DELIVERY,
      action: 'auth.register.courier',
      entityType: 'User',
      entityId: user.id,
      ...meta,
    });

    const pair = await this.tokens.issuePair({ id: user.id, email: user.email, role: user.role.name }, meta);
    return this.toAuthResult(user, pair);
  }

  async registerPharmacy(dto: RegisterPharmacyDto, meta: ClientMeta): Promise<AuthResult> {
    const phone = normalizeEgyptianPhone(dto.phone);
    const email = dto.email.toLowerCase().trim();

    const existing = await this.prisma.user.findFirst({
      where: { OR: [{ email }, { phone }] },
      select: { email: true },
    });
    if (existing) throw new ConflictException('An account with this email or phone already exists');

    const license = await this.prisma.pharmacy.findUnique({ where: { licenseNumber: dto.licenseNumber } });
    if (license) throw new ConflictException('A pharmacy with this license number already exists');

    const role = await this.ensureRole(RoleName.PHARMACY);
    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);

    const user = await this.prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          email,
          phone,
          passwordHash,
          fullName: dto.fullName.trim(),
          status: UserStatus.ACTIVE,
          roleId: role.id,
        },
        include: { role: true },
      });

      const pharmacy = await tx.pharmacy.create({
        data: {
          name: dto.pharmacyName.trim(),
          licenseNumber: dto.licenseNumber.trim(),
          ownerUserId: created.id,
          status: 'PENDING',
          phone,
          email,
          addressLine: dto.addressLine,
          district: dto.district,
          city: dto.city,
          governorate: dto.governorate,
          latitude: new Prisma.Decimal(dto.latitude),
          longitude: new Prisma.Decimal(dto.longitude),
          deliveryFee: new Prisma.Decimal(dto.deliveryFee ?? appConfig.defaultDeliveryFee),
          deliveryRadiusKm: new Prisma.Decimal(dto.deliveryRadiusKm ?? 10),
          isSimulated: false,
        },
      });

      await tx.pharmacyStaff.create({
        data: { pharmacyId: pharmacy.id, userId: created.id, position: 'Owner', isManager: true },
      });

      // Default operating hours: 09:00-23:00 every day, Friday 14:00-22:00.
      await tx.pharmacyOperatingHours.createMany({
        data: Array.from({ length: 7 }, (_, dayOfWeek) => ({
          pharmacyId: pharmacy.id,
          dayOfWeek,
          openMinute: dayOfWeek === 5 ? 14 * 60 : 9 * 60,
          closeMinute: dayOfWeek === 5 ? 22 * 60 : 23 * 60,
          isClosed: false,
        })),
      });

      return created;
    });

    await this.audit.log({
      actorUserId: user.id,
      actorRole: RoleName.PHARMACY,
      action: 'auth.register.pharmacy',
      entityType: 'Pharmacy',
      entityId: user.id,
      metadata: { licenseNumber: dto.licenseNumber, status: 'PENDING' },
      ...meta,
    });

    const pair = await this.tokens.issuePair({ id: user.id, email: user.email, role: user.role.name }, meta);
    return this.toAuthResult(user, pair);
  }

  /**
   * Doctor registration mirrors pharmacy registration: the account and its
   * doctor profile are created PENDING, and an administrator approves or
   * rejects them. A pending doctor cannot sign anything, and cannot sign in
   * until approved (the login path already refuses PENDING accounts).
   */
  async registerDoctor(dto: RegisterDoctorDto, meta: ClientMeta): Promise<AuthResult> {
    const phone = normalizeEgyptianPhone(dto.phone);
    const email = dto.email.toLowerCase().trim();
    const licenseNumber = dto.licenseNumber.trim();

    const existing = await this.prisma.user.findFirst({
      where: { OR: [{ email }, { phone }] },
      select: { email: true },
    });
    if (existing) throw new ConflictException('An account with this email or phone already exists');

    const license = await this.prisma.doctorProfile.findUnique({ where: { licenseNumber } });
    if (license) throw new ConflictException('A doctor with this licence number already exists');

    const role = await this.ensureRole(RoleName.DOCTOR);
    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);

    const user = await this.prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          email,
          phone,
          passwordHash,
          fullName: dto.fullName.trim(),
          status: UserStatus.PENDING,
          roleId: role.id,
        },
        include: { role: true },
      });

      await tx.doctorProfile.create({
        data: {
          userId: created.id,
          fullName: dto.fullName.trim(),
          licenseNumber,
          specialty: dto.specialty.trim(),
          clinicName: dto.clinicName.trim(),
          clinicAddress: dto.clinicAddress.trim(),
          latitude: new Prisma.Decimal(dto.latitude ?? 30.0381),
          longitude: new Prisma.Decimal(dto.longitude ?? 31.2122),
          phone,
          status: 'PENDING',
        },
      });

      return created;
    });

    await this.audit.log({
      actorUserId: user.id,
      actorRole: RoleName.DOCTOR,
      action: 'auth.register.doctor',
      entityType: 'DoctorProfile',
      entityId: user.id,
      metadata: { licenseNumber, status: 'PENDING' },
      ...meta,
    });

    const pair = await this.tokens.issuePair({ id: user.id, email: user.email, role: user.role.name }, meta);
    return this.toAuthResult(user, pair);
  }

  async login(dto: LoginDto, meta: ClientMeta): Promise<AuthResult> {
    const identifier = dto.identifier.trim();
    const isEmail = identifier.includes('@');
    let phone: string | null = null;
    if (!isEmail) {
      try {
        phone = normalizeEgyptianPhone(identifier);
      } catch {
        throw new UnauthorizedException('Invalid credentials');
      }
    }

    const user = await this.prisma.user.findFirst({
      where: isEmail ? { email: identifier.toLowerCase() } : { phone: phone as string },
      include: { role: true },
    });

    // Constant-ish work whether or not the account exists.
    const hash = user?.passwordHash ?? '$2a$10$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvalidin';
    const passwordMatches = await bcrypt.compare(dto.password, hash);

    if (!user || !passwordMatches) {
      if (user) {
        const attempts = user.failedLoginAttempts + 1;
        await this.prisma.user.update({
          where: { id: user.id },
          data: {
            failedLoginAttempts: attempts,
            lockedUntil: attempts >= MAX_FAILED_ATTEMPTS ? new Date(Date.now() + LOCK_MINUTES * 60_000) : user.lockedUntil,
          },
        });
      }
      await this.audit.log({
        actorUserId: user?.id ?? null,
        action: 'auth.login.failed',
        entityType: 'User',
        entityId: user?.id ?? null,
        metadata: { identifier: isEmail ? identifier.toLowerCase() : phone },
        ...meta,
      });
      throw new UnauthorizedException('Invalid credentials');
    }

    if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
      throw new UnauthorizedException(`Too many failed attempts. Try again after ${user.lockedUntil.toISOString()}`);
    }
    if (user.status === UserStatus.SUSPENDED) {
      throw new UnauthorizedException('This account is suspended. Please contact support.');
    }
    if (user.status === UserStatus.PENDING) {
      throw new UnauthorizedException('This account is pending approval.');
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { failedLoginAttempts: 0, lockedUntil: null, lastLoginAt: new Date() },
    });

    const pair = await this.tokens.issuePair({ id: user.id, email: user.email, role: user.role.name }, meta);
    await this.audit.log({
      actorUserId: user.id,
      actorRole: user.role.name,
      action: 'auth.login',
      entityType: 'User',
      entityId: user.id,
      ...meta,
    });
    return this.toAuthResult(user, pair);
  }

  async refresh(rawToken: string, meta: ClientMeta): Promise<AuthResult> {
    const pair = await this.tokens.rotate(rawToken, meta);
    const { sub } = await this.decodeSubject(pair.accessToken);
    const user = await this.prisma.user.findUnique({ where: { id: sub }, include: { role: true } });
    if (!user) throw new UnauthorizedException('Account no longer exists');
    return this.toAuthResult(user, pair);
  }

  async logout(rawToken: string, userId: string, meta: ClientMeta): Promise<{ success: true }> {
    await this.tokens.revoke(rawToken);
    await this.audit.log({
      actorUserId: userId,
      action: 'auth.logout',
      entityType: 'User',
      entityId: userId,
      ...meta,
    });
    return { success: true };
  }

  /**
   * Issues a 6-digit reset code. The code is hashed at rest. In development
   * (DEV_EXPOSE_RESET_OTP=true, never in production) it is returned in the
   * response because there is no SMS/email gateway wired up in V1 - this is
   * labelled clearly instead of pretending an SMS was sent.
   */
  async requestPasswordReset(
    dto: RequestPasswordResetDto,
    meta: ClientMeta,
  ): Promise<{ message: string; devOnlyOtp?: string; delivery: string }> {
    const identifier = dto.identifier.trim();
    const isEmail = identifier.includes('@');
    let phone: string | null = null;
    if (!isEmail) {
      try {
        phone = normalizeEgyptianPhone(identifier);
      } catch {
        // Unknown identifier shapes get the same generic answer (no enumeration).
        return this.resetAck();
      }
    }

    const user = await this.prisma.user.findFirst({
      where: isEmail ? { email: identifier.toLowerCase() } : { phone: phone as string },
    });

    if (!user) return this.resetAck();

    const otp = String(Math.floor(100000 + Math.random() * 900000));
    const codeHash = await bcrypt.hash(otp, BCRYPT_ROUNDS);
    await this.prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        codeHash,
        expiresAt: new Date(Date.now() + appConfig.resetOtpTtlMinutes * 60_000),
      },
    });
    await this.audit.log({
      actorUserId: user.id,
      action: 'auth.password_reset.requested',
      entityType: 'User',
      entityId: user.id,
      ...meta,
    });
    this.logger.log(`Password reset code generated for user ${user.id} (not logged in production)`);

    const ack = this.resetAck();
    return appConfig.devExposeResetOtp && !isProduction() ? { ...ack, devOnlyOtp: otp } : ack;
  }

  async confirmPasswordReset(dto: ConfirmPasswordResetDto, meta: ClientMeta): Promise<{ success: true }> {
    const identifier = dto.identifier.trim();
    const isEmail = identifier.includes('@');
    let phone: string | null = null;
    if (!isEmail) {
      try {
        phone = normalizeEgyptianPhone(identifier);
      } catch {
        throw new UnauthorizedException('Invalid or expired reset code');
      }
    }

    const user = await this.prisma.user.findFirst({
      where: isEmail ? { email: identifier.toLowerCase() } : { phone: phone as string },
    });
    if (!user) throw new UnauthorizedException('Invalid or expired reset code');

    const token = await this.prisma.passwordResetToken.findFirst({
      where: { userId: user.id, consumedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
    });
    if (!token) throw new UnauthorizedException('Invalid or expired reset code');
    if (token.attempts >= 5) throw new UnauthorizedException('Too many attempts. Request a new code.');

    const matches = await bcrypt.compare(dto.code, token.codeHash);
    if (!matches) {
      await this.prisma.passwordResetToken.update({ where: { id: token.id }, data: { attempts: { increment: 1 } } });
      throw new UnauthorizedException('Invalid or expired reset code');
    }

    const passwordHash = await bcrypt.hash(dto.newPassword, BCRYPT_ROUNDS);
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: user.id },
        data: { passwordHash, failedLoginAttempts: 0, lockedUntil: null },
      }),
      this.prisma.passwordResetToken.update({ where: { id: token.id }, data: { consumedAt: new Date() } }),
    ]);
    await this.tokens.revokeAllForUser(user.id);
    await this.audit.log({
      actorUserId: user.id,
      action: 'auth.password_reset.completed',
      entityType: 'User',
      entityId: user.id,
      ...meta,
    });
    return { success: true };
  }

  async me(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { role: true, customerProfile: { include: { addresses: true } }, pharmacyStaff: { include: { pharmacy: true } }, doctorProfile: true },
    });
    if (!user) throw new NotFoundException('Account not found');
    return {
      id: user.id,
      email: user.email,
      phone: user.phone,
      fullName: user.fullName,
      role: user.role.name,
      status: user.status,
      createdAt: user.createdAt,
      lastLoginAt: user.lastLoginAt,
      profile: user.customerProfile
        ? {
            id: user.customerProfile.id,
            dateOfBirth: user.customerProfile.dateOfBirth,
            gender: user.customerProfile.gender,
            addresses: user.customerProfile.addresses,
          }
        : null,
      pharmacies: user.pharmacyStaff.map((staff) => ({
        id: staff.pharmacy.id,
        name: staff.pharmacy.name,
        status: staff.pharmacy.status,
        isManager: staff.isManager,
        position: staff.position,
      })),
      doctor: user.doctorProfile
        ? {
            id: user.doctorProfile.id,
            status: user.doctorProfile.status,
            licenseNumber: user.doctorProfile.licenseNumber,
            specialty: user.doctorProfile.specialty,
            clinicName: user.doctorProfile.clinicName,
          }
        : null,
    };
  }

  private async decodeSubject(accessToken: string): Promise<{ sub: string }> {
    const parts = accessToken.split('.');
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as { sub: string };
    return { sub: payload.sub };
  }

  private async ensureRole(name: RoleName) {
    return this.prisma.role.upsert({
      where: { name },
      create: { name, description: `${name} role` },
      update: {},
    });
  }

  private resetAck(): { message: string; delivery: string } {
    return {
      message: 'If an account matches, a 6-digit reset code was created for it.',
      delivery: appConfig.devExposeResetOtp && !isProduction()
        ? 'development: the code is returned in this response'
        : 'the code is delivered to the account owner out of band',
    };
  }

  private toAuthResult(
    user: { id: string; email: string; phone: string; fullName: string; status: UserStatus; role: { name: RoleName } },
    pair: { accessToken: string; refreshToken: string; accessTokenExpiresIn: string; refreshTokenExpiresAt: Date },
  ): AuthResult {
    return {
      user: {
        id: user.id,
        email: user.email,
        phone: user.phone,
        fullName: user.fullName,
        role: user.role.name,
        status: user.status,
      },
      accessToken: pair.accessToken,
      refreshToken: pair.refreshToken,
      accessTokenExpiresIn: pair.accessTokenExpiresIn,
      refreshTokenExpiresAt: pair.refreshTokenExpiresAt,
    };
  }
}

export const authTokenHashHelper = (value: string): string => createHash('sha256').update(value).digest('hex');
