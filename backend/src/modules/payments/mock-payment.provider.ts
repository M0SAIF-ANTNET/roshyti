import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { ChargeRequest, ChargeResult, PaymentProvider } from './payment.types';

export type { ChargeRequest, ChargeResult } from './payment.types';

/**
 * The test-mode provider. It answers like a gateway so the whole flow can be
 * exercised without keys, and it is only ever reached when no real provider is
 * configured. No card number, CVV or expiry is accepted, stored or logged.
 */
@Injectable()
export class MockPaymentProvider implements PaymentProvider {
  readonly name = 'mock';
  private readonly logger = new Logger(MockPaymentProvider.name);

  async charge(request: ChargeRequest): Promise<ChargeResult> {
    const reference = `mock_${randomUUID()}`;
    this.logger.log(`Mock charge ${reference} for order ${request.orderId}: ${request.amount} ${request.currency}`);
    if (Number(request.amount) <= 0) {
      return { success: false, provider: 'mock', reference, failureReason: 'Amount must be positive' };
    }
    return { success: true, provider: 'mock', reference };
  }

  async refund(reference: string, amount: string): Promise<{ success: boolean; reference: string }> {
    this.logger.log(`Mock refund for ${reference}: ${amount}`);
    return { success: true, reference: `refund_${reference}` };
  }
}
