import { NextResponse } from 'next/server';
import { CRYPTO_MARKET_MAP } from '@/config/crypto-markets';
import { roundCryptoPrice, roundQty } from '@/lib/format';

const BINANCE_BASES = [
  'https://api.binance.com/api/v3',
  'https://data-api.binance.vision/api/v3',
];

export interface CryptoCandlePoint {
  time: number; // Unix timestamp in seconds (used by lightweight-charts)
  timeMs: number;
  timeLabel: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface CryptoDepthLevel {
  price: number;
  qty: number;
}

export interface CryptoPublicTrade {
  id: string;
  time: string;
  price: number;
  qty: number;
  quoteQty: number;
  isBuy: boolean;
}

interface ChartCacheEntry {
  expiresAt: number;
  payload: {
    symbol: string;
    pairSymbol: string;
    interval: string;
    source: 'binance-live' | 'coinbase-live' | 'cached' | 'unavailable';
    candles: CryptoCandlePoint[];
    bids: CryptoDepthLevel[];
    asks: CryptoDepthLevel[];
    recentTrades: CryptoPublicTrade[];
    updatedAt: string;
  };
}

const VALID_INTERVALS: Record<string, string> = {
  '1m': '1m',
  '5m': '5m',
  '15m': '15m',
  '1h': '1h',
  '4h': '4h',
  '1D': '1d',
  '1d': '1d',
  '1W': '1w',
  '1w': '1w',
};

const COINBASE_GRANULARITY: Record<string, number> = {
  '1m': 60,
  '5m': 300,
  '15m': 900,
  '1h': 3600,
  '4h': 3600,
  '1d': 86400,
  '1w': 86400,
};

const g = globalThis as unknown as {
  __nexCoinChartCache?: Map<string, ChartCacheEntry>;
};

function getChartCache() {
  if (!g.__nexCoinChartCache) {
    g.__nexCoinChartCache = new Map();
  }
  return g.__nexCoinChartCache;
}

function formatCandleTime(ms: number, interval: string): string {
  const d = new Date(ms);
  if (interval === '1d' || interval === '1w') {
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }
  return d.toLocaleTimeString('en-US', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
  });
}

