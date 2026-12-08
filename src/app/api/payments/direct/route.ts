import { NextResponse } from 'next/server';
import { getPublicAdminAccountSummary } from '@/config/admin-account';
import { BRAND_CONFIG } from '@/config/brand';
import { createDirectPaymentOrder } from '@/lib/direct-payment';
import { marketFeed } from '@/lib/market-feed';
import {
  getActiveUserIdFromSession,
  verifyStepUpOtpProofToken,
} from '@/lib/session';
import { recordPendingPaymentTransaction } from '@/lib/store';
import type { DirectPaymentChannel, PaymentPurpose } from '@/types/trading';

export async function POST(request: Request) {
  try {
    const userId = await getActiveUserIdFromSession();
    if (!userId) {
      return NextResponse.json(
        { error: 'Please sign in before initiating a payment.' },
        { status: 401 }
      );
    }

    const body = (await request.json()) as {
      purpose?: PaymentPurpose;
      channel?: DirectPaymentChannel;
      amountInr?: number;
      symbol?: string;
      quantity?: number;
      cardHolder?: string;
      cardLast4?: string;
      cardExpiry?: string;
      referenceNumber?: string;
      paymentOtpToken?: string;
    };

    if (!verifyStepUpOtpProofToken(body.paymentOtpToken, userId, 'payment')) {
      return NextResponse.json(
        {
          error:
            'Please verify your real-time Email OTP before authorizing payment.',
        },
        { status: 403 }
      );
    }

    const purpose: PaymentPurpose = body.purpose || 'deposit';
    const channel: DirectPaymentChannel =
      body.channel === 'CARD_VISA' ||
      body.channel === 'CARD_MASTERCARD' ||
      body.channel === 'BANK_TRANSFER'
        ? body.channel
        : 'UPI';

    let serverAmountInr = Number(body.amountInr || 0);
    const metadata: Record<string, string | number | boolean> = {
      payment_channel: channel,
    };

    if (purpose === 'pro_subscription') {
      serverAmountInr = BRAND_CONFIG.proPlanPriceInr;
      metadata.plan = BRAND_CONFIG.proPlanLabel;
    } else if (purpose === 'stock_purchase') {
      await marketFeed.ensureFreshSnapshot();
      const symbol = String(body.symbol || '').trim().toUpperCase();
      const qty = Math.max(0.0001, Math.round(Number(body.quantity || 1) * 1000000) / 1000000);
      const stock = marketFeed.getStockBySymbol(symbol);
      if (!stock) {
        return NextResponse.json(
          { error: `Unknown crypto pair "${symbol}".` },
          { status: 400 }
        );
      }
      serverAmountInr = Math.max(10, Math.round(stock.lastPrice * qty * 100) / 100);
      metadata.symbol = stock.symbol;
      metadata.quantity = qty;
      metadata.unit_price_usdt = stock.lastPrice;
    } else {
      if (
        !Number.isFinite(serverAmountInr) ||
        serverAmountInr < 10 ||
        serverAmountInr > 100000
      ) {
        return NextResponse.json(
          { error: 'Deposit amount must be between 10 USDT and 100,000 USDT.' },
          { status: 400 }
        );
      }
      metadata.deposit_type = 'usdt_spot_wallet';
    }

    if (channel === 'CARD_VISA' || channel === 'CARD_MASTERCARD') {
      const holder = String(body.cardHolder || '').trim();
      const last4 = String(body.cardLast4 || '').replace(/\D/g, '').slice(-4);
      const exp = String(body.cardExpiry || '').trim();
      if (holder.length < 2 || last4.length !== 4 || !/^\d{2}\/\d{2}$/.test(exp)) {
        return NextResponse.json(
          {
            error:
              'Enter valid cardholder name, 16-digit Visa/Mastercard number, and MM/YY expiry.',
          },
          { status: 400 }
        );
      }
      metadata.card_brand = channel === 'CARD_VISA' ? 'Visa' : 'Mastercard';
      metadata.card_holder = holder;
      metadata.card_last4 = last4;
      metadata.card_expiry = exp;
    } else {
      const ref = String(body.referenceNumber || '').trim();
      if (ref.length < 6) {
        return NextResponse.json(
          {
            error:
              'Enter your 6+ character UPI UTR or Bank IMPS/NEFT Reference Number.',
          },
          { status: 400 }
        );
      }
      metadata.utr_reference = ref;
    }

    const order = createDirectPaymentOrder({
      amountInr: serverAmountInr,
      purpose,
      channel,
      userId,
      metadata,
    });

    const transaction = await recordPendingPaymentTransaction({
      userId,
      purpose,
      amountInr: order.amountInr,
      paymentOrderId: order.orderId,
      paymentChannel: channel,
      metadata: order.notes,
    });

    return NextResponse.json({
      success: true,
      transaction,
      orderId: order.orderId,
      amountInr: order.amountInr,
      channel,
      adminAccount: getPublicAdminAccountSummary(),
      message:
        'Payment submitted via verified channel and queued for Admin Treasury approval & account credit.',
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'Unable to submit direct payment request.',
      },
      { status: 400 }
    );
  }
}
