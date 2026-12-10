import { NextResponse } from 'next/server';
import { getPublicAdminAccountSummary } from '@/config/admin-account';
import { getActiveUserIdFromSession } from '@/lib/session';
import { recordPendingPaymentTransaction } from '@/lib/store';

export async function POST(request: Request) {
  try {
    const userId = await getActiveUserIdFromSession();
    if (!userId) {
      return NextResponse.json(
        { error: 'Please sign in before submitting a UPI deposit reference.' },
        { status: 401 }
      );
    }

    const body = (await request.json()) as {
      amountInr?: number;
      utrReference?: string;
      assetSymbol?: string;
    };

    const amountInr = Math.round(Number(body.amountInr || 0) * 100) / 100;
    const utr = String(body.utrReference || '').trim();
    const assetSymbol = String(body.assetSymbol || 'USDT').trim().toUpperCase();

    if (!Number.isFinite(amountInr) || amountInr < 200 || amountInr > 100000) {
      return NextResponse.json(
        { error: 'Minimum deposit is 200 USDT (range: 200 – 100,000 USDT).' },
        { status: 400 }
      );
    }

    if (utr.length < 6) {
      return NextResponse.json(
        { error: 'Enter a valid 6+ character Reference ID / Tx Hash / UTR.' },
        { status: 400 }
      );
    }

    const admin = getPublicAdminAccountSummary();
    const orderId = `upi_${Date.now().toString(36)}_${utr.slice(-6).replace(/[^a-zA-Z0-9]/g, '')}`;

    const tx = await recordPendingPaymentTransaction({
      userId,
      purpose: 'deposit',
      amountInr,
      paymentOrderId: orderId,
      paymentChannel: 'UPI',
      metadata: {
        channel: 'manual_upi_utr',
        utr_reference: utr,
        asset_symbol: assetSymbol,
        beneficiary_upi: admin.upiId,
        beneficiary_label: admin.accountLabel,
      },
    });

    return NextResponse.json({
      success: true,
      transaction: tx,
      adminAccount: admin,
      message:
        'UPI UTR reference submitted to NexCoin Admin Desk. Your balance credits as soon as Admin approves it.',
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to record UPI reference.' },
      { status: 400 }
    );
  }
}
