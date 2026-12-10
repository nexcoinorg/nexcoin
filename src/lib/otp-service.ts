import crypto from 'crypto';
import nodemailer from 'nodemailer';
import { createClient } from '@supabase/supabase-js';
import { BRAND_CONFIG } from '@/config/brand';
import { getSigningSecret } from '@/lib/session';
import {
  createServerSupabaseAdminClient,
  isSupabaseServerConfigured,
} from '@/lib/supabase/server';

export type OtpPurpose = 'signup' | 'login' | 'recovery' | 'kyc' | 'payment';

interface MemoryChallenge {
  id: string;
  email: string;
  purpose: OtpPurpose;
  otpHash: string;
  attemptsLeft: number;
  expiresAt: number;
  consumed: boolean;
}

const globalForOtp = globalThis as unknown as {
  __nexCoinOtpChallenges?: Map<string, MemoryChallenge>;
};

function getMemoryChallenges(): Map<string, MemoryChallenge> {
  if (!globalForOtp.__nexCoinOtpChallenges) {
    globalForOtp.__nexCoinOtpChallenges = new Map();
  }
  return globalForOtp.__nexCoinOtpChallenges;
}

function hashOtp(email: string, purpose: OtpPurpose, code: string): string {
  return crypto
    .createHmac('sha256', getSigningSecret())
    .update(`${email.toLowerCase()}|${purpose}|${code}`)
    .digest('hex');
}

function isSmtpConfigured(): boolean {
  return Boolean(
    process.env.SMTP_USER?.trim() && process.env.SMTP_PASS?.trim()
  );
}

function detectMailService(smtpUser: string): string {
  const lower = smtpUser.toLowerCase();
  if (lower.includes('@outlook.') || lower.includes('@hotmail.') || lower.includes('@live.')) {
    return 'hotmail';
  }
  if (lower.includes('@yahoo.')) {
    return 'yahoo';
  }
  if (lower.includes('@zoho.')) {
    return 'zoho';
  }
  return 'gmail';
}

function isResendConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY);
}

function purposeTitle(purpose: OtpPurpose): string {
  switch (purpose) {
    case 'signup':
      return 'Account Registration Verification';
    case 'login':
      return 'Sign-In Security Verification';
    case 'recovery':
      return 'Account Recovery Verification';
    case 'kyc':
      return 'KYC Biometric Submission Approval';
    case 'payment':
      return 'Payment & Withdrawal Authorization';
  }
}

