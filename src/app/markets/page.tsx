'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Activity, Search, Star, TrendingDown, TrendingUp } from 'lucide-react';
import { useMarket } from '@/components/MarketProvider';
import { Sparkline } from '@/components/Sparkline';
import {
  formatCompactVolume,
  formatCryptoPrice,
  formatNumberIn,
  formatSignedPct,
} from '@/lib/format';
import type { WatchlistColor } from '@/types/trading';

const TAG_DOTS: Record<WatchlistColor, string> = {
  emerald: 'bg-emerald-400',
  indigo: 'bg-indigo-400',
  amber: 'bg-amber-400',
  rose: 'bg-rose-400',
};

export default function MarketsPage() {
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

  const [search, setSearch] = useState('');
  const [sectorFilter, setSectorFilter] = useState<string>('ALL');

  const sectors = useMemo(() => {
    const unique = Array.from(new Set(stocks.map((s) => s.sector)));
    return ['ALL', ...unique];
  }, [stocks]);

  const watchMap = useMemo(() => {
    const map = new Map<string, WatchlistColor>();
    for (const item of portfolio?.watchlist || []) {
      map.set(item.symbol, item.colorTag);
    }
    return map;
  }, [portfolio]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return stocks.filter((s) => {
      const matchSector = sectorFilter === 'ALL' || s.sector === sectorFilter;
      const matchSearch =
        !q ||
        s.symbol.toLowerCase().includes(q) ||
        s.name.toLowerCase().includes(q) ||
        s.sector.toLowerCase().includes(q);
      return matchSector && matchSearch;
    });
  }, [stocks, sectorFilter, search]);

  const topGainer = useMemo(
    () => [...stocks].sort((a, b) => b.changePct - a.changePct)[0],
    [stocks]
  );
  const topLoser = useMemo(
    () => [...stocks].sort((a, b) => a.changePct - b.changePct)[0],
    [stocks]
  );

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-8">
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-[var(--ct-bull)]">
            <Activity className="h-3.5 w-3.5" />
            <span>
              {streamStatus === 'live-ws'
                ? 'Real-Time WebSocket Feed'
                : streamStatus === 'live-sse'
                  ? 'Live SSE Market Stream'
                  : 'Live Market Feed'}
            </span>
          </div>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-[var(--ct-text)]">
            Live Crypto Markets &amp; USDT Screener
          </h1>
          <p className="mt-1 text-sm text-[var(--ct-text-muted)]">
            Real-time spot &amp; alpha crypto prices against USDT, watchlist tags, and instant trade terminal access.
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-xl border border-[var(--ct-border)] bg-[var(--ct-surface)] px-3.5 py-2.5">
          <Search className="h-4 w-4 text-[var(--ct-text-dim)]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search BTC, ETH, SOL, TON, DeFi..."
            className="w-56 bg-transparent text-xs text-[var(--ct-text)] placeholder-[var(--ct-text-dim)] outline-none"
          />
        </div>
      </div>

      {/* Live Indices + Movers Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {indices.slice(0, 3).map((idx) => {
          const up = idx.change >= 0;
          return (
            <div
              key={idx.symbol}
              className="rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-surface)] p-4"
            >
              <div className="text-xs font-bold text-[var(--ct-text-muted)]">
                {idx.symbol}
              </div>
              <div className="mt-1 font-mono text-xl font-extrabold tabular-nums text-[var(--ct-text)]">
                {formatNumberIn(idx.value)}
              </div>
              <div
                className={`mt-1 font-mono text-xs font-semibold tabular-nums ${
                  up ? 'text-[var(--ct-bull)]' : 'text-[var(--ct-bear)]'
                }`}
              >
                {idx.change >= 0 ? '+' : ''}
                {idx.change.toFixed(2)} ({formatSignedPct(idx.changePct)})
              </div>
            </div>
          );
        })}

        {topGainer && (
          <Link
            href={`/trade?symbol=${topGainer.symbol}`}
            className="rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-4 transition hover:bg-emerald-500/10"
          >
            <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--ct-bull)]">
              <TrendingUp className="h-3.5 w-3.5" />
              Top Gainer
            </div>
            <div className="mt-1 text-base font-extrabold text-[var(--ct-text)]">
              {topGainer.symbol}/USDT
            </div>
            <div className="font-mono text-xs font-semibold text-[var(--ct-bull)]">
              {formatCryptoPrice(topGainer.lastPrice)} USDT ({formatSignedPct(topGainer.changePct)})
            </div>
          </Link>
        )}

        {topLoser && (
          <Link
            href={`/trade?symbol=${topLoser.symbol}`}
            className="rounded-2xl border border-rose-500/30 bg-rose-500/5 p-4 transition hover:bg-rose-500/10"
          >
            <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--ct-bear)]">
              <TrendingDown className="h-3.5 w-3.5" />
              Top Mover Down
            </div>
            <div className="mt-1 text-base font-extrabold text-[var(--ct-text)]">
              {topLoser.symbol}/USDT
            </div>
            <div className="font-mono text-xs font-semibold text-[var(--ct-bear)]">
              {formatCryptoPrice(topLoser.lastPrice)} USDT ({formatSignedPct(topLoser.changePct)})
            </div>
          </Link>
        )}
      </div>

      {/* Sector Pills */}
      <div className="flex flex-wrap gap-2">
        {sectors.map((sector) => (
          <button
            key={sector}
            type="button"
            onClick={() => setSectorFilter(sector)}
            className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
              sectorFilter === sector
                ? 'bg-[#FCD535] text-[#181A20]'
                : 'border border-[var(--ct-border)] bg-[var(--ct-surface)] text-[var(--ct-text-muted)] hover:text-[var(--ct-text)]'
            }`}
          >
            {sector}
          </button>
        ))}
      </div>

      {/* Full Screener Table */}
      <div className="overflow-hidden rounded-3xl border border-[var(--ct-border)] bg-[var(--ct-surface)] shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[880px] text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--ct-border)] bg-[var(--ct-card)] text-[11px] font-bold uppercase tracking-wider text-[var(--ct-text-dim)]">
                <th className="px-5 py-3.5">Pair</th>
                <th className="px-4 py-3.5">Watchlist Tag</th>
                <th className="px-4 py-3.5 text-right">Last Price (USDT)</th>
                <th className="px-4 py-3.5 text-right">24h Change</th>
                <th className="px-4 py-3.5 text-center">Trend</th>
                <th className="px-4 py-3.5 text-right">24h Volume</th>
                <th className="px-4 py-3.5 text-right">Market Cap</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--ct-border)]">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-5 py-12 text-center text-sm text-[var(--ct-text-muted)]"
                  >
                    {stocks.length === 0
                      ? 'Connecting to live crypto market feeds...'
                      : 'No crypto pairs match your filter.'}
                  </td>
                </tr>
              ) : (
                filtered.map((stock) => {
                const up = stock.change >= 0;
                const tag = watchMap.get(stock.symbol);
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
                    className={`transition hover:bg-[var(--ct-card)]/60 ${pulse}`}
                  >
                    <td className="px-5 py-3.5">
                      <Link
                        href={`/trade?symbol=${stock.symbol}`}
                        className="font-bold text-[var(--ct-text)] hover:text-[var(--ct-accent)]"
                      >
                        {stock.symbol}/USDT
                      </Link>
                      <div className="text-xs text-[var(--ct-text-muted)]">
                        {stock.name}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            if (!portfolio?.authenticated) {
                              router.push('/auth/login');
                              return;
                            }
                            toggleWatchlist(stock.symbol);
                          }}
                          className={`rounded p-1 ${
                            tag ? 'text-amber-400' : 'text-[var(--ct-text-dim)]'
                          }`}
                          title="Toggle watchlist"
                        >
                          <Star
                            className="h-4 w-4"
                            fill={tag ? 'currentColor' : 'none'}
                          />
                        </button>
                        {(['emerald', 'indigo', 'amber', 'rose'] as WatchlistColor[]).map(
                          (color) => (
                            <button
                              key={color}
                              type="button"
                              onClick={() => {
                                if (!portfolio?.authenticated) {
                                  router.push('/auth/login');
                                  return;
                                }
                                toggleWatchlist(stock.symbol, color);
                              }}
                              aria-label={`Tag ${stock.symbol} ${color}`}
                              className={`h-3 w-3 rounded-full transition ${TAG_DOTS[color]} ${
                                tag === color
                                  ? 'scale-125 ring-2 ring-white/80'
                                  : 'opacity-40 hover:opacity-100'
                              }`}
                            />
                          )
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono font-bold tabular-nums text-[var(--ct-text)]">
                      {formatCryptoPrice(stock.lastPrice)} USDT
                    </td>
                    <td
                      className={`px-4 py-3.5 text-right font-mono text-xs font-semibold tabular-nums ${
                        up ? 'text-[var(--ct-bull)]' : 'text-[var(--ct-bear)]'
                      }`}
                    >
                      {formatSignedPct(stock.changePct)}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex justify-center">
                        <Sparkline data={stock.sparkline} positive={up} />
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-xs tabular-nums text-[var(--ct-text-muted)]">
                      ${formatCompactVolume(stock.volume)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-xs tabular-nums text-[var(--ct-text-muted)]">
                      ${formatCompactVolume(stock.marketCapCr * 1_000_000)}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-2">
                        <Link
                          href={`/trade?symbol=${stock.symbol}`}
                          className="rounded-xl border border-[var(--ct-border)] bg-[var(--ct-card)] px-3 py-1.5 text-xs font-semibold text-[var(--ct-text)] hover:border-[var(--ct-accent)]"
                        >
                          Terminal
                        </Link>
                        <button
                          type="button"
                          onClick={() =>
                            openCheckout({
                              purpose: 'stock_purchase',
                              symbol: stock.symbol,
                              quantity: 1,
                            })
                          }
                          className="rounded-xl bg-[var(--ct-bull)] px-3 py-1.5 text-xs font-bold text-slate-950"
                        >
                          Buy Direct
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
    </div>
  );
}
