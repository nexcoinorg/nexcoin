'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Activity,
  ArrowUpRight,
  BarChart3,
  Briefcase,
  CandlestickChart,
  CheckCircle2,
  Home,
  LogOut,
  Menu,
  Moon,
  Plus,
  Search,
  ShieldCheck,
  Sun,
  UserCheck,
  Wallet,
  X,
} from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';
import { useMarket } from '@/components/MarketProvider';
import { formatCryptoPrice, formatInr, formatNumberIn, formatSignedPct } from '@/lib/format';

const NAV_LINKS = [
  { href: '/', label: 'Home' },
  { href: '/markets', label: 'Markets' },
  { href: '/trade', label: 'Trade' },
  { href: '/p2p', label: 'P2P' },
  { href: '/earn', label: 'Earn' },
  { href: '/dashboard', label: 'Assets' },
];

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const {
    indices,
    stocks,
    streamStatus,
    priceDirection,
    portfolio,
    theme,
    toggleTheme,
    openCheckout,
    refreshPortfolio,
  } = useMarket();

  const [query, setQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return stocks.slice(0, 6);
    return stocks
      .filter(
        (s) =>
          s.symbol.toLowerCase().includes(q) ||
          s.name.toLowerCase().includes(q) ||
          s.sector.toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [query, stocks]);

  const isAuthenticated = Boolean(portfolio?.authenticated && portfolio.user);
  const isVerified = portfolio?.user?.kycStatus === 'verified';

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    await refreshPortfolio();
    router.push('/');
  };

  return (
    <>
    <header className="sticky top-0 z-40 border-b border-[var(--ct-border)] bg-[var(--ct-bg)]/90 backdrop-blur-xl">
      {/* Live Market Ticker Strip */}
      <div className="border-b border-[var(--ct-border)] bg-[var(--ct-surface)]/80">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-1.5 text-xs">
          <div className="flex items-center gap-5 overflow-x-auto no-scrollbar py-0.5">
            {indices.map((idx) => {
              const up = idx.change >= 0;
              const dir = priceDirection[idx.symbol];
              const pulse =
                dir === 'up'
                  ? 'animate-tick-up'
                  : dir === 'down'
                    ? 'animate-tick-down'
                    : '';
              return (
                <div
                  key={idx.symbol}
                  className={`flex shrink-0 items-center gap-2 rounded px-1.5 py-0.5 transition ${pulse}`}
                >
                  <span className="font-semibold tracking-tight text-[var(--ct-text-muted)]">
                    {idx.symbol}
                  </span>
                  <span className="font-mono font-bold tabular-nums text-[var(--ct-text)]">
                    {formatNumberIn(idx.value)}
                  </span>
                  <span
                    className={`font-mono text-[11px] font-semibold tabular-nums ${
                      up ? 'text-[var(--ct-bull)]' : 'text-[var(--ct-bear)]'
                    }`}
                  >
                    {formatSignedPct(idx.changePct)}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="hidden shrink-0 items-center gap-2 text-[11px] text-[var(--ct-text-muted)] md:flex">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[var(--ct-bull)] opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-[var(--ct-bull)]" />
            </span>
            <Activity className="h-3.5 w-3.5 text-[var(--ct-bull)]" />
            <span className="font-mono uppercase tracking-wider">
              {streamStatus === 'live-ws'
                ? 'Live WebSocket'
                : streamStatus === 'live-sse'
                  ? 'Crypto Live'
                  : streamStatus === 'polling'
                    ? 'Market Sync'
                    : 'Connecting'}
            </span>
          </div>
        </div>
      </div>

      {/* Main Navigation Row */}
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-6">
          <Link href="/" className="shrink-0">
            <BrandLogo />
          </Link>

          <nav className="hidden items-center gap-1 lg:flex">
            {NAV_LINKS.map((link) => {
              const active =
                link.href === '/'
                  ? pathname === '/'
                  : pathname?.startsWith(link.href);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`rounded-xl px-3.5 py-2 text-sm font-semibold transition ${
                    active
                      ? 'bg-[var(--ct-card)] text-[var(--ct-text)] shadow-sm ring-1 ring-[var(--ct-border-strong)]'
                      : 'text-[var(--ct-text-muted)] hover:bg-[var(--ct-surface)] hover:text-[var(--ct-text)]'
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Global Instant Scrip Search */}
        <div className="relative hidden w-64 xl:block">
          <div className="flex items-center gap-2 rounded-xl border border-[var(--ct-border)] bg-[var(--ct-surface)] px-3 py-1.5 text-sm focus-within:border-[var(--ct-accent)]">
            <Search className="h-4 w-4 text-[var(--ct-text-dim)]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
              placeholder="Search BTC, ETH, SOL, TON..."
              className="w-full bg-transparent text-xs text-[var(--ct-text)] placeholder-[var(--ct-text-dim)] outline-none"
            />
          </div>

          {searchFocused && (
            <div className="absolute left-0 right-0 top-full z-50 mt-2 overflow-hidden rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-surface)] shadow-2xl">
              <div className="border-b border-[var(--ct-border)] px-3 py-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--ct-text-dim)]">
                Quick Jump to Terminal
              </div>
              {searchResults.length === 0 ? (
                <div className="px-3 py-3 text-xs text-[var(--ct-text-muted)]">
                  No matching crypto pairs
                </div>
              ) : (
                searchResults.map((stock) => {
                  const up = stock.change >= 0;
                  return (
                    <button
                      key={stock.symbol}
                      type="button"
                      onMouseDown={() => {
                        router.push(`/trade?symbol=${stock.symbol}`);
                        setQuery('');
                      }}
                      className="flex w-full items-center justify-between px-3 py-2.5 text-left transition hover:bg-[var(--ct-card-hover)]"
                    >
                      <div>
                        <div className="text-xs font-bold text-[var(--ct-text)]">
                          {stock.symbol}/USDT
                        </div>
                        <div className="text-[11px] text-[var(--ct-text-dim)]">
                          {stock.name}
                        </div>
                      </div>
                      <div className="text-right font-mono text-xs tabular-nums">
                        <div className="font-semibold text-[var(--ct-text)]">
                          {formatCryptoPrice(stock.lastPrice)} USDT
                        </div>
                        <div
                          className={
                            up ? 'text-[var(--ct-bull)]' : 'text-[var(--ct-bear)]'
                          }
                        >
                          {formatSignedPct(stock.changePct)}
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle color theme"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--ct-border)] bg-[var(--ct-surface)] text-[var(--ct-text-muted)] transition hover:border-[var(--ct-border-strong)] hover:text-[var(--ct-text)]"
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>

          {isAuthenticated && portfolio?.user ? (
            <>
              <button
                type="button"
                onClick={() => openCheckout({ purpose: 'deposit', amountInr: 200 })}
                className="inline-flex items-center gap-1 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-semibold text-[var(--ct-bull)] transition hover:bg-emerald-500/20 sm:gap-1.5 sm:px-3 sm:py-2"
              >
                <Plus className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Deposit</span>
                <span className="font-mono tabular-nums text-[var(--ct-text)] sm:ml-1">
                  <span className="hidden sm:inline">(</span>
                  {formatInr(portfolio.wallet?.availableBalanceInr || 0, 2)}
                  <span className="hidden sm:inline">)</span>
                </span>
              </button>

              <Link
                href="/dashboard"
                className="hidden items-center gap-2 rounded-xl border border-[var(--ct-border)] bg-[var(--ct-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--ct-text)] transition hover:border-[var(--ct-accent)] sm:inline-flex"
              >
                {isVerified ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-[var(--ct-bull)]" />
                ) : (
                  <ShieldCheck className="h-3.5 w-3.5 text-[var(--ct-amber)]" />
                )}
                <span className="max-w-[120px] truncate">
                  {portfolio.user.fullName}
                </span>
              </Link>

              <button
                type="button"
                onClick={handleLogout}
                title="Sign out"
                aria-label="Sign out"
                className="hidden h-9 w-9 items-center justify-center rounded-xl border border-[var(--ct-border)] bg-[var(--ct-surface)] text-[var(--ct-text-muted)] transition hover:border-rose-500/40 hover:text-[var(--ct-bear)] sm:inline-flex"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </>
          ) : (
            <>
              <Link
                href="/auth/login"
                className="inline-flex items-center gap-1 rounded-xl border border-[var(--ct-border)] bg-[var(--ct-surface)] px-2.5 py-1.5 text-xs font-semibold text-[var(--ct-text)] transition hover:border-[var(--ct-border-strong)] sm:px-3.5 sm:py-2"
              >
                Log In
              </Link>
              <Link
                href="/auth/signup"
                className="inline-flex items-center gap-1 rounded-xl bg-[#FCD535] px-2.5 py-1.5 text-xs font-bold text-[#181A20] shadow-sm transition hover:bg-[#F0B90B] sm:px-3.5 sm:py-2"
              >
                <span className="hidden sm:inline">Open Account</span>
                <span className="sm:hidden">Sign Up</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </>
          )}

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--ct-border)] bg-[var(--ct-surface)] text-[var(--ct-text)] lg:hidden"
          >
            {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="border-t border-[var(--ct-border)] bg-[var(--ct-surface)] px-4 py-4 lg:hidden">
          <div className="mb-3">
            <div className="flex items-center gap-2 rounded-xl border border-[var(--ct-border)] bg-[var(--ct-card)] px-3 py-2 text-sm focus-within:border-[var(--ct-accent)]">
              <Search className="h-4 w-4 text-[var(--ct-text-dim)]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search BTC, ETH, SOL, TON..."
                className="w-full bg-transparent text-xs text-[var(--ct-text)] placeholder-[var(--ct-text-dim)] outline-none"
              />
            </div>
            {query.trim().length > 0 && (
              <div className="mt-2 max-h-48 overflow-y-auto rounded-xl border border-[var(--ct-border)] bg-[var(--ct-card)]">
                {searchResults.length === 0 ? (
                  <div className="px-3 py-2.5 text-xs text-[var(--ct-text-muted)]">
                    No matching crypto pairs
                  </div>
                ) : (
                  searchResults.map((stock) => {
                    const up = stock.change >= 0;
                    return (
                      <button
                        key={stock.symbol}
                        type="button"
                        onClick={() => {
                          setMobileMenuOpen(false);
                          setQuery('');
                          router.push(`/trade?symbol=${stock.symbol}`);
                        }}
                        className="flex w-full items-center justify-between border-b border-[var(--ct-border)] px-3 py-2 text-left last:border-b-0"
                      >
                        <div>
                          <div className="text-xs font-bold text-[var(--ct-text)]">
                            {stock.symbol}/USDT
                          </div>
                          <div className="text-[11px] text-[var(--ct-text-dim)]">
                            {stock.name}
                          </div>
                        </div>
                        <div className="text-right font-mono text-xs tabular-nums">
                          <div className="font-semibold text-[var(--ct-text)]">
                            {formatCryptoPrice(stock.lastPrice)} USDT
                          </div>
                          <div
                            className={
                              up ? 'text-[var(--ct-bull)]' : 'text-[var(--ct-bear)]'
                            }
                          >
                            {formatSignedPct(stock.changePct)}
                          </div>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>
          <div className="flex flex-col gap-2">
            {NAV_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-xl px-3 py-2.5 text-sm font-semibold text-[var(--ct-text)] hover:bg-[var(--ct-card)]"
              >
                {link.label}
              </Link>
            ))}
            <div className="mt-2 grid grid-cols-2 gap-2 border-t border-[var(--ct-border)] pt-3">
              {isAuthenticated ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      openCheckout({ purpose: 'deposit', amountInr: 200 });
                    }}
                    className="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500/15 px-3 py-2.5 text-xs font-semibold text-[var(--ct-bull)]"
                  >
                    <Wallet className="h-4 w-4" />
                    Add Funds
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      handleLogout();
                    }}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-[var(--ct-border)] bg-[var(--ct-card)] px-3 py-2.5 text-xs font-semibold text-[var(--ct-text)]"
                  >
                    <LogOut className="h-4 w-4" />
                    Sign Out
                  </button>
                </>
              ) : (
                <>
                  <Link
                    href="/auth/login"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-[var(--ct-border)] bg-[var(--ct-card)] px-3 py-2.5 text-xs font-semibold text-[var(--ct-text)]"
                  >
                    Log In
                  </Link>
                  <Link
                    href="/auth/signup"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center justify-center gap-1.5 rounded-xl bg-[#FCD535] px-3 py-2.5 text-xs font-bold text-[#181A20]"
                  >
                    <UserCheck className="h-4 w-4" />
                    Open Account
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </header>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-50 border-t border-[var(--ct-border)] bg-[var(--ct-surface)]/95 px-2 pb-[calc(0.35rem+env(safe-area-inset-bottom))] pt-1.5 backdrop-blur-xl lg:hidden"
      >
        <div className="grid grid-cols-5 gap-1">
          {[
            { href: '/', label: 'Home', icon: Home },
            { href: '/markets', label: 'Markets', icon: BarChart3 },
            { href: '/trade', label: 'Terminal', icon: CandlestickChart },
            { href: '/dashboard', label: 'Portfolio', icon: Briefcase },
            {
              href: isAuthenticated ? '/auth/verify' : '/auth/login',
              label: isAuthenticated ? 'KYC' : 'Log In',
              icon: UserCheck,
            },
          ].map((item) => {
            const Icon = item.icon;
            const active =
              item.href === '/'
                ? pathname === '/'
                : pathname?.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[10px] font-bold transition ${
                  active
                    ? 'bg-[#FCD535]/20 text-[var(--ct-text)]'
                    : 'text-[var(--ct-text-muted)]'
                }`}
              >
                <Icon
                  className={`h-4 w-4 ${
                    active ? 'text-[#F0B90B]' : 'text-[var(--ct-text-dim)]'
                  }`}
                />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
