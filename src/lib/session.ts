import crypto from 'crypto';
import { cookies } from 'next/headers';
import type { OtpPurpose } from '@/lib/otp-service';

const SESSION_COOKIE = 'nexcoin_session';
const PENDING_OTP_COOKIE = 'nexcoin_pending_otp';

export function isProductionDeployment(): boolean {
  return process.env.VERCEL === '1' || process.env.VERCEL_ENV === 'production';
}

export function shouldUseSecureCookies(): boolean {
  return (
    process.env.VERCEL === '1' ||
    Boolean(process.env.NEXT_PUBLIC_APP_URL?.startsWith('https://'))
  );
}

export function getSigningSecret(): string {
  const configured = process.env.SESSION_SECRET?.trim() || '';
  const isWeak =
    !configured ||
    configured.length < 16 ||
    configured.includes('change-me') ||
    configured.includes('change-this');

  if (isProductionDeployment() && isWeak) {
    throw new Error(
      'SESSION_SECRET must be set to a strong random string (16+ chars) in production.'
    );
  }

  return configured || 'nexcoin-dev-session-secret-local';
}

function signPayload(payloadB64: string): string {
  return crypto
    .createHmac('sha256', getSigningSecret())
    .update(payloadB64)
    .digest('hex');
}

function signUserId(userId: string): string {
  const sig = signPayload(userId);
  return `${userId}.${sig}`;
}

function verifySignedToken(token: string | undefined): string | null {
  if (!token || !token.includes('.')) return null;
  const [userId, sig] = token.split('.');
  if (!userId || !sig) return null;
  const expected = signPayload(userId);
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return null;
  return crypto.timingSafeEqual(a, b) ? userId : null;
}

export async function getActiveUserIdFromSession(): Promise<string | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE)?.value;
    return verifySignedToken(token);
  } catch {
    return null;
  }
}

export async function setActiveUserSessionCookie(userId: string): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, signUserId(userId), {
    httpOnly: true,
    sameSite: 'lax',
    secure: shouldUseSecureCookies(),
    path: '/',
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function clearActiveUserSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE);
  cookieStore.delete(PENDING_OTP_COOKIE);
}

export interface PendingOtpContext {
  userId: string;
  email: string;
  purpose: OtpPurpose;
  exp: number;
}

export async function setPendingOtpCookie(
  ctx: Omit<PendingOtpContext, 'exp'>
): Promise<void> {
  const full: PendingOtpContext = {
    ...ctx,
    exp: Date.now() + 15 * 60 * 1000,
  };
  const b64 = Buffer.from(JSON.stringify(full), 'utf8').toString('base64url');
  const token = `${b64}.${signPayload(b64)}`;
  const cookieStore = await cookies();
  cookieStore.set(PENDING_OTP_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: shouldUseSecureCookies(),
    path: '/',
    maxAge: 60 * 15,
  });
}

export async function getPendingOtpCookie(): Promise<PendingOtpContext | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(PENDING_OTP_COOKIE)?.value;
    if (!token || !token.includes('.')) return null;
    const [b64, sig] = token.split('.');
    if (!b64 || !sig) return null;
    const expected = signPayload(b64);
    const a = Buffer.from(sig, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const parsed = JSON.parse(
      Buffer.from(b64, 'base64url').toString('utf8')
    ) as PendingOtpContext;
    if (!parsed.exp || parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function clearPendingOtpCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(PENDING_OTP_COOKIE);
}

/**
 * Generates a short-lived HMAC-signed Step-Up OTP proof token for sensitive
 * actions (`kyc` and `payment`) after Email OTP verification succeeds.
 */
export function issueStepUpOtpProofToken(
  userId: string,
  purpose: 'kyc' | 'payment'
): string {
  const payload = Buffer.from(
    JSON.stringify({
      userId,
      purpose,
      exp: Date.now() + 15 * 60 * 1000,
    }),
    'utf8'
  ).toString('base64url');
  return `${payload}.${signPayload(payload)}`;
}

export function verifyStepUpOtpProofToken(
  token: string | undefined,
  expectedUserId: string,
  expectedPurpose: 'kyc' | 'payment'
): boolean {
  if (!token || !token.includes('.')) return false;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return false;
  const expectedSig = signPayload(payload);
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
  try {
    const data = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8')
    ) as { userId: string; purpose: string; exp: number };
    return (
      data.userId === expectedUserId &&
      data.purpose === expectedPurpose &&
      data.exp >= Date.now()
    );
  } catch {
    return false;
  }
}
