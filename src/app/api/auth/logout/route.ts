import { NextResponse } from 'next/server';
import { clearActiveUserSessionCookie } from '@/lib/session';

export async function POST() {
  await clearActiveUserSessionCookie();
  return NextResponse.json({ success: true });
}
