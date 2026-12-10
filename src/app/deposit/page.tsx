'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Copy,
  FileText,
  HelpCircle,
  Loader2,
  Search,
  Wallet,
} from 'lucide-react';
import { useMarket } from '@/components/MarketProvider';
import { QrCodeSvg } from '@/components/QrCodeSvg';
import { formatInr } from '@/lib/format';

interface SelectableAsset {
  symbol: string;
  name: string;
  badgeColor: string;
  quantity: number;
  valueInr: number;
}

const COLORS = [
  'bg-amber-500',
  'bg-emerald-500',
  'bg-indigo-600',
  'bg-rose-500',
  'bg-cyan-600',
  'bg-violet-600',
];

function VerifyingDepositsBanner({
  deposits,
}: {
  deposits: Array<{
    id: string;
    paymentOrderId: string;
    amountInr: number;
    paymentChannel: string;
    metadata: Record<string, string | number | boolean | null>;
  }>;
}) {
  if (deposits.length === 0) return null;
  return (
    <div className="mt-4 space-y-2 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs">
      <div className="flex items-center gap-2 font-extrabold text-[var(--ct-amber)]">
        <Loader2 className="h-4 w-4 animate-spin" />
        <span>Verifying Payment Proof ({deposits.length})</span>
      </div>
      <p className="text-[11px] text-[var(--ct-text-muted)]">
        Waiting for Admin verification. Your payment will complete &amp; credit automatically right after Admin verifies it.
      </p>
      {deposits.map((tx) => (
        <div
          key={tx.id}
          className="flex items-center justify-between rounded-xl bg-[var(--ct-surface)] px-3 py-2 font-mono text-[11px]"
        >
          <span className="truncate text-[var(--ct-text)]">
            {tx.paymentOrderId} • {String(tx.metadata?.utr_reference || tx.paymentChannel)}
          </span>
          <span className="shrink-0 font-bold text-[var(--ct-amber)]">
            {formatInr(tx.amountInr)} • Verifying...
          </span>
        </div>
      ))}
    </div>
  );
}

