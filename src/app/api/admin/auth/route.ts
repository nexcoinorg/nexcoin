import { NextResponse } from 'next/server';
import {
  clearAdminSessionCookie,
  getAuthenticatedAdminEmail,
  isAdminPanelConfigured,
  setAdminSessionCookie,
  verifyAdminLogin,
} from '@/lib/admin-auth';

export async function GET() {
  const email = await getAuthenticatedAdminEmail();
  return NextResponse.json(
    {
      authenticated: Boolean(email),
      adminEmail: email,
      adminConfigured: isAdminPanelConfigured(),
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      email?: string;
      password?: string;
    };
    const email = (body.email || '').trim();
    const password = (body.password || '').trim();

    if (!verifyAdminLogin(email, password)) {
      return NextResponse.json(
        { error: 'Invalid Admin email or password.' },
        { status: 401 }
      );
    }

    await setAdminSessionCookie(email);
    return NextResponse.json({
      success: true,
      adminEmail: email.toLowerCase(),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Admin login failed.' },
      { status: 400 }
    );
  }
}

export async function DELETE() {
  await clearAdminSessionCookie();
  return NextResponse.json({ success: true });
}
