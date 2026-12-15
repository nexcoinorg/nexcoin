import { NextResponse } from 'next/server';
import {
  createWithdrawalRequest,
  getWithdrawLimits,
  listUserWithdrawals,
} from '@/lib/post-kyc-store';
import {
  getActiveUserIdFromSession,
  verifyStepUpOtpProofToken,
} from '@/lib/session';
import { getPortfolioSnapshot } from '@/lib/store';

export async function GET() {
  const userId = await getActiveUserIdFromSession();
  if (!userId) {
    return NextResponse.json(
      { error: 'Please sign in to view withdrawals.' },
      { status: 401 }
    );
  }
  const [withdrawals, limits] = await Promise.all([
    listUserWithdrawals(userId),
    getWithdrawLimits(),
  ]);
  return NextResponse.json(
    { withdrawals, limits },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function POST(request: Request) {
  try {
    const userId = await getActiveUserIdFromSession();
    if (!userId) {
      return NextResponse.json(
        { error: 'Please sign in to initiate a USDT withdrawal.' },
        { status: 401 }
      );
    }

    const portfolio = await getPortfolioSnapshot(userId);
    if (portfolio.user?.kycStatus !== 'verified') {
      return NextResponse.json(
        {
          error:
            'Complete KYC Level 2 verification before withdrawing funds from your account.',
        },
        { status: 403 }
      );
    }

    const body = (await request.json()) as {
      amountInr?: number;
      assetSymbol?: string;
      network?: string;
      withdrawType?: 'ADDRESS' | 'NEXCOIN_USER';
      payoutMethod?: string;
      destination?: string;
      paymentOtpToken?: string;
    };

    if (!verifyStepUpOtpProofToken(body.paymentOtpToken, userId, 'payment')) {
      return NextResponse.json(
        {
          error:
            'Confirm your real-time Email OTP before authorizing a crypto withdrawal.',
        },
        { status: 403 }
      );
    }

    const result = await createWithdrawalRequest({
      userId,
      amountInr: Number(body.amountInr || 0),
      assetSymbol: body.assetSymbol,
      network: body.network,
      withdrawType: body.withdrawType,
      payoutMethod: body.payoutMethod,
      destination: body.destination || '',
    });

    return NextResponse.json({
      success: true,
      withdrawal: result.withdrawal,
      wallet: result.wallet,
      withdrawals: result.withdrawals,
      limits: await getWithdrawLimits(),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Withdrawal failed.' },
      { status: 400 }
    );
  }
}
