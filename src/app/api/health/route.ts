import { connection, NextResponse } from 'next/server';
import { isSupabaseServerConfigured } from '@/lib/supabase/server';

export async function GET() {
  await connection();
  return NextResponse.json(
    {
      status: 'ok',
      timestamp: new Date().toISOString(),
      storageMode: isSupabaseServerConfigured() ? 'supabase' : 'memory',
      paymentGatewayMode: 'direct-bank-upi-card',
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
