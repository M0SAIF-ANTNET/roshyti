import { ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { OrderStatus, PaymentMethod, PaymentStatus } from '@prisma/client';
import { appConfig } from '../../config/env';
import { PrismaService } from '../../prisma/prisma.service';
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
  ) {}

  get testMode(): boolean {
    return !this.paymob.configured;
  }

  config(): PaymentsConfigView {
    const live = !this.testMode;
    return {
      provider: live ? 'paymob' : 'mock',
      testMode: this.testMode,
      card: true,
      wallet: true,
      note: live
        ? 'الدفع بيتم على صفحة Paymob الآمنة، ومفيش بيانات بطاقة بتوصل للمنصة.'
        : 'وضع تجريبي: الدفع بيتسجل من غير أي خصم حقيقي لحد ما مفاتيح مزوّد الدفع تتضاف.',
    };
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
      return { mode: 'test' as const, paid: false, redirectUrl: null, note: this.config().note };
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
