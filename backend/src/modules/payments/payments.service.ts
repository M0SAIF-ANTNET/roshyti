import { ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { NotificationType, OrderStatus, PaymentMethod, PaymentStatus, RoleName } from '@prisma/client';
import { appConfig } from '../../config/env';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PharmacyContextService } from '../pharmacies/pharmacy-context.service';
import { PlatformConfigService } from '../platform/platform-config.service';
import { MockPaymentProvider } from './mock-payment.provider';
import { ChargeRequest, ChargeResult } from './payment.types';
import { PaymobProvider } from './paymob.provider';

export interface PaymentsConfigView {
  provider: 'paymob' | 'mock';
  testMode: boolean;
  card: boolean;
  wallet: boolean;
  /** Plain-language line the UI shows next to the payment choice. */
  note: string;
  /** Manual wallet / InstaPay transfer, configured by an administrator. */
  transfer: TransferConfigView;
}

export interface TransferConfigView {
  enabled: boolean;
  numbers: string[];
  name: string;
}

/**
 * Card and wallet payments.
 *
 * Two modes, and the difference is never hidden from the patient:
 *
 * - **live** - Paymob is configured. A card or wallet order stays PENDING until
 *   Paymob's signed callback says the money moved; only then is the payment row
 *   PAID. Nothing in this service ever writes PAID on its own.
 * - **test** - no gateway keys yet. The mock provider answers, the payment is
 *   recorded as a test charge, and the UI says so on the checkout, the order and
 *   the receipt. A test payment can never look like a real one.
 */
