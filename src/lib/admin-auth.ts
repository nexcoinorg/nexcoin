import crypto from 'crypto';
import { cookies } from 'next/headers';
import {
  getSigningSecret,
  isProductionDeployment,
  shouldUseSecureCookies,
} from '@/lib/session';

const ADMIN_COOKIE = 'nexcoin_admin_session';

function getConfiguredAdminCredentials() {
  const rawEmail = (
    process.env.ADMIN_PANEL_EMAIL ||
    process.env.ADMIN_BENEFICIARY_EMAIL ||
    ''
  )
    .trim()
    .toLowerCase();
  const rawPassword = (process.env.ADMIN_PANEL_PASSWORD || '').trim();

  if (isProductionDeployment()) {
    return {
      email: rawEmail,
      password: rawPassword,
      configured: Boolean(rawEmail && rawPassword && rawPassword.length >= 6),
    };
  }

  const email = rawEmail || 'admin@nexcoin.in';
  const password = rawPassword || 'NexCoinAdmin@2026';
  return {
    email,
    password,
    configured: true,
  };
}

export function isAdminPanelConfigured(): boolean {
  return getConfiguredAdminCredentials().configured;
}

function signAdminPayload(b64: string): string {
  return crypto
    .createHmac('sha256', getSigningSecret())
    .update(`admin:${b64}`)
    .digest('hex');
}

export async function setAdminSessionCookie(email: string): Promise<void> {
  const payload = {
    email: email.trim().toLowerCase(),
    exp: Date.now() + 1000 * 60 * 60 * 12,
  };
  const b64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = signAdminPayload(b64);
  const store = await cookies();
  store.set(ADMIN_COOKIE, `${b64}.${sig}`, {
    httpOnly: true,
    sameSite: 'lax',
    secure: shouldUseSecureCookies(),
    path: '/',
    maxAge: 60 * 60 * 12,
  });
}

export async function clearAdminSessionCookie(): Promise<void> {
  const store = await cookies();
  store.delete(ADMIN_COOKIE);
}

export async function getAuthenticatedAdminEmail(): Promise<string | null> {
  try {
    const store = await cookies();
    const token = store.get(ADMIN_COOKIE)?.value;
    if (!token || !token.includes('.')) return null;
    const [b64, sig] = token.split('.');
    if (!b64 || !sig) return null;
    const expected = signAdminPayload(b64);
    const a = Buffer.from(sig, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

    const parsed = JSON.parse(
      Buffer.from(b64, 'base64url').toString('utf8')
    ) as { email?: string; exp?: number };
    if (!parsed.email || !parsed.exp || Date.now() > parsed.exp) return null;
    return parsed.email;
  } catch {
    return null;
  }
}

function timingSafeEqualString(aStr: string, bStr: string): boolean {
  const ha = crypto.createHash('sha256').update(aStr, 'utf8').digest();
  const hb = crypto.createHash('sha256').update(bStr, 'utf8').digest();
  return crypto.timingSafeEqual(ha, hb);
}

export function verifyAdminLogin(email: string, password: string): boolean {
  const cfg = getConfiguredAdminCredentials();
  if (!cfg.configured) return false;

  const cleanEmail = email.trim().toLowerCase();
  const cleanPassword = password.trim();
  if (!cleanEmail || !cleanPassword) return false;

  return (
    timingSafeEqualString(cleanEmail, cfg.email) &&
    timingSafeEqualString(cleanPassword, cfg.password)
  );
}
