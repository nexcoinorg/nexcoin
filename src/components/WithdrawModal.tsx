'use client';

import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  BookUser,
  Check,
  CheckCircle2,
  ChevronDown,
  Mail,
  User,
  X,
} from 'lucide-react';
import { useMarket } from '@/components/MarketProvider';
import { formatInr } from '@/lib/format';
import type { WithdrawLimitsConfig } from '@/types/trading';

interface WithdrawModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

interface CryptoAssetOption {
  symbol: string;
  name: string;
  badgeText: string;
  badgeBg: string;
  networks: Array<{ code: string; label: string; placeholder: string }>;
}

const WITHDRAW_ASSETS: CryptoAssetOption[] = [
  {
    symbol: 'USDT',
    name: 'TetherUS',
    badgeText: '₮',
    badgeBg: 'bg-[#26A17B]',
    networks: [
      { code: 'TRC20', label: 'TRX — Tron (TRC20)', placeholder: 'Enter TRC20 Address (starts with T...)' },
      { code: 'BEP20', label: 'BSC — BNB Smart Chain (BEP20)', placeholder: 'Enter BEP20 Address (0x...)' },
      { code: 'ERC20', label: 'ETH — Ethereum (ERC20)', placeholder: 'Enter ERC20 Address (0x...)' },
      { code: 'POLYGON', label: 'MATIC — Polygon PoS', placeholder: 'Enter Polygon Address (0x...)' },
      { code: 'SOL', label: 'SOL — Solana', placeholder: 'Enter Solana Wallet Address' },
      { code: 'TON', label: 'TON — The Open Network', placeholder: 'Enter TON Wallet Address' },
    ],
  },
  {
    symbol: 'BTC',
    name: 'Bitcoin',
    badgeText: '₿',
    badgeBg: 'bg-[#F7931A]',
    networks: [
      { code: 'Bitcoin', label: 'BTC — Bitcoin Network', placeholder: 'Enter BTC Address (bc1... / 1... / 3...)' },
      { code: 'BEP20', label: 'BSC — BNB Smart Chain (BEP20)', placeholder: 'Enter BEP20 Address (0x...)' },
    ],
  },
  {
    symbol: 'ETH',
    name: 'Ethereum',
    badgeText: 'Ξ',
    badgeBg: 'bg-[#627EEA]',
    networks: [
      { code: 'ERC20', label: 'ETH — Ethereum (ERC20)', placeholder: 'Enter ETH Address (0x...)' },
      { code: 'Arbitrum', label: 'ARB — Arbitrum One', placeholder: 'Enter Arbitrum Address (0x...)' },
      { code: 'BEP20', label: 'BSC — BNB Smart Chain (BEP20)', placeholder: 'Enter BEP20 Address (0x...)' },
    ],
  },
  {
    symbol: 'SOL',
    name: 'Solana',
    badgeText: '◎',
    badgeBg: 'bg-[#9945FF]',
    networks: [
      { code: 'Solana', label: 'SOL — Solana Mainnet', placeholder: 'Enter Solana Wallet Address' },
    ],
  },
  {
    symbol: 'BNB',
    name: 'BNB',
    badgeText: '◆',
    badgeBg: 'bg-[#F3BA2F]',
    networks: [
      { code: 'BEP20', label: 'BSC — BNB Smart Chain (BEP20)', placeholder: 'Enter BEP20 Address (0x...)' },
      { code: 'ERC20', label: 'ETH — Ethereum (ERC20)', placeholder: 'Enter ERC20 Address (0x...)' },
    ],
  },
  {
    symbol: 'TON',
    name: 'Toncoin',
    badgeText: '💎',
    badgeBg: 'bg-[#0098EA]',
    networks: [
      { code: 'TON', label: 'TON — The Open Network', placeholder: 'Enter TON Wallet Address' },
    ],
  },
];

