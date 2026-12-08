import { NextResponse } from 'next/server';
import { marketFeed } from '@/lib/market-feed';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const advance = searchParams.get('advance') === '1';
  const snapshot = advance
    ? await marketFeed.stepSimulation()
    : await marketFeed.ensureFreshSnapshot();

  return NextResponse.json(snapshot, {
    headers: { 'Cache-Control': 'no-store' },
  });
}
