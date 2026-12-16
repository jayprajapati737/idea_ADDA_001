import Razorpay from 'razorpay';
import { env } from '../config/env.js';
import { hmacSha256, timingSafeEqualHex } from './crypto.js';
import { AppError } from './errors.js';

export interface GatewayOrderResult {
  gateway: 'RAZORPAY' | 'CASHFREE';
  gatewayOrderId: string;
  amountPaise: number;
  currency: string;
  keyId: string;
}

class PaymentGatewayService {
  private razorpayClient: Razorpay | null = null;

  constructor() {
    if (env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET) {
      this.razorpayClient = new Razorpay({
        key_id: env.RAZORPAY_KEY_ID,
        key_secret: env.RAZORPAY_KEY_SECRET,
      });
    }
  }

  public isConfigured(): boolean {
    return Boolean(this.razorpayClient && env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET);
  }

  public getStatus() {
    return {
      gateway: env.PAYMENT_GATEWAY.toUpperCase(),
      configured: this.isConfigured(),
      webhookConfigured: Boolean(env.RAZORPAY_WEBHOOK_SECRET),
      payoutsConfigured: Boolean(this.isConfigured() && env.RAZORPAYX_ACCOUNT_NUMBER),
      platformUpiId: env.PLATFORM_UPI_ID || '',
      supportedMethods: ['UPI', 'DEBIT_CARD', 'CREDIT_CARD', 'NET_BANKING'],
    };
  }

  public async createGatewayOrder(params: {
    amountPaise: number;
    receipt: string;
    notes: Record<string, string>;
  }): Promise<GatewayOrderResult> {
    if (!this.razorpayClient) {
      throw new AppError(
        503,
        'PAYMENT_GATEWAY_NOT_CONFIGURED',
        'Payment gateway credentials (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET) are not configured. Configure Razorpay test or live keys to process real payments.'
      );
    }

    const order = await this.razorpayClient.orders.create({
      amount: params.amountPaise,
      currency: 'INR',
      receipt: params.receipt,
      notes: params.notes,
    });

    return {
      gateway: 'RAZORPAY',
      gatewayOrderId: order.id,
      amountPaise: Number(order.amount),
      currency: order.currency,
      keyId: env.RAZORPAY_KEY_ID,
    };
  }

  public verifyCheckoutSignature(params: {
    gatewayOrderId: string;
    gatewayPaymentId: string;
    gatewaySignature: string;
  }): boolean {
    if (!env.RAZORPAY_KEY_SECRET) {
      return false;
    }
    const expected = hmacSha256(
      env.RAZORPAY_KEY_SECRET,
      `${params.gatewayOrderId}|${params.gatewayPaymentId}`
    );
    return timingSafeEqualHex(expected, params.gatewaySignature);
  }

  public verifyWebhookSignature(rawBody: string, signatureHeader: string): boolean {
    if (!env.RAZORPAY_WEBHOOK_SECRET || !signatureHeader) {
      return false;
    }
    const expected = hmacSha256(env.RAZORPAY_WEBHOOK_SECRET, rawBody);
    return timingSafeEqualHex(expected, signatureHeader);
  }

  public async issueRefund(params: {
    gatewayPaymentId: string;
    amountPaise: number;
    reason: string;
  }): Promise<{ gatewayRefundId: string; status: string }> {
    if (!this.razorpayClient) {
      throw new AppError(
        503,
        'PAYMENT_GATEWAY_NOT_CONFIGURED',
        'Cannot issue gateway refund without configured RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET.'
      );
    }
    const refund = await this.razorpayClient.payments.refund(params.gatewayPaymentId, {
      amount: params.amountPaise,
      notes: { reason: params.reason },
    });
    return {
      gatewayRefundId: refund.id,
      status: refund.status || 'processed',
    };
  }
}

export const paymentGateway = new PaymentGatewayService();
