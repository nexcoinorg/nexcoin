import { NextResponse } from 'next/server';
import { dispatchRealEmailOtp, type OtpPurpose } from '@/lib/otp-service';
import {
  getActiveUserIdFromSession,
  getPendingOtpCookie,
  setPendingOtpCookie,
} from '@/lib/session';
import { getUserProfileById } from '@/lib/store';

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      purpose?: OtpPurpose;
      email?: string;
    };

    const activeUserId = await getActiveUserIdFromSession();
    const pending = await getPendingOtpCookie();

    if (body.purpose === 'kyc' || body.purpose === 'payment') {
      if (!activeUserId) {
        return NextResponse.json(
          { error: 'Please sign in before requesting security verification.' },
          { status: 401 }
        );
      }
      const user = await getUserProfileById(activeUserId);
      const targetEmail = (body.email || user?.email || '').trim().toLowerCase();
      if (!targetEmail.includes('@')) {
        return NextResponse.json(
          { error: 'Please provide your email address to receive verification OTP.' },
          { status: 400 }
        );
      }
      const delivery = await dispatchRealEmailOtp({
        email: targetEmail,
        purpose: body.purpose,
      });
      return NextResponse.json({
        sent: true,
        purpose: body.purpose,
        maskedEmail: delivery.maskedEmail,
        provider: delivery.provider,
      });
    }

    if (!pending) {
      return NextResponse.json(
        { error: 'No active sign-in verification session. Please restart login.' },
        { status: 400 }
      );
    }

    const delivery = await dispatchRealEmailOtp({
      email: pending.email,
      purpose: pending.purpose,
    });
    await setPendingOtpCookie({
      userId: pending.userId,
      email: pending.email,
      purpose: pending.purpose,
    });

    return NextResponse.json({
      sent: true,
      purpose: pending.purpose,
      maskedEmail: delivery.maskedEmail,
      provider: delivery.provider,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to resend Email OTP.' },
      { status: 400 }
    );
  }
}
