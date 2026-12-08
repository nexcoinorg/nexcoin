import { NextResponse } from 'next/server';
import { getActiveUserIdFromSession } from '@/lib/session';
import { getPortfolioSnapshot } from '@/lib/store';

export async function GET() {
  try {
    const userId = await getActiveUserIdFromSession();
    const portfolio = await getPortfolioSnapshot(userId);
    return NextResponse.json(portfolio, {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load portfolio' },
      { status: 500 }
    );
  }
}
