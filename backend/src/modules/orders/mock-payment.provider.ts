import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PaymentMethod } from '@prisma/client';

export interface ChargeRequest {
  orderId: string;
  amount: string;
  currency: string;
  method: PaymentMethod;
}

export interface ChargeResult {
  success: boolean;
  provider: string;
  reference: string;
  failureReason?: string;
}

/**
 * Payment provider abstraction. V1 ships one mock implementation; a real
 * gateway implements the same interface. No card number, CVV or expiry is ever
 * accepted, stored or logged - the mock charges a tokenised method only.
 */
@Injectable()
export class MockPaymentProvider {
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
