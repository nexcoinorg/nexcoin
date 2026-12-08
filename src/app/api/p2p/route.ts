import { NextResponse } from 'next/server';
import { getPublicAdminAccountSummary } from '@/config/admin-account';
import {
  createUserP2POrder,
  listP2PMerchants,
  listUserP2POrders,
  updateUserP2POrder,
} from '@/lib/post-kyc-store';
import { getActiveUserIdFromSession } from '@/lib/session';
import type { P2PPaymentMethod } from '@/types/trading';

export async function GET() {
  const userId = await getActiveUserIdFromSession();
  const [offers, orders] = await Promise.all([
    listP2PMerchants(false),
    userId ? listUserP2POrders(userId) : Promise.resolve([]),
  ]);

  return NextResponse.json(
    {
      authenticated: Boolean(userId),
      offers,
      orders,
      adminAccount: userId ? getPublicAdminAccountSummary() : null,
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function POST(request: Request) {
  try {
    const userId = await getActiveUserIdFromSession();
    if (!userId) {
      return NextResponse.json(
        { error: 'Please sign in before placing or managing P2P orders.' },
        { status: 401 }
      );
    }

    const body = (await request.json()) as {
      action?: 'create' | 'send_message' | 'submit_proof' | 'cancel' | 'review' | 'dispute';
      offerId?: string;
      fiatAmountInr?: number;
      paymentMethod?: P2PPaymentMethod;
      orderId?: string;
      message?: string;
      paymentProofName?: string;
      paymentProofData?: string;
      paymentProofSha256?: string;
      utrReference?: string;
      rating?: number;
      reviewNote?: string;
    };

    if (body.action === 'create') {
      const order = await createUserP2POrder({
        userId,
        offerId: body.offerId || '',
        fiatAmountInr: Number(body.fiatAmountInr || 0),
        paymentMethod: body.paymentMethod || 'UPI',
      });
      return NextResponse.json({
        success: true,
        order,
        orders: await listUserP2POrders(userId),
      });
    }

    if (!body.orderId) {
      return NextResponse.json(
        { error: 'Missing orderId for P2P order update.' },
        { status: 400 }
      );
    }

    if (
      body.action === 'send_message' ||
      body.action === 'submit_proof' ||
      body.action === 'cancel' ||
      body.action === 'review' ||
      body.action === 'dispute'
    ) {
      const order = await updateUserP2POrder({
        userId,
        orderId: body.orderId,
        action: body.action,
        message: body.message,
        paymentProofName: body.paymentProofName,
        paymentProofData: body.paymentProofData,
        paymentProofSha256: body.paymentProofSha256,
        utrReference: body.utrReference,
        rating: body.rating,
        reviewNote: body.reviewNote,
      });
      return NextResponse.json({
        success: true,
        order,
        orders: await listUserP2POrders(userId),
      });
    }

    return NextResponse.json({ error: 'Unsupported P2P action.' }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'P2P request failed.' },
      { status: 400 }
    );
  }
}
