import { NextResponse } from 'next/server';
import { dispatchRealEmailOtp, type OtpPurpose } from '@/lib/otp-service';
import {
  getActiveUserIdFromSession,
  setPendingOtpCookie,
} from '@/lib/session';
import { findOrCreateUserProfile, getPortfolioSnapshot } from '@/lib/store';

export async function POST(request: Request) {
  try {
    const existingUserId = await getActiveUserIdFromSession();
    if (existingUserId) {
      const snap = await getPortfolioSnapshot(existingUserId);
      if (snap.authenticated && snap.user) {
        return NextResponse.json(
          {
            error:
              'You are already signed in. Sign out first to switch accounts.',
          },
          { status: 409 }
        );
      }
    }

    const body = (await request.json()) as {
      mode?: 'login' | 'signup' | 'recovery';
      identifier?: string;
      email?: string;
      phone?: string;
      fullName?: string;
    };

    const mode: OtpPurpose =
      body.mode === 'signup'
        ? 'signup'
        : body.mode === 'recovery'
          ? 'recovery'
          : 'login';

    const rawIdentifier = (body.identifier || '').trim();
    const rawEmail = (
      body.email || (rawIdentifier.includes('@') ? rawIdentifier : '')
    )
      .trim()
      .toLowerCase();
    const rawPhone = (
      body.phone || (!rawIdentifier.includes('@') ? rawIdentifier : '')
    ).trim();

    if (!rawEmail && rawPhone.length < 7) {
      return NextResponse.json(
        { error: 'Please enter a valid email address (or registered mobile number).' },
        { status: 400 }
      );
    }

    const { user } = await findOrCreateUserProfile({
      email: rawEmail || undefined,
      phone: rawPhone || undefined,
      fullName: body.fullName,
    });

    const targetEmail = (rawEmail || user.email || '').trim().toLowerCase();
    if (!targetEmail.includes('@')) {
      return NextResponse.json(
        {
          error:
            'An email address is required to receive real-time Email OTP verification codes.',
        },
        { status: 400 }
      );
    }

    const delivery = await dispatchRealEmailOtp({
      email: targetEmail,
      purpose: mode,
    });

    await setPendingOtpCookie({
      userId: user.id,
      email: targetEmail,
      purpose: mode,
    });

    return NextResponse.json({
      success: true,
      requiresOtp: true,
      purpose: mode,
      maskedEmail: delivery.maskedEmail,
      provider: delivery.provider,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to dispatch Email OTP.' },
      { status: 400 }
    );
  }
}