@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mock: MockPaymentProvider,
    private readonly paymob: PaymobProvider,
    private readonly platform: PlatformConfigService,
    private readonly context: PharmacyContextService,
    private readonly notifications: NotificationsService,
  ) {}

  get testMode(): boolean {
    return !this.paymob.configured;
  }

  /**
   * The transfer destination is administrator data, not a constant: he has not
   * settled on a number yet and may want more than one. With no number configured
   * the method stays hidden, because an empty destination is not an offer.
   */
  async transferConfig(): Promise<TransferConfigView> {
    const rawNumbers = await this.platform.get<string>('transferNumbers', '');
    const rawName = await this.platform.get<string>('transferName', '');
    const numbers = String(rawNumbers ?? '')
      .split(/[,\n]/)
      .map((value) => value.trim())
      .filter(Boolean);
    return { enabled: numbers.length > 0, numbers, name: String(rawName ?? '').trim() };
  }

  async config(): Promise<PaymentsConfigView> {
    const live = !this.testMode;
    return {
      provider: live ? 'paymob' : 'mock',
      testMode: this.testMode,
      // Card and wallet are only offered when a gateway is actually configured:
      // an option that cannot take money is not an offer.
      card: live,
      wallet: live,
      note: live ? 'الدفع بيتم على صفحة Paymob الآمنة، ومفيش بيانات بطاقة بتوصل للمنصة.' : '',
      transfer: await this.transferConfig(),
    };
  }

  /**
   * The patient says "I sent it" and shows the screenshot. Nothing here marks the
   * money as received: the payment stays PENDING until the pharmacy confirms it.
   */
  async submitTransferProof(
    userId: string,
    orderId: string,
    file: { buffer: Buffer; mimetype: string; originalname: string; size: number },
  ) {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, patientId: userId },
      include: { payments: true, allocations: true },
    });
    if (!order) throw new NotFoundException('Order not found');
    if (order.paymentMethod !== PaymentMethod.MANUAL_TRANSFER) {
      throw new ConflictException('This order is not paid by transfer');
    }
    const closed: OrderStatus[] = [OrderStatus.CANCELLED, OrderStatus.COMPLETED];
    if (closed.includes(order.status)) throw new ConflictException(`Order is ${order.status}`);

    const payment = order.payments[0];
    if (!payment) throw new ConflictException('This order has no payment record');
    if (payment.status === PaymentStatus.PAID) {
      throw new ConflictException('The pharmacy already confirmed this transfer');
    }

    await this.prisma.paymentProof.upsert({
      where: { paymentId: payment.id },
      create: {
        paymentId: payment.id,
        uploadedById: userId,
        mimeType: file.mimetype,
        filename: file.originalname,
        byteSize: file.size,
        data: new Uint8Array(file.buffer),
      },
      update: {
        uploadedById: userId,
        mimeType: file.mimetype,
        filename: file.originalname,
        byteSize: file.size,
        data: new Uint8Array(file.buffer),
        createdAt: new Date(),
      },
    });

    await this.prisma.payment.update({
      where: { id: payment.id },
      data: { status: PaymentStatus.PENDING, failureReason: null, provider: 'manual' },
    });

    const staff = await this.prisma.pharmacyStaff.findMany({
      where: { pharmacyId: { in: order.allocations.map((allocation) => allocation.pharmacyId) } },
      select: { userId: true },
    });
    for (const member of staff) {
      await this.notifications.notify(
        member.userId,
        NotificationType.ORDER_UPDATE,
        'فيه إثبات تحويل محتاج مراجعتك',
        `الطلب ${order.orderNumber} فيه صورة تحويل مستنية تأكيدك.`,
        { orderId: order.id, key: 'transferProof', params: { orderNumber: order.orderNumber } },
      );
    }

    return { ok: true, uploadedAt: new Date().toISOString() };
  }

  /** The pharmacy says the money arrived. Only this makes the payment PAID. */
  async confirmTransfer(userId: string, orderId: string) {
    const pharmacy = await this.context.requirePharmacy(userId);
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, allocations: { some: { pharmacyId: pharmacy.id } } },
      include: { payments: { include: { proof: true } } },
    });
    if (!order) throw new NotFoundException('Order not found');
    if (order.paymentMethod !== PaymentMethod.MANUAL_TRANSFER) {
      throw new ConflictException('This order is not paid by transfer');
    }
    const payment = order.payments[0];
    if (!payment) throw new ConflictException('This order has no payment record');
    if (payment.status === PaymentStatus.PAID) return { ok: true, status: PaymentStatus.PAID };
    if (!payment.proof) throw new ConflictException('No transfer screenshot has been uploaded yet');

    await this.prisma.$transaction(async (tx) => {
      await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: PaymentStatus.PAID,
          paidAt: new Date(),
          failureReason: null,
          provider: 'manual',
          providerReference: `transfer-${payment.id.slice(0, 8)}`,
        },
      });
      if (order.status === OrderStatus.PAYMENT_PENDING) {
        await tx.order.update({ where: { id: order.id }, data: { status: OrderStatus.PROCESSING } });
        await tx.orderStatusEvent.create({
          data: {
            orderId: order.id,
            fromStatus: OrderStatus.PAYMENT_PENDING,
            toStatus: OrderStatus.PROCESSING,
            actorUserId: userId,
            actorRole: RoleName.PHARMACY,
            note: 'Transfer confirmed by the pharmacy',
          },
        });
      }
    });

    await this.notifications.notify(
      order.patientId,
      NotificationType.ORDER_UPDATE,
      'التحويل اتأكد',
      `${pharmacy.name} أكدت استلام التحويل لطلب ${order.orderNumber}.`,
      { orderId: order.id, key: 'transferConfirmed', params: { pharmacy: pharmacy.name, orderNumber: order.orderNumber } },
    );

    return { ok: true, status: PaymentStatus.PAID };
  }

  async rejectTransfer(userId: string, orderId: string, reason: string) {
    const pharmacy = await this.context.requirePharmacy(userId);
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, allocations: { some: { pharmacyId: pharmacy.id } } },
      include: { payments: true },
    });
    if (!order) throw new NotFoundException('Order not found');
    if (order.paymentMethod !== PaymentMethod.MANUAL_TRANSFER) {
      throw new ConflictException('This order is not paid by transfer');
    }
    const payment = order.payments[0];
    if (!payment) throw new ConflictException('This order has no payment record');
    if (payment.status === PaymentStatus.PAID) {
      throw new ConflictException('This transfer is already confirmed; a refund is a separate action');
    }

    await this.prisma.payment.update({
      where: { id: payment.id },
      data: { status: PaymentStatus.FAILED, failureReason: reason, provider: 'manual' },
    });
    await this.notifications.notify(
      order.patientId,
      NotificationType.ORDER_UPDATE,
      'التحويل ماتأكدش',
      `${pharmacy.name} ماقدرتش تأكد التحويل لطلب ${order.orderNumber}: ${reason}`,
      { orderId: order.id, key: 'transferRejected', params: { pharmacy: pharmacy.name, orderNumber: order.orderNumber, reason } },
    );
    return { ok: true, status: PaymentStatus.FAILED };
  }

  /** The proof image, for the patient who sent it, the pharmacy and an admin. */
  async proofFor(user: { id: string; role: RoleName }, paymentId: string) {
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: { proof: true, order: { include: { allocations: true } } },
    });
    if (!payment) throw new NotFoundException('Payment not found');
    if (!payment.proof) throw new NotFoundException('No transfer screenshot for this payment');

    if (user.role !== RoleName.ADMIN && payment.order.patientId !== user.id) {
      if (user.role !== RoleName.PHARMACY) throw new ForbiddenException('This screenshot belongs to another account');
      const pharmacy = await this.context.requirePharmacy(user.id);
      const allocated = payment.order.allocations.some((allocation) => allocation.pharmacyId === pharmacy.id);
      if (!allocated) throw new ForbiddenException('This screenshot belongs to another pharmacy');
    }

    return { data: payment.proof.data, mimeType: payment.proof.mimeType, filename: payment.proof.filename };
  }

  /** Only used in test mode: the mock provider answers immediately. */
  async charge(request: ChargeRequest): Promise<ChargeResult> {
    return this.mock.charge(request);
  }

  async refund(provider: string | null, reference: string, amount: string) {
    if (provider === this.paymob.name) return this.paymob.refund(reference, amount);
    return this.mock.refund(reference, amount);
  }

  /**
   * Starts a hosted checkout for an order that is already placed and still
   * unpaid. In test mode it answers `mode: "test"` and charges nothing here -
   * the caller decides whether to run the mock charge.
   */
  async startCheckout(userId: string, orderId: string) {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, patientId: userId },
      include: { payments: true, patient: { include: { customerProfile: true } } },
    });
    if (!order) throw new NotFoundException('Order not found');
    if (order.paymentMethod === PaymentMethod.CASH_ON_DELIVERY) {
      throw new ConflictException('This order is cash on delivery; nothing is charged online');
    }
    if (order.paymentMethod === PaymentMethod.MANUAL_TRANSFER) {
      throw new ConflictException('This order is paid by transfer; the pharmacy confirms the money, no gateway is involved');
    }
    const closed: OrderStatus[] = [OrderStatus.CANCELLED, OrderStatus.COMPLETED];
    if (closed.includes(order.status)) {
      throw new ConflictException(`Order is ${order.status}`);
    }

    const payment = order.payments.find((row) => row.status !== PaymentStatus.PAID) ?? order.payments[0];
    if (!payment) throw new ConflictException('This order has no payment record');
    if (payment.status === PaymentStatus.PAID) {
      return { mode: 'paid' as const, paid: true, redirectUrl: null };
    }

    if (this.testMode) {
      const view = await this.config();
      return { mode: 'test' as const, paid: false, redirectUrl: null, note: view.note };
    }

    const [firstName, ...rest] = (order.patient.fullName || 'Roshyti Patient').split(' ');
    const method = order.paymentMethod === PaymentMethod.MOCK_WALLET ? 'WALLET' : 'CARD';
    const checkout = await this.paymob.createCheckout({
      paymentId: payment.id,
      amountCents: Math.round(Number(payment.amount) * 100),
      currency: payment.currency || 'EGP',
      method,
      customer: {
        firstName: firstName || 'Roshyti',
        lastName: rest.join(' ') || 'Patient',
        email: order.patient.email,
        phone: order.patient.phone,
      },
      redirectionUrl: `${appConfig.publicWebUrl}/orders/${order.id}`,
    });

    await this.prisma.payment.update({
      where: { id: payment.id },
      data: { provider: this.paymob.name, providerReference: checkout.reference },
    });

    return { mode: 'live' as const, paid: false, redirectUrl: checkout.redirectUrl };
  }

  /**
   * Paymob's answer. It is only trusted after the HMAC verifies; an unverified
   * or unsigned call changes nothing and answers 200 with ok:false so Paymob
   * stops retrying a call we will never accept.
   */
  async handleCallback(body: Record<string, unknown>, hmacFromQuery?: string) {
    const payload =
      body && typeof body === 'object' && body.obj && typeof body.obj === 'object'
        ? (body.obj as Record<string, unknown>)
        : body;
    const hmac =
      (typeof body?.hmac === 'string' ? (body.hmac as string) : undefined) ?? hmacFromQuery ?? undefined;

    if (!this.paymob.verifyHmac(payload, hmac)) {
      this.logger.warn('Rejected a Paymob callback whose HMAC did not verify');
      return { ok: false, reason: 'hmac' };
    }

    const order = payload.order as Record<string, unknown> | undefined;
    const paymentId = typeof order?.merchant_order_id === 'string' ? order.merchant_order_id : undefined;
    if (!paymentId) {
      this.logger.warn('Verified Paymob callback without merchant_order_id');
      return { ok: false, reason: 'merchant_order_id' };
    }

    const payment = await this.prisma.payment.findUnique({ where: { id: paymentId }, include: { order: true } });
    if (!payment) {
      this.logger.warn(`Paymob callback for unknown payment ${paymentId}`);
      return { ok: false, reason: 'unknown_payment' };
    }
    if (payment.status === PaymentStatus.PAID || payment.status === PaymentStatus.REFUNDED) {
      return { ok: true, status: payment.status };
    }

    const success = payload.success === true || payload.success === 'true';
    const transactionId = payload.id === undefined || payload.id === null ? null : String(payload.id);

    if (!success) {
      await this.prisma.payment.update({
        where: { id: payment.id },
        data: {
          status: PaymentStatus.FAILED,
          failureReason: 'The gateway declined the payment',
          providerReference: transactionId ?? payment.providerReference,
        },
      });
      return { ok: true, status: PaymentStatus.FAILED };
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: PaymentStatus.PAID,
          paidAt: new Date(),
          providerReference: transactionId ?? payment.providerReference,
          failureReason: null,
        },
      });
      if (payment.order.status === OrderStatus.PAYMENT_PENDING) {
        await tx.order.update({ where: { id: payment.orderId }, data: { status: OrderStatus.PROCESSING } });
        await tx.orderStatusEvent.create({
          data: {
            orderId: payment.orderId,
            fromStatus: OrderStatus.PAYMENT_PENDING,
            toStatus: OrderStatus.PROCESSING,
            note: 'Payment confirmed by the gateway',
          },
        });
      }
    });

    return { ok: true, status: PaymentStatus.PAID };
  }
}
