import { PaymentMethod } from '@prisma/client';

/** What a provider is asked to charge. No card data ever reaches this object. */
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
 * A payment provider charges a tokenised method and refunds it. Anything that
 * needs the patient in a browser (a hosted card page, a wallet app) is started
 * through `startCheckout` on the service and settled by a signed callback, so a
 * charge is only ever recorded from a verified gateway answer.
 */
export interface PaymentProvider {
  readonly name: string;
  charge(request: ChargeRequest): Promise<ChargeResult>;
  refund(reference: string, amount: string): Promise<{ success: boolean; reference: string }>;
}
