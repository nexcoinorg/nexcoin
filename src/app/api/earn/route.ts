import { NextResponse } from 'next/server';
import {
  EARN_POOLS,
  getOrClaimDailyCheckIn,
  listUserEarnSubscriptions,
  redeemUserEarnSubscription,
  subscribeUserToEarnPool,
} from '@/lib/post-kyc-store';
import { getActiveUserIdFromSession } from '@/lib/session';

export async function GET() {
  const userId = await getActiveUserIdFromSession();
  return NextResponse.json(
    {
      authenticated: Boolean(userId),
      pools: EARN_POOLS,
      subscriptions: userId ? await listUserEarnSubscriptions(userId) : [],
      checkIn: userId
        ? await getOrClaimDailyCheckIn(userId, false)
        : { streak: 0, points: 0, lastDate: '', claimedToday: false },
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function POST(request: Request) {
  try {
    const userId = await getActiveUserIdFromSession();
    if (!userId) {
      return NextResponse.json(
        { error: 'Please sign in to allocate funds or claim rewards.' },
        { status: 401 }
      );
    }

    const body = (await request.json()) as {
      action?: 'subscribe' | 'redeem' | 'checkin';
      poolId?: string;
      amountInr?: number;
      subscriptionId?: string;
    };

    if (body.action === 'checkin') {
      const checkIn = await getOrClaimDailyCheckIn(userId, true);
      return NextResponse.json({ success: true, checkIn });
    }

    if (body.action === 'subscribe') {
      const result = await subscribeUserToEarnPool({
        userId,
        poolId: body.poolId || '',
        amountInr: Number(body.amountInr || 0),
      });
      return NextResponse.json({
        success: true,
        subscription: result.subscription,
        wallet: result.wallet,
        subscriptions: result.subscriptions,
      });
    }

    if (body.action === 'redeem') {
      const result = await redeemUserEarnSubscription({
        userId,
        subscriptionId: body.subscriptionId || '',
      });
      return NextResponse.json({
        success: true,
        subscription: result.subscription,
        wallet: result.wallet,
        subscriptions: result.subscriptions,
      });
    }

    return NextResponse.json({ error: 'Unsupported earn action.' }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Earn operation failed.' },
      { status: 400 }
    );
  }
}
