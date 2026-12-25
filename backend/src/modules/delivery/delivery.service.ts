import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { DeliveryStatus, OrderStatus, PaymentMethod, PaymentStatus, Prisma, RoleName } from '@prisma/client';
import { AuthenticatedUser } from '../../common/types';
import { InventoryService } from '../inventory/inventory.service';
import { OrdersService } from '../orders/orders.service';
import { PrismaService } from '../../prisma/prisma.service';
import { AssignDeliveryTaskDto } from './dto/delivery.dto';

const OPEN_TASK_STATUSES: DeliveryStatus[] = [
  DeliveryStatus.PENDING,
  DeliveryStatus.ASSIGNED,
  DeliveryStatus.PICKED_UP,
  DeliveryStatus.IN_TRANSIT,
];

/**
 * The courier's view of an order.
 *
 * A delivery task is one pharmacy's leg of an order. The courier sees the
 * patient's address, the pharmacy it is collecting from, and one button that
 * moves the leg forward. Marking the last leg delivered is what completes the
 * order, exactly like a pharmacy completing a pickup order.
 */
@Injectable()
export class DeliveryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly orders: OrdersService,
    private readonly inventory: InventoryService,
  ) {}

  private readonly include = {
    order: {
      include: {
        address: true,
        items: { select: { id: true, quantity: true } },
        allocations: {
          include: { pharmacy: { select: { id: true, name: true, district: true, city: true, phone: true } } },
        },
      },
    },
  } satisfies Prisma.DeliveryTaskInclude;

  private shape(task: Prisma.DeliveryTaskGetPayload<{ include: typeof DeliveryService.prototype.include }>, courierId: string) {
    const order = task.order;
    const pharmacy = task.allocationId
      ? order.allocations.find((allocation) => allocation.id === task.allocationId)?.pharmacy
      : undefined;
    return {
      id: task.id,
      status: task.status,
      mine: task.courierUserId === courierId,
      orderId: order.id,
      orderNumber: order.orderNumber,
      orderStatus: order.status,
      total: order.totalAmount,
      itemCount: order.items.reduce((sum, item) => sum + item.quantity, 0),
      placedAt: order.placedAt,
      estimatedMinutes: task.estimatedMinutes,
      claimedAt: task.claimedAt,
      pickedUpAt: task.pickedUpAt,
      deliveredAt: task.deliveredAt,
      notes: task.notes,
      pharmacy: pharmacy
        ? { name: pharmacy.name, district: pharmacy.district, city: pharmacy.city, phone: pharmacy.phone }
        : order.allocations[0]
          ? {
              name: order.allocations[0].pharmacy.name,
              district: order.allocations[0].pharmacy.district,
              city: order.allocations[0].pharmacy.city,
              phone: order.allocations[0].pharmacy.phone,
            }
          : null,
      address: order.address
        ? {
            label: order.address.label,
            recipientName: order.address.recipientName,
            phone: order.address.phone,
            line1: order.address.line1,
            line2: order.address.line2,
            district: order.address.district,
            city: order.address.city,
            governorate: order.address.governorate,
            latitude: order.address.latitude,
            longitude: order.address.longitude,
          }
        : null,
    };
  }

  /** Tasks assigned to me, plus unclaimed legs of orders that are already out for delivery. */
  async listTasks(user: AuthenticatedUser) {
    const tasks = await this.prisma.deliveryTask.findMany({
      where: {
        OR: [
          { courierUserId: user.id },
          {
            courierUserId: null,
            status: { in: [DeliveryStatus.PENDING, DeliveryStatus.ASSIGNED] },
            order: { status: OrderStatus.OUT_FOR_DELIVERY },
          },
        ],
      },
      include: this.include,
      orderBy: [{ createdAt: 'desc' }],
      take: 100,
    });

    const shaped = tasks.map((task) => this.shape(task, user.id));
    return {
      assigned: shaped.filter((task) => task.mine && task.status !== DeliveryStatus.DELIVERED),
      available: shaped.filter((task) => !task.mine),
      delivered: shaped.filter((task) => task.mine && task.status === DeliveryStatus.DELIVERED).slice(0, 20),
      counts: {
        assigned: shaped.filter((task) => task.mine && task.status !== DeliveryStatus.DELIVERED).length,
        available: shaped.filter((task) => !task.mine).length,
        delivered: shaped.filter((task) => task.mine && task.status === DeliveryStatus.DELIVERED).length,
      },
    };
  }

  async claim(user: AuthenticatedUser, taskId: string) {
    const updated = await this.prisma.$transaction(async (tx) => {
      const task = await tx.deliveryTask.findUnique({ where: { id: taskId }, include: { order: true } });
      if (!task) throw new NotFoundException('Delivery task not found');
      if (task.courierUserId && task.courierUserId !== user.id) {
        throw new ConflictException('This delivery is already assigned to another courier');
      }
      if (task.order.status !== OrderStatus.OUT_FOR_DELIVERY) {
        throw new ConflictException('This order is not out for delivery yet');
      }
      return tx.deliveryTask.update({
        where: { id: taskId },
        data: {
          courierUserId: user.id,
          courierName: user.fullName,
          courierPhone: user.phone,
          claimedAt: new Date(),
          status: task.status === DeliveryStatus.PENDING ? DeliveryStatus.ASSIGNED : task.status,
        },
        include: this.include,
      });
    });
    return this.shape(updated, user.id);
  }

  async pickup(user: AuthenticatedUser, taskId: string) {
    const updated = await this.prisma.$transaction(async (tx) => {
      const task = await this.requireMine(tx, user, taskId);
      if (!OPEN_TASK_STATUSES.includes(task.status)) {
        throw new ConflictException(`This delivery is already ${task.status}`);
      }
      return tx.deliveryTask.update({
        where: { id: taskId },
        data: { status: DeliveryStatus.PICKED_UP, pickedUpAt: new Date() },
        include: this.include,
      });
    });
    return this.shape(updated, user.id);
  }

  /**
   * Mark the leg delivered. When it was the last open leg, the order becomes
   * COMPLETED: stock holds turn into a sale and the payment settles, the same
   * two things a pharmacy does when it completes a pickup order.
   */
  async deliver(user: AuthenticatedUser, taskId: string) {
    const { task, orderCompleted } = await this.prisma.$transaction(async (tx) => {
      const task = await this.requireMine(tx, user, taskId);
      if (task.status === DeliveryStatus.DELIVERED) {
        throw new ConflictException('This delivery is already marked delivered');
      }
      const delivered = await tx.deliveryTask.update({
        where: { id: taskId },
        data: { status: DeliveryStatus.DELIVERED, deliveredAt: new Date() },
      });

      if (delivered.allocationId) {
        await tx.pharmacyOrderAllocation.update({
          where: { id: delivered.allocationId },
          data: { status: 'FULFILLED', completedAt: new Date() },
        });
      }

      const remaining = await tx.deliveryTask.count({
        where: { orderId: delivered.orderId, status: { not: DeliveryStatus.DELIVERED } },
      });
      if (remaining > 0) {
        return { task: delivered, orderCompleted: false };
      }

      const order = await tx.order.findUniqueOrThrow({ where: { id: delivered.orderId } });
      if (order.status === OrderStatus.COMPLETED) {
        return { task: delivered, orderCompleted: false };
      }
      await this.orders.applyStatusChange(tx, order, OrderStatus.COMPLETED, {
        userId: user.id,
        role: RoleName.DELIVERY,
        note: `Delivered by ${user.fullName}`,
      });
      await this.inventory.consumeForOrder(tx, order.id, user.id);
      const payment = await tx.payment.findFirst({ where: { orderId: order.id } });
      if (payment && payment.status !== PaymentStatus.PAID) {
        await tx.payment.update({
          where: { id: payment.id },
          data: {
            status: PaymentStatus.PAID,
            paidAt: new Date(),
            provider: payment.method === PaymentMethod.CASH_ON_DELIVERY ? 'cash' : payment.provider,
          },
        });
      }
      await tx.order.update({ where: { id: order.id }, data: { completedAt: new Date() } });
      return { task: delivered, orderCompleted: true };
    });

    const shaped = await this.prisma.deliveryTask.findUniqueOrThrow({ where: { id: task.id }, include: this.include });
    return { ...this.shape(shaped, user.id), orderCompleted };
  }

  /** An administrator hands one leg to a specific courier. */
  async assign(admin: AuthenticatedUser, taskId: string, dto: AssignDeliveryTaskDto) {
    const courier = await this.prisma.user.findFirst({
      where: { email: dto.courierEmail.toLowerCase().trim(), role: { name: RoleName.DELIVERY } },
      select: { id: true, fullName: true, phone: true, status: true },
    });
    if (!courier) throw new NotFoundException('No delivery account with that email');
    if (courier.status !== 'ACTIVE') throw new ConflictException('That delivery account is not active');

    const updated = await this.prisma.deliveryTask.update({
      where: { id: taskId },
      data: {
        courierUserId: courier.id,
        courierName: courier.fullName,
        courierPhone: courier.phone,
        claimedAt: new Date(),
        notes: dto.note ?? undefined,
      },
      include: this.include,
    });
    return this.shape(updated, courier.id);
  }

  private async requireMine(tx: Prisma.TransactionClient, user: AuthenticatedUser, taskId: string) {
    const task = await tx.deliveryTask.findUnique({ where: { id: taskId }, include: { order: true } });
    if (!task) throw new NotFoundException('Delivery task not found');
    if (task.courierUserId !== user.id) {
      throw new ForbiddenException('This delivery is not assigned to you. Claim it first.');
    }
    return task;
  }
}