function buildOtpEmailHtml(email: string, purpose: OtpPurpose, code: string): string {
  const title = purposeTitle(purpose);
  const year = new Date().getFullYear();
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${BRAND_CONFIG.companyName} Verification Code</title>
</head>
<body style="margin:0;padding:0;background-color:#F8FAFC;font-family:'Plus Jakarta Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#181A20;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#F8FAFC;padding:32px 14px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:520px;background-color:#FFFFFF;border:1px solid #E5E7EB;border-radius:20px;overflow:hidden;box-shadow:0 12px 30px rgba(15,23,42,0.06);">
          <!-- Top Brand Accent Bar -->
          <tr>
            <td style="height:4px;background:linear-gradient(90deg,#6366F1 0%,#4F46E5 45%,#10B981 75%,#FCD535 100%);font-size:0;line-height:0;">&nbsp;</td>
          </tr>

          <!-- Header -->
          <tr>
            <td style="padding:24px 28px 18px 28px;border-bottom:1px solid #E5E7EB;background-color:#FFFFFF;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td width="44" valign="middle">
                    <div style="width:40px;height:40px;border-radius:11px;background:linear-gradient(135deg,#6366F1 0%,#4F46E5 50%,#10B981 100%);text-align:center;line-height:40px;font-size:20px;font-weight:800;color:#FFFFFF;">
                      &#8599;
                    </div>
                  </td>
                  <td valign="middle" style="padding-left:10px;">
                    <div style="font-size:18px;font-weight:800;letter-spacing:-0.02em;color:#181A20;line-height:1.1;">
                      ${BRAND_CONFIG.companyName}
                    </div>
                    <div style="font-size:10px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#059669;margin-top:3px;">
                      SPOT &bull; FUTURES &bull; P2P (USDT)
                    </div>
                  </td>
                  <td align="right" valign="middle">
                    <span style="display:inline-block;padding:5px 10px;border-radius:999px;background-color:#FEF9C3;border:1px solid #FCD535;font-size:10px;font-weight:800;color:#8F6B00;text-transform:uppercase;letter-spacing:0.06em;">
                      Security OTP
                    </span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding:28px;background-color:#FFFFFF;">
              <div style="display:inline-block;padding:5px 12px;border-radius:999px;background-color:#EEF2FF;border:1px solid #C7D2FE;font-size:11px;font-weight:700;color:#4F46E5;margin-bottom:14px;">
                ${title}
              </div>

              <h1 style="margin:0 0 10px 0;font-size:22px;font-weight:800;color:#181A20;letter-spacing:-0.02em;">
                Verify Your Identity
              </h1>

              <p style="margin:0 0 22px 0;font-size:14px;line-height:1.6;color:#474D57;">
                Enter the 6-digit verification code below on <strong style="color:#181A20;">${BRAND_CONFIG.companyName}</strong> to authorize your request for <strong style="color:#181A20;">${email}</strong>:
              </p>

              <!-- OTP Code Card -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#FFFDF2;border:1.5px solid #FCD535;border-radius:16px;">
                <tr>
                  <td align="center" style="padding:22px 16px;">
                    <div style="font-family:'JetBrains Mono',Consolas,'Courier New',monospace;font-size:34px;font-weight:800;letter-spacing:10px;color:#181A20;line-height:1.2;padding-left:10px;">
                      ${code}
                    </div>
                    <div style="margin-top:10px;display:inline-block;padding:4px 12px;border-radius:999px;background-color:#ECFDF5;border:1px solid #0ECB81;font-size:11px;font-weight:700;color:#059669;">
                      Valid for 10 minutes &bull; One-Time Use Only
                    </div>
                  </td>
                </tr>
              </table>

              <!-- Security Warning -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top:22px;background-color:#F8FAFC;border:1px solid #E5E7EB;border-radius:12px;">
                <tr>
                  <td style="padding:14px 16px;font-size:12px;line-height:1.55;color:#474D57;">
                    <strong style="color:#181A20;">Security Notice:</strong> Never share this verification code with anyone, including anyone claiming to represent ${BRAND_CONFIG.companyName}. If you did not initiate this action, your account remains safe and you can ignore this email.
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding:16px 28px 22px 28px;border-top:1px solid #E5E7EB;background-color:#F8FAFC;font-size:11px;color:#707A8A;text-align:center;">
              &copy; ${year} ${BRAND_CONFIG.companyName} Exchange &bull; Automated Security Dispatch
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function createSupabaseAuthAnonClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon || url.includes('your-project-ref')) return null;
  return createClient(url, anon, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function storeHashedChallenge(
  email: string,
  purpose: OtpPurpose,
  otpHash: string
): Promise<void> {
  const normalized = email.trim().toLowerCase();
  const expiresAtIso = new Date(Date.now() + 10 * 60 * 1000).toISOString();

  // Always keep memory copy for fast lookup + fallback if migration table not created
  getMemoryChallenges().set(`${normalized}|${purpose}`, {
    id: crypto.randomUUID(),
    email: normalized,
    purpose,
    otpHash,
    attemptsLeft: 5,
    expiresAt: Date.now() + 10 * 60 * 1000,
    consumed: false,
  });

  if (isSupabaseServerConfigured()) {
    const supabase = createServerSupabaseAdminClient();
    await supabase?.from('otp_challenges').insert({
      email: normalized,
      purpose,
      otp_hash: otpHash,
      attempts_left: 5,
      expires_at: expiresAtIso,
    });
  }
}

async function verifyHashedChallenge(
  email: string,
  purpose: OtpPurpose,
  code: string
): Promise<{ valid: boolean; error?: string }> {
  const normalized = email.trim().toLowerCase();
  const providedHash = hashOtp(normalized, purpose, code);

  if (isSupabaseServerConfigured()) {
    const supabase = createServerSupabaseAdminClient();
    if (supabase) {
      const { data: row, error } = await supabase
        .from('otp_challenges')
        .select('*')
        .eq('email', normalized)
        .eq('purpose', purpose)
        .is('consumed_at', null)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!error && row) {
        if (new Date(row.expires_at).getTime() < Date.now()) {
          return { valid: false, error: 'OTP expired. Please request a new code.' };
        }
        if (Number(row.attempts_left) <= 0) {
          return { valid: false, error: 'Too many invalid attempts. Request a fresh OTP.' };
        }

        const expectedBuf = Buffer.from(row.otp_hash, 'utf8');
        const providedBuf = Buffer.from(providedHash, 'utf8');
        const matches =
          expectedBuf.length === providedBuf.length &&
          crypto.timingSafeEqual(expectedBuf, providedBuf);

        if (!matches) {
          await supabase
            .from('otp_challenges')
            .update({ attempts_left: Math.max(0, Number(row.attempts_left) - 1) })
            .eq('id', row.id);
          return { valid: false, error: 'Incorrect OTP code. Please check your inbox.' };
        }

        await supabase
          .from('otp_challenges')
          .update({ consumed_at: new Date().toISOString() })
          .eq('id', row.id);
        getMemoryChallenges().delete(`${normalized}|${purpose}`);
        return { valid: true };
      }
    }
  }

  const memKey = `${normalized}|${purpose}`;
  const mem = getMemoryChallenges().get(memKey);
  if (!mem || mem.consumed) {
    return { valid: false, error: 'No active OTP challenge found. Request a new code.' };
  }
  if (mem.expiresAt < Date.now()) {
    return { valid: false, error: 'OTP expired. Please request a new code.' };
  }
  if (mem.attemptsLeft <= 0) {
    return { valid: false, error: 'Maximum OTP attempts exceeded. Request a new code.' };
  }

  const expectedBuf = Buffer.from(mem.otpHash, 'utf8');
  const providedBuf = Buffer.from(providedHash, 'utf8');
  const matches =
    expectedBuf.length === providedBuf.length &&
    crypto.timingSafeEqual(expectedBuf, providedBuf);

  if (!matches) {
    mem.attemptsLeft -= 1;
    getMemoryChallenges().set(memKey, mem);
    return { valid: false, error: 'Incorrect OTP code. Please check your email inbox.' };
  }

  mem.consumed = true;
  getMemoryChallenges().set(memKey, mem);
  return { valid: true };
}