export default function DepositPage() {
  const { stocks, portfolio, liveHoldings, openCheckout, refreshPortfolio } =
    useMarket();

  const [selectedAsset, setSelectedAsset] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [hideZero, setHideZero] = useState(false);

  // Step 2: UPI QR + UTR proof submission
  const [depositAmountInr, setDepositAmountInr] = useState<number>(200);
  const [utrReference, setUtrReference] = useState('');
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'verifying' | 'error';
    text: string;
  } | null>(null);

  const verifyingDeposits = useMemo(
    () => (portfolio?.transactions || []).filter((t) => t.status === 'created'),
    [portfolio?.transactions]
  );

  const adminAccount = portfolio?.adminAccount;
  const adminUpi = adminAccount?.upiId || '';
  const adminLabel = adminAccount?.accountLabel || 'NexCoin Master Treasury';

  const assets = useMemo<SelectableAsset[]>(() => {
    const holdingMap = new Map(liveHoldings.map((h) => [h.symbol, h]));
    const walletBal = portfolio?.wallet?.availableBalanceInr || 0;

    const list: SelectableAsset[] = [
      {
        symbol: 'USDT',
        name: 'Tether USD (Spot Wallet)',
        badgeColor: 'bg-[#0ECB81] text-white',
        quantity: walletBal,
        valueInr: walletBal,
      },
    ];

    const sortedStocks = [...stocks].sort((a, b) =>
      a.symbol.localeCompare(b.symbol)
    );
    sortedStocks.forEach((s, i) => {
      const h = holdingMap.get(s.symbol);
      list.push({
        symbol: s.symbol,
        name: s.name,
        badgeColor: `${COLORS[i % COLORS.length]} text-white`,
        quantity: h ? h.quantity : 0,
        valueInr: h ? h.currentValue : 0,
      });
    });

    return list;
  }, [stocks, liveHoldings, portfolio]);

  const filteredAssets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return assets.filter((a) => {
      if (hideZero && a.valueInr <= 0) return false;
      if (!q) return true;
      return (
        a.symbol.toLowerCase().includes(q) || a.name.toLowerCase().includes(q)
      );
    });
  }, [assets, search, hideZero]);

  const grouped = useMemo(() => {
    const map = new Map<string, SelectableAsset[]>();
    for (const item of filteredAssets) {
      const letter = item.symbol[0]?.toUpperCase() || '#';
      const arr = map.get(letter) || [];
      arr.push(item);
      map.set(letter, arr);
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [filteredAssets]);

  const letters = useMemo(() => grouped.map(([l]) => l), [grouped]);

  const activeObj = useMemo(
    () => assets.find((a) => a.symbol === selectedAsset) || assets[0],
    [assets, selectedAsset]
  );

  const upiUri = `upi://pay?pa=${encodeURIComponent(adminUpi)}&pn=${encodeURIComponent(adminLabel)}&am=${encodeURIComponent(String(Math.max(200, depositAmountInr)))}&cu=USDT`;

  if (!portfolio?.authenticated || !portfolio.user) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12">
        <div className="rounded-3xl border border-[var(--ct-border-strong)] bg-[var(--ct-surface)] p-8 text-center shadow-2xl sm:p-12">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FCD535]/15 text-[#F59E0B]">
            <Wallet className="h-7 w-7" />
          </div>
          <h1 className="mt-4 text-2xl font-extrabold tracking-tight text-[var(--ct-text)]">
            Sign In Required to Deposit USDT
          </h1>
          <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-[var(--ct-text-muted)]">
            Sign in with your verified account to view Card (Visa/Mastercard), UPI, and Bank Transfer deposit details and track Admin settlement verification.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              href="/auth/login"
              className="rounded-xl border border-[var(--ct-border-strong)] bg-[var(--ct-card)] px-6 py-3 text-xs font-bold text-[var(--ct-text)]"
            >
              Log In
            </Link>
            <Link
              href="/auth/signup"
              className="rounded-xl bg-[#FCD535] px-6 py-3 text-xs font-extrabold text-[#181A20] hover:bg-[#F0B90B]"
            >
              Create Account
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const handleCopyUpi = () => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(adminUpi).catch(() => { });
    }
    setCopiedUpi(true);
    setTimeout(() => setCopiedUpi(false), 1800);
  };

  const handleSubmitUtr = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!Number.isFinite(depositAmountInr) || depositAmountInr < 200 || depositAmountInr > 100000) {
      setFeedback({
        type: 'error',
        text: 'Minimum deposit is 200 USDT (maximum 100,000 USDT).',
      });
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/deposits/upi', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amountInr: depositAmountInr,
          utrReference,
          assetSymbol: activeObj?.symbol || 'USDT',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          type: 'error',
          text: data.error || 'Could not record UPI reference.',
        });
        return;
      }
      await refreshPortfolio();
      setUtrReference('');
      setFeedback({
        type: 'verifying',
        text:
          data.message ||
          'Verifying... Proof submitted cleanly. Payment will complete automatically after Admin verification.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Network error.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  // STEP 2: SELECTED ASSET / INR-DEPOSIT SCREEN (SCREENSHOT 4)
  if (selectedAsset) {
    const isUsdt = selectedAsset === 'USDT';
    return (
      <div className="mx-auto max-w-xl px-4 py-6 sm:py-8">
        <div className="rounded-3xl border border-[var(--ct-border-strong)] bg-[var(--ct-surface)] p-5 shadow-2xl sm:p-6">
          {/* Header */}
          <div className="mb-5 flex items-center justify-between">
            <button
              type="button"
              onClick={() => {
                setSelectedAsset(null);
                setFeedback(null);
              }}
              aria-label="Back to asset selector"
              className="rounded-xl p-1.5 text-[var(--ct-text)] hover:bg-[var(--ct-card)]"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-base font-extrabold text-[var(--ct-text)]">
              <span
                className={`flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-extrabold ${activeObj.badgeColor}`}
              >
                {activeObj.symbol.slice(0, 2)}
              </span>
              <span>{activeObj.symbol}-Deposit</span>
            </div>
            <div className="flex items-center gap-2">
              <Link
                href="/support?topic=deposit"
                aria-label="Deposit Help"
                className="rounded-xl p-1.5 text-[var(--ct-text-muted)] hover:bg-[var(--ct-card)]"
              >
                <HelpCircle className="h-4 w-4" />
              </Link>
              <Link
                href="/dashboard#admin-ledger"
                aria-label="Deposit History"
                className="rounded-xl p-1.5 text-[var(--ct-text-muted)] hover:bg-[var(--ct-card)]"
              >
                <FileText className="h-4 w-4" />
              </Link>
            </div>
          </div>

          {/* Network Bar */}
          <div className="mb-5 rounded-xl bg-[var(--ct-card)] px-4 py-2.5 text-center text-xs font-semibold text-[var(--ct-text-muted)]">
            Network:{' '}
            <strong className="text-[var(--ct-text)]">
              {isUsdt ? 'USDT (TRC20 / Card / UPI / Bank)' : `Spot Crypto (${activeObj.symbol}/USDT)`}
            </strong>
          </div>

          {/* Center Treasury QR + Mobile UPI App Intent Deep Link */}
          <div className="flex flex-col items-center gap-3">
            <QrCodeSvg value={upiUri} sizeClass="h-48 w-48" label="NexCoin Treasury Deposit QR" />
            <a
              href={upiUri}
              className="inline-flex items-center justify-center gap-2 rounded-full border border-[#FCD535]/60 bg-[#FCD535]/15 px-4 py-2 text-xs font-extrabold text-[var(--ct-text)] hover:bg-[#FCD535]/25"
            >
              Pay {Math.max(200, depositAmountInr)} USDT via UPI App
            </a>
          </div>

          {/* Beneficiary UPI Handle Box */}
          <div className="mt-5 rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-card)] p-4">
            <div className="text-[11px] font-semibold text-[var(--ct-text-dim)]">
              Treasury UPI Handle ({adminLabel}) &gt;
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-3">
              <span className="truncate font-mono text-sm font-bold text-[var(--ct-text)]">
                {adminUpi}
              </span>
              <button
                type="button"
                onClick={handleCopyUpi}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[var(--ct-border)] bg-[var(--ct-surface)] px-2.5 py-1.5 text-xs font-bold text-[var(--ct-text)] hover:border-[#FCD535]"
              >
                {copiedUpi ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[var(--ct-bull)]" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Settlement Breakdown Rows */}
          <div className="mt-4 space-y-2.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[var(--ct-text-dim)]">Minimum Deposit Amount</span>
              <span className="font-mono font-bold text-[var(--ct-text)]">
                200.00 USDT
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[var(--ct-text-dim)]">Route Deposits To</span>
              <Link
                href="/dashboard"
                className="font-bold text-[var(--ct-text)] hover:underline"
              >
                Trading Wallet &gt;
              </Link>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[var(--ct-text-dim)]">Deposit Arrival</span>
              <span className="font-bold text-[var(--ct-bull)]">
                UPI QR / Card / Bank Transfer
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[var(--ct-text-dim)]">Withdrawal Unlocked</span>
              <span className="font-bold text-[var(--ct-text)]">
                KYC Level 2 Verified
              </span>
            </div>
          </div>

          {/* Amber Notice Box */}
          <div className="mt-5">
            <div className="mb-2 text-xs font-extrabold text-[var(--ct-text)]">
              Transaction Details
            </div>
            <div className="flex items-start gap-2.5 rounded-2xl border border-[#FCD535]/40 bg-[#FCD535]/10 p-3.5 text-xs leading-relaxed text-[var(--ct-text-muted)]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706] dark:text-[#FCD535]" />
              <span>
                If your UPI deposit is not credited within 10 minutes, paste the 12-digit{' '}
                <strong>UPI Reference (UTR)</strong> below and tap <strong>Paid</strong>. Or pay directly below via{' '}
                <strong>Card (Visa/Mastercard), UPI, or Bank Transfer</strong>.
              </span>
            </div>
          </div>

          {feedback && (
            <div
              className={`mt-4 flex items-start gap-2 rounded-xl border p-3 text-xs ${
                feedback.type === 'verifying'
                  ? 'border-amber-500/40 bg-amber-500/10 text-[var(--ct-amber)]'
                  : 'border-rose-500/30 bg-rose-500/10 text-[var(--ct-bear)]'
              }`}
            >
              {feedback.type === 'verifying' ? (
                <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin" />
              ) : (
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          <VerifyingDepositsBanner deposits={verifyingDeposits} />

          {/* Amount + UTR Reference Form */}
          <form onSubmit={handleSubmitUtr} className="mt-4 space-y-3">
            <div>
              <label className="mb-1 flex items-center justify-between text-xs font-semibold text-[var(--ct-text-dim)]">
                <span>Amount (USDT)</span>
                <span className="font-mono text-[11px] font-bold">Min 200 USDT</span>
              </label>
              <input
                type="number"
                min={200}
                max={100000}
                step="any"
                required
                value={depositAmountInr}
                onChange={(e) => setDepositAmountInr(Number(e.target.value))}
                className="w-full rounded-xl border border-[var(--ct-border-strong)] bg-[var(--ct-card)] px-3.5 py-2.5 font-mono text-sm font-bold text-[var(--ct-text)] outline-none focus:border-[#FCD535]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ct-text-dim)]">
                Reference Number / Tx Hash / UTR
              </label>
              <input
                type="text"
                value={utrReference}
                onChange={(e) => setUtrReference(e.target.value)}
                placeholder="Enter Reference ID / Tx Hash / 12-digit UTR"
                className="w-full rounded-xl border border-[var(--ct-border-strong)] bg-[var(--ct-card)] px-3.5 py-2.5 font-mono text-xs text-[var(--ct-text)] outline-none focus:border-[#FCD535]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  setSelectedAsset(null);
                  setUtrReference('');
                }}
                className="rounded-full border border-[var(--ct-border-strong)] bg-[var(--ct-surface)] py-3 text-xs font-bold text-[var(--ct-text)] hover:bg-[var(--ct-card)]"
              >
                Cancel Paid
              </button>
              <button
                type="submit"
                disabled={submitting || utrReference.trim().length < 6}
                className="rounded-full bg-[#FCD535] py-3 text-xs font-extrabold text-[#181A20] shadow-sm hover:bg-[#F0B90B] disabled:opacity-50"
              >
                {submitting ? 'Submitting...' : 'Paid (Submit UTR)'}
              </button>
            </div>
          </form>

          <button
            type="button"
            onClick={() =>
              isUsdt
                ? openCheckout({
                    purpose: 'deposit',
                    amountInr: Math.max(200, depositAmountInr),
                  })
                : openCheckout({
                    purpose: 'stock_purchase',
                    symbol: activeObj.symbol,
                    quantity: 1,
                  })
            }
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 py-3 text-xs font-extrabold text-[var(--ct-bull)] hover:bg-emerald-500/20"
          >
            <Wallet className="h-4 w-4" />
            {isUsdt
              ? `Buy via Card (Visa/Mastercard), UPI or Bank (${formatInr(Math.max(200, depositAmountInr))})`
              : `Buy ${activeObj.symbol} via Card, UPI or Bank`}
          </button>
        </div>
      </div>
    );
  }

  // STEP 1: SELECT ASSET / DEPOSIT INSTRUMENT (SCREENSHOT 3)
  return (
    <div className="mx-auto max-w-2xl px-4 py-6 sm:py-8">
      <div className="rounded-3xl border border-[var(--ct-border-strong)] bg-[var(--ct-surface)] p-5 shadow-2xl sm:p-6">
        <div className="mb-4 flex items-center justify-between">
          <Link
            href="/dashboard"
            aria-label="Back to Portfolio"
            className="rounded-xl p-1.5 text-[var(--ct-text)] hover:bg-[var(--ct-card)]"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <h1 className="text-base font-extrabold text-[var(--ct-text)]">
            Select Asset
          </h1>
          <div className="flex items-center gap-2">
            <Link
              href="/support?topic=deposit"
              className="rounded-xl p-1.5 text-[var(--ct-text-muted)] hover:bg-[var(--ct-card)]"
            >
              <HelpCircle className="h-4 w-4" />
            </Link>
            <Link
              href="/dashboard#admin-ledger"
              className="rounded-xl p-1.5 text-[var(--ct-text-muted)] hover:bg-[var(--ct-card)]"
            >
              <FileText className="h-4 w-4" />
            </Link>
          </div>
        </div>

        {/* Search Input */}
        <div className="flex items-center gap-2 rounded-full border border-[var(--ct-border)] bg-[var(--ct-card)] px-4 py-2.5 text-sm focus-within:border-[#FCD535]">
          <Search className="h-4 w-4 text-[var(--ct-text-dim)]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search USDT, BTC, ETH, SOL, TON..."
            className="w-full bg-transparent text-xs text-[var(--ct-text)] placeholder-[var(--ct-text-dim)] outline-none"
          />
        </div>

        {/* Hide Zero Balances Filter */}
        <label className="mt-3 flex cursor-pointer items-center gap-2 text-xs font-semibold text-[var(--ct-text-muted)]">
          <input
            type="checkbox"
            checked={hideZero}
            onChange={(e) => setHideZero(e.target.checked)}
            className="h-4 w-4 rounded border-[var(--ct-border)] accent-[#FCD535]"
          />
          <span>Hide zero balances</span>
        </label>

        <VerifyingDepositsBanner deposits={verifyingDeposits} />

        {/* Alphabetical Asset List + Right A-Z Index Rail */}
        <div className="relative mt-4 flex gap-2">
          <div className="flex-1 space-y-4">
            {grouped.length === 0 ? (
              <div className="py-12 text-center text-xs text-[var(--ct-text-muted)]">
                No matching assets with current filter.
              </div>
            ) : (
              grouped.map(([letter, items]) => (
                <div key={letter} id={`asset-group-${letter}`}>
                  <div className="rounded-lg bg-[var(--ct-card)] px-3 py-1 font-mono text-[11px] font-bold text-[var(--ct-text-dim)]">
                    {letter}
                  </div>
                  <div className="divide-y divide-[var(--ct-border)]">
                    {items.map((item) => (
                      <button
                        key={item.symbol}
                        type="button"
                        onClick={() => setSelectedAsset(item.symbol)}
                        className="flex w-full items-center justify-between px-2 py-3 text-left transition hover:bg-[var(--ct-card)]"
                      >
                        <div className="flex items-center gap-3">
                          <span
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${item.badgeColor}`}
                          >
                            {item.symbol.slice(0, 2)}
                          </span>
                          <div>
                            <div className="text-sm font-extrabold text-[var(--ct-text)]">
                              {item.symbol}
                            </div>
                            <div className="max-w-[190px] truncate text-[11px] text-[var(--ct-text-dim)]">
                              {item.name}
                            </div>
                          </div>
                        </div>

                        <div className="text-right font-mono tabular-nums">
                          <div className="text-xs font-bold text-[var(--ct-text)]">
                            {item.symbol === 'USDT'
                              ? item.quantity.toFixed(2)
                              : item.quantity}
                          </div>
                          <div className="text-[11px] text-[var(--ct-text-dim)]">
                            ≈ {formatInr(item.valueInr)}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Compact A-Z Jump Index */}
          <div className="hidden flex-col items-center justify-center gap-1 pr-1 font-mono text-[10px] font-bold text-[var(--ct-text-dim)] sm:flex">
            {letters.map((l) => (
              <a
                key={l}
                href={`#asset-group-${l}`}
                className="hover:text-[var(--ct-text)]"
              >
                {l}
              </a>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
