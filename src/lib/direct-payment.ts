import crypto from 'crypto';
import { buildAdminRoutingNotes } from '@/config/admin-account';
import { getSigningSecret } from '@/lib/session';
import type { DirectPaymentChannel, PaymentPurpose } from '@/types/trading';

export interface DirectPaymentOrder {
  orderId: string;
  amountInr: number;
  currency: 'INR';
  purpose: PaymentPurpose;
  channel: DirectPaymentChannel;
  notes: Record<string, string | number | boolean>;
}

export function createDirectPaymentOrder(params: {
  amountInr: number;
  purpose: PaymentPurpose;
  channel: DirectPaymentChannel;
  userId: string;
  metadata?: Record<string, string | number | boolean>;
}): DirectPaymentOrder {
  const cleanAmount = Math.round(Number(params.amountInr) * 100) / 100;
  if (!Number.isFinite(cleanAmount) || cleanAmount < 10) {
    throw new Error('Minimum payment amount is 10.00 USDT.');
  }

  const orderId = `nxpay_${Date.now().toString(36)}_${crypto
    .randomBytes(4)
    .toString('hex')}`;

  const notes = buildAdminRoutingNotes(params.purpose, params.userId, {
    payment_channel: params.channel,
    ...(params.metadata || {}),
  });

  return {
    orderId,
    amountInr: cleanAmount,
    currency: 'INR',
    purpose: params.purpose,
    channel: params.channel,
    notes,
  };
}

export function signDirectPaymentReference(
  paymentOrderId: string,
  paymentRefId: string
): string {
  return crypto
    .createHmac('sha256', getSigningSecret())
    .update(`${paymentOrderId}|${paymentRefId}`)
    .digest('hex');
}
