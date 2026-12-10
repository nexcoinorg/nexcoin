'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Activity,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  Crown,
  Layers,
  Lock,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  TrendingDown,
  TrendingUp,
  UserCheck,
  Wallet,
  Zap,
} from 'lucide-react';
import { useMarket } from '@/components/MarketProvider';
import { Sparkline } from '@/components/Sparkline';
import { BRAND_CONFIG } from '@/config/brand';
import {
  formatCompactVolume,
  formatCryptoPrice,
  formatSignedPct,
} from '@/lib/format';

type MarketTab = 'all' | 'gainers' | 'losers' | 'etf' | 'watchlist';

const FAQS = [
  {
    q: 'How long does account opening and KYC verification take?',
    a: 'You can create your NexCoin profile in under two minutes using your email or phone, confirm the 6-digit verification code, and complete automated KYC online.',
  },
  {
    q: 'How do USDT deposits, direct crypto buys, and Pro subscriptions settle?',
    a: 'You can fund via Visa / Mastercard Card, UPI, Bank Transfer, or verified P2P merchants. Every payment is protected with real-time Email OTP and verified by Admin before crediting USDT or crypto to your wallet.',
  },
  {
    q: 'What crypto order types and markets are supported?',
    a: 'You can place both Spot Market and Limit orders, trade Perpetual Futures up to 20x leverage, or convert USDT directly into BTC, ETH, SOL, TON, and major altcoins with real-time exchange charts.',
  },
  {
    q: 'Are market charts, prices, and trades updating in real time?',
    a: 'Yes. Spot crypto tickers, candlestick klines (1m to 1W), order book depth, and recent market trades stream continuously in USDT without refreshing your browser.',
  },
];

