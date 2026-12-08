'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowUpRight,
  Bell,
  CalendarCheck2,
  Check,
  CheckCircle2,
  ChevronDown,
  CreditCard,
  Crown,
  Eye,
  EyeOff,
  Headphones,
  Layers,
  Lock,
  Plus,
  QrCode,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  UserCheck,
  X,
} from 'lucide-react';
import { useMarket } from '@/components/MarketProvider';
import { PaymentMethodSheet } from '@/components/PaymentMethodSheet';
import { WithdrawModal } from '@/components/WithdrawModal';
import { BRAND_CONFIG } from '@/config/brand';
import {
  formatCryptoPrice,
  formatDisplayCurrency,
  formatInr,
  formatSignedInr,
  formatSignedPct,
  type DisplayCurrency,
} from '@/lib/format';
import type { WatchlistColor, WithdrawalRequestRecord } from '@/types/trading';

const TAG_BORDER: Record<WatchlistColor, string> = {
  emerald: 'border-l-4 border-l-emerald-400',
  indigo: 'border-l-4 border-l-indigo-400',
  amber: 'border-l-4 border-l-amber-400',
  rose: 'border-l-4 border-l-rose-400',
};

export default function DashboardPage() {
  const {
    stocks,
    portfolio,
    liveHoldings,
    portfolioSummary,
    streamStatus,
    toggleWatchlist,
    openCheckout,
  } = useMarket();

  const [activityTab, setActivityTab] = useState<'orders' | 'transactions' | 'withdrawals'>('orders');
  const [hideBalances, setHideBalances] = useState(false);
  const [displayCurrency, setDisplayCurrency] = useState<DisplayCurrency>('USDT');
  const [currencySheetOpen, setCurrencySheetOpen] = useState(false);
  const [paymentSheetOpen, setPaymentSheetOpen] = useState(false);
  const [withdrawModalOpen, setWithdrawModalOpen] = useState(false);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRequestRecord[]>([]);
  const [marketPulseTab, setMarketPulseTab] = useState<
    'favorites' | 'hot' | 'new' | 'gainers' | 'losers'
  >('hot');
  const [pulseSegment, setPulseSegment] = useState<'all' | 'SPOT' | 'ALPHA'>('all');
  const [checkInToast, setCheckInToast] = useState<string | null>(null);
  const [checkInBusy, setCheckInBusy] = useState(false);

  const reloadWithdrawals = () => {
    fetch('/api/withdrawals', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.withdrawals) setWithdrawals(d.withdrawals);
      })
      .catch(() => {});
  };

  useEffect(() => {
    let active = true;
    fetch('/api/withdrawals', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && d?.withdrawals) {
          setWithdrawals(d.withdrawals);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [portfolio?.user?.id]);

  const stockMap = useMemo(
    () => new Map(stocks.map((s) => [s.symbol, s])),
    [stocks]
  );

  const pulseStocks = useMemo(() => {
    const basePool =
      pulseSegment === 'all'
        ? stocks
        : stocks.filter((s) => s.segment === pulseSegment);
    const list = basePool.length > 0 ? basePool : stocks;
    const watchSet = new Set((portfolio?.watchlist || []).map((w) => w.symbol));
    if (marketPulseTab === 'favorites') {
      const favs = list.filter((s) => watchSet.has(s.symbol));
      return (favs.length > 0 ? favs : list).slice(0, 5);
    }
    if (marketPulseTab === 'gainers') {
      return [...list].sort((a, b) => b.changePct - a.changePct).slice(0, 5);
    }
    if (marketPulseTab === 'losers') {
      return [...list].sort((a, b) => a.changePct - b.changePct).slice(0, 5);
    }
    if (marketPulseTab === 'new') {
      return list.filter((s) => s.segment === 'ALPHA').concat(list).slice(0, 5);
    }
    return [...list].sort((a, b) => b.volume - a.volume).slice(0, 5);
  }, [stocks, marketPulseTab, pulseSegment, portfolio]);

  const handleDailyCheckIn = async () => {
    setCheckInBusy(true);
    setCheckInToast(null);
    try {
      const res = await fetch('/api/earn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'checkin' }),
      });
      const data = await res.json();
      if (res.ok && data.checkIn) {
        setCheckInToast(
          `Checked in! Streak: ${data.checkIn.streak} day(s) • ${data.checkIn.points} Reward Pts`
        );
      }
    } finally {
      setCheckInBusy(false);
    }
  };

  if (!portfolio?.authenticated || !portfolio.user) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16">
        <div className="rounded-3xl border border-[var(--ct-border-strong)] bg-[var(--ct-surface)] p-8 text-center shadow-2xl sm:p-12">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-500/15 text-[var(--ct-accent)]">
            <UserCheck className="h-7 w-7" />
          </div>
          <h1 className="mt-4 text-2xl font-extrabold tracking-tight text-[var(--ct-text)]">
            Sign In to Access Your Portfolio
          </h1>
          <p className="mx-auto mt-2 max-w-md text-sm text-[var(--ct-text-muted)]">
            View your live holdings, available margin balance, color-tagged watchlists, order book, and Card / UPI / Bank settlement history.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              href="/auth/login"
              className="rounded-xl border border-[var(--ct-border-strong)] bg-[var(--ct-card)] px-6 py-3 text-sm font-bold text-[var(--ct-text)] transition hover:border-[var(--ct-accent)]"
            >
              Log In
            </Link>
            <Link
              href="/auth/signup"
              className="inline-flex items-center gap-2 rounded-xl bg-[#FCD535] px-6 py-3 text-sm font-bold text-[#181A20] shadow-sm transition hover:bg-[#F0B90B]"
            >
              Open Trading Account
              <ArrowUpRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const netWorth =
    (portfolio.wallet?.availableBalanceInr || 0) + portfolioSummary.currentTotal;
  const btcPrice = stockMap.get('BTC')?.lastPrice || 0;
  const initials =
    portfolio.user.fullName
      .trim()
      .split(/\s+/)
      .map((w) => w[0]?.toUpperCase() || '')
      .join('')
      .slice(0, 2) || 'NX';

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-6 sm:py-8">
      <PaymentMethodSheet
        open={paymentSheetOpen}
        onClose={() => setPaymentSheetOpen(false)}
      />
      <WithdrawModal
        open={withdrawModalOpen}
        onClose={() => setWithdrawModalOpen(false)}
        onSuccess={reloadWithdrawals}
      />

      {/* POST-VERIFICATION BIEXC-STYLE MOBILE & DESKTOP HUB */}
      <section className="rounded-3xl border border-[var(--ct-border-strong)] bg-[var(--ct-surface)] p-5 shadow-xl sm:p-6">
        {/* Top Utility Strip (Avatar + Search + QR + Profile + Support Bell) */}
        <div className="flex items-center justify-between gap-3 pb-5">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#181A20] text-xs font-extrabold text-[#FCD535]">
              {initials}
            </div>
            <Link
              href="/markets"
              className="flex min-w-0 flex-1 items-center gap-2 rounded-full border border-[var(--ct-border)] bg-[var(--ct-card)] px-3.5 py-2 text-xs text-[var(--ct-text-dim)] transition hover:border-[var(--ct-border-strong)]"
            >
              <Search className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate font-semibold text-[var(--ct-text-muted)]">
                TON/USDT • BTC • ETH • SOL...
              </span>
            </Link>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <Link
              href="/deposit"
              title="QR Deposit"
              aria-label="QR Deposit"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--ct-border)] bg-[var(--ct-card)] text-[var(--ct-text)] hover:border-[#FCD535]"
            >
              <QrCode className="h-4 w-4" />
            </Link>
            <Link
              href="/auth/verify"
              title="KYC Verification"
              aria-label="KYC Verification"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--ct-border)] bg-[var(--ct-card)] text-[var(--ct-text)] hover:border-[#FCD535]"
            >
              <UserCheck className="h-4 w-4 text-[var(--ct-bull)]" />
            </Link>
            <Link
              href="/support"
              title="Customer Support"
              aria-label="Customer Support"
              className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--ct-border)] bg-[var(--ct-card)] text-[var(--ct-text)] hover:border-[#FCD535]"
            >
              <Bell className="h-4 w-4" />
              <span className="absolute -right-1 -top-1 rounded-full bg-[#F6465D] px-1 text-[9px] font-bold text-white">
                {portfolio.orders.length + portfolio.transactions.length || 1}
              </span>
            </Link>
          </div>
        </div>

        {/* Total Assets Balance & Dual Primary CTAs */}
        <div className="grid gap-6 lg:grid-cols-12 lg:items-center">
          <div className="space-y-4 lg:col-span-6">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--ct-text-dim)]">
                <span>Total Assets</span>
                <button
                  type="button"
                  onClick={() => setHideBalances((v) => !v)}
                  aria-label="Toggle asset visibility"
                  className="rounded p-0.5 text-[var(--ct-text-muted)] hover:text-[var(--ct-text)]"
                >
                  {hideBalances ? (
                    <EyeOff className="h-3.5 w-3.5" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" />
                  )}
                </button>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                    portfolio.user.kycStatus === 'verified'
                      ? 'bg-emerald-500/15 text-[var(--ct-bull)]'
                      : 'bg-amber-500/15 text-[var(--ct-amber)]'
                  }`}
                >
                  <CheckCircle2 className="h-3 w-3" />
                  {portfolio.user.kycStatus === 'verified' ? 'Level 2 Verified' : portfolio.user.kycStatus}
                </span>
              </div>

              <div className="mt-1 flex items-baseline gap-2">
                <span className="font-mono text-4xl font-extrabold tracking-tight tabular-nums text-[var(--ct-text)]">
                  {hideBalances
                    ? '••••••'
                    : formatDisplayCurrency(netWorth, displayCurrency, btcPrice)}
                </span>
                <button
                  type="button"
                  onClick={() => setCurrencySheetOpen(true)}
                  className="inline-flex items-center gap-1 rounded-lg px-1.5 py-0.5 text-xs font-bold text-[var(--ct-text-dim)] hover:bg-[var(--ct-card)] hover:text-[var(--ct-text)]"
                >
                  {displayCurrency} ▾
                </button>
              </div>

              <div
                className={`mt-1 font-mono text-xs font-semibold ${
                  portfolioSummary.dayPnl >= 0
                    ? 'text-[var(--ct-bull)]'
                    : 'text-[var(--ct-bear)]'
                }`}
              >
                Today&apos;s P&amp;L{' '}
                {hideBalances
                  ? '••••'
                  : `${portfolioSummary.dayPnl >= 0 ? '+' : '-'}${Math.abs(portfolioSummary.dayPnl).toFixed(2)} USD`}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setPaymentSheetOpen(true)}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#FCD535] px-5 py-3 text-xs font-extrabold text-[#181A20] shadow-sm transition hover:bg-[#F0B90B] sm:flex-none"
              >
                <Plus className="h-4 w-4" />
                Deposit crypto
              </button>
              <Link
                href="/p2p"
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full border border-[var(--ct-border-strong)] bg-[var(--ct-card)] px-4 py-3 text-xs font-bold text-[var(--ct-text)] transition hover:border-[#FCD535] sm:flex-none"
              >
                P2P trading
              </Link>
              <button
                type="button"
                onClick={() => setWithdrawModalOpen(true)}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full border border-[var(--ct-border-strong)] bg-[var(--ct-card)] px-4 py-3 text-xs font-bold text-[var(--ct-text)] transition hover:border-[#FCD535] sm:flex-none"
              >
                Withdraw
              </button>
              <Link
                href="/trade"
                className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--ct-border)] bg-[var(--ct-card)] text-[var(--ct-text-muted)] hover:text-[var(--ct-text)]"
                title="Open Web Terminal"
              >
                <ChevronDown className="h-4 w-4 -rotate-90" />
              </Link>
            </div>

            {/* 4-Icon Quick Shortcuts (Screenshot 2 / Crypto Hub) */}
            <div className="grid grid-cols-4 gap-2 pt-2">
              <button
                type="button"
                onClick={() => openCheckout({ purpose: 'stock_purchase', symbol: 'BTC', quantity: 0.01 })}
                className="flex flex-col items-center gap-1.5 rounded-2xl border border-transparent bg-[var(--ct-card)] p-2.5 text-center transition hover:border-[var(--ct-border)]"
              >
                <CreditCard className="h-5 w-5 text-[var(--ct-text)]" />
                <span className="text-[11px] font-semibold text-[var(--ct-text-muted)]">
                  Buy Crypto
                </span>
              </button>

              <button
                type="button"
                disabled={checkInBusy}
                onClick={handleDailyCheckIn}
                className="flex flex-col items-center gap-1.5 rounded-2xl border border-transparent bg-[var(--ct-card)] p-2.5 text-center transition hover:border-[var(--ct-border)]"
              >
                <CalendarCheck2 className="h-5 w-5 text-[#F0B90B]" />
                <span className="text-[11px] font-semibold text-[var(--ct-text-muted)]">
                  Check-In
                </span>
              </button>

              <Link
                href="/earn"
                className="flex flex-col items-center gap-1.5 rounded-2xl border border-transparent bg-[var(--ct-card)] p-2.5 text-center transition hover:border-[var(--ct-border)]"
              >
                <Layers className="h-5 w-5 text-[var(--ct-bull)]" />
                <span className="text-[11px] font-semibold text-[var(--ct-text-muted)]">
                  Launchpool
                </span>
              </Link>

              <Link
                href="/support"
                className="flex flex-col items-center gap-1.5 rounded-2xl border border-transparent bg-[var(--ct-card)] p-2.5 text-center transition hover:border-[var(--ct-border)]"
              >
                <Headphones className="h-5 w-5 text-[var(--ct-brand-indigo)]" />
                <span className="text-[11px] font-semibold text-[var(--ct-text-muted)]">
                  Support
                </span>
              </Link>
            </div>

            {checkInToast && (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-[var(--ct-bull)]">
                {checkInToast}
              </div>
            )}
          </div>

          {/* Right Promo Launchpool Card + Market Pulse Tabs */}
          <div className="space-y-4 lg:col-span-6">
            <Link
              href="/earn"
              className="flex items-center justify-between gap-4 rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-card)] p-4 transition hover:border-[#FCD535]"
            >
              <div className="flex items-center gap-3.5">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/15 text-[var(--ct-bull)]">
                  <Sparkles className="h-6 w-6" />
                </div>
                <div>
                  <div className="text-[11px] font-bold text-[var(--ct-text-dim)]">
                    NexCoin Launchpool
                  </div>
                  <div className="text-sm font-extrabold text-[var(--ct-text)]">
                    Stake USDT &amp; farm new tokens daily
                  </div>
                </div>
              </div>
              <span className="shrink-0 rounded-full border border-[var(--ct-border)] bg-[var(--ct-surface)] px-2.5 py-1 font-mono text-[10px] font-bold text-[var(--ct-bull)]">
                Up to 11.8%
              </span>
            </Link>

            <div className="rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-card)] p-3.5">
              <div className="mb-2 flex items-center gap-3 overflow-x-auto border-b border-[var(--ct-border)] pb-2 text-xs">
                {(
                  [
                    { id: 'favorites', label: 'Favorites' },
                    { id: 'hot', label: 'Hot' },
                    { id: 'new', label: 'New' },
                    { id: 'gainers', label: 'Gainers' },
                    { id: 'losers', label: 'Losers' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setMarketPulseTab(t.id)}
                    className={`shrink-0 pb-1 font-bold transition ${
                      marketPulseTab === t.id
                        ? 'border-b-2 border-[#FCD535] text-[var(--ct-text)]'
                        : 'text-[var(--ct-text-dim)] hover:text-[var(--ct-text)]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="mb-2.5 flex gap-1.5 text-[10px] font-bold">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'SPOT', label: 'Spot' },
                    { id: 'ALPHA', label: 'Alpha' },
                  ] as const
                ).map((seg) => (
                  <button
                    key={seg.id}
                    type="button"
                    onClick={() => setPulseSegment(seg.id)}
                    className={`rounded-md px-2 py-0.5 ${
                      pulseSegment === seg.id
                        ? 'bg-[var(--ct-surface)] text-[var(--ct-text)] shadow-xs'
                        : 'text-[var(--ct-text-dim)]'
                    }`}
                  >
                    {seg.label}
                  </button>
                ))}
              </div>

              <div className="space-y-1.5">
                {pulseStocks.map((s) => {
                  const up = s.change >= 0;
                  return (
                    <Link
                      key={s.symbol}
                      href={`/trade?symbol=${s.symbol}`}
                      className="flex items-center justify-between rounded-xl px-2 py-1.5 text-xs transition hover:bg-[var(--ct-surface)]"
                    >
                      <div>
                        <span className="font-bold text-[var(--ct-text)]">{s.symbol}/USDT</span>
                        <span className="ml-2 text-[10px] text-[var(--ct-text-dim)]">
                          {s.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 font-mono tabular-nums">
                        <span className="font-bold text-[var(--ct-text)]">
                          {formatCryptoPrice(s.lastPrice)}
                        </span>
                        <span
                          className={`w-16 rounded-md px-1.5 py-0.5 text-center text-[11px] font-bold ${
                            up
                              ? 'bg-emerald-500/15 text-[var(--ct-bull)]'
                              : 'bg-rose-500/15 text-[var(--ct-bear)]'
                          }`}
                        >
                          {formatSignedPct(s.changePct)}
                        </span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Top User & Status Banner */}
      <div className="flex flex-col justify-between gap-4 rounded-3xl border border-[var(--ct-border-strong)] bg-[var(--ct-surface)] p-6 md:flex-row md:items-center">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-extrabold tracking-tight text-[var(--ct-text)]">
              {portfolio.user.fullName}’s Portfolio
            </h1>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                portfolio.user.kycStatus === 'verified'
                  ? 'bg-emerald-500/15 text-[var(--ct-bull)]'
                  : 'bg-amber-500/15 text-[var(--ct-amber)]'
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              KYC: {portfolio.user.kycStatus}
            </span>
            {portfolio.user.planTier === 'pro' && (
              <span className="inline-flex items-center gap-1 rounded-full bg-indigo-500/20 px-2.5 py-0.5 text-[11px] font-bold text-[var(--ct-accent)]">
                <Crown className="h-3.5 w-3.5" />
                PRO TERMINAL
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--ct-text-muted)]">
            <span className="inline-flex items-center gap-1">
              <Activity className="h-3.5 w-3.5 text-[var(--ct-bull)]" />
              Feed:{' '}
              <strong className="font-mono text-[var(--ct-bull)]">
                {streamStatus === 'live-ws'
                  ? 'Real-Time WS'
                  : streamStatus === 'live-sse'
                    ? 'Crypto Live SSE'
                    : 'Active'}
              </strong>
            </span>
            <span>
              PAN: <strong className="font-mono">{portfolio.user.panMasked || 'Pending KYC'}</strong>
            </span>
            {portfolio.user.bankMasked && (
              <span>
                Bank: <strong className="font-mono">{portfolio.user.bankMasked}</strong>
              </span>
            )}
            {portfolio.kycVerification && (
              <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--ct-bull)]">
                Face Match {portfolio.kycVerification.faceMatchScore}% • Liveness{' '}
                {portfolio.kycVerification.livenessScore}%
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => openCheckout({ purpose: 'deposit', amountInr: 100 })}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--ct-bull)] px-4 py-2.5 text-xs font-bold text-slate-950 transition hover:opacity-90"
          >
            <Plus className="h-4 w-4" />
            Deposit USDT
          </button>
          {portfolio.user.planTier !== 'pro' && (
            <button
              type="button"
              onClick={() => openCheckout({ purpose: 'pro_subscription' })}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-xs font-bold text-[var(--ct-amber)]"
            >
              <Crown className="h-4 w-4" />
              Upgrade Pro ({BRAND_CONFIG.proPlanPriceInr} USDT)
            </button>
          )}
          <Link
            href="/auth/verify"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--ct-border)] bg-[var(--ct-card)] px-4 py-2.5 text-xs font-semibold text-[var(--ct-text)]"
          >
            <ShieldCheck className="h-4 w-4 text-[var(--ct-accent)]" />
            KYC Verification
          </Link>
        </div>
      </div>

      {/* Live Portfolio Metric Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-surface)] p-5">
          <div className="text-xs font-semibold text-[var(--ct-text-dim)]">
            Total Net Worth (Live)
          </div>
          <div className="mt-1.5 font-mono text-2xl font-extrabold tabular-nums text-[var(--ct-text)]">
            {formatInr(netWorth)}
          </div>
          <div className="mt-1 text-[11px] text-[var(--ct-text-muted)]">
            Holdings + Available Wallet Cash
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-surface)] p-5">
          <div className="text-xs font-semibold text-[var(--ct-text-dim)]">
            Current Holdings Value
          </div>
          <div className="mt-1.5 font-mono text-2xl font-extrabold tabular-nums text-[var(--ct-text)]">
            {formatInr(portfolioSummary.currentTotal)}
          </div>
          <div className="mt-1 font-mono text-[11px] text-[var(--ct-text-muted)]">
            Invested: {formatInr(portfolioSummary.investedTotal)}
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-surface)] p-5">
          <div className="text-xs font-semibold text-[var(--ct-text-dim)]">
            Total Unrealized P&L
          </div>
          <div
            className={`mt-1.5 font-mono text-2xl font-extrabold tabular-nums ${
              portfolioSummary.unrealizedPnl >= 0
                ? 'text-[var(--ct-bull)]'
                : 'text-[var(--ct-bear)]'
            }`}
          >
            {formatSignedInr(portfolioSummary.unrealizedPnl)}
          </div>
          <div
            className={`mt-1 font-mono text-xs font-semibold ${
              portfolioSummary.unrealizedPnl >= 0
                ? 'text-[var(--ct-bull)]'
                : 'text-[var(--ct-bear)]'
            }`}
          >
            {formatSignedPct(portfolioSummary.unrealizedPnlPct)} overall
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-surface)] p-5">
          <div className="text-xs font-semibold text-[var(--ct-text-dim)]">
            Available Wallet Balance
          </div>
          <div className="mt-1.5 font-mono text-2xl font-extrabold tabular-nums text-[var(--ct-text)]">
            {formatInr(portfolio.wallet?.availableBalanceInr || 0)}
          </div>
          <div className="mt-1 font-mono text-[11px] text-[var(--ct-text-muted)]">
            Day P&L:{' '}
            <span
              className={
                portfolioSummary.dayPnl >= 0
                  ? 'text-[var(--ct-bull)]'
                  : 'text-[var(--ct-bear)]'
              }
            >
              {formatSignedInr(portfolioSummary.dayPnl)}
            </span>
          </div>
        </div>
      </div>

      {/* Holdings & Color Watchlist Grid */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Holdings Table */}
        <div className="overflow-hidden rounded-3xl border border-[var(--ct-border)] bg-[var(--ct-surface)] lg:col-span-8">
          <div className="flex items-center justify-between border-b border-[var(--ct-border)] px-5 py-4">
            <h2 className="text-base font-bold text-[var(--ct-text)]">
              Live Crypto Holdings ({liveHoldings.length})
            </h2>
            <Link
              href="/trade"
              className="inline-flex items-center gap-1 text-xs font-bold text-[var(--ct-accent)] hover:underline"
            >
              Place Order
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--ct-border)] bg-[var(--ct-card)] text-[11px] font-bold uppercase text-[var(--ct-text-dim)]">
                  <th className="px-5 py-3">Symbol</th>
                  <th className="px-3 py-3 text-right">Qty</th>
                  <th className="px-3 py-3 text-right">Avg Price</th>
                  <th className="px-3 py-3 text-right">Live LTP</th>
                  <th className="px-3 py-3 text-right">Current Value</th>
                  <th className="px-3 py-3 text-right">Net P&L</th>
                  <th className="px-5 py-3 text-right">Trade</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--ct-border)]">
                {liveHoldings.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-5 py-8 text-center text-[var(--ct-text-muted)]"
                    >
                      You have no open holdings yet. Deposit funds and place your first order in the Terminal.
                    </td>
                  </tr>
                ) : (
                  liveHoldings.map((h) => {
                    const up = h.unrealizedPnl >= 0;
                    return (
                      <tr key={h.id} className="hover:bg-[var(--ct-card)]/60">
                        <td className="px-5 py-3.5">
                          <div className="font-bold text-[var(--ct-text)]">
                            {h.symbol}
                          </div>
                          <div className="text-[11px] text-[var(--ct-text-dim)]">
                            {h.sector}
                          </div>
                        </td>
                        <td className="px-3 py-3.5 text-right font-mono font-bold tabular-nums text-[var(--ct-text)]">
                          {h.quantity}
                        </td>
                        <td className="px-3 py-3.5 text-right font-mono tabular-nums text-[var(--ct-text-muted)]">
                          {formatCryptoPrice(h.avgPrice)} USDT
                        </td>
                        <td className="px-3 py-3.5 text-right font-mono font-bold tabular-nums text-[var(--ct-text)]">
                          {formatCryptoPrice(h.lastPrice)} USDT
                        </td>
                        <td className="px-3 py-3.5 text-right font-mono font-semibold tabular-nums text-[var(--ct-text)]">
                          {formatInr(h.currentValue)}
                        </td>
                        <td
                          className={`px-3 py-3.5 text-right font-mono font-bold tabular-nums ${
                            up ? 'text-[var(--ct-bull)]' : 'text-[var(--ct-bear)]'
                          }`}
                        >
                          <div>{formatSignedInr(h.unrealizedPnl)}</div>
                          <div className="text-[10px]">
                            {formatSignedPct(h.unrealizedPnlPct)}
                          </div>
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <Link
                            href={`/trade?symbol=${h.symbol}`}
                            className="rounded-lg border border-[var(--ct-border)] bg-[var(--ct-card)] px-2.5 py-1 font-semibold text-[var(--ct-text)] hover:border-[var(--ct-accent)]"
                          >
                            Trade
                          </Link>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Color-Tagged Watchlist */}
        <div className="rounded-3xl border border-[var(--ct-border)] bg-[var(--ct-surface)] p-5 lg:col-span-4">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-bold text-[var(--ct-text)]">
              Saved Watchlist
            </h2>
            <Link
              href="/markets"
              className="text-xs font-bold text-[var(--ct-accent)] hover:underline"
            >
              + Add Pairs
            </Link>
          </div>
          {portfolio.watchlist.length === 0 ? (
            <div className="rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-card)] p-5 text-center text-xs text-[var(--ct-text-muted)]">
              No coins starred yet. Browse{' '}
              <Link href="/markets" className="font-bold text-[var(--ct-accent)]">
                Markets
              </Link>{' '}
              to star pairs.
            </div>
          ) : (
            <div className="space-y-2.5">
              {portfolio.watchlist.map((w) => {
                const live = stockMap.get(w.symbol);
                if (!live) return null;
                const up = live.change >= 0;
                return (
                  <div
                    key={w.id}
                    className={`flex items-center justify-between rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-card)] p-3 ${TAG_BORDER[w.colorTag]}`}
                  >
                    <div>
                      <Link
                        href={`/trade?symbol=${w.symbol}`}
                        className="text-xs font-bold text-[var(--ct-text)] hover:text-[var(--ct-accent)]"
                      >
                        {w.symbol}
                      </Link>
                      <div className="text-[11px] text-[var(--ct-text-dim)]">
                        {live.sector}
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="text-right font-mono tabular-nums">
                        <div className="text-xs font-bold text-[var(--ct-text)]">
                          {formatCryptoPrice(live.lastPrice)} USDT
                        </div>
                        <div
                          className={`text-[11px] font-semibold ${
                            up ? 'text-[var(--ct-bull)]' : 'text-[var(--ct-bear)]'
                          }`}
                        >
                          {formatSignedPct(live.changePct)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleWatchlist(w.symbol)}
                        className="text-amber-400 hover:opacity-75"
                        title="Remove from watchlist"
                      >
                        <Star className="h-4 w-4" fill="currentColor" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Orders & Payment Transactions */}
      <div className="rounded-3xl border border-[var(--ct-border)] bg-[var(--ct-surface)] p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-2 rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-card)] p-1">
            <button
              type="button"
              onClick={() => setActivityTab('orders')}
              className={`rounded-xl px-4 py-2 text-xs font-bold ${
                activityTab === 'orders'
                  ? 'bg-[#FCD535] text-[#181A20]'
                  : 'text-[var(--ct-text-muted)]'
              }`}
            >
              Order Book ({portfolio.orders.length})
            </button>
            <button
              type="button"
              onClick={() => setActivityTab('transactions')}
              className={`rounded-xl px-4 py-2 text-xs font-bold ${
                activityTab === 'transactions'
                  ? 'bg-[#FCD535] text-[#181A20]'
                  : 'text-[var(--ct-text-muted)]'
              }`}
            >
              Payment History ({portfolio.transactions.length})
            </button>
            <button
              type="button"
              onClick={() => setActivityTab('withdrawals')}
              className={`rounded-xl px-4 py-2 text-xs font-bold ${
                activityTab === 'withdrawals'
                  ? 'bg-[#FCD535] text-[#181A20]'
                  : 'text-[var(--ct-text-muted)]'
              }`}
            >
              Withdrawals ({withdrawals.length})
            </button>
          </div>
        </div>

        {activityTab === 'orders' ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--ct-border)] text-[11px] font-bold uppercase text-[var(--ct-text-dim)]">
                  <th className="py-2.5">Symbol</th>
                  <th className="py-2.5">Side</th>
                  <th className="py-2.5">Type / Product</th>
                  <th className="py-2.5 text-right">Qty</th>
                  <th className="py-2.5 text-right">Price</th>
                  <th className="py-2.5 text-right">Total</th>
                  <th className="py-2.5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--ct-border)]">
                {portfolio.orders.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-6 text-center text-[var(--ct-text-muted)]">
                      No orders placed yet.
                    </td>
                  </tr>
                ) : (
                  portfolio.orders.map((ord) => (
                    <tr key={ord.id}>
                      <td className="py-3 font-bold text-[var(--ct-text)]">
                        {ord.symbol}
                      </td>
                      <td
                        className={`py-3 font-bold ${
                          ord.side === 'BUY'
                            ? 'text-[var(--ct-bull)]'
                            : 'text-[var(--ct-bear)]'
                        }`}
                      >
                        {ord.side}
                      </td>
                      <td className="py-3 text-[var(--ct-text-muted)]">
                        {ord.orderType} • {ord.product}
                      </td>
                      <td className="py-3 text-right font-mono">{ord.quantity}</td>
                      <td className="py-3 text-right font-mono">
                        {formatCryptoPrice(ord.price)} USDT
                      </td>
                      <td className="py-3 text-right font-mono font-bold">
                        {formatInr(ord.totalAmount)}
                      </td>
                      <td className="py-3 text-right font-mono text-[var(--ct-bull)]">
                        {ord.status}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : activityTab === 'withdrawals' ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--ct-border)] text-[11px] font-bold uppercase text-[var(--ct-text-dim)]">
                  <th className="py-2.5">Reference ID</th>
                  <th className="py-2.5">Method</th>
                  <th className="py-2.5">Destination</th>
                  <th className="py-2.5 text-right">Amount</th>
                  <th className="py-2.5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--ct-border)]">
                {withdrawals.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-[var(--ct-text-muted)]">
                      No withdrawal requests initiated yet.
                    </td>
                  </tr>
                ) : (
                  withdrawals.map((w) => (
                    <tr key={w.id}>
                      <td className="py-3 font-mono font-bold text-[var(--ct-text)]">
                        {w.referenceId}
                      </td>
                      <td className="py-3 font-semibold">{w.payoutMethod}</td>
                      <td className="py-3 font-mono text-[var(--ct-text-muted)]">
                        {w.destination}
                      </td>
                      <td className="py-3 text-right font-mono font-bold text-[var(--ct-text)]">
                        {formatInr(w.amountInr)}
                      </td>
                      <td className="py-3 text-right font-mono uppercase text-[var(--ct-amber)]">
                        {w.status}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[650px] text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--ct-border)] text-[11px] font-bold uppercase text-[var(--ct-text-dim)]">
                  <th className="py-2.5">Purpose</th>
                  <th className="py-2.5">Order ID</th>
                  <th className="py-2.5">Payment ID</th>
                  <th className="py-2.5 text-right">Amount</th>
                  <th className="py-2.5 text-center">Verification</th>
                  <th className="py-2.5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--ct-border)]">
                {portfolio.transactions.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-[var(--ct-text-muted)]">
                      No payment transactions yet.
                    </td>
                  </tr>
                ) : (
                  portfolio.transactions.map((tx) => (
                    <tr key={tx.id}>
                      <td className="py-3 font-semibold uppercase text-[var(--ct-text)]">
                        {tx.purpose.replace('_', ' ')} ({tx.paymentChannel.replace('_', ' ')})
                      </td>
                      <td className="py-3 font-mono text-[var(--ct-text-muted)]">
                        {tx.paymentOrderId}
                      </td>
                      <td className="py-3 font-mono text-[var(--ct-text-muted)]">
                        {tx.paymentRefId || '—'}
                      </td>
                      <td className="py-3 text-right font-mono font-bold text-[var(--ct-text)]">
                        {formatInr(tx.amountInr)}
                      </td>
                      <td className="py-3 text-center">
                        {tx.status === 'verified' || tx.signatureVerified ? (
                          <span className="rounded bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-[var(--ct-bull)]">
                            VERIFIED
                          </span>
                        ) : tx.status === 'failed' ? (
                          <span className="rounded bg-rose-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-[var(--ct-bear)]">
                            REJECTED
                          </span>
                        ) : (
                          <span className="rounded bg-amber-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-[var(--ct-amber)]">
                            VERIFYING...
                          </span>
                        )}
                      </td>
                      <td
                        className={`py-3 text-right font-mono uppercase font-bold ${
                          tx.status === 'verified'
                            ? 'text-[var(--ct-bull)]'
                            : tx.status === 'failed'
                              ? 'text-[var(--ct-bear)]'
                              : 'text-[var(--ct-amber)]'
                        }`}
                      >
                        {tx.status === 'verified'
                          ? 'Completed'
                          : tx.status === 'failed'
                            ? 'Rejected'
                            : 'Verifying...'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* CLEARING TREASURY SETTLEMENT LEDGER */}
      <section
        id="admin-ledger"
        className="rounded-3xl border border-emerald-500/30 bg-emerald-500/5 p-6"
      >
        <div className="mb-5 flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--ct-bull)]">
              <Lock className="h-3.5 w-3.5" />
              Consolidated Clearing Settlement Ledger
            </div>
            <h2 className="mt-1 text-xl font-extrabold text-[var(--ct-text)]">
              {portfolio.adminAccount.accountLabel}
            </h2>
            <p className="mt-1 text-xs text-[var(--ct-text-muted)]">
              Verified Card (Visa/Mastercard), UPI, and Bank Transfer deposits settle strictly to{' '}
              <span className="font-mono">{portfolio.adminAccount.treasuryAccountId}</span>.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-surface)] p-4">
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--ct-border)] text-[11px] font-bold uppercase text-[var(--ct-text-dim)]">
                <th className="py-2.5">Ledger ID</th>
                <th className="py-2.5">Purpose</th>
                <th className="py-2.5">Payment Reference</th>
                <th className="py-2.5">Beneficiary Account</th>
                <th className="py-2.5 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--ct-border)]">
              {portfolio.adminLedger.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-[var(--ct-text-muted)]">
                    No settled transactions recorded for this account yet.
                  </td>
                </tr>
              ) : (
                portfolio.adminLedger.map((entry) => (
                  <tr key={entry.id}>
                    <td className="py-3 font-mono text-[var(--ct-text-dim)]">
                      {entry.id}
                    </td>
                    <td className="py-3 font-semibold uppercase text-[var(--ct-text)]">
                      {entry.purpose.replace('_', ' ')}
                    </td>
                    <td className="py-3 font-mono text-[var(--ct-text-muted)]">
                      {entry.paymentRefId}
                    </td>
                    <td className="py-3 font-mono text-[var(--ct-bull)]">
                      {entry.treasuryAccountId}
                    </td>
                    <td className="py-3 text-right font-mono font-bold text-[var(--ct-bull)]">
                      +{formatInr(entry.amountInr)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Display Currency Selector Bottom Sheet (USDT / BTC / USD / INR) */}
      {currencySheetOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-xs sm:items-center sm:p-4"
          onClick={() => setCurrencySheetOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-t-3xl border border-[var(--ct-border)] bg-[var(--ct-surface)] p-5 pb-8 shadow-2xl sm:rounded-3xl sm:pb-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-[var(--ct-border-strong)] sm:hidden" />
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[var(--ct-text)]">
                Display currency
              </h3>
              <button
                type="button"
                onClick={() => setCurrencySheetOpen(false)}
                className="rounded-lg p-1 text-[var(--ct-text-dim)] hover:bg-[var(--ct-card)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="divide-y divide-[var(--ct-border)]">
              {(['USDT', 'BTC', 'USD', 'INR'] as DisplayCurrency[]).map((cur) => {
                const selected = displayCurrency === cur;
                return (
                  <button
                    key={cur}
                    type="button"
                    onClick={() => {
                      setDisplayCurrency(cur);
                      setCurrencySheetOpen(false);
                    }}
                    className="flex w-full items-center justify-between py-3.5 text-left text-sm font-bold transition hover:opacity-80"
                  >
                    <span
                      className={
                        selected
                          ? 'text-[#D97706] dark:text-[#FCD535]'
                          : 'text-[var(--ct-text)]'
                      }
                    >
                      {cur}
                    </span>
                    {selected && <Check className="h-4 w-4 text-[#F59E0B]" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
