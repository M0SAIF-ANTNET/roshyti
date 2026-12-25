import { Injectable, Logger } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { appConfig } from '../../config/env';

export interface PaymobCheckoutRequest {
  /** Our own Payment row id, sent as merchant_order_id so the callback can find it. */
  paymentId: string;
  amountCents: number;
  currency: string;
  method: 'CARD' | 'WALLET';
  customer: { firstName: string; lastName: string; email: string; phone: string };
  /** Where Paymob sends the browser back to. */
  redirectionUrl: string;
}

export interface PaymobCheckout {
  redirectUrl: string;
  /** Paymob's own order id, kept for support and refunds. */
  reference: string;
}

/**
 * Paymob (Accept) - the Egyptian gateway that covers both a bank card and the
 * mobile wallets people actually use here (Vodafone Cash, Etisalat Cash, Orange
 * Cash, InstaPay).
 *
 * Three calls build a checkout: authenticate with the API key, register an order
 * with our amount and merchant_order_id, then mint a payment key for the right
 * integration. The patient finishes on Paymob's own page, so no card number ever
 * touches Roshyti. The callback is only trusted after its HMAC verifies with the
 * account's HMAC secret.
 */
@Injectable()
export class PaymobProvider {
  readonly name = 'paymob';
  private readonly logger = new Logger(PaymobProvider.name);

  get configured(): boolean {
    return Boolean(
      appConfig.paymobApiKey && (appConfig.paymobIntegrationIdCard || appConfig.paymobIntegrationIdWallet),
    );
  }

  get walletConfigured(): boolean {
    return Boolean(appConfig.paymobApiKey && appConfig.paymobIntegrationIdWallet);
  }

  private get baseUrl(): string {
    return appConfig.paymobBaseUrl.replace(/\/+$/, '');
  }

  private async post<T>(path: string, body: unknown): Promise<T> {
    const response = await fetch(`${this.baseUrl}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body),
    });
    const text = await response.text();
    if (!response.ok) {
      this.logger.error(`Paymob ${path} failed with ${response.status}: ${text.slice(0, 400)}`);
      throw new Error(`Paymob rejected the request (${response.status})`);
    }
    try {
      return JSON.parse(text) as T;
    } catch {
      throw new Error('Paymob returned a response that is not JSON');
    }
  }

  private async authenticate(): Promise<string> {
    const result = await this.post<{ token?: string }>('/auth/tokens', { api_key: appConfig.paymobApiKey });
    if (!result.token) throw new Error('Paymob did not return an authentication token');
    return result.token;
  }

  async createCheckout(request: PaymobCheckoutRequest): Promise<PaymobCheckout> {
    const integrationId =
      request.method === 'WALLET' ? appConfig.paymobIntegrationIdWallet : appConfig.paymobIntegrationIdCard;
    if (!integrationId) {
      throw new Error(`No Paymob integration id is configured for ${request.method}`);
    }

    const authToken = await this.authenticate();

    const order = await this.post<{ id?: number }>('/ecommerce/orders', {
      auth_token: authToken,
      delivery_needed: false,
      amount_cents: request.amountCents,
      currency: request.currency,
      merchant_order_id: request.paymentId,
      items: [],
    });
    if (!order.id) throw new Error('Paymob did not return an order id');

    const billingData = {
      first_name: request.customer.firstName || 'Roshyti',
      last_name: request.customer.lastName || 'Patient',
      email: request.customer.email || 'patient@roshyti.com',
      phone_number: request.customer.phone || '+201000000000',
      apartment: 'NA',
      floor: 'NA',
      street: 'NA',
      building: 'NA',
      shipping_method: 'NA',
      postal_code: 'NA',
      city: 'NA',
      country: 'EG',
      state: 'NA',
    };

    const key = await this.post<{ token?: string }>('/acceptance/payment_keys', {
      auth_token: authToken,
      amount_cents: request.amountCents,
      expiration: 3600,
      order_id: order.id,
      billing_data: billingData,
      currency: request.currency,
      integration_id: Number(integrationId),
      lock_order_when_paid: true,
    });
    if (!key.token) throw new Error('Paymob did not return a payment key');

    if (request.method === 'WALLET') {
      const payment = await this.post<{ redirect_url?: string }>('/acceptance/payments/pay', {
        source: { identifier: request.customer.phone, subtype: 'WALLET' },
        payment_token: key.token,
      });
      if (!payment.redirect_url) throw new Error('Paymob did not return a wallet redirect');
      return { redirectUrl: payment.redirect_url, reference: String(order.id) };
    }

    if (!appConfig.paymobIframeId) {
      throw new Error('No Paymob iframe id is configured for card payments');
    }
    return {
      redirectUrl: `${this.baseUrl}/acceptance/iframes/${appConfig.paymobIframeId}?payment_token=${key.token}`,
      reference: String(order.id),
    };
  }

  async refund(transactionId: string, amount: string): Promise<{ success: boolean; reference: string }> {
    if (!this.configured) return { success: false, reference: transactionId };
    try {
      const authToken = await this.authenticate();
      const result = await this.post<{ id?: number; success?: boolean }>('/acceptance/void_refund/refund', {
        auth_token: authToken,
        transaction_id: Number(transactionId),
        amount_cents: Math.round(Number(amount) * 100),
      });
      return { success: Boolean(result.success ?? result.id), reference: String(result.id ?? transactionId) };
    } catch (error) {
      this.logger.error(`Paymob refund failed for ${transactionId}: ${(error as Error).message}`);
      return { success: false, reference: transactionId };
    }
  }

  /**
   * The fields Paymob concatenates, in this exact order, before HMAC-SHA512.
   * Getting the order wrong makes every callback fail closed, which is the safe
   * direction: an unverified callback can never mark an order paid.
   */
  static readonly HMAC_FIELDS = [
    'amount_cents',
    'created_at',
    'currency',
    'error_occured',
    'has_parent_transaction',
    'id',
    'integration_id',
    'is_3d_secure',
    'is_auth',
    'is_capture',
    'is_refunded',
    'is_standalone_payment',
    'is_voided',
    'order.id',
    'owner',
    'pending',
    'source_data.pan',
    'source_data.sub_type',
    'source_data.type',
    'success',
  ] as const;

  verifyHmac(payload: Record<string, unknown>, receivedHmac: string | undefined): boolean {
    const secret = appConfig.paymobHmacSecret;
    if (!secret || !receivedHmac) return false;
    const concatenated = PaymobProvider.HMAC_FIELDS.map((path) => readPath(payload, path)).join('');
    const expected = createHmac('sha512', secret).update(concatenated).digest('hex');
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(receivedHmac.toLowerCase(), 'utf8');
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  }
}

/** Reads "order.id" out of the flat or nested callback body. */
function readPath(source: Record<string, unknown>, path: string): string {
  const value = path.split('.').reduce<unknown>((current, key) => {
    if (current && typeof current === 'object' && key in (current as Record<string, unknown>)) {
      return (current as Record<string, unknown>)[key];
    }
    return undefined;
  }, source);
  if (value === undefined || value === null) return '';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  return String(value);
}
