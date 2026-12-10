'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  CreditCard,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import { useMarket, type CheckoutRequest } from '@/components/MarketProvider';
import { QrCodeSvg } from '@/components/QrCodeSvg';
import { BRAND_CONFIG } from '@/config/brand';
import { formatInr } from '@/lib/format';
import type { DirectPaymentChannel, PaymentPurpose } from '@/types/trading';

const DEPOSIT_PRESETS = [200, 500, 1000, 2500];

export function PaymentCheckoutModal() {
  const { checkoutModal } = useMarket();
  if (!checkoutModal) return null;
  return (
    <PaymentCheckoutContent
      key={JSON.stringify(checkoutModal)}
      initialRequest={checkoutModal}
    />
  );
}

function PaymentCheckoutContent({
  initialRequest,
}: {
  initialRequest: CheckoutRequest;
}) {
  const { closeCheckout, refreshPortfolio, portfolio, stocks } = useMarket();

  const [purpose, setPurpose] = useState<PaymentPurpose>(initialRequest.purpose);
  const [amountInr, setAmountInr] = useState<number>(
    initialRequest.purpose === 'deposit'
      ? Math.max(200, initialRequest.amountInr || 200)
      : initialRequest.amountInr || 200
  );
  const [symbol, setSymbol] = useState<string>(initialRequest.symbol || 'BTC');
  const [quantity, setQuantity] = useState<number>(initialRequest.quantity || 0.01);

  // Payment Channels requested: Card (Visa / Mastercard), UPI, Bank Transfer
  const [selectedGroup, setSelectedGroup] = useState<'card' | 'upi' | 'bank'>('card');
  const [cardBrand, setCardBrand] = useState<'CARD_VISA' | 'CARD_MASTERCARD'>('CARD_VISA');
  const [cardHolder, setCardHolder] = useState('');
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvv, setCardCvv] = useState('');
  const [referenceNumber, setReferenceNumber] = useState('');

  // Real-time Email OTP step-up verification
  const [payOtpEmail, setPayOtpEmail] = useState('');
  const [payOtpSentTo, setPayOtpSentTo] = useState('');
  const [payOtpInput, setPayOtpInput] = useState('');
  const [payOtpToken, setPayOtpToken] = useState('');
  const [payOtpBusy, setPayOtpBusy] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedReceipt, setSubmittedReceipt] = useState<{
    orderId: string;
    amountInr: number;
    channel: DirectPaymentChannel;
    adminLabel: string;
  } | null>(null);

  const isAuthenticated = Boolean(portfolio?.authenticated && portfolio.user);
  const selectedStock = stocks.find((s) => s.symbol === symbol) || stocks[0];
  const effectiveAmount =
    purpose === 'pro_subscription'
      ? BRAND_CONFIG.proPlanPriceInr
      : purpose === 'stock_purchase' && selectedStock
        ? Math.max(10, Math.round(selectedStock.lastPrice * quantity * 100) / 100)
        : amountInr;

  const activeChannel: DirectPaymentChannel =
    selectedGroup === 'card'
      ? cardBrand
      : selectedGroup === 'bank'
        ? 'BANK_TRANSFER'
        : 'UPI';

  const admin = portfolio?.adminAccount;
  const adminUpi = admin?.upiId || '';
  const adminLabel = admin?.accountLabel || 'NexCoin Master Treasury';

  const liveSubmittedTx = submittedReceipt
    ? portfolio?.transactions?.find(
        (t) => t.paymentOrderId === submittedReceipt.orderId
      )
    : undefined;
  const submittedTxStatus = liveSubmittedTx?.status || 'created';

  useEffect(() => {
    if (!submittedReceipt || submittedTxStatus !== 'created') return;
    const timer = setInterval(() => {
      refreshPortfolio();
    }, 4000);
    return () => clearInterval(timer);
  }, [submittedReceipt, submittedTxStatus, refreshPortfolio]);
  const upiUri = `upi://pay?pa=${encodeURIComponent(adminUpi)}&pn=${encodeURIComponent(adminLabel)}&am=${encodeURIComponent(String(Math.max(purpose === 'deposit' ? 200 : 10, effectiveAmount)))}&cu=USDT`;

  const handleSendPaymentOtp = async () => {
    setPayOtpBusy(true);
    setErrorMsg(null);
    try {
      const targetEmail = (payOtpEmail || portfolio?.user?.email || '').trim();
      const res = await fetch('/api/auth/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ purpose: 'payment', email: targetEmail }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Failed to send Email OTP.');
        return;
      }
      setPayOtpSentTo(data.maskedEmail || targetEmail);
    } finally {
      setPayOtpBusy(false);
    }
  };

  const handleVerifyPaymentOtp = async () => {
    setPayOtpBusy(true);
    setErrorMsg(null);
    try {
      const targetEmail = (payOtpEmail || portfolio?.user?.email || '').trim();
      const res = await fetch('/api/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          purpose: 'payment',
          email: targetEmail,
          otp: payOtpInput.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.verified) {
        setErrorMsg(data.error || 'Invalid Email OTP.');
        return;
      }
      setPayOtpToken(data.stepUpToken);
    } finally {
      setPayOtpBusy(false);
    }
  };

  const handleSubmitDirectPayment = async () => {
    if (
      purpose === 'deposit' &&
      (!Number.isFinite(effectiveAmount) ||
        effectiveAmount < 200 ||
        effectiveAmount > 100000)
    ) {
      setErrorMsg('Minimum deposit is 200 USDT (maximum 100,000 USDT).');
      return;
    }

    if (!payOtpToken) {
      setErrorMsg('Verify your real-time Payment Email OTP before continuing.');
      return;
    }

    if (selectedGroup === 'card') {
      const digits = cardNumber.replace(/\D/g, '');
      if (digits.length < 12 || !cardHolder.trim() || !/^\d{2}\/\d{2}$/.test(cardExpiry.trim()) || cardCvv.trim().length < 3) {
        setErrorMsg('Enter valid Cardholder Name, Card Number, MM/YY expiry, and CVV.');
        return;
      }
    } else if (referenceNumber.trim().length < 6) {
      setErrorMsg('Enter your 6+ character UPI UTR or Bank Transfer Reference ID.');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/payments/direct', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          purpose,
          channel: activeChannel,
          amountInr: effectiveAmount,
          symbol: purpose === 'stock_purchase' ? symbol : undefined,
          quantity: purpose === 'stock_purchase' ? quantity : undefined,
          cardHolder: selectedGroup === 'card' ? cardHolder : undefined,
          cardLast4:
            selectedGroup === 'card'
              ? cardNumber.replace(/\D/g, '').slice(-4)
              : undefined,
          cardExpiry: selectedGroup === 'card' ? cardExpiry.trim() : undefined,
          referenceNumber: selectedGroup !== 'card' ? referenceNumber.trim() : undefined,
          paymentOtpToken: payOtpToken,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Unable to process payment request.');
        return;
      }
      setSubmittedReceipt({
        orderId: data.orderId,
        amountInr: data.amountInr,
        channel: data.channel,
        adminLabel: data.adminAccount?.accountLabel || adminLabel,
      });
      await refreshPortfolio();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Network error.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="relative max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-[var(--ct-border-strong)] bg-[var(--ct-surface)] shadow-2xl">
        {/* Top Modal Bar */}
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[var(--ct-border)] bg-[var(--ct-card)] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FCD535]/20 text-[#8F6B00] dark:text-[#FCD535]">
              <Lock className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-base font-bold text-[var(--ct-text)]">
                Buy with Card, UPI &amp; Bank Transfer
              </h2>
              <p className="text-[11px] text-[var(--ct-text-muted)]">
                Visa • Mastercard • UPI • Bank Transfer
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeCheckout}
            aria-label="Close checkout"
            className="rounded-lg p-1.5 text-[var(--ct-text-muted)] transition hover:bg-[var(--ct-card-hover)] hover:text-[var(--ct-text)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-6">
          {!isAuthenticated ? (
            <div className="space-y-4 rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-card)] p-6 text-center">
              <ShieldCheck className="mx-auto h-10 w-10 text-[#F0B90B]" />
              <div>
                <h3 className="text-base font-bold text-[var(--ct-text)]">
                  Sign In Required to Continue
                </h3>
                <p className="mt-1 text-xs text-[var(--ct-text-muted)]">
                  Please log in or open a trading account before depositing funds or purchasing equities.
                </p>
              </div>
              <div className="flex justify-center gap-3">
                <Link
                  href="/auth/login"
                  onClick={closeCheckout}
                  className="rounded-xl border border-[var(--ct-border)] bg-[var(--ct-surface)] px-4 py-2 text-xs font-bold text-[var(--ct-text)]"
                >
                  Log In
                </Link>
                <Link
                  href="/auth/signup"
                  onClick={closeCheckout}
                  className="rounded-xl bg-[#FCD535] px-4 py-2 text-xs font-bold text-[#181A20]"
                >
                  Open Account
                </Link>
              </div>
            </div>
          ) : submittedReceipt ? (
            <div
              className={`space-y-4 rounded-2xl border bg-[var(--ct-card)] p-5 text-center ${
                submittedTxStatus === 'verified'
                  ? 'border-emerald-500/30'
                  : submittedTxStatus === 'failed'
                    ? 'border-rose-500/30'
                    : 'border-amber-500/40'
              }`}
            >
              {submittedTxStatus === 'verified' ? (
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/20 text-[var(--ct-bull)]">
                  <CheckCircle2 className="h-7 w-7" />
                </div>
              ) : submittedTxStatus === 'failed' ? (
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-500/20 text-[var(--ct-bear)]">
                  <AlertTriangle className="h-7 w-7" />
                </div>
              ) : (
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-500/20 text-[var(--ct-amber)]">
                  <Loader2 className="h-7 w-7 animate-spin" />
                </div>
              )}
              <div>
                <h3 className="text-lg font-bold text-[var(--ct-text)]">
                  {submittedTxStatus === 'verified'
                    ? 'Payment Verified & Completed'
                    : submittedTxStatus === 'failed'
                      ? 'Verification Failed'
                      : 'Verifying Payment...'}
                </h3>
                <p className="mt-1 text-xs text-[var(--ct-text-muted)]">
                  {submittedTxStatus === 'verified'
                    ? `Admin has verified your ${submittedReceipt.channel.replace('_', ' ')} payment. Balance & holdings have been credited to your account.`
                    : submittedTxStatus === 'failed'
                      ? 'Admin rejected this payment proof. Please verify your transfer details or contact support.'
                      : `Your ${submittedReceipt.channel.replace('_', ' ')} payment proof has been sent to ${submittedReceipt.adminLabel}. Verifying... Payment will complete after admin verification.`}
                </p>
              </div>
              <div className="space-y-2 rounded-xl border border-[var(--ct-border)] bg-[var(--ct-surface)] p-3 text-left text-xs">
                <div className="flex justify-between">
                  <span className="text-[var(--ct-text-dim)]">Status</span>
                  <span
                    className={`font-mono font-bold uppercase ${
                      submittedTxStatus === 'verified'
                        ? 'text-[var(--ct-bull)]'
                        : submittedTxStatus === 'failed'
                          ? 'text-[var(--ct-bear)]'
                          : 'text-[var(--ct-amber)]'
                    }`}
                  >
                    {submittedTxStatus === 'verified'
                      ? 'Completed'
                      : submittedTxStatus === 'failed'
                        ? 'Rejected'
                        : 'Verifying...'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--ct-text-dim)]">Amount</span>
                  <span className="font-mono font-bold text-[var(--ct-bull)]">
                    {formatInr(submittedReceipt.amountInr)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--ct-text-dim)]">Method</span>
                  <span className="font-bold text-[var(--ct-text)]">
                    {submittedReceipt.channel.replace('_', ' ')}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--ct-text-dim)]">Order Reference</span>
                  <span className="font-mono text-[var(--ct-text)]">
                    {submittedReceipt.orderId}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={closeCheckout}
                className="w-full rounded-xl bg-[#FCD535] py-2.5 text-sm font-bold text-[#181A20] transition hover:bg-[#F0B90B]"
              >
                {submittedTxStatus === 'verified' ? 'Done' : 'Close (Updates Live in Background)'}
              </button>
            </div>
          ) : (
            <>
              {/* Payment Purpose Switcher */}
              <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-card)] p-1.5">
                {[
                  { id: 'deposit', label: 'USDT Deposit' },
                  { id: 'stock_purchase', label: 'Direct Crypto' },
                  { id: 'pro_subscription', label: 'Pro Plan' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setPurpose(tab.id as PaymentPurpose)}
                    className={`rounded-xl py-2 text-xs font-semibold transition ${
                      purpose === tab.id
                        ? 'bg-[#FCD535] text-[#181A20] shadow-sm'
                        : 'text-[var(--ct-text-muted)] hover:text-[var(--ct-text)]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {purpose === 'deposit' && (
                <div className="space-y-2.5">
                  <label className="flex items-center justify-between text-xs font-semibold text-[var(--ct-text-muted)]">
                    <span>Amount (USDT)</span>
                    <span className="font-mono text-[11px] font-bold text-[var(--ct-text-dim)]">
                      Min 200 USDT
                    </span>
                  </label>
                  <input
                    type="number"
                    min={200}
                    max={100000}
                    value={amountInr}
                    onChange={(e) => setAmountInr(Number(e.target.value))}
                    className="w-full rounded-xl border border-[var(--ct-border-strong)] bg-[var(--ct-card)] px-4 py-2.5 font-mono text-lg font-bold text-[var(--ct-text)] outline-none focus:border-[#FCD535]"
                  />
                  <div className="grid grid-cols-4 gap-2">
                    {DEPOSIT_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setAmountInr(preset)}
                        className={`rounded-lg border py-1.5 font-mono text-xs font-semibold transition ${
                          amountInr === preset
                            ? 'border-[#F0B90B] bg-[#FCD535]/15 text-[var(--ct-text)]'
                            : 'border-[var(--ct-border)] bg-[var(--ct-card)] text-[var(--ct-text-muted)]'
                        }`}
                      >
                        +{preset} USDT
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {purpose === 'stock_purchase' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[var(--ct-text-muted)]">
                      Select Crypto
                    </label>
                    <select
                      value={symbol}
                      onChange={(e) => setSymbol(e.target.value)}
                      className="w-full rounded-xl border border-[var(--ct-border-strong)] bg-[var(--ct-card)] px-3 py-2.5 text-sm font-semibold text-[var(--ct-text)] outline-none"
                    >
                      {stocks.map((s) => (
                        <option key={s.symbol} value={s.symbol}>
                          {s.symbol} — {formatInr(s.lastPrice)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[var(--ct-text-muted)]">
                      Quantity
                    </label>
                    <input
                      type="number"
                      step="any"
                      min={0.0001}
                      value={quantity}
                      onChange={(e) =>
                        setQuantity(Math.max(0.0001, Number(e.target.value)))
                      }
                      className="w-full rounded-xl border border-[var(--ct-border-strong)] bg-[var(--ct-card)] px-3 py-2 font-mono text-base font-bold text-[var(--ct-text)] outline-none"
                    />
                  </div>
                </div>
              )}

              {purpose === 'pro_subscription' && (
                <div className="rounded-2xl border border-[#FCD535]/40 bg-[#FCD535]/10 p-3.5 text-xs">
                  <div className="font-bold text-[var(--ct-text)]">
                    {BRAND_CONFIG.proPlanLabel} — {formatInr(BRAND_CONFIG.proPlanPriceInr)}
                  </div>
                  <div className="mt-0.5 text-[var(--ct-text-muted)]">
                    Multi-timeframe indicators, instant depth stream &amp; priority settlement.
                  </div>
                </div>
              )}

              {/* Payment Method Selector: Card (Visa/Mastercard), UPI, Bank Transfer */}
              <div>
                <div className="mb-2 text-xs font-bold text-[var(--ct-text-muted)]">
                  Select Payment Method
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'card', label: 'Visa / Mastercard', icon: CreditCard },
                    { id: 'upi', label: 'UPI', icon: Smartphone },
                    { id: 'bank', label: 'Bank Transfer', icon: Building2 },
                  ].map((m) => {
                    const Icon = m.icon;
                    const active = selectedGroup === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() =>
                          setSelectedGroup(m.id as 'card' | 'upi' | 'bank')
                        }
                        className={`flex flex-col items-center gap-1 rounded-xl border p-2.5 text-center text-[11px] font-bold transition ${
                          active
                            ? 'border-[#F0B90B] bg-[#FCD535]/15 text-[var(--ct-text)]'
                            : 'border-[var(--ct-border)] bg-[var(--ct-card)] text-[var(--ct-text-muted)]'
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                        <span>{m.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Card (Visa / Mastercard) Form */}
              {selectedGroup === 'card' && (
                <div className="space-y-2.5 rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-card)] p-3.5 text-xs">
                  <div className="flex items-center gap-2">
                    {[
                      { id: 'CARD_VISA', label: 'VISA' },
                      { id: 'CARD_MASTERCARD', label: 'Mastercard' },
                    ].map((brand) => (
                      <button
                        key={brand.id}
                        type="button"
                        onClick={() =>
                          setCardBrand(brand.id as 'CARD_VISA' | 'CARD_MASTERCARD')
                        }
                        className={`flex-1 rounded-lg border py-1.5 font-mono text-xs font-extrabold ${
                          cardBrand === brand.id
                            ? 'border-[#F0B90B] bg-[#FCD535] text-[#181A20]'
                            : 'border-[var(--ct-border)] bg-[var(--ct-surface)] text-[var(--ct-text-muted)]'
                        }`}
                      >
                        {brand.label}
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    value={cardHolder}
                    onChange={(e) => setCardHolder(e.target.value)}
                    placeholder="Cardholder Full Name"
                    className="w-full rounded-xl border border-[var(--ct-border)] bg-[var(--ct-surface)] px-3 py-2 outline-none"
                  />
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={19}
                    value={cardNumber}
                    onChange={(e) => setCardNumber(e.target.value)}
                    placeholder="Card Number (16 digits)"
                    className="w-full rounded-xl border border-[var(--ct-border)] bg-[var(--ct-surface)] px-3 py-2 font-mono outline-none"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      maxLength={5}
                      value={cardExpiry}
                      onChange={(e) => setCardExpiry(e.target.value)}
                      placeholder="MM/YY"
                      className="rounded-xl border border-[var(--ct-border)] bg-[var(--ct-surface)] px-3 py-2 font-mono outline-none"
                    />
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      value={cardCvv}
                      onChange={(e) => setCardCvv(e.target.value.replace(/\D/g, ''))}
                      placeholder="CVV"
                      className="rounded-xl border border-[var(--ct-border)] bg-[var(--ct-surface)] px-3 py-2 font-mono outline-none"
                    />
                  </div>
                </div>
              )}

              {/* UPI Form */}
              {selectedGroup === 'upi' && (
                <div className="space-y-3 rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-card)] p-3.5 text-xs">
                  <div className="flex items-center gap-3">
                    <QrCodeSvg value={upiUri} sizeClass="h-24 w-24 shrink-0" />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="text-[11px] text-[var(--ct-text-dim)]">
                        Pay to Treasury UPI ID:
                      </div>
                      <div className="truncate font-mono text-xs font-bold text-[var(--ct-text)]">
                        {adminUpi}
                      </div>
                      <a
                        href={upiUri}
                        className="inline-block rounded-lg bg-[#FCD535] px-2.5 py-1 text-[11px] font-bold text-[#181A20]"
                      >
                        Open UPI App
                      </a>
                    </div>
                  </div>
                  <input
                    type="text"
                    value={referenceNumber}
                    onChange={(e) => setReferenceNumber(e.target.value)}
                    placeholder="Enter 12-digit UPI Reference / UTR ID"
                    className="w-full rounded-xl border border-[var(--ct-border)] bg-[var(--ct-surface)] px-3 py-2 font-mono outline-none"
                  />
                </div>
              )}

              {/* Bank Transfer Form */}
              {selectedGroup === 'bank' && (
                <div className="space-y-2 rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-card)] p-3.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-[var(--ct-text-dim)]">Beneficiary</span>
                    <span className="font-bold text-[var(--ct-text)]">{adminLabel}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--ct-text-dim)]">Bank</span>
                    <span className="font-semibold text-[var(--ct-text)]">
                      {admin?.bankName || 'Configure ADMIN_BENEFICIARY_BANK'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--ct-text-dim)]">Account No.</span>
                    <span className="font-mono font-bold text-[var(--ct-text)]">
                      {admin?.accountNumber || 'Configure ADMIN_BENEFICIARY_ACCOUNT_NO'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--ct-text-dim)]">IFSC Code</span>
                    <span className="font-mono font-bold text-[var(--ct-text)]">
                      {admin?.ifscCode || 'Configure ADMIN_BENEFICIARY_IFSC'}
                    </span>
                  </div>
                  <input
                    type="text"
                    value={referenceNumber}
                    onChange={(e) => setReferenceNumber(e.target.value)}
                    placeholder="Enter IMPS / NEFT / RTGS Reference ID"
                    className="mt-1 w-full rounded-xl border border-[var(--ct-border)] bg-[var(--ct-surface)] px-3 py-2 font-mono outline-none"
                  />
                </div>
              )}

              {/* Real-Time Payment Email OTP Step-Up Confirmation */}
              <div className="space-y-2.5 rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-card)] p-3.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 font-bold text-[var(--ct-text)]">
                    <Mail className="h-3.5 w-3.5 text-[#F0B90B]" />
                    Real-Time Payment Email OTP
                  </span>
                  {payOtpToken && (
                    <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-[var(--ct-bull)]">
                      VERIFIED
                    </span>
                  )}
                </div>

                {!payOtpToken && (
                  <>
                    <div className="flex gap-2">
                      <input
                        type="email"
                        value={payOtpEmail || portfolio?.user?.email || ''}
                        onChange={(e) => setPayOtpEmail(e.target.value)}
                        placeholder="Confirm account email for OTP"
                        className="flex-1 rounded-xl border border-[var(--ct-border-strong)] bg-[var(--ct-surface)] px-3 py-2 text-xs text-[var(--ct-text)] outline-none"
                      />
                      <button
                        type="button"
                        disabled={payOtpBusy}
                        onClick={handleSendPaymentOtp}
                        className="rounded-xl bg-[#FCD535] px-3 py-2 font-bold text-[#181A20] hover:bg-[#F0B90B] disabled:opacity-50"
                      >
                        {payOtpBusy ? 'Sending...' : 'Send OTP'}
                      </button>
                    </div>
                    {payOtpSentTo && (
                      <div className="flex gap-2">
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={8}
                          value={payOtpInput}
                          onChange={(e) =>
                            setPayOtpInput(e.target.value.replace(/\D/g, ''))
                          }
                          placeholder={`OTP sent to ${payOtpSentTo}`}
                          className="flex-1 rounded-xl border border-[var(--ct-border-strong)] bg-[var(--ct-surface)] px-3 py-2 font-mono text-xs text-[var(--ct-text)] outline-none"
                        />
                        <button
                          type="button"
                          disabled={payOtpBusy || payOtpInput.length < 6}
                          onClick={handleVerifyPaymentOtp}
                          className="rounded-xl bg-[var(--ct-bull)] px-3 py-2 font-bold text-white disabled:opacity-50"
                        >
                          Verify
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>

              {errorMsg && (
                <div className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-[var(--ct-bear)]">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <button
                type="button"
                disabled={submitting || !payOtpToken}
                onClick={handleSubmitDirectPayment}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#FCD535] py-3.5 text-sm font-bold text-[#181A20] shadow-lg transition hover:bg-[#F0B90B] disabled:opacity-50"
              >
                <Lock className="h-4 w-4" />
                <span>
                  {submitting
                    ? 'Submitting Payment...'
                    : `Pay ${formatInr(effectiveAmount)} via ${selectedGroup === 'card' ? (cardBrand === 'CARD_VISA' ? 'Visa' : 'Mastercard') : selectedGroup === 'bank' ? 'Bank Transfer' : 'UPI'}`}
                </span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
