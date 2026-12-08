import { NextResponse } from 'next/server';
import { type OtpPurpose, verifyRealEmailOtp } from '@/lib/otp-service';
import {
  clearPendingOtpCookie,
  getActiveUserIdFromSession,
  getPendingOtpCookie,
  issueStepUpOtpProofToken,
  setActiveUserSessionCookie,
} from '@/lib/session';
import { getUserProfileById, markUserOtpVerified } from '@/lib/store';

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      otp?: string;
      purpose?: OtpPurpose;
      email?: string;
    };
    const code = (body.otp || '').trim();

    if (body.purpose === 'kyc' || body.purpose === 'payment') {
      const userId = await getActiveUserIdFromSession();
      if (!userId) {
        return NextResponse.json(
          { verified: false, error: 'Please sign in first.' },
          { status: 401 }
        );
      }
      const user = await getUserProfileById(userId);
      const targetEmail = (body.email || user?.email || '').trim().toLowerCase();
      if (!targetEmail.includes('@')) {
        return NextResponse.json(
          { verified: false, error: 'Missing email address for OTP verification.' },
          { status: 400 }
        );
      }

      const check = await verifyRealEmailOtp({
        email: targetEmail,
        purpose: body.purpose,
        code,
      });
      if (!check.valid) {
        return NextResponse.json(
          { verified: false, error: check.error || 'Invalid Email OTP.' },
          { status: 400 }
        );
      }

      const stepUpToken = issueStepUpOtpProofToken(userId, body.purpose);
      return NextResponse.json({
        verified: true,
        purpose: body.purpose,
        stepUpToken,
      });
    }

    const pending = await getPendingOtpCookie();
    if (!pending) {
      return NextResponse.json(
        { verified: false, error: 'OTP session expired. Please request a new code.' },
        { status: 401 }
      );
    }

    const check = await verifyRealEmailOtp({
      email: pending.email,
      purpose: pending.purpose,
      code,
    });
    if (!check.valid) {
      return NextResponse.json(
        { verified: false, error: check.error || 'Invalid Email OTP.' },
        { status: 400 }
      );
    }

    const updatedUser = await markUserOtpVerified(pending.userId);
    if (!updatedUser) {
      return NextResponse.json(
        { verified: false, error: 'User profile not found.' },
        { status: 404 }
      );
    }

    await setActiveUserSessionCookie(updatedUser.id);
    await clearPendingOtpCookie();

    return NextResponse.json({
      verified: true,
      purpose: pending.purpose,
      user: updatedUser,
    });
  } catch (err) {
    return NextResponse.json(
      {
        verified: false,
        error: err instanceof Error ? err.message : 'OTP verification failed',
      },
      { status: 500 }
    );
  }
}