/**
 * Dispatches a REAL Email OTP for any verification purpose (`signup`, `login`,
 * `recovery`, `kyc`, `payment`). Never returns the secret code to the client.
 */
export async function dispatchRealEmailOtp(params: {
  email: string;
  purpose: OtpPurpose;
}): Promise<{
  sent: boolean;
  provider: 'smtp' | 'resend' | 'supabase-auth';
  maskedEmail: string;
}> {
  const email = params.email.trim().toLowerCase();
  if (!email.includes('@')) {
    throw new Error('A valid email address is required for real-time Email OTP.');
  }

  const [local, domain] = email.split('@');
  const maskedEmail = `${local.slice(0, 2)}${'*'.repeat(Math.max(2, local.length - 2))}@${domain}`;

  // 1. Custom SMTP via Nodemailer (requires only SMTP_USER & SMTP_PASS)
  if (isSmtpConfigured()) {
    const smtpUser = process.env.SMTP_USER!.trim();
    const smtpPass = process.env.SMTP_PASS!.trim();
    const code = String(crypto.randomInt(100000, 1000000));
    const transporter = nodemailer.createTransport({
      service: detectMailService(smtpUser),
      auth: {
        user: smtpUser,
        pass: smtpPass,
      },
    });

    const customFrom = process.env.SMTP_FROM?.trim();
    const senderFrom =
      customFrom && !customFrom.includes('nexcoin.in')
        ? customFrom
        : `${BRAND_CONFIG.companyName} Security <${smtpUser}>`;

    await transporter.sendMail({
      from: senderFrom,
      to: email,
      subject: `${code} is your ${BRAND_CONFIG.companyName} ${purposeTitle(params.purpose)} code`,
      text: `Your ${BRAND_CONFIG.companyName} verification code for ${purposeTitle(params.purpose)} is ${code}. It expires in 10 minutes.`,
      html: buildOtpEmailHtml(email, params.purpose, code),
    });

    await storeHashedChallenge(email, params.purpose, hashOtp(email, params.purpose, code));
    return { sent: true, provider: 'smtp', maskedEmail };
  }

  // 2. Resend REST API
  if (isResendConfigured()) {
    const code = String(crypto.randomInt(100000, 1000000));
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      },
      body: JSON.stringify({
        from:
          process.env.RESEND_FROM ||
          `${BRAND_CONFIG.companyName} <onboarding@resend.dev>`,
        to: [email],
        subject: `${code} is your ${BRAND_CONFIG.companyName} verification code`,
        html: buildOtpEmailHtml(email, params.purpose, code),
      }),
    });
    if (!res.ok) {
      const errBody = await res.text();
      throw new Error(`Email OTP delivery failed via Resend: ${errBody}`);
    }

    await storeHashedChallenge(email, params.purpose, hashOtp(email, params.purpose, code));
    return { sent: true, provider: 'resend', maskedEmail };
  }

  // 3. Built-in Supabase Auth Email OTP (enabled by default in connected project)
  const supabaseAuth = createSupabaseAuthAnonClient();
  if (!supabaseAuth) {
    throw new Error(
      'No Email OTP provider configured. Connect Supabase Auth or set SMTP_* / RESEND_API_KEY in .env.local.'
    );
  }

  const { error } = await supabaseAuth.auth.signInWithOtp({
    email,
    options: {
      shouldCreateUser: true,
      data: { otp_purpose: params.purpose },
    },
  });

  if (error) {
    throw new Error(`Supabase Email OTP dispatch failed: ${error.message}`);
  }

  return { sent: true, provider: 'supabase-auth', maskedEmail };
}

/**
 * Verifies a REAL Email OTP against the active provider (SMTP/Resend hashed
 * Postgres challenge OR Supabase Auth `verifyOtp`).
 */
export async function verifyRealEmailOtp(params: {
  email: string;
  purpose: OtpPurpose;
  code: string;
}): Promise<{ valid: boolean; error?: string }> {
  const email = params.email.trim().toLowerCase();
  const code = params.code.trim();

  if (!/^\d{6,8}$/.test(code)) {
    return { valid: false, error: 'Enter the numeric verification code from your email.' };
  }

  if (isSmtpConfigured() || isResendConfigured()) {
    return verifyHashedChallenge(email, params.purpose, code);
  }

  const supabaseAuth = createSupabaseAuthAnonClient();
  if (!supabaseAuth) {
    return { valid: false, error: 'Email OTP provider is not configured.' };
  }

  const { data, error } = await supabaseAuth.auth.verifyOtp({
    email,
    token: code,
    type: 'email',
  });

  if (error || !data.user) {
    return {
      valid: false,
      error: error?.message || 'Invalid or expired Email OTP code.',
    };
  }

  return { valid: true };
}
