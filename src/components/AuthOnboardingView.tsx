'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Award,
  Crown,
  HelpCircle,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
  User,
  UserCheck,
} from 'lucide-react';
import { useMarket } from '@/components/MarketProvider';
import {
  RealDocumentScanner,
  type ScannedDocumentResult,
} from '@/components/RealDocumentScanner';
import {
  type BiometricLivenessResult,
  RealFaceLiveness,
} from '@/components/RealFaceLiveness';
import { BRAND_CONFIG } from '@/config/brand';
import {
  isValidAadhaarVerhoeff,
  isValidBankAccount,
  isValidIfsc,
  isValidLegalName,
  isValidPanNumber,
  normalizeAadhaarDigits,
} from '@/lib/kyc-validation';
import type { KycVerificationRecord } from '@/types/trading';

interface AuthOnboardingViewProps {
  initialView: 'login' | 'signup' | 'verify';
}

export function AuthOnboardingView({ initialView }: AuthOnboardingViewProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { portfolio, refreshPortfolio } = useMarket();

  const prefilled = searchParams.get('identifier') || '';

  const [step, setStep] = useState<
    'credentials' | 'recover' | 'otp' | 'kyc' | 'complete'
  >(initialView === 'verify' ? 'kyc' : 'credentials');

  const [emailInput, setEmailInput] = useState(
    prefilled.includes('@') ? prefilled : ''
  );
  const [phoneInput, setPhoneInput] = useState(
    prefilled && !prefilled.includes('@') ? prefilled : ''
  );
  const [fullName, setFullName] = useState('');
  const [otpValue, setOtpValue] = useState('');
  const [maskedEmailSent, setMaskedEmailSent] = useState('');
  const [otpProvider, setOtpProvider] = useState('');
  const [resendTimer, setResendTimer] = useState(0);

  // KYC state + Dual Required Docs + Live Selfie + KYC Step-Up Email OTP
  const [scannedPanDoc, setScannedPanDoc] = useState<ScannedDocumentResult | null>(null);
  const [scannedAadhaarDoc, setScannedAadhaarDoc] = useState<ScannedDocumentResult | null>(null);
  const [biometricRes, setBiometricRes] = useState<BiometricLivenessResult | null>(null);
  const [pan, setPan] = useState('');
  const [aadhaarNumber, setAadhaarNumber] = useState('');
  const [bankAccount, setBankAccount] = useState('');
  const [ifscCode, setIfscCode] = useState('');
  const [kycProofRecord, setKycProofRecord] = useState<KycVerificationRecord | null>(null);

  const [kycEmailForOtp, setKycEmailForOtp] = useState('');
  const [kycOtpSentTo, setKycOtpSentTo] = useState('');
  const [kycOtpInput, setKycOtpInput] = useState('');
  const [kycOtpToken, setKycOtpToken] = useState('');
  const [kycOtpBusy, setKycOtpBusy] = useState(false);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [otpLengthMode, setOtpLengthMode] = useState<6 | 8>(6);
  const otpInputRef = useRef<HTMLInputElement | null>(null);
  const otpBoxRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    if (resendTimer <= 0) return;
    const t = setTimeout(() => setResendTimer((v) => v - 1), 1000);
    return () => clearTimeout(t);
  }, [resendTimer]);

  // Prevent authenticated users from revisiting login, signup, or completed verification
  useEffect(() => {
    if (portfolio?.authenticated && portfolio.user) {
      if (initialView === 'login' || initialView === 'signup') {
        router.replace(
          portfolio.user.kycStatus === 'verified' ? '/dashboard' : '/auth/verify'
        );
      } else if (
        initialView === 'verify' &&
        portfolio.user.kycStatus === 'verified' &&
        step === 'kyc'
      ) {
        router.replace('/dashboard');
      }
    }
  }, [portfolio, initialView, router, step]);

  // Re-check auth if browser Back/Forward restores page from bfcache
  useEffect(() => {
    const handlePageShow = () => {
      void refreshPortfolio();
    };
    window.addEventListener('pageshow', handlePageShow);
    return () => window.removeEventListener('pageshow', handlePageShow);
  }, [refreshPortfolio]);

  const handleStartAuth = async (
    e: React.FormEvent,
    overrideMode?: 'login' | 'signup' | 'recovery'
  ) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);
    try {
      const mode =
        overrideMode || (initialView === 'signup' ? 'signup' : 'login');
      const res = await fetch('/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          email: emailInput.trim(),
          phone: phoneInput.trim() || undefined,
          fullName: fullName.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not dispatch Email OTP.');
        return;
      }
      setMaskedEmailSent(data.maskedEmail || emailInput.trim());
      setOtpProvider(data.provider || 'email');
      setOtpValue('');
      setOtpLengthMode(data.provider === 'supabase-auth' ? 8 : 6);
      setResendTimer(30);
      setStep('otp');
      setTimeout(() => {
        if (otpBoxRefs.current[0]) {
          otpBoxRefs.current[0].focus();
        } else {
          otpInputRef.current?.focus();
        }
      }, 100);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Network error');
    } finally {
      setLoading(false);
    }
  };

  const handleResendAuthOtp = async () => {
    setErrorMsg(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not resend OTP.');
        return;
      }
      setMaskedEmailSent(data.maskedEmail || maskedEmailSent);
      setResendTimer(30);
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ otp: otpValue.trim() }),
      });
      const data = await res.json();
      if (!res.ok || !data.verified) {
        setErrorMsg(data.error || 'Invalid or expired Email OTP');
        return;
      }
      await refreshPortfolio();
      if (initialView === 'login' && data.user?.kycStatus === 'verified') {
        router.replace('/dashboard');
        return;
      }
      if (initialView === 'login' || initialView === 'signup') {
        router.replace('/auth/verify');
        return;
      }
      setStep('kyc');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'OTP verification error');
    } finally {
      setLoading(false);
    }
  };

  const handleSendKycOtp = async () => {
    setKycOtpBusy(true);
    setErrorMsg(null);
    try {
      const targetEmail = (
        kycEmailForOtp ||
        portfolio?.user?.email ||
        emailInput ||
        ''
      ).trim();
      const res = await fetch('/api/auth/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ purpose: 'kyc', email: targetEmail }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Failed to send KYC Email OTP.');
        return;
      }
      setKycOtpSentTo(data.maskedEmail || targetEmail);
    } finally {
      setKycOtpBusy(false);
    }
  };

  const handleVerifyKycOtp = async () => {
    setKycOtpBusy(true);
    setErrorMsg(null);
    try {
      const targetEmail = (
        kycEmailForOtp ||
        portfolio?.user?.email ||
        emailInput ||
        ''
      ).trim();
      const res = await fetch('/api/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          purpose: 'kyc',
          email: targetEmail,
          otp: kycOtpInput.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.verified) {
        setErrorMsg(data.error || 'Invalid KYC Email OTP.');
        return;
      }
      setKycOtpToken(data.stepUpToken);
    } finally {
      setKycOtpBusy(false);
    }
  };

  const handleSubmitKyc = async (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedName = (fullName || portfolio?.user?.fullName || '').trim();
    if (!scannedPanDoc) {
      setErrorMsg('Please scan or upload your required PAN Card document first.');
      return;
    }
    if (!scannedAadhaarDoc) {
      setErrorMsg('Please scan or upload your required Aadhaar Card document.');
      return;
    }
    if (!biometricRes || !biometricRes.livenessPassed) {
      setErrorMsg('Please complete the live camera human face verification check.');
      return;
    }
    if (
      scannedPanDoc.documentSha256 === scannedAadhaarDoc.documentSha256 ||
      scannedPanDoc.documentSha256 === biometricRes.selfieSha256 ||
      scannedAadhaarDoc.documentSha256 === biometricRes.selfieSha256
    ) {
      setErrorMsg('PAN Card, Aadhaar Card, and Live Selfie must be three separate authentic photos.');
      return;
    }
    if (!isValidLegalName(resolvedName)) {
      setErrorMsg('Enter your full legal name (first and last name, alphabets only).');
      return;
    }
    if (!isValidPanNumber(pan)) {
      setErrorMsg('Enter a valid 10-character Indian PAN (e.g. BNZPM2501F).');
      return;
    }
    if (!isValidAadhaarVerhoeff(aadhaarNumber)) {
      setErrorMsg('Enter a valid 12-digit UIDAI Aadhaar number passing Verhoeff checksum.');
      return;
    }
    if (!isValidBankAccount(bankAccount)) {
      setErrorMsg('Bank account number must be 9 to 18 valid digits.');
      return;
    }
    if (!isValidIfsc(ifscCode)) {
      setErrorMsg('Valid 11-character IFSC Code is required (e.g. HDFC0001234).');
      return;
    }
    if (!kycOtpToken) {
      setErrorMsg('Please complete the real-time Email OTP confirmation before submitting KYC.');
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/auth/kyc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: resolvedName,
          pan,
          aadhaarNumber: normalizeAadhaarDigits(aadhaarNumber),
          bankAccount,
          ifscCode,
          documentType: 'PAN_CARD',
          documentSha256: scannedPanDoc.documentSha256,
          documentImageData: scannedPanDoc.documentImageData,
          ocrExtractedPan: scannedPanDoc.ocrExtractedPan,
          ocrConfidence: scannedPanDoc.ocrConfidence,
          ocrRawText: scannedPanDoc.ocrRawText,
          secondaryDocumentType: 'AADHAAR_CARD',
          secondaryDocumentSha256: scannedAadhaarDoc.documentSha256,
          secondaryDocumentImageData: scannedAadhaarDoc.documentImageData,
          secondaryOcrAadhaar: scannedAadhaarDoc.ocrExtractedAadhaar,
          secondaryOcrConfidence: scannedAadhaarDoc.ocrConfidence,
          secondaryOcrRawText: scannedAadhaarDoc.ocrRawText,
          livenessPassed: biometricRes.livenessPassed,
          livenessScore: biometricRes.livenessScore,
          selfieSha256: biometricRes.selfieSha256,
          selfieImageData: biometricRes.selfieImageData,
          faceConfidenceScore: biometricRes.faceConfidenceScore,
          kycOtpToken,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'KYC validation failed');
        return;
      }
      if (data.kycVerification) {
        setKycProofRecord(data.kycVerification);
      }
      await refreshPortfolio();
      setStep('complete');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'KYC submission failed');
    } finally {
      setLoading(false);
    }
  };

  if (
    portfolio?.authenticated &&
    portfolio.user &&
    (initialView === 'login' || initialView === 'signup')
  ) {
    return (
      <div className="mx-auto flex max-w-md items-center justify-center px-4 py-16 text-center text-xs font-semibold text-[var(--ct-text-muted)]">
        Already signed in as {portfolio.user.email}. Redirecting to your account...
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-5xl items-center justify-center px-3 py-6 pb-24 sm:px-4 sm:py-10 sm:pb-12 lg:py-14">
      <div
        className={`w-full overflow-hidden rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-surface)] p-4 shadow-xl sm:rounded-3xl sm:p-7 lg:p-9 ${step === 'kyc' || step === 'complete' ? 'max-w-[620px]' : 'max-w-[460px]'
          }`}
      >
        {errorMsg && (
          <div className="mb-5 flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-[var(--ct-bear)]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* VIEW 1: PRIMARY BIEXC-STYLE LOGIN / SIGNUP CARD */}
        {step === 'credentials' && (
          <div className="space-y-5">
            <div>
              <h1 className="text-3xl font-extrabold tracking-tight text-[var(--ct-text)]">
                {initialView === 'signup' ? 'Create Account' : 'Log in'}
              </h1>
            </div>

            <form onSubmit={(e) => handleStartAuth(e)} className="space-y-4">
              {initialView === 'signup' && (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[var(--ct-text-muted)]">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Enter your legal full name"
                    className="w-full rounded-xl border border-[var(--ct-border-strong)] bg-[var(--ct-surface)] px-4 py-3 text-sm text-[var(--ct-text)] placeholder-[var(--ct-text-dim)] outline-none transition focus:border-[#F0B90B]"
                  />
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[var(--ct-text-muted)]">
                  Email Address
                </label>
                <input
                  type="email"
                  required={initialView === 'signup' || !phoneInput}
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl border border-[var(--ct-border-strong)] bg-[var(--ct-surface)] px-4 py-3 text-sm text-[var(--ct-text)] placeholder-[var(--ct-text-dim)] outline-none transition focus:border-[#F0B90B]"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[var(--ct-text-muted)]">
                  Phone Number
                </label>
                <input
                  type="text"
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  placeholder="9876543210"
                  className="w-full rounded-xl border border-[var(--ct-border-strong)] bg-[var(--ct-surface)] px-4 py-3 text-sm text-[var(--ct-text)] placeholder-[var(--ct-text-dim)] outline-none transition focus:border-[#F0B90B]"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-[#FCD535] py-3.5 text-sm font-bold text-[#181A20] shadow-sm transition hover:bg-[#F0B90B] disabled:opacity-50"
              >
                {loading
                  ? 'Sending Email OTP...'
                  : initialView === 'signup'
                    ? 'Create Account & Send Email OTP'
                    : 'Log In with Email OTP'}
              </button>
            </form>

            <div className="space-y-2.5 border-t border-[var(--ct-border)] pt-4 text-sm font-bold">
              <div>
                {initialView === 'signup' ? (
                  <Link
                    href="/auth/login"
                    className="text-[#8F6B00] hover:underline dark:text-[#FCD535]"
                  >
                    Already have a {BRAND_CONFIG.companyName} Account? Log In
                  </Link>
                ) : (
                  <Link
                    href="/auth/signup"
                    className="text-[#8F6B00] hover:underline dark:text-[#FCD535]"
                  >
                    Create a {BRAND_CONFIG.companyName} Account
                  </Link>
                )}
              </div>
              <div>
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setStep('recover');
                  }}
                  className="text-[#8F6B00] hover:underline dark:text-[#FCD535]"
                >
                  Can&apos;t log in?
                </button>
              </div>
            </div>
          </div>
        )}

        {/* VIEW 2: ACCOUNT RECOVERY ("Can't log in?") */}
        {step === 'recover' && (
          <form onSubmit={(e) => handleStartAuth(e, 'recovery')} className="space-y-4">
            <button
              type="button"
              onClick={() => setStep('credentials')}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--ct-text-muted)] hover:text-[var(--ct-text)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Log in
            </button>

            <div className="flex items-center gap-2 text-[#8F6B00] dark:text-[#FCD535]">
              <HelpCircle className="h-5 w-5" />
              <span className="text-xs font-bold uppercase tracking-wider">
                Account Recovery
              </span>
            </div>

            <h2 className="text-2xl font-extrabold text-[var(--ct-text)]">
              Recover Account Access
            </h2>
            <p className="text-xs text-[var(--ct-text-muted)]">
              Enter your registered email address to receive a real-time recovery OTP in your inbox.
            </p>

            <input
              type="email"
              required
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              placeholder="Registered email address"
              className="w-full rounded-xl border border-[var(--ct-border-strong)] bg-[var(--ct-surface)] px-4 py-3 text-sm text-[var(--ct-text)] outline-none focus:border-[#F0B90B]"
            />

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-[#FCD535] py-3.5 text-sm font-bold text-[#181A20] hover:bg-[#F0B90B]"
            >
              {loading ? 'Sending Recovery OTP...' : 'Send Recovery Email OTP'}
            </button>
          </form>
        )}

        {/* STEP 2: REAL-TIME EMAIL OTP VERIFICATION */}
        {step === 'otp' && (
          <form onSubmit={handleVerifyOtp} className="space-y-5">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setStep('credentials')}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--ct-text-muted)] transition hover:text-[var(--ct-text)]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Change Email
              </button>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-[var(--ct-bull)]">
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--ct-bull)]" />
                Encrypted OTP ({otpProvider || 'email'})
              </span>
            </div>

            <div className="flex items-start gap-3.5 rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-card)] p-4">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 via-indigo-600 to-emerald-500 text-white shadow-md">
                <KeyRound className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <h2 className="text-xl font-extrabold tracking-tight text-[var(--ct-text)] sm:text-2xl">
                  Check Your Email Inbox
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[var(--ct-text-muted)]">
                  We dispatched a real-time verification code to{' '}
                  <strong className="break-all text-[var(--ct-text)]">
                    {maskedEmailSent}
                  </strong>
                  . Enter the {otpLengthMode}-digit code below.
                </p>
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <label className="font-bold text-[var(--ct-text)]">
                  Verification Code
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setOtpValue('');
                    setOtpLengthMode((m) => (m === 6 ? 8 : 6));
                  }}
                  className="font-semibold text-[var(--ct-accent)] hover:underline"
                >
                  {otpLengthMode === 6 ? 'Received 8 digits?' : 'Switch to 6 digits'}
                </button>
              </div>

              {otpLengthMode === 6 ? (
                <div
                  className="grid grid-cols-6 gap-2 sm:gap-2.5"
                  onPaste={(e) => {
                    const pasted = e.clipboardData
                      .getData('text')
                      .replace(/\D/g, '')
                      .slice(0, 6);
                    if (pasted) {
                      e.preventDefault();
                      setOtpValue(pasted);
                      const nextIdx = Math.min(5, pasted.length);
                      otpBoxRefs.current[nextIdx]?.focus();
                    }
                  }}
                >
                  {[0, 1, 2, 3, 4, 5].map((idx) => {
                    const digit = otpValue[idx] || '';
                    return (
                      <input
                        key={idx}
                        ref={(el) => {
                          otpBoxRefs.current[idx] = el;
                        }}
                        type="text"
                        inputMode="numeric"
                        autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                        aria-label={`OTP digit ${idx + 1}`}
                        value={digit}
                        onFocus={(e) => e.currentTarget.select()}
                        onChange={(e) => {
                          const ch = e.target.value.replace(/\D/g, '').slice(-1);
                          const chars = otpValue.padEnd(6, ' ').split('');
                          chars[idx] = ch || ' ';
                          const nextVal = chars.join('').replace(/\s+$/g, '').replace(/\s/g, '');
                          setOtpValue(nextVal);
                          if (ch && idx < 5) {
                            otpBoxRefs.current[idx + 1]?.focus();
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Backspace' && !digit && idx > 0) {
                            const chars = otpValue.split('');
                            chars[idx - 1] = '';
                            setOtpValue(chars.join(''));
                            otpBoxRefs.current[idx - 1]?.focus();
                          } else if (e.key === 'ArrowLeft' && idx > 0) {
                            otpBoxRefs.current[idx - 1]?.focus();
                          } else if (e.key === 'ArrowRight' && idx < 5) {
                            otpBoxRefs.current[idx + 1]?.focus();
                          }
                        }}
                        className={`h-12 w-full rounded-xl border bg-[var(--ct-card)] text-center font-mono text-xl font-extrabold text-[var(--ct-text)] outline-none transition sm:h-14 sm:text-2xl ${
                          digit
                            ? 'border-[#F0B90B] ring-2 ring-[#FCD535]/20'
                            : 'border-[var(--ct-border-strong)] focus:border-[#F0B90B] focus:ring-2 focus:ring-[#FCD535]/20'
                        }`}
                      />
                    );
                  })}
                </div>
              ) : (
                <input
                  ref={otpInputRef}
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={8}
                  required
                  value={otpValue}
                  onChange={(e) => setOtpValue(e.target.value.replace(/\D/g, ''))}
                  placeholder="Enter 8-digit code"
                  className="w-full rounded-xl border border-[var(--ct-border-strong)] bg-[var(--ct-card)] px-4 py-3.5 text-center font-mono text-xl font-extrabold tracking-[0.28em] text-[var(--ct-text)] placeholder:font-sans placeholder:text-sm placeholder:font-medium placeholder:tracking-normal placeholder:text-[var(--ct-text-dim)] outline-none focus:border-[#F0B90B] focus:ring-2 focus:ring-[#FCD535]/20"
                />
              )}

              <div className="flex items-center justify-between rounded-xl border border-[var(--ct-border)] bg-[var(--ct-card)]/60 px-3 py-2 text-[11px] text-[var(--ct-text-muted)]">
                <span>
                  {resendTimer > 0
                    ? `Expires in 10m • Resend in ${resendTimer}s`
                    : 'Didn’t receive it? Check spam or resend.'}
                </span>
                <button
                  type="button"
                  disabled={resendTimer > 0 || loading}
                  onClick={handleResendAuthOtp}
                  className="font-bold text-[#8F6B00] hover:underline disabled:opacity-40 dark:text-[#FCD535]"
                >
                  Resend Code
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || otpValue.trim().length < 6}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#FCD535] py-3.5 text-sm font-extrabold text-[#181A20] shadow-sm transition hover:bg-[#F0B90B] disabled:opacity-50"
            >
              <span>{loading ? 'Verifying Code...' : 'Verify & Continue'}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        )}

        {/* STEP 3: BIOMETRIC & DOCUMENT KYC + STEP-UP EMAIL OTP */}
        {step === 'kyc' && (
          !portfolio?.authenticated ? (
            <div className="space-y-4 py-4 text-center">
              <ShieldCheck className="mx-auto h-10 w-10 text-[#F0B90B]" />
              <h2 className="text-xl font-extrabold text-[var(--ct-text)]">
                Sign In Required for KYC
              </h2>
              <p className="text-xs text-[var(--ct-text-muted)]">
                Log in with your Email OTP to complete document OCR, face auth, and PAN verification.
              </p>
              <button
                type="button"
                onClick={() => setStep('credentials')}
                className="rounded-xl bg-[#FCD535] px-6 py-3 text-xs font-bold text-[#181A20]"
              >
                Log In / Sign Up
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmitKyc} className="space-y-5 sm:space-y-6">
              <div>
                <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1 text-[11px] font-bold text-[var(--ct-bull)]">
                  <UserCheck className="h-3.5 w-3.5 shrink-0" />
                  Biometric, Document &amp; Email OTP KYC
                </div>
                <h2 className="mt-2 text-xl font-extrabold leading-tight text-[var(--ct-text)] sm:text-2xl">
                  Scan ID, Verify Face &amp; Confirm Email OTP
                </h2>
              </div>

              <div className="space-y-4">
                <div className="text-xs font-extrabold uppercase tracking-wider text-[var(--ct-text)]">
                  1A. Primary Government ID — PAN Card (Required)
                </div>
                <RealDocumentScanner
                  documentType="PAN_CARD"
                  lockDocumentType="PAN_CARD"
                  titleOverride="PAN Card Photo"
                  subtitleOverride="Upload or capture the front of your PAN Card showing your PAN number & Income Tax Department header."
                  scannedResult={scannedPanDoc}
                  onScanComplete={(res) => {
                    setScannedPanDoc(res);
                    if (res.ocrExtractedPan && !pan) setPan(res.ocrExtractedPan);
                    if (res.ocrExtractedName && !fullName) setFullName(res.ocrExtractedName);
                  }}
                  onReset={() => setScannedPanDoc(null)}
                />

                <div className="pt-2 text-xs font-extrabold uppercase tracking-wider text-[var(--ct-text)]">
                  1B. Secondary Government ID — Aadhaar Card (Required)
                </div>
                <RealDocumentScanner
                  documentType="AADHAAR_CARD"
                  lockDocumentType="AADHAAR_CARD"
                  titleOverride="Aadhaar Card Front Photo"
                  subtitleOverride="Upload or capture your Aadhaar Card showing your 12-digit UID number & Government of India header."
                  scannedResult={scannedAadhaarDoc}
                  onScanComplete={(res) => {
                    setScannedAadhaarDoc(res);
                    if (res.ocrExtractedAadhaar && !aadhaarNumber) {
                      setAadhaarNumber(res.ocrExtractedAadhaar);
                    }
                    if (res.ocrExtractedName && !fullName) setFullName(res.ocrExtractedName);
                  }}
                  onReset={() => setScannedAadhaarDoc(null)}
                />
              </div>

              <div className="space-y-2">
                <div className="text-xs font-extrabold uppercase tracking-wider text-[var(--ct-text)]">
                  2. Live Camera Face Auth (Required)
                </div>
                <RealFaceLiveness
                  result={biometricRes}
                  onLivenessComplete={(res) => setBiometricRes(res)}
                  onReset={() => setBiometricRes(null)}
                />
              </div>

              <div className="space-y-3 border-t border-[var(--ct-border)] pt-4">
                <div className="text-xs font-extrabold uppercase tracking-wider text-[var(--ct-text)]">
                  3. Legal Identity &amp; Bank Account (All Fields Required)
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--ct-text-muted)]">
                    Full Legal Name (First + Last Name as per PAN)
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName || portfolio.user?.fullName || ''}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Rajesh Kumar Sharma"
                    className="w-full rounded-xl border border-[var(--ct-border-strong)] bg-[var(--ct-surface)] px-3.5 py-2.5 text-sm text-[var(--ct-text)] outline-none focus:border-[#F0B90B]"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 flex flex-wrap items-center justify-between gap-1 text-xs font-semibold text-[var(--ct-text-muted)]">
                      <span>PAN Number *</span>
                      {pan && (
                        <span
                          className={`font-mono text-[10px] ${isValidPanNumber(pan)
                            ? 'text-[var(--ct-bull)]'
                            : 'text-[var(--ct-bear)]'
                            }`}
                        >
                          {isValidPanNumber(pan) ? 'Valid PAN' : 'Invalid Format'}
                        </span>
                      )}
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={10}
                      value={pan}
                      onChange={(e) => setPan(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                      placeholder="BNZPM2501F"
                      className="w-full rounded-xl border border-[var(--ct-border-strong)] bg-[var(--ct-surface)] px-3.5 py-2.5 font-mono text-sm uppercase text-[var(--ct-text)] outline-none focus:border-[#F0B90B]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 flex flex-wrap items-center justify-between gap-1 text-xs font-semibold text-[var(--ct-text-muted)]">
                      <span>12-Digit Aadhaar Number *</span>
                      {aadhaarNumber && (
                        <span
                          className={`font-mono text-[10px] ${isValidAadhaarVerhoeff(aadhaarNumber)
                            ? 'text-[var(--ct-bull)]'
                            : 'text-[var(--ct-bear)]'
                            }`}
                        >
                          {isValidAadhaarVerhoeff(aadhaarNumber)
                            ? 'Verhoeff OK'
                            : '12 Digits Req.'}
                        </span>
                      )}
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      required
                      maxLength={14}
                      value={aadhaarNumber}
                      onChange={(e) =>
                        setAadhaarNumber(e.target.value.replace(/\D/g, '').slice(0, 12))
                      }
                      placeholder="12-digit UIDAI Aadhaar"
                      className="w-full rounded-xl border border-[var(--ct-border-strong)] bg-[var(--ct-surface)] px-3.5 py-2.5 font-mono text-sm text-[var(--ct-text)] outline-none focus:border-[#F0B90B]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[var(--ct-text-muted)]">
                      Bank Account Number (9–18 Digits) *
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      required
                      maxLength={18}
                      value={bankAccount}
                      onChange={(e) => setBankAccount(e.target.value.replace(/\D/g, ''))}
                      placeholder="9–18 numeric digits"
                      className="w-full rounded-xl border border-[var(--ct-border-strong)] bg-[var(--ct-surface)] px-3.5 py-2.5 font-mono text-sm text-[var(--ct-text)] outline-none focus:border-[#F0B90B]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 flex flex-wrap items-center justify-between gap-1 text-xs font-semibold text-[var(--ct-text-muted)]">
                      <span>IFSC Code *</span>
                      {ifscCode && (
                        <span
                          className={`font-mono text-[10px] ${isValidIfsc(ifscCode)
                            ? 'text-[var(--ct-bull)]'
                            : 'text-[var(--ct-bear)]'
                            }`}
                        >
                          {isValidIfsc(ifscCode) ? 'Valid IFSC' : 'Invalid'}
                        </span>
                      )}
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={11}
                      value={ifscCode}
                      onChange={(e) => setIfscCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                      placeholder="HDFC0001234"
                      className="w-full rounded-xl border border-[var(--ct-border-strong)] bg-[var(--ct-surface)] px-3.5 py-2.5 font-mono text-sm uppercase text-[var(--ct-text)] outline-none focus:border-[#F0B90B]"
                    />
                  </div>
                </div>
              </div>

              {/* PART 4: REAL-TIME EMAIL STEP-UP OTP FOR KYC */}
              <div className="space-y-3 rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-card)] p-3.5 sm:p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-extrabold text-[var(--ct-text)]">
                    <Mail className="h-4 w-4 shrink-0 text-[#F0B90B]" />
                    <span>4. Real-Time Email OTP Confirmation</span>
                  </div>
                  {kycOtpToken && (
                    <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-[var(--ct-bull)]">
                      OTP VERIFIED
                    </span>
                  )}
                </div>

                {!kycOtpToken && (
                  <>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <input
                        type="email"
                        value={kycEmailForOtp || portfolio.user?.email || emailInput}
                        onChange={(e) => setKycEmailForOtp(e.target.value)}
                        placeholder="Confirm email for KYC OTP"
                        className="w-full min-w-0 flex-1 rounded-xl border border-[var(--ct-border-strong)] bg-[var(--ct-surface)] px-3 py-2.5 text-xs text-[var(--ct-text)] outline-none"
                      />
                      <button
                        type="button"
                        disabled={kycOtpBusy}
                        onClick={handleSendKycOtp}
                        className="w-full shrink-0 rounded-xl bg-[#FCD535] px-4 py-2.5 text-xs font-bold text-[#181A20] hover:bg-[#F0B90B] disabled:opacity-50 sm:w-auto"
                      >
                        {kycOtpBusy ? 'Sending...' : 'Send Email OTP'}
                      </button>
                    </div>

                    {kycOtpSentTo && (
                      <div className="flex flex-col gap-2 pt-1 sm:flex-row">
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={8}
                          value={kycOtpInput}
                          onChange={(e) =>
                            setKycOtpInput(e.target.value.replace(/\D/g, ''))
                          }
                          placeholder={`Enter code sent to ${kycOtpSentTo}`}
                          className="w-full min-w-0 flex-1 rounded-xl border border-[var(--ct-border-strong)] bg-[var(--ct-surface)] px-3 py-2.5 font-mono text-xs text-[var(--ct-text)] outline-none"
                        />
                        <button
                          type="button"
                          disabled={kycOtpBusy || kycOtpInput.length < 6}
                          onClick={handleVerifyKycOtp}
                          className="w-full shrink-0 rounded-xl bg-[var(--ct-bull)] px-4 py-2.5 text-xs font-bold text-white disabled:opacity-50 sm:w-auto"
                        >
                          Confirm OTP
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>

              <div className="flex items-center gap-2 rounded-xl border border-[var(--ct-border)] bg-[var(--ct-card)] p-3 text-xs text-[var(--ct-text-muted)]">
                <Lock className="h-4 w-4 shrink-0 text-[var(--ct-bull)]" />
                <span>
                  Status:{' '}
                  <strong className="uppercase text-[var(--ct-text)]">
                    {portfolio.user?.kycStatus || 'unverified'}
                  </strong>
                </span>
              </div>

              <button
                type="submit"
                disabled={
                  loading ||
                  !scannedPanDoc ||
                  !scannedAadhaarDoc ||
                  !biometricRes?.livenessPassed ||
                  !kycOtpToken
                }
                className="w-full rounded-xl bg-[#FCD535] py-3.5 text-sm font-bold text-[#181A20] hover:bg-[#F0B90B] disabled:opacity-50"
              >
                {loading
                  ? 'Verifying All Documents & Biometrics...'
                  : 'Submit Strict Document & Biometric KYC'}
              </button>
            </form>
          )
        )}

        {/* STEP 4: VERIFICATION COMPLETE (BIEXC LEVEL 1 + LEVEL 2 CELEBRATION) */}
        {step === 'complete' && (() => {
          const verifiedName =
            (
              portfolio?.user?.fullName ||
              fullName ||
              'Trader'
            )
              .trim()
              .split(/\s+/)[0] || 'Trader';
          const proof = kycProofRecord || portfolio?.kycVerification;
          return (
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-b from-[#FFFDF7] via-[#FFF9EC] to-[var(--ct-surface)] px-3 py-8 text-center dark:from-[#1B1810] dark:via-[#16140E] dark:to-[var(--ct-surface)]">
              {/* Concentric ambient aura */}
              <div
                aria-hidden="true"
                className="pointer-events-none mx-auto mb-5 flex h-36 w-36 items-center justify-center rounded-full border border-[#FCD535]/35 bg-[#FCD535]/10 shadow-[0_0_60px_rgba(252,213,53,0.22)]"
              >
                <div className="flex items-center gap-3">
                  {/* Blue Level 1 Ribbon */}
                  <div className="flex flex-col items-center">
                    <div className="flex h-16 w-14 flex-col items-center justify-center rounded-2xl border-2 border-blue-400 bg-gradient-to-b from-blue-500 to-blue-700 text-white shadow-lg">
                      <User className="h-6 w-6" />
                      <span className="mt-0.5 font-mono text-[9px] font-extrabold tracking-tight">
                        LEVEL 1
                      </span>
                    </div>
                    <div className="flex gap-1 -mt-1">
                      <span className="h-2.5 w-2 rounded-b bg-blue-800" />
                      <span className="h-2.5 w-2 rounded-b bg-blue-800" />
                    </div>
                  </div>

                  {/* Gold Level 2 Crown Ribbon */}
                  <div className="flex flex-col items-center -mt-3">
                    <div className="flex h-20 w-16 flex-col items-center justify-center rounded-2xl border-2 border-[#FDE68A] bg-gradient-to-b from-[#FCD535] via-[#F59E0B] to-[#D97706] text-white shadow-xl">
                      <Crown className="h-7 w-7 fill-white text-white" />
                      <span className="mt-1 font-mono text-[10px] font-extrabold tracking-tight">
                        LEVEL 2
                      </span>
                    </div>
                    <div className="flex gap-1.5 -mt-1">
                      <span className="h-3 w-2.5 rounded-b bg-amber-800" />
                      <span className="h-3 w-2.5 rounded-b bg-amber-800" />
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <h2 className="text-3xl font-extrabold tracking-tight text-[var(--ct-text)]">
                  Welcome, {verifiedName}!
                </h2>
                <div className="text-2xl font-extrabold text-[#F59E0B] dark:text-[#FCD535]">
                  You&apos;re verified
                </div>
                <p className="mx-auto max-w-xs pt-1 text-xs leading-relaxed text-[var(--ct-text-muted)]">
                  Your {BRAND_CONFIG.companyName} account is fully unlocked. Start depositing, trading and earning now.
                </p>
              </div>

              {/* 5 Soft Emerald Feature Unlock Pills */}
              <div className="mx-auto mt-5 flex max-w-sm flex-wrap items-center justify-center gap-2">
                {['Deposit', 'Withdraw', 'Spot & Futures', 'P2P', 'Earn'].map(
                  (capability) => (
                    <span
                      key={capability}
                      className="inline-flex items-center gap-1 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1.5 text-xs font-bold text-[#059669] dark:text-[#0ECB81]"
                    >
                      <span>✓</span>
                      <span>{capability}</span>
                    </span>
                  )
                )}
              </div>

              {/* Primary Let's Go CTA matching post-KYC handoff */}
              <div className="mx-auto mt-6 max-w-xs space-y-2.5">
                <Link
                  href="/dashboard"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#FCD535] py-3.5 text-sm font-extrabold text-[#181A20] shadow-md transition hover:bg-[#F0B90B]"
                >
                  <span>Let&apos;s go</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/trade"
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-surface)] py-2.5 text-xs font-bold text-[var(--ct-text-muted)] hover:text-[var(--ct-text)]"
                >
                  <Award className="h-3.5 w-3.5 text-[#F0B90B]" />
                  Jump straight to Trading Terminal
                </Link>
              </div>

              {proof && (
                <details className="mx-auto mt-6 max-w-sm rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-surface)]/90 p-3.5 text-left text-xs">
                  <summary className="cursor-pointer font-bold text-[var(--ct-text-muted)]">
                    Cryptographic KYC Audit Proof (Liveness {proof.livenessScore}% • OCR {proof.ocrConfidence}%)
                  </summary>
                  <div className="mt-3 space-y-1.5 border-t border-[var(--ct-border)] pt-2.5">
                    <div className="flex justify-between">
                      <span className="text-[var(--ct-text-dim)]">Liveness Score</span>
                      <span className="font-mono font-bold text-[var(--ct-bull)]">
                        {proof.livenessScore}%
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[var(--ct-text-dim)]">Face Match Score</span>
                      <span className="font-mono font-bold text-[var(--ct-bull)]">
                        {proof.faceMatchScore}%
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-[var(--ct-text-dim)]">
                        Document SHA-256 Proof:
                      </span>
                      <div className="truncate font-mono text-[10px] text-[var(--ct-text-muted)]">
                        {proof.documentSha256}
                      </div>
                    </div>
                    <div>
                      <span className="text-[10px] text-[var(--ct-text-dim)]">
                        Biometric Selfie SHA-256 Proof:
                      </span>
                      <div className="truncate font-mono text-[10px] text-[var(--ct-text-muted)]">
                        {proof.selfieSha256}
                      </div>
                    </div>
                  </div>
                </details>
              )}
            </div>
          );
        })()}
      </div>
    </div>
  );
}
