import { NextResponse } from 'next/server';
import { getActiveUserIdFromSession } from '@/lib/session';
import { toggleWatchlistSymbol } from '@/lib/store';
import type { WatchlistColor } from '@/types/trading';

export async function POST(request: Request) {
  try {
    const userId = await getActiveUserIdFromSession();
    if (!userId) {
      return NextResponse.json(
        { error: 'Please sign in to save crypto pairs to your watchlist.' },
        { status: 401 }
      );
    }

    const body = (await request.json()) as {
      symbol?: string;
      colorTag?: WatchlistColor;
    };

    if (!body.symbol) {
      return NextResponse.json(
        { error: 'Crypto symbol is required.' },
        { status: 400 }
      );
    }

    const result = await toggleWatchlistSymbol({
      userId,
      symbol: body.symbol,
      colorTag: body.colorTag,
    });

    return NextResponse.json({
      success: true,
      watchlist: result.watchlist,
      action: result.action,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to update watchlist' },
      { status: 400 }
    );
  }
}
