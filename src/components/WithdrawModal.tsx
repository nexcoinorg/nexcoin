'use client';

import React, { useState } from 'react';
import { AlertTriangle, ArrowUpRight, CheckCircle2, Mail, X } from 'lucide-react';
import { useMarket } from '@/components/MarketProvider';
import { formatInr } from '@/lib/format';

interface WithdrawModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export function WithdrawModal({ open, onClose, onSuccess }: WithdrawModalProps) {
  const { portfolio, refreshPortfolio } = useMarket();
  const [amountInr, setAmountInr] = useState<number>(200);
  const [payoutMethod, setPayoutMethod] = useState<'UPI' | 'IMPS' | 'BANK'>('UPI');
  const [destination, setDestination] = useState('');
  const [otpEmail, setOtpEmail] = useState('');
  const [otpSentTo, setOtpSentTo] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [otpToken, setOtpToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successRef, setSuccessRef] = useState<string | null>(null);

  if (!open) return null;

  const available = portfolio?.wallet?.availableBalanceInr || 0;

  const handleSendOtp = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const targetEmail = (otpEmail || portfolio?.user?.email || '').trim();
      const res = await fetch('/api/auth/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ purpose: 'payment', email: targetEmail }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not dispatch withdrawal OTP.');
        return;
      }
      setOtpSentTo(data.maskedEmail || targetEmail);
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const targetEmail = (otpEmail || portfolio?.user?.email || '').trim();
      const res = await fetch('/api/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          purpose: 'payment',
          email: targetEmail,
          otp: otpInput.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.verified) {
        setErrorMsg(data.error || 'Invalid Email OTP.');
        return;
      }
      setOtpToken(data.stepUpToken);
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/withdrawals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amountInr,
          payoutMethod,
          destination,
          paymentOtpToken: otpToken,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Withdrawal request failed.');
        return;
      }
      setSuccessRef(data.withdrawal?.referenceId || 'QUEUED');
      await refreshPortfolio();
      onSuccess();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-3xl border border-[var(--ct-border-strong)] bg-[var(--ct-surface)] p-5 shadow-2xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-base font-extrabold text-[var(--ct-text)]">
              Withdraw USDT to Wallet / UPI / Bank
            </h3>
            <p className="text-[11px] text-[var(--ct-text-dim)]">
              Available Balance: {formatInr(available)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1 text-[var(--ct-text-dim)] hover:bg-[var(--ct-card)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {successRef ? (
          <div className="space-y-4 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-5 text-center text-xs">
            <CheckCircle2 className="mx-auto h-10 w-10 text-[var(--ct-bull)]" />
            <div className="text-sm font-extrabold text-[var(--ct-text)]">
              Withdrawal Queued ({successRef})
            </div>
            <p className="text-[var(--ct-text-muted)]">
              {formatInr(amountInr)} has been debited from your Trading Wallet for {payoutMethod} transfer to <strong className="font-mono">{destination}</strong>.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="w-full rounded-xl bg-[#FCD535] py-2.5 font-extrabold text-[#181A20]"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmitWithdraw} className="space-y-3 text-xs">
            {errorMsg && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-[var(--ct-bear)]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-[var(--ct-card)] p-1">
              {(['UPI', 'IMPS', 'BANK'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setPayoutMethod(m)}
                  className={`rounded-lg py-2 font-bold ${
                    payoutMethod === m
                      ? 'bg-[#FCD535] text-[#181A20]'
                      : 'text-[var(--ct-text-muted)]'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>

            <div>
              <label className="mb-1 block font-semibold text-[var(--ct-text-muted)]">
                Amount USDT (Min 200 USDT)
              </label>
              <input
                type="number"
                min={200}
                step="any"
                max={Math.max(200, available)}
                value={amountInr}
                onChange={(e) => setAmountInr(Number(e.target.value))}
                className="w-full rounded-xl border border-[var(--ct-border)] bg-[var(--ct-card)] px-3 py-2.5 font-mono text-sm font-bold text-[var(--ct-text)] outline-none"
              />
              {amountInr < 200 && (
                <p className="mt-1 text-[11px] font-semibold text-[var(--ct-bear)]">
                  Minimum withdrawal is 200.00 USDT.
                </p>
              )}
            </div>

            <div>
              <label className="mb-1 block font-semibold text-[var(--ct-text-muted)]">
                {payoutMethod === 'UPI' ? 'Destination UPI ID' : 'Bank Account / IFSC'}
              </label>
              <input
                type="text"
                required
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
                placeholder={
                  payoutMethod === 'UPI'
                    ? 'yourname@okaxis'
                    : 'XXXX1234 • HDFC0000123'
                }
                className="w-full rounded-xl border border-[var(--ct-border)] bg-[var(--ct-card)] px-3 py-2.5 font-mono text-xs text-[var(--ct-text)] outline-none"
              />
            </div>

            <div className="space-y-2 rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-card)] p-3">
              <div className="flex items-center justify-between font-bold text-[var(--ct-text)]">
                <span className="inline-flex items-center gap-1.5">
                  <Mail className="h-3.5 w-3.5 text-[#F0B90B]" />
                  Withdrawal Email OTP
                </span>
                {otpToken && (
                  <span className="text-[10px] text-[var(--ct-bull)]">VERIFIED</span>
                )}
              </div>
              {!otpToken && (
                <>
                  <div className="flex gap-1.5">
                    <input
                      type="email"
                      value={otpEmail || portfolio?.user?.email || ''}
                      onChange={(e) => setOtpEmail(e.target.value)}
                      placeholder="Email"
                      className="flex-1 rounded-xl border border-[var(--ct-border)] bg-[var(--ct-surface)] px-2.5 py-2 outline-none"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleSendOtp}
                      className="rounded-xl bg-[#FCD535] px-3 py-2 font-bold text-[#181A20]"
                    >
                      Send OTP
                    </button>
                  </div>
                  {otpSentTo && (
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={8}
                        value={otpInput}
                        onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, ''))}
                        placeholder={`OTP sent to ${otpSentTo}`}
                        className="flex-1 rounded-xl border border-[var(--ct-border)] bg-[var(--ct-surface)] px-2.5 py-2 font-mono outline-none"
                      />
                      <button
                        type="button"
                        disabled={busy || otpInput.length < 6}
                        onClick={handleVerifyOtp}
                        className="rounded-xl bg-[var(--ct-bull)] px-3 py-2 font-bold text-white"
                      >
                        Verify
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>

            <button
              type="submit"
              disabled={busy || !otpToken || amountInr < 200 || amountInr > available}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#FCD535] py-3 text-xs font-extrabold text-[#181A20] hover:bg-[#F0B90B] disabled:opacity-50"
            >
              <span>{busy ? 'Processing...' : `Withdraw ${formatInr(amountInr)}`}</span>
              <ArrowUpRight className="h-4 w-4" />
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