export function WithdrawModal({ open, onClose, onSuccess }: WithdrawModalProps) {
  const { portfolio, refreshPortfolio } = useMarket();
  const [limits, setLimits] = useState<WithdrawLimitsConfig>({
    minWithdrawUsdt: 200,
    maxWithdrawUsdt: 50000,
  });
  const [assetSymbol, setAssetSymbol] = useState<string>('USDT');
  const [assetMenuOpen, setAssetMenuOpen] = useState(false);
  const [withdrawType, setWithdrawType] = useState<'ADDRESS' | 'NEXCOIN_USER'>('ADDRESS');
  const [network, setNetwork] = useState<string>('');
  const [destination, setDestination] = useState('');
  const [amountInr, setAmountInr] = useState<number>(200);
  const [otpEmail, setOtpEmail] = useState('');
  const [otpSentTo, setOtpSentTo] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [otpToken, setOtpToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successRef, setSuccessRef] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    fetch('/api/withdrawals', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!active || !d?.limits) return;
        const nextLimits: WithdrawLimitsConfig = {
          minWithdrawUsdt: Number(d.limits.minWithdrawUsdt || 200),
          maxWithdrawUsdt: Number(d.limits.maxWithdrawUsdt || 50000),
        };
        setLimits(nextLimits);
        setAmountInr((prev) =>
          prev < nextLimits.minWithdrawUsdt ? nextLimits.minWithdrawUsdt : prev
        );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [open]);

  if (!open) return null;

  const selectedAsset =
    WITHDRAW_ASSETS.find((a) => a.symbol === assetSymbol) || WITHDRAW_ASSETS[0];
  const activeNetworkObj = selectedAsset.networks.find((n) => n.code === network);
  const available = portfolio?.wallet?.availableBalanceInr || 0;

  const trimmedDest = destination.trim();
  const isAddressValid =
    withdrawType === 'ADDRESS'
      ? Boolean(network) &&
        trimmedDest.length >= 16 &&
        !trimmedDest.includes('@') &&
        !/\s/.test(trimmedDest)
      : trimmedDest.length >= 4;

  const isAmountValid =
    Number.isFinite(amountInr) &&
    amountInr >= limits.minWithdrawUsdt &&
    amountInr <= limits.maxWithdrawUsdt &&
    amountInr <= available;

  const handleSelectAsset = (symbol: string) => {
    setAssetSymbol(symbol);
    setAssetMenuOpen(false);
    const nextAsset = WITHDRAW_ASSETS.find((a) => a.symbol === symbol);
    if (nextAsset && !nextAsset.networks.some((n) => n.code === network)) {
      setNetwork('');
    }
  };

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
          assetSymbol,
          network: withdrawType === 'ADDRESS' ? network : undefined,
          withdrawType,
          destination: trimmedDest,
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
        className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-3xl border border-[var(--ct-border-strong)] bg-[var(--ct-surface)] p-5 shadow-2xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-base font-extrabold text-[var(--ct-text)]">
              Withdraw Crypto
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
            <p className="leading-relaxed text-[var(--ct-text-muted)]">
              {formatInr(amountInr)} has been debited from your wallet for{' '}
              <strong>
                {withdrawType === 'ADDRESS'
                  ? `${assetSymbol} (${network})`
                  : `${assetSymbol} • NexCoin User`}
              </strong>{' '}
              transfer to <strong className="break-all font-mono">{trimmedDest}</strong>.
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
          <form onSubmit={handleSubmitWithdraw} className="space-y-4 text-xs">
            {errorMsg && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-[var(--ct-bear)]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Stepped Timeline matching Reference Crypto Withdraw UI */}
            <div className="relative space-y-5 pl-7">
              <div
                aria-hidden="true"
                className="absolute bottom-4 left-[9px] top-3 w-px bg-[var(--ct-border-strong)]"
              />

              {/* STEP 1: Select Asset */}
              <div className="relative">
                <span className="absolute -left-7 top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-[var(--ct-text)] text-[var(--ct-surface)]">
                  <Check className="h-3 w-3 stroke-[3]" />
                </span>
                <label className="mb-2 block text-sm font-extrabold text-[var(--ct-text)]">
                  Select Asset
                </label>

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setAssetMenuOpen((v) => !v)}
                    className="flex w-full items-center justify-between rounded-xl border border-[var(--ct-border-strong)] bg-[var(--ct-card)] px-3.5 py-2.5 text-left transition hover:border-[#FCD535]"
                  >
                    <span className="flex items-center gap-2.5">
                      <span
                        className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-extrabold text-white ${selectedAsset.badgeBg}`}
                      >
                        {selectedAsset.badgeText}
                      </span>
                      <span className="text-sm font-extrabold text-[var(--ct-text)]">
                        {selectedAsset.symbol}
                      </span>
                      <span className="text-xs font-medium text-[var(--ct-text-dim)]">
                        {selectedAsset.name}
                      </span>
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 text-[var(--ct-text-dim)] transition-transform ${
                        assetMenuOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {assetMenuOpen && (
                    <div className="absolute left-0 right-0 z-20 mt-1.5 overflow-hidden rounded-xl border border-[var(--ct-border-strong)] bg-[var(--ct-surface)] shadow-xl">
                      {WITHDRAW_ASSETS.map((asset) => (
                        <button
                          key={asset.symbol}
                          type="button"
                          onClick={() => handleSelectAsset(asset.symbol)}
                          className={`flex w-full items-center justify-between px-3.5 py-2.5 text-left transition hover:bg-[var(--ct-card)] ${
                            asset.symbol === assetSymbol ? 'bg-[#FCD535]/10' : ''
                          }`}
                        >
                          <span className="flex items-center gap-2.5">
                            <span
                              className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-extrabold text-white ${asset.badgeBg}`}
                            >
                              {asset.badgeText}
                            </span>
                            <span className="font-bold text-[var(--ct-text)]">
                              {asset.symbol}
                            </span>
                            <span className="text-[11px] text-[var(--ct-text-dim)]">
                              {asset.name}
                            </span>
                          </span>
                          {asset.symbol === assetSymbol && (
                            <Check className="h-3.5 w-3.5 text-[#D97706] dark:text-[#FCD535]" />
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* STEP 2: Withdraw to (Address | NexCoin user) */}
              <div className="relative">
                <span
                  className={`absolute -left-7 top-0.5 flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-extrabold ${
                    isAddressValid
                      ? 'bg-[var(--ct-text)] text-[var(--ct-surface)]'
                      : 'border border-[var(--ct-border-strong)] bg-[var(--ct-surface)] text-[var(--ct-text)]'
                  }`}
                >
                  {isAddressValid ? <Check className="h-3 w-3 stroke-[3]" /> : '2'}
                </span>
                <div className="mb-2 text-sm font-extrabold text-[var(--ct-text)]">
                  Withdraw to
                </div>

                {/* Underline Tabs matching reference Address | User */}
                <div className="mb-3 flex items-center gap-5 border-b border-[var(--ct-border)]">
                  <button
                    type="button"
                    onClick={() => {
                      setWithdrawType('ADDRESS');
                      setDestination('');
                      setErrorMsg(null);
                    }}
                    className={`relative pb-2 text-xs font-extrabold transition ${
                      withdrawType === 'ADDRESS'
                        ? 'text-[var(--ct-text)]'
                        : 'text-[var(--ct-text-dim)] hover:text-[var(--ct-text-muted)]'
                    }`}
                  >
                    Address
                    {withdrawType === 'ADDRESS' && (
                      <span className="absolute bottom-0 left-1/2 h-0.5 w-6 -translate-x-1/2 rounded-full bg-[#FCD535]" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setWithdrawType('NEXCOIN_USER');
                      setDestination('');
                      setNetwork('');
                      setErrorMsg(null);
                    }}
                    className={`relative pb-2 text-xs font-extrabold transition ${
                      withdrawType === 'NEXCOIN_USER'
                        ? 'text-[var(--ct-text)]'
                        : 'text-[var(--ct-text-dim)] hover:text-[var(--ct-text-muted)]'
                    }`}
                  >
                    NexCoin user
                    {withdrawType === 'NEXCOIN_USER' && (
                      <span className="absolute bottom-0 left-1/2 h-0.5 w-8 -translate-x-1/2 rounded-full bg-[#FCD535]" />
                    )}
                  </button>
                </div>

                {withdrawType === 'ADDRESS' ? (
                  <div className="space-y-2.5">
                    <div className="relative flex items-center">
                      <input
                        type="text"
                        required
                        value={destination}
                        onChange={(e) => setDestination(e.target.value)}
                        placeholder={
                          activeNetworkObj?.placeholder || 'Enter Address'
                        }
                        className="w-full rounded-xl border border-[var(--ct-border-strong)] bg-[var(--ct-card)] py-2.5 pl-3.5 pr-10 font-mono text-xs text-[var(--ct-text)] outline-none focus:border-[#FCD535]"
                      />
                      <BookUser className="pointer-events-none absolute right-3 h-4 w-4 text-[var(--ct-text-dim)]" />
                    </div>

                    <div className="relative">
                      <select
                        required
                        value={network}
                        onChange={(e) => setNetwork(e.target.value)}
                        className="w-full appearance-none rounded-xl border border-[var(--ct-border-strong)] bg-[var(--ct-card)] py-2.5 pl-3.5 pr-9 text-xs font-semibold text-[var(--ct-text)] outline-none focus:border-[#FCD535]"
                      >
                        <option value="">Select network</option>
                        {selectedAsset.networks.map((net) => (
                          <option key={net.code} value={net.code}>
                            {net.label}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ct-text-dim)]" />
                    </div>
                  </div>
                ) : (
                  <div className="relative flex items-center">
                    <input
                      type="text"
                      required
                      value={destination}
                      onChange={(e) => setDestination(e.target.value)}
                      placeholder="Enter NexCoin Email or User ID"
                      className="w-full rounded-xl border border-[var(--ct-border-strong)] bg-[var(--ct-card)] py-2.5 pl-3.5 pr-10 font-mono text-xs text-[var(--ct-text)] outline-none focus:border-[#FCD535]"
                    />
                    <User className="pointer-events-none absolute right-3 h-4 w-4 text-[var(--ct-text-dim)]" />
                  </div>
                )}
              </div>

              {/* STEP 3: Amount */}
              <div className="relative">
                <span
                  className={`absolute -left-7 top-0.5 flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-extrabold ${
                    isAmountValid
                      ? 'bg-[var(--ct-text)] text-[var(--ct-surface)]'
                      : 'border border-[var(--ct-border-strong)] bg-[var(--ct-surface)] text-[var(--ct-text-dim)]'
                  }`}
                >
                  {isAmountValid ? <Check className="h-3 w-3 stroke-[3]" /> : '3'}
                </span>
                <div className="mb-2 flex items-center justify-between">
                  <label className="text-sm font-extrabold text-[var(--ct-text)]">
                    Amount
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setAmountInr(
                        Math.max(
                          0,
                          Math.min(available, limits.maxWithdrawUsdt)
                        )
                      )
                    }
                    className="text-[11px] font-extrabold text-[#D97706] hover:underline dark:text-[#FCD535]"
                  >
                    Max
                  </button>
                </div>

                <div className="relative flex items-center">
                  <input
                    type="number"
                    min={limits.minWithdrawUsdt}
                    max={Math.min(
                      Math.max(limits.minWithdrawUsdt, available),
                      limits.maxWithdrawUsdt
                    )}
                    step="any"
                    value={amountInr}
                    onChange={(e) => setAmountInr(Number(e.target.value))}
                    className="w-full rounded-xl border border-[var(--ct-border-strong)] bg-[var(--ct-card)] py-2.5 pl-3.5 pr-16 font-mono text-sm font-bold text-[var(--ct-text)] outline-none focus:border-[#FCD535]"
                  />
                  <span className="pointer-events-none absolute right-3.5 font-mono text-xs font-extrabold text-[var(--ct-text-dim)]">
                    USDT
                  </span>
                </div>
                <div className="mt-1.5 flex items-center justify-between text-[11px] text-[var(--ct-text-dim)]">
                  <span>
                    Min {limits.minWithdrawUsdt.toFixed(2)} USDT • Max{' '}
                    {limits.maxWithdrawUsdt.toLocaleString('en-US')} USDT
                  </span>
                </div>
                {amountInr < limits.minWithdrawUsdt && (
                  <p className="mt-1 text-[11px] font-semibold text-[var(--ct-bear)]">
                    Minimum withdrawal is {limits.minWithdrawUsdt.toFixed(2)} USDT.
                  </p>
                )}
                {amountInr > limits.maxWithdrawUsdt && (
                  <p className="mt-1 text-[11px] font-semibold text-[var(--ct-bear)]">
                    Maximum withdrawal per request is{' '}
                    {limits.maxWithdrawUsdt.toLocaleString('en-US')} USDT.
                  </p>
                )}
                {amountInr > available && (
                  <p className="mt-1 text-[11px] font-semibold text-[var(--ct-bear)]">
                    Insufficient available balance ({formatInr(available)}).
                  </p>
                )}
              </div>
            </div>

            {/* Email OTP Authorization */}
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
              disabled={busy || !otpToken || !isAddressValid || !isAmountValid}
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
