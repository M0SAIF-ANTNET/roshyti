import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { normalizeEgyptianPhone } from '../../common/utils/phone';
import { CreateAddressDto, UpdateAddressDto, UpdateCustomerProfileDto } from './dto/customer.dto';

@Injectable()
export class CustomersService {
  constructor(private readonly prisma: PrismaService) {}

  async getProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { customerProfile: { include: { addresses: { orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }] } } } },
    });
    if (!user) throw new NotFoundException('Account not found');
    const profile =
      user.customerProfile ??
      (await this.prisma.customerProfile.create({ data: { userId }, include: { addresses: true } }));
    return {
      id: profile.id,
      userId: user.id,
      fullName: user.fullName,
      email: user.email,
      phone: user.phone,
      dateOfBirth: profile.dateOfBirth,
      gender: profile.gender,
      addresses: profile.addresses,
    };
  }

  async updateProfile(userId: string, dto: UpdateCustomerProfileDto) {
    await this.ensureProfile(userId);
    if (dto.fullName) {
      await this.prisma.user.update({ where: { id: userId }, data: { fullName: dto.fullName.trim() } });
    }
    return this.prisma.customerProfile.update({
      where: { userId },
      data: {
        dateOfBirth: dto.dateOfBirth ? new Date(dto.dateOfBirth) : undefined,
        gender: dto.gender,
      },
      include: { addresses: true },
    });
  }

  async listAddresses(userId: string) {
    const profile = await this.ensureProfile(userId);
    return this.prisma.address.findMany({
      where: { customerProfileId: profile.id },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
    });
  }

  async createAddress(userId: string, dto: CreateAddressDto) {
    const profile = await this.ensureProfile(userId);
    const existingCount = await this.prisma.address.count({ where: { customerProfileId: profile.id } });
    const makeDefault = dto.isDefault === true || existingCount === 0;

    return this.prisma.$transaction(async (tx) => {
      if (makeDefault) {
        await tx.address.updateMany({ where: { customerProfileId: profile.id }, data: { isDefault: false } });
      }
      return tx.address.create({
        data: {
          customerProfileId: profile.id,
          label: dto.label,
          recipientName: dto.recipientName,
          phone: normalizeEgyptianPhone(dto.phone),
          line1: dto.line1,
          line2: dto.line2 ?? null,
          district: dto.district ?? null,
          city: dto.city,
          governorate: dto.governorate,
          postalCode: dto.postalCode ?? null,
          latitude: new Prisma.Decimal(dto.latitude),
          longitude: new Prisma.Decimal(dto.longitude),
          isDefault: makeDefault,
        },
      });
    });
  }

  async updateAddress(userId: string, addressId: string, dto: UpdateAddressDto) {
    const address = await this.requireOwnedAddress(userId, addressId);
    return this.prisma.$transaction(async (tx) => {
      if (dto.isDefault === true) {
        await tx.address.updateMany({ where: { customerProfileId: address.customerProfileId }, data: { isDefault: false } });
      }
      return tx.address.update({
        where: { id: addressId },
        data: {
          label: dto.label,
          recipientName: dto.recipientName,
          phone: dto.phone ? normalizeEgyptianPhone(dto.phone) : undefined,
          line1: dto.line1,
          line2: dto.line2,
          district: dto.district,
          city: dto.city,
          governorate: dto.governorate,
          postalCode: dto.postalCode,
          latitude: dto.latitude === undefined ? undefined : new Prisma.Decimal(dto.latitude),
          longitude: dto.longitude === undefined ? undefined : new Prisma.Decimal(dto.longitude),
          isDefault: dto.isDefault,
        },
      });
    });
  }

  async deleteAddress(userId: string, addressId: string) {
    const address = await this.requireOwnedAddress(userId, addressId);
    await this.prisma.address.delete({ where: { id: address.id } });
    if (address.isDefault) {
      const next = await this.prisma.address.findFirst({
        where: { customerProfileId: address.customerProfileId },
        orderBy: { createdAt: 'desc' },
      });
      if (next) await this.prisma.address.update({ where: { id: next.id }, data: { isDefault: true } });
    }
    return { success: true };
  }

  async setDefaultAddress(userId: string, addressId: string) {
    const address = await this.requireOwnedAddress(userId, addressId);
    return this.prisma.$transaction(async (tx) => {
      await tx.address.updateMany({ where: { customerProfileId: address.customerProfileId }, data: { isDefault: false } });
      return tx.address.update({ where: { id: address.id }, data: { isDefault: true } });
    });
  }

  async requireOwnedAddress(userId: string, addressId: string) {
    const address = await this.prisma.address.findFirst({ where: { id: addressId, customerProfile: { userId } } });
    if (!address) throw new NotFoundException('Address not found');
    return address;
  }

  async ensureProfile(userId: string) {
    const existing = await this.prisma.customerProfile.findUnique({ where: { userId } });
    if (existing) return existing;
    return this.prisma.customerProfile.create({ data: { userId } });
  }
}
