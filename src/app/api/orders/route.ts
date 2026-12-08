import { NextResponse } from 'next/server';
import { getActiveUserIdFromSession } from '@/lib/session';
import { placeStockOrder } from '@/lib/store';
import type { OrderSide, OrderType, ProductType } from '@/types/trading';

export async function POST(request: Request) {
  try {
    const userId = await getActiveUserIdFromSession();
    if (!userId) {
      return NextResponse.json(
        { error: 'Please sign in or open an account to place orders.' },
        { status: 401 }
      );
    }

    const body = (await request.json()) as {
      symbol?: string;
      side?: OrderSide;
      orderType?: OrderType;
      product?: ProductType;
      quantity?: number;
      limitPrice?: number;
    };

    const result = await placeStockOrder({
      userId,
      symbol: body.symbol || '',
      side: body.side === 'SELL' ? 'SELL' : 'BUY',
      orderType: body.orderType === 'LIMIT' ? 'LIMIT' : 'MARKET',
      product: body.product === 'INTRADAY' ? 'INTRADAY' : 'DELIVERY',
      quantity: Number(body.quantity || 0),
      limitPrice: body.limitPrice ? Number(body.limitPrice) : undefined,
    });

    return NextResponse.json({
      success: true,
      order: result.order,
      wallet: result.wallet,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Order execution failed' },
      { status: 400 }
    );
  }
}