async function fetchBinanceRace<T>(
  pathWithQuery: string,
  timeoutMs = 4500
): Promise<T | null> {
  try {
    return await Promise.any(
      BINANCE_BASES.map(async (base) => {
        const res = await fetch(`${base}${pathWithQuery}`, {
          cache: 'no-store',
          signal: AbortSignal.timeout(timeoutMs),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return (await res.json()) as T;
      })
    );
  } catch {
    return null;
  }
}

async function fetchCoinbaseFallback(symbol: string, interval: string) {
  const pair = CRYPTO_MARKET_MAP.get(symbol)?.coinbasePair;
  if (!pair) return null;
  const gran = COINBASE_GRANULARITY[interval] || 900;

  try {
    const [candlesRes, bookRes, tradesRes] = await Promise.all([
      fetch(
        `https://api.exchange.coinbase.com/products/${pair}/candles?granularity=${gran}`,
        { cache: 'no-store', signal: AbortSignal.timeout(4500) }
      ),
      fetch(`https://api.exchange.coinbase.com/products/${pair}/book?level=2`, {
        cache: 'no-store',
        signal: AbortSignal.timeout(4000),
      }),
      fetch(
        `https://api.exchange.coinbase.com/products/${pair}/trades?limit=20`,
        { cache: 'no-store', signal: AbortSignal.timeout(4000) }
      ),
    ]);

    if (!candlesRes.ok) return null;
    const rawCandles = (await candlesRes.json()) as Array<
      [number, number, number, number, number, number]
    >;
    if (!Array.isArray(rawCandles) || rawCandles.length === 0) return null;

    // Coinbase returns newest-first: [timeSec, low, high, open, close, volume]
    const candles: CryptoCandlePoint[] = rawCandles
      .slice(0, 250)
      .reverse()
      .map((c) => ({
        time: Number(c[0]),
        timeMs: Number(c[0]) * 1000,
        timeLabel: formatCandleTime(Number(c[0]) * 1000, interval),
        open: roundCryptoPrice(Number(c[3])),
        high: roundCryptoPrice(Number(c[2])),
        low: roundCryptoPrice(Number(c[1])),
        close: roundCryptoPrice(Number(c[4])),
        volume: Number(c[5]),
      }));

    const bookJson = bookRes.ok
      ? ((await bookRes.json()) as {
          bids?: Array<[string, string, number]>;
          asks?: Array<[string, string, number]>;
        })
      : null;

    const tradesJson = tradesRes.ok
      ? ((await tradesRes.json()) as Array<{
          trade_id: number;
          price: string;
          size: string;
          time: string;
          side: 'buy' | 'sell';
        }>)
      : [];

    const bids: CryptoDepthLevel[] = (bookJson?.bids || [])
      .slice(0, 10)
      .map(([p, q]) => ({
        price: roundCryptoPrice(Number(p)),
        qty: roundQty(Number(q)),
      }));

    const asks: CryptoDepthLevel[] = (bookJson?.asks || [])
      .slice(0, 10)
      .map(([p, q]) => ({
        price: roundCryptoPrice(Number(p)),
        qty: roundQty(Number(q)),
      }));

    const recentTrades: CryptoPublicTrade[] = Array.isArray(tradesJson)
      ? tradesJson.slice(0, 16).map((t) => {
          const p = roundCryptoPrice(Number(t.price));
          const q = roundQty(Number(t.size));
          return {
            id: String(t.trade_id),
            time: new Date(t.time).toLocaleTimeString('en-US', { hour12: false }),
            price: p,
            qty: q,
            quoteQty: roundCryptoPrice(p * q),
            isBuy: t.side === 'buy',
          };
        })
      : [];

    return { candles, bids, asks, recentTrades };
  } catch {
    return null;
  }
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const rawSymbol = (searchParams.get('symbol') || 'BTC')
    .trim()
    .toUpperCase()
    .replace(/USDT$/, '');
  const rawTf = searchParams.get('interval') || '15m';
  const interval = VALID_INTERVALS[rawTf] || '15m';
  const pairSymbol = `${rawSymbol}USDT`;
  const cacheKey = `${pairSymbol}:${interval}`;

  const cache = getChartCache();
  const cached = cache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return NextResponse.json(cached.payload, {
      headers: { 'Cache-Control': 'no-store' },
    });
  }

  try {
    const [klinesJson, depthJson, tradesJson] = await Promise.all([
      fetchBinanceRace<Array<[number, string, string, string, string, string]>>(
        `/klines?symbol=${pairSymbol}&interval=${interval}&limit=250`,
        4500
      ),
      fetchBinanceRace<{
        bids?: Array<[string, string]>;
        asks?: Array<[string, string]>;
      }>(`/depth?symbol=${pairSymbol}&limit=10`, 4000),
      fetchBinanceRace<
        Array<{
          id: number;
          price: string;
          qty: string;
          quoteQty: string;
          time: number;
          isBuyerMaker: boolean;
        }>
      >(`/trades?symbol=${pairSymbol}&limit=18`, 4000),
    ]);

    if (
      Array.isArray(klinesJson) &&
      klinesJson.length > 0 &&
      depthJson?.bids &&
      depthJson?.asks &&
      Array.isArray(tradesJson)
    ) {
      const candles: CryptoCandlePoint[] = klinesJson.map((k) => {
        const ms = Number(k[0]);
        return {
          time: Math.floor(ms / 1000),
          timeMs: ms,
          timeLabel: formatCandleTime(ms, interval),
          open: roundCryptoPrice(Number(k[1])),
          high: roundCryptoPrice(Number(k[2])),
          low: roundCryptoPrice(Number(k[3])),
          close: roundCryptoPrice(Number(k[4])),
          volume: Number(k[5]),
        };
      });

      const bids: CryptoDepthLevel[] = depthJson.bids
        .slice(0, 10)
        .map(([p, q]) => ({
          price: roundCryptoPrice(Number(p)),
          qty: roundQty(Number(q)),
        }));

      const asks: CryptoDepthLevel[] = depthJson.asks
        .slice(0, 10)
        .map(([p, q]) => ({
          price: roundCryptoPrice(Number(p)),
          qty: roundQty(Number(q)),
        }));

      const recentTrades: CryptoPublicTrade[] = tradesJson
        .slice()
        .reverse()
        .slice(0, 16)
        .map((t) => ({
          id: String(t.id),
          time: new Date(t.time).toLocaleTimeString('en-US', { hour12: false }),
          price: roundCryptoPrice(Number(t.price)),
          qty: roundQty(Number(t.qty)),
          quoteQty: roundCryptoPrice(Number(t.quoteQty)),
          isBuy: !t.isBuyerMaker,
        }));

      const payload = {
        symbol: rawSymbol,
        pairSymbol,
        interval,
        source: 'binance-live' as const,
        candles,
        bids,
        asks,
        recentTrades,
        updatedAt: new Date().toISOString(),
      };

      cache.set(cacheKey, {
        expiresAt: Date.now() + 1500,
        payload,
      });

      return NextResponse.json(payload, {
        headers: { 'Cache-Control': 'no-store' },
      });
    }

    // Automatic secondary live exchange failover (Coinbase Public API)
    const cb = await fetchCoinbaseFallback(rawSymbol, interval);
    if (cb) {
      const payload = {
        symbol: rawSymbol,
        pairSymbol,
        interval,
        source: 'coinbase-live' as const,
        candles: cb.candles,
        bids: cb.bids,
        asks: cb.asks,
        recentTrades: cb.recentTrades,
        updatedAt: new Date().toISOString(),
      };
      cache.set(cacheKey, {
        expiresAt: Date.now() + 2000,
        payload,
      });
      return NextResponse.json(payload, {
        headers: { 'Cache-Control': 'no-store' },
      });
    }
  } catch {
    // Return last cached verified response or explicit unavailable status
  }

  if (cached) {
    return NextResponse.json(
      { ...cached.payload, source: 'cached' as const },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  }

  return NextResponse.json(
    {
      symbol: rawSymbol,
      pairSymbol,
      interval,
      source: 'unavailable' as const,
      candles: [],
      bids: [],
      asks: [],
      recentTrades: [],
      updatedAt: new Date().toISOString(),
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
