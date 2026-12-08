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
  return `
    <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; border: 1px solid #e5e7eb; border-radius: 16px; background: #ffffff; color: #181a20;">
      <div style="font-size: 18px; font-weight: 800; margin-bottom: 6px;">${BRAND_CONFIG.companyName} Security</div>
      <div style="font-size: 13px; color: #707a8a; margin-bottom: 20px;">${title}</div>
      <p style="font-size: 14px; line-height: 1.5; margin: 0 0 16px;">
        Use the 6-digit verification code below for <strong>${email}</strong>. This code expires in 10 minutes.
      </p>
      <div style="background: #f8fafc; border: 1px solid #d1d5db; border-radius: 12px; padding: 16px; text-align: center; font-family: monospace; font-size: 32px; font-weight: 800; letter-spacing: 8px; color: #181a20;">
        ${code}
      </div>
      <p style="font-size: 12px; color: #707a8a; margin-top: 20px;">
        Never share this code with anyone. If you did not request ${title.toLowerCase()}, ignore this email.
      </p>
    </div>
  `;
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
