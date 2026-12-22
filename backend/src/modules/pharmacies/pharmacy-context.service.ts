import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Pharmacy, PharmacyStaff } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

/**
 * Resolves "which pharmacy does this account work for". Every pharmacy-portal
 * operation goes through here, so a staff account can never read or mutate
 * another pharmacy's data by guessing an id.
 */
@Injectable()
export class PharmacyContextService {
  constructor(private readonly prisma: PrismaService) {}

  async staffFor(userId: string, pharmacyId?: string): Promise<PharmacyStaff & { pharmacy: Pharmacy }> {
    const staff = await this.prisma.pharmacyStaff.findFirst({
      where: { userId, ...(pharmacyId ? { pharmacyId } : {}) },
      include: { pharmacy: true },
      orderBy: { createdAt: 'asc' },
    });
    if (!staff) throw new ForbiddenException('This account is not linked to a pharmacy');
    return staff;
  }

  /**
   * Approved pharmacies only, for inventory and order operations. Profile edits
   * pass allowPending so a PENDING pharmacy can finish its setup.
   */
  async requirePharmacy(
    userId: string,
    options: { allowPending?: boolean; pharmacyId?: string } = {},
  ): Promise<Pharmacy> {
    const staff = await this.staffFor(userId, options.pharmacyId);
    if (!options.allowPending && staff.pharmacy.status !== 'APPROVED') {
      throw new ForbiddenException(
        `Pharmacy "${staff.pharmacy.name}" is ${staff.pharmacy.status}. An administrator must approve it first.`,
      );
    }
    return staff.pharmacy;
  }

  async requireManager(userId: string): Promise<Pharmacy> {
    const staff = await this.staffFor(userId);
    if (!staff.isManager) throw new ForbiddenException('Only the pharmacy manager can do this');
    if (staff.pharmacy.status !== 'APPROVED') {
      throw new ForbiddenException(`Pharmacy "${staff.pharmacy.name}" is ${staff.pharmacy.status}`);
    }
    return staff.pharmacy;
  }

  async requirePharmacyById(pharmacyId: string): Promise<Pharmacy> {
    const pharmacy = await this.prisma.pharmacy.findUnique({ where: { id: pharmacyId } });
    if (!pharmacy) throw new NotFoundException('Pharmacy not found');
    return pharmacy;
  }
}