export function LandingShowcase() {
  const router = useRouter();
  const {
    indices,
    stocks,
    streamStatus,
    priceDirection,
    portfolio,
    toggleWatchlist,
    openCheckout,
  } = useMarket();

  const [quickIdentifier, setQuickIdentifier] = useState('');
  const [activeTab, setActiveTab] = useState<MarketTab>('all');
  const [filterText, setFilterText] = useState('');
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const isAuthenticated = Boolean(portfolio?.authenticated && portfolio.user);

  const watchlistSymbols = useMemo(
    () => new Set((portfolio?.watchlist || []).map((w) => w.symbol)),
    [portfolio]
  );

  const filteredStocks = useMemo(() => {
    let list = [...stocks];
    if (activeTab === 'gainers') {
      list = list.filter((s) => s.changePct >= 0).sort((a, b) => b.changePct - a.changePct);
    } else if (activeTab === 'losers') {
      list = list.filter((s) => s.changePct < 0).sort((a, b) => a.changePct - b.changePct);
    } else if (activeTab === 'etf') {
      list = list.filter((s) => s.segment === 'ALPHA');
    } else if (activeTab === 'watchlist') {
      list = list.filter((s) => watchlistSymbols.has(s.symbol));
    }

    const q = filterText.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (s) =>
          s.symbol.toLowerCase().includes(q) ||
          s.name.toLowerCase().includes(q) ||
          s.sector.toLowerCase().includes(q)
      );
    }
    return list;
  }, [stocks, activeTab, filterText, watchlistSymbols]);

  const spotlightStocks = stocks.slice(0, 4);
  const btcBenchmark = indices[0];
  const advancers = stocks.filter((s) => s.change >= 0).length;
  const decliners = stocks.length - advancers;

  const handleQuickStart = (e: React.FormEvent) => {
    e.preventDefault();
    if (isAuthenticated) {
      router.push('/dashboard');
      return;
    }
    const val = quickIdentifier.trim();
    router.push(
      val
        ? `/auth/signup?identifier=${encodeURIComponent(val)}`
        : '/auth/signup'
    );
  };

  const handleGuardedAction = (action: () => void) => {
    if (!isAuthenticated) {
      router.push('/auth/signup');
      return;
    }
    action();
  };

  return (
    <div className="relative overflow-hidden">
      {/* Ambient Background Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-40 left-1/2 h-[480px] w-[960px] -translate-x-1/2 rounded-full bg-gradient-to-tr from-indigo-600/20 via-emerald-500/10 to-cyan-500/15 blur-3xl"
      />

      {/* ===================================================================== */}
      {/* 1. HERO SECTION                                                       */}
      {/* ===================================================================== */}
      <section className="relative mx-auto max-w-7xl px-4 pb-16 pt-10 lg:pb-24 lg:pt-14">
        <div className="grid items-center gap-10 lg:grid-cols-12">
          {/* Left Hero Value Proposition */}
          <div className="space-y-6 lg:col-span-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-1.5 text-xs font-semibold text-[var(--ct-bull)]">
              <span className="h-2 w-2 rounded-full bg-[var(--ct-bull)]" />
              <span>{BRAND_CONFIG.heroBadge}</span>
            </div>

            <h1 className="text-4xl font-extrabold tracking-tight text-[var(--ct-text)] sm:text-5xl lg:text-[3.35rem] lg:leading-[1.08]">
              {BRAND_CONFIG.heroHeadline}
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-[var(--ct-text-muted)] sm:text-lg">
              {BRAND_CONFIG.heroSubheadline}
            </p>

            {/* Quick Start Onboarding Input */}
            {isAuthenticated ? (
              <div className="flex flex-wrap items-center gap-3">
                <Link
                  href="/dashboard"
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#FCD535] px-6 py-3 text-sm font-bold text-[#181A20] shadow-sm transition hover:bg-[#F0B90B]"
                >
                  <span>Go to Assets Dashboard</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            ) : (
              <form
                onSubmit={handleQuickStart}
                className="flex max-w-lg flex-col gap-2.5 rounded-2xl border border-[var(--ct-border-strong)] bg-[var(--ct-surface)] p-2 shadow-xl sm:flex-row"
              >
                <input
                  type="text"
                  value={quickIdentifier}
                  onChange={(e) => setQuickIdentifier(e.target.value)}
                  placeholder="Enter +91 Mobile or Email to open account..."
                  className="flex-1 bg-transparent px-3.5 py-2.5 text-sm text-[var(--ct-text)] placeholder-[var(--ct-text-dim)] outline-none"
                />
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#FCD535] px-5 py-3 text-sm font-bold text-[#181A20] shadow-sm transition hover:bg-[#F0B90B]"
                >
                  <span>Open Account</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="/trade"
                className="inline-flex items-center gap-2 rounded-xl border border-[var(--ct-border-strong)] bg-[var(--ct-card)] px-4 py-2.5 text-xs font-bold text-[var(--ct-text)] transition hover:border-[var(--ct-accent)]"
              >
                <Zap className="h-4 w-4 text-[var(--ct-bull)]" />
                Launch Trading Terminal
              </Link>
              <Link
                href="/markets"
                className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-bold text-[var(--ct-bull)] transition hover:bg-emerald-500/20"
              >
                <BarChart3 className="h-4 w-4" />
                Explore Live Markets
              </Link>
              {!isAuthenticated && (
                <Link
                  href="/auth/login"
                  className="inline-flex items-center gap-1.5 px-2 py-2 text-xs font-semibold text-[var(--ct-text-muted)] hover:text-[var(--ct-text)]"
                >
                  <ShieldCheck className="h-4 w-4 text-[var(--ct-accent)]" />
                  Existing User? Log In
                </Link>
              )}
            </div>

            {/* Hero Metrics Strip */}
            <div className="grid grid-cols-2 gap-3 pt-3 sm:grid-cols-4">
              {BRAND_CONFIG.stats.map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-surface)]/80 p-3"
                >
                  <div className="font-mono text-lg font-extrabold text-[var(--ct-text)]">
                    {stat.value}
                  </div>
                  <div className="text-[11px] font-semibold text-[var(--ct-text-muted)]">
                    {stat.label}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right Hero Interactive Live Terminal Card */}
          <div className="lg:col-span-6">
            <div className="relative rounded-3xl border border-[var(--ct-border-strong)] bg-[var(--ct-surface)] p-5 shadow-2xl">
              <div className="mb-4 flex items-center justify-between border-b border-[var(--ct-border)] pb-3.5">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-[var(--ct-text-dim)]">
                      Live Market Pulse
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-[var(--ct-bull)]">
                      <Activity className="h-3 w-3" />
                      {streamStatus === 'live-ws' || streamStatus === 'live-sse'
                        ? 'CRYPTO LIVE'
                        : 'SYNCING'}
                    </span>
                  </div>
                  {btcBenchmark && (
                    <div className="mt-1 flex items-baseline gap-2.5">
                      <span className="text-sm font-bold text-[var(--ct-text)]">
                        {btcBenchmark.symbol}
                      </span>
                      <span className="font-mono text-xl font-extrabold tabular-nums text-[var(--ct-text)]">
                        {formatCryptoPrice(btcBenchmark.value)} USDT
                      </span>
                      <span
                        className={`font-mono text-xs font-bold tabular-nums ${
                          btcBenchmark.change >= 0
                            ? 'text-[var(--ct-bull)]'
                            : 'text-[var(--ct-bear)]'
                        }`}
                      >
                        {formatSignedPct(btcBenchmark.changePct)}
                      </span>
                    </div>
                  )}
                </div>

                <Link
                  href="/trade"
                  className="rounded-xl border border-[var(--ct-border)] bg-[var(--ct-card)] px-3 py-1.5 text-xs font-semibold text-[var(--ct-text)] transition hover:border-[var(--ct-accent)]"
                >
                  Open Terminal
                </Link>
              </div>

              {/* 4 Live Ticking Watchlist Cards */}
              <div className="grid gap-3 sm:grid-cols-2">
                {spotlightStocks.map((stock) => {
                  const up = stock.change >= 0;
                  const dir = priceDirection[stock.symbol];
                  const pulse =
                    dir === 'up'
                      ? 'animate-tick-up'
                      : dir === 'down'
                        ? 'animate-tick-down'
                        : '';
                  return (
                    <div
                      key={stock.symbol}
                      className={`group rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-card)] p-3.5 transition hover:border-[var(--ct-border-strong)] ${pulse}`}
                    >
                      <div className="flex items-start justify-between">
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="text-sm font-bold text-[var(--ct-text)]">
                              {stock.symbol}
                            </span>
                            <span className="rounded bg-[var(--ct-surface)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--ct-text-dim)]">
                              {stock.exchange}
                            </span>
                          </div>
                          <div className="max-w-[140px] truncate text-[11px] text-[var(--ct-text-muted)]">
                            {stock.name}
                          </div>
                        </div>
                        <Sparkline
                          data={stock.sparkline}
                          positive={up}
                          width={74}
                          height={28}
                        />
                      </div>

                      <div className="mt-3 flex items-end justify-between">
                        <div>
                          <div className="font-mono text-base font-bold tabular-nums text-[var(--ct-text)]">
                            {formatCryptoPrice(stock.lastPrice)} USDT
                          </div>
                          <div
                            className={`font-mono text-[11px] font-semibold tabular-nums ${
                              up ? 'text-[var(--ct-bull)]' : 'text-[var(--ct-bear)]'
                            }`}
                          >
                            {stock.change >= 0 ? '+' : ''}
                            {formatCryptoPrice(stock.change)} ({formatSignedPct(stock.changePct)})
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <Link
                            href={`/trade?symbol=${stock.symbol}`}
                            className="rounded-lg border border-[var(--ct-border)] bg-[var(--ct-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--ct-text)] hover:border-[var(--ct-accent)]"
                          >
                            Chart
                          </Link>
                          <button
                            type="button"
                            onClick={() =>
                              handleGuardedAction(() =>
                                openCheckout({
                                  purpose: 'stock_purchase',
                                  symbol: stock.symbol,
                                  quantity: 1,
                                })
                              )
                            }
                            className="rounded-lg bg-[var(--ct-bull)] px-2.5 py-1 text-[11px] font-bold text-slate-950 transition hover:opacity-90"
                          >
                            Buy
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Market Breadth & Instant Settlement Footer inside Hero Card */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-card)]/90 px-4 py-3">
                <div>
                  <div className="text-[11px] font-semibold text-[var(--ct-text-dim)]">
                    Crypto Market Breadth (USDT Pairs)
                  </div>
                  <div className="mt-0.5 flex items-center gap-3 font-mono text-xs font-bold tabular-nums">
                    <span className="text-[var(--ct-bull)]">
                      {advancers} Advancing
                    </span>
                    <span className="text-[var(--ct-text-dim)]">•</span>
                    <span className="text-[var(--ct-bear)]">
                      {decliners} Declining
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 text-[11px]">
                  <Lock className="h-3.5 w-3.5 text-[var(--ct-bull)]" />
                  <span className="text-[var(--ct-text-muted)]">
                    256-Bit Encrypted • Card, UPI &amp; Bank Transfer
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* 2. LIVE MARKET OVERVIEW SECTION                                       */}
      {/* ===================================================================== */}
      <section id="markets" className="mx-auto max-w-7xl px-4 py-12">
        <div className="mb-6 flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <span className="text-xs font-bold uppercase tracking-widest text-[var(--ct-bull)]">
              Real-Time Exchange Feed
            </span>
            <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-[var(--ct-text)] sm:text-3xl">
              Live Crypto Spot Markets (USDT)
            </h2>
            <p className="mt-1 text-sm text-[var(--ct-text-muted)]">
              Real-time BTC, ETH, SOL, TON &amp; altcoin pairs with live exchange candlestick charts, depth, and trades.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2 rounded-xl border border-[var(--ct-border)] bg-[var(--ct-surface)] px-3 py-2">
              <Search className="h-4 w-4 text-[var(--ct-text-dim)]" />
              <input
                type="text"
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                placeholder="Filter BTC, ETH, SOL..."
                className="w-44 bg-transparent text-xs text-[var(--ct-text)] placeholder-[var(--ct-text-dim)] outline-none"
              />
            </div>
            <Link
              href="/markets"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--ct-border)] bg-[var(--ct-card)] px-3.5 py-2 text-xs font-semibold text-[var(--ct-text)] hover:border-[var(--ct-accent)]"
            >
              Full Screener
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="mb-4 flex flex-wrap gap-2">
          {[
            { id: 'all', label: 'All Crypto Pairs', icon: Layers },
            { id: 'gainers', label: 'Top Gainers', icon: TrendingUp },
            { id: 'losers', label: 'Top Losers', icon: TrendingDown },
            { id: 'etf', label: 'Alpha & Emerging', icon: BarChart3 },
            ...(isAuthenticated
              ? [{ id: 'watchlist', label: 'My Watchlist', icon: Star }]
              : []),
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as MarketTab)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                  active
                    ? 'bg-[#FCD535] text-[#181A20] shadow-sm'
                    : 'border border-[var(--ct-border)] bg-[var(--ct-surface)] text-[var(--ct-text-muted)] hover:text-[var(--ct-text)]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Live Market Table */}
        <div className="overflow-hidden rounded-3xl border border-[var(--ct-border)] bg-[var(--ct-surface)] shadow-xl">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--ct-border)] bg-[var(--ct-card)]/70 text-[11px] font-bold uppercase tracking-wider text-[var(--ct-text-dim)]">
                  <th className="px-5 py-3.5">Pair</th>
                  <th className="px-4 py-3.5 text-right">Last Price (USDT)</th>
                  <th className="px-4 py-3.5 text-right">24h Change</th>
                  <th className="px-4 py-3.5 text-center">Trend</th>
                  <th className="px-4 py-3.5 text-right">24h Range</th>
                  <th className="px-4 py-3.5 text-right">24h Volume</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--ct-border)]">
                {filteredStocks.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-6 py-10 text-center text-sm text-[var(--ct-text-muted)]"
                    >
                      {stocks.length === 0
                        ? 'Connecting to real-time crypto exchange feeds...'
                        : 'No crypto pairs match the selected filter.'}
                    </td>
                  </tr>
                ) : (
                  filteredStocks.map((stock) => {
                    const up = stock.change >= 0;
                    const inWatch = watchlistSymbols.has(stock.symbol);
                    const dir = priceDirection[stock.symbol];
                    const pulse =
                      dir === 'up'
                        ? 'animate-tick-up'
                        : dir === 'down'
                          ? 'animate-tick-down'
                          : '';
                    return (
                      <tr
                        key={stock.symbol}
                        className={`transition hover:bg-[var(--ct-card)]/70 ${pulse}`}
                      >
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() =>
                                handleGuardedAction(() => toggleWatchlist(stock.symbol))
                              }
                              title={
                                isAuthenticated
                                  ? inWatch
                                    ? 'Remove from watchlist'
                                    : 'Add to watchlist'
                                  : 'Sign in to save to watchlist'
                              }
                              className={`rounded-lg p-1.5 transition ${
                                inWatch
                                  ? 'text-amber-400'
                                  : 'text-[var(--ct-text-dim)] hover:text-[var(--ct-text)]'
                              }`}
                            >
                              <Star
                                className="h-4 w-4"
                                fill={inWatch ? 'currentColor' : 'none'}
                              />
                            </button>
                            <div>
                              <div className="flex items-center gap-2">
                                <Link
                                  href={`/trade?symbol=${stock.symbol}`}
                                  className="font-bold text-[var(--ct-text)] hover:text-[var(--ct-accent)]"
                                >
                                  {stock.symbol}
                                </Link>
                                <span className="rounded bg-[var(--ct-card)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--ct-text-dim)]">
                                  {stock.segment}
                                </span>
                              </div>
                              <div className="text-xs text-[var(--ct-text-muted)]">
                                {stock.name} • {stock.sector}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono font-bold tabular-nums text-[var(--ct-text)]">
                          {formatCryptoPrice(stock.lastPrice)} USDT
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono text-xs font-semibold tabular-nums">
                          <span
                            className={`inline-flex items-center rounded-lg px-2 py-1 ${
                              up
                                ? 'bg-emerald-500/15 text-[var(--ct-bull)]'
                                : 'bg-rose-500/15 text-[var(--ct-bear)]'
                            }`}
                          >
                            {stock.change >= 0 ? '+' : ''}
                            {formatCryptoPrice(stock.change)} ({formatSignedPct(stock.changePct)})
                          </span>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex justify-center">
                            <Sparkline
                              data={stock.sparkline}
                              positive={up}
                              width={98}
                              height={28}
                            />
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono text-xs tabular-nums text-[var(--ct-text-muted)]">
                          {formatCryptoPrice(stock.dayLow)} — {formatCryptoPrice(stock.dayHigh)}
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono text-xs tabular-nums text-[var(--ct-text-muted)]">
                          ${formatCompactVolume(stock.volume)}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <div className="inline-flex items-center gap-2">
                            <Link
                              href={`/trade?symbol=${stock.symbol}`}
                              className="rounded-xl border border-[var(--ct-border)] bg-[var(--ct-card)] px-3 py-1.5 text-xs font-semibold text-[var(--ct-text)] transition hover:border-[var(--ct-accent)]"
                            >
                              Trade
                            </Link>
                            <button
                              type="button"
                              onClick={() =>
                                handleGuardedAction(() =>
                                  openCheckout({
                                    purpose: 'stock_purchase',
                                    symbol: stock.symbol,
                                    quantity: 1,
                                  })
                                )
                              }
                              className="rounded-xl bg-[var(--ct-bull)] px-3 py-1.5 text-xs font-bold text-slate-950 transition hover:opacity-90"
                            >
                              Buy Now
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* 3. CORE PLATFORM CAPABILITIES                                         */}
      {/* ===================================================================== */}
      <section id="features" className="mx-auto max-w-7xl px-4 py-14">
        <div className="mb-10 max-w-2xl">
          <span className="text-xs font-bold uppercase tracking-widest text-[var(--ct-accent)]">
            Engineered for Precision & Security
          </span>
          <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-[var(--ct-text)] sm:text-3xl">
            Everything Serious Traders Expect in One Terminal
          </h2>
        </div>

        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {[
            {
              icon: Activity,
              title: 'Real-Time Crypto Streaming',
              desc: 'Continuous Server-Sent Events and live exchange klines keep BTC, ETH, SOL, TON, order depth, and live P&L synchronized without page reloads.',
            },
            {
              icon: ShieldCheck,
              title: 'Direct Card, UPI & Bank Transfer',
              desc: 'Instant funding via Visa, Mastercard, UPI QR, and Bank Transfer with Email OTP security and consolidated treasury settlement.',
            },
            {
              icon: UserCheck,
              title: '3-Step Digital KYC',
              desc: 'Fast mobile or email registration, 6-digit OTP verification, and paperless PAN, Aadhaar, and bank verification in minutes.',
            },
            {
              icon: Star,
              title: 'Color-Tagged Watchlists',
              desc: 'Organize high-conviction setups across emerald, indigo, amber, and rose color groups synced directly to your portfolio.',
            },
            {
              icon: Zap,
              title: 'Spot, Perps & Convert Ticket',
              desc: 'Place Spot Market or Limit orders, trade Perpetual Futures up to 20x, or convert USDT directly into crypto holdings.',
            },
            {
              icon: Sparkles,
              title: 'Dark & Light Pro Terminal',
              desc: 'Switch seamlessly between low-glare obsidian dark mode and crisp daylight mode with aligned tabular numerical readouts.',
            },
          ].map((feat) => {
            const Icon = feat.icon;
            return (
              <div
                key={feat.title}
                className="rounded-3xl border border-[var(--ct-border)] bg-[var(--ct-surface)] p-6 transition hover:border-[var(--ct-border-strong)]"
              >
                <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-indigo-500/15 text-[var(--ct-accent)]">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="text-base font-bold text-[var(--ct-text)]">
                  {feat.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[var(--ct-text-muted)]">
                  {feat.desc}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* ===================================================================== */}
      {/* 4. 3-STEP VERIFICATION & ONBOARDING FLOW                              */}
      {/* ===================================================================== */}
      <section id="onboarding" className="mx-auto max-w-7xl px-4 py-12">
        <div className="rounded-3xl border border-[var(--ct-border-strong)] bg-gradient-to-br from-[var(--ct-surface)] via-[var(--ct-card)] to-[var(--ct-surface)] p-6 sm:p-10">
          <div className="mb-8 flex flex-col justify-between gap-4 md:flex-row md:items-center">
            <div>
              <span className="text-xs font-bold uppercase tracking-widest text-[var(--ct-bull)]">
                Fast Paperless Onboarding
              </span>
              <h2 className="mt-1 text-2xl font-extrabold text-[var(--ct-text)] sm:text-3xl">
                Go from Sign-Up to Active Trader in 3 Steps
              </h2>
            </div>
            <Link
              href="/auth/signup"
              className="inline-flex items-center gap-2 rounded-xl bg-[#FCD535] px-5 py-3 text-xs font-bold text-[#181A20] shadow-sm hover:bg-[#F0B90B]"
            >
              Open Trading Account
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="grid gap-5 md:grid-cols-3">
            {[
              {
                step: '01',
                title: 'Mobile or Email Sign-Up',
                desc: 'Register with your +91 mobile number or email address to create your personal NexCoin account.',
                cta: 'Create Account',
                href: '/auth/signup',
              },
              {
                step: '02',
                title: 'OTP & PAN KYC Verification',
                desc: 'Verify your 6-digit OTP and submit your PAN, Aadhaar, and bank details to activate trading permissions.',
                cta: 'Verify KYC',
                href: '/auth/verify',
              },
              {
                step: '03',
                title: 'Deposit USDT & Place Orders',
                desc: 'Fund your USDT balance via Card (Visa/Mastercard), UPI, Bank Transfer, or P2P and execute real-time Spot or Perps crypto orders.',
                cta: 'Open Terminal',
                href: '/trade',
              },
            ].map((item) => (
              <div
                key={item.step}
                className="flex flex-col justify-between rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-bg)]/60 p-5"
              >
                <div>
                  <span className="font-mono text-xs font-bold text-[var(--ct-bull)]">
                    STEP {item.step}
                  </span>
                  <h3 className="mt-2 text-base font-bold text-[var(--ct-text)]">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-[var(--ct-text-muted)]">
                    {item.desc}
                  </p>
                </div>
                <Link
                  href={item.href}
                  className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold text-[#8F6B00] hover:underline dark:text-[#FCD535]"
                >
                  {item.cta}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* 5. NEXCOIN PRO & VERIFIED TREASURY FUNDING                           */}
      {/* ===================================================================== */}
      <section id="treasury" className="mx-auto max-w-7xl px-4 py-12">
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="rounded-3xl border border-[var(--ct-border)] bg-[var(--ct-surface)] p-6 sm:p-8 lg:col-span-7">
            <span className="text-xs font-bold uppercase tracking-widest text-[var(--ct-bull)]">
              Transparent Pricing & Funding
            </span>
            <h3 className="mt-1 text-2xl font-extrabold text-[var(--ct-text)]">
              Zero Account Opening Fee. Native USDT Settlement.
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[var(--ct-text-muted)]">
              Fund your USDT balance using Visa or Mastercard cards, UPI, Bank Transfer, or verified P2P merchants, or unlock pro charting analytics with NexCoin Pro.
            </p>

            <div className="mt-6 grid gap-3 sm:grid-cols-3">
              <div className="rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-card)] p-4">
                <div className="text-xs text-[var(--ct-text-dim)]">Account Opening</div>
                <div className="mt-1 font-mono text-xl font-extrabold text-[var(--ct-bull)]">
                  0 USDT
                </div>
                <div className="mt-1 text-[11px] text-[var(--ct-text-muted)]">
                  Paperless onboarding
                </div>
              </div>
              <div className="rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-card)] p-4">
                <div className="text-xs text-[var(--ct-text-dim)]">Perps Leverage</div>
                <div className="mt-1 font-mono text-xl font-extrabold text-[var(--ct-text)]">
                  Up to 20x
                </div>
                <div className="mt-1 text-[11px] text-[var(--ct-text-muted)]">
                  Real-time margin check
                </div>
              </div>
              <div className="rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-card)] p-4">
                <div className="text-xs text-[var(--ct-text-dim)]">Pro Membership</div>
                <div className="mt-1 font-mono text-xl font-extrabold text-[var(--ct-amber)]">
                  {BRAND_CONFIG.proPlanPriceInr} USDT/mo
                </div>
                <div className="mt-1 text-[11px] text-[var(--ct-text-muted)]">
                  Advanced terminal tools
                </div>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap gap-3">
              {isAuthenticated ? (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      openCheckout({ purpose: 'deposit', amountInr: 100 })
                    }
                    className="inline-flex items-center gap-2 rounded-xl bg-[var(--ct-bull)] px-5 py-3 text-xs font-bold text-slate-950 transition hover:opacity-90"
                  >
                    <Wallet className="h-4 w-4" />
                    Deposit USDT
                  </button>
                  <button
                    type="button"
                    onClick={() => openCheckout({ purpose: 'pro_subscription' })}
                    className="inline-flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-5 py-3 text-xs font-bold text-[var(--ct-amber)] transition hover:bg-amber-500/20"
                  >
                    <Crown className="h-4 w-4" />
                    Upgrade to Pro ({BRAND_CONFIG.proPlanPriceInr} USDT)
                  </button>
                </>
              ) : (
                <>
                  <Link
                    href="/auth/signup"
                    className="inline-flex items-center gap-2 rounded-xl bg-[var(--ct-bull)] px-5 py-3 text-xs font-bold text-slate-950 transition hover:opacity-90"
                  >
                    Create Free Account
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href="/auth/login"
                    className="inline-flex items-center gap-2 rounded-xl border border-[var(--ct-border-strong)] bg-[var(--ct-card)] px-5 py-3 text-xs font-bold text-[var(--ct-text)]"
                  >
                    Sign In to Portfolio
                  </Link>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-3xl border border-emerald-500/30 bg-emerald-500/5 p-6 sm:p-8 lg:col-span-5">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/15 px-3 py-1 text-[11px] font-bold text-[var(--ct-bull)]">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Verified Clearing & Custody
              </div>
              <h3 className="mt-3 text-xl font-extrabold text-[var(--ct-text)]">
                Direct Treasury Settlement Architecture
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-[var(--ct-text-muted)]">
                Every payment passes server-side cryptographic signature verification before updating your trading balance or holdings.
              </p>

              <ul className="mt-5 space-y-3 text-xs text-[var(--ct-text)]">
                <li className="flex items-start gap-2.5">
                  <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[var(--ct-bull)]" />
                  <span>
                    HMAC-SHA256 Email OTP protected Card (Visa/Mastercard), UPI &amp; Bank Transfer clearing with zero third-party splits
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--ct-bull)]" />
                  <span>
                    Dedicated platform clearing beneficiary ({portfolio?.adminAccount.accountLabel || 'NexCoin Master Treasury'})
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--ct-bull)]" />
                  <span>
                    Immutable transaction & ledger audit trail inside your account dashboard
                  </span>
                </li>
              </ul>
            </div>

            <Link
              href="/auth/signup"
              className="mt-6 inline-flex items-center gap-1.5 text-xs font-bold text-[var(--ct-bull)] hover:underline"
            >
              Get Started with {BRAND_CONFIG.companyName}
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* 6. FAQ ACCORDION                                                      */}
      {/* ===================================================================== */}
      <section className="mx-auto max-w-4xl px-4 py-12">
        <h2 className="mb-6 text-center text-2xl font-extrabold text-[var(--ct-text)]">
          Frequently Asked Questions
        </h2>
        <div className="space-y-3">
          {FAQS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div
                key={item.q}
                className="overflow-hidden rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-surface)]"
              >
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="flex w-full items-center justify-between px-5 py-4 text-left text-sm font-bold text-[var(--ct-text)]"
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-[var(--ct-text-muted)] transition-transform ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="border-t border-[var(--ct-border)] px-5 py-4 text-xs leading-relaxed text-[var(--ct-text-muted)]">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
