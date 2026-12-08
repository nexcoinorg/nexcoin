import {
  buildIndicesFromInstruments,
  createPlaceholderInstrument,
  CRYPTO_MARKETS,
} from '@/config/crypto-markets';
import { roundCryptoPrice } from '@/lib/format';
import type {
  MarketIndex,
  MarketTickSnapshot,
  StockInstrument,
} from '@/types/trading';

type TickListener = (snapshot: MarketTickSnapshot) => void;

const SYNC_INTERVAL_MS = 2500;
const COINGECKO_REFRESH_MS = 45000;
const BINANCE_BASES = [
  'https://api.binance.com/api/v3',
  'https://data-api.binance.vision/api/v3',
];

interface BinanceTicker24h {
  symbol: string;
  lastPrice: string;
  prevClosePrice: string;
  openPrice: string;
  highPrice: string;
  lowPrice: string;
  priceChange: string;
  priceChangePercent: string;
  quoteVolume: string;
}

interface CoinGeckoMarketRow {
  id: string;
  symbol: string;
  current_price: number | null;
  market_cap: number | null;
  total_volume: number | null;
  high_24h: number | null;
  low_24h: number | null;
  price_change_24h: number | null;
  price_change_percentage_24h: number | null;
  sparkline_in_7d?: { price?: number[] };
}

interface CoinPaprikaRow {
  symbol: string;
  quotes?: {
    USD?: {
      price?: number;
      volume_24h?: number;
      market_cap?: number;
      percent_change_24h?: number;
    };
  };
}

const API_HEADERS = {
  Accept: 'application/json',
  'User-Agent': 'NexCoin-MarketFeed/1.0',
};

async function fetchBinanceTickerRace(
  pairList: string[]
): Promise<BinanceTicker24h[] | null> {
  const query = `symbols=${encodeURIComponent(JSON.stringify(pairList))}`;
  try {
    return await Promise.any(
      BINANCE_BASES.map(async (base) => {
        const res = await fetch(`${base}/ticker/24hr?${query}`, {
          headers: API_HEADERS,
          cache: 'no-store',
          signal: AbortSignal.timeout(4500),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const parsed = (await res.json()) as BinanceTicker24h[];
        if (!Array.isArray(parsed) || parsed.length === 0) {
          throw new Error('Empty ticker list');
        }
        return parsed;
      })
    );
  } catch {
    return null;
  }
}

async function fetchBinance1hSparkline(pairSymbol: string): Promise<number[] | null> {
  try {
    const klines = await Promise.any(
      BINANCE_BASES.map(async (base) => {
        const res = await fetch(
          `${base}/klines?symbol=${pairSymbol}&interval=1h&limit=24`,
          {
            headers: API_HEADERS,
            cache: 'no-store',
            signal: AbortSignal.timeout(4000),
          }
        );
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return (await res.json()) as Array<[number, string, string, string, string]>;
      })
    );
    if (!Array.isArray(klines) || klines.length < 2) return null;
    return klines.map((k) => roundCryptoPrice(Number(k[4])));
  } catch {
    return null;
  }
}

async function fetchCoinPaprikaBySymbol(): Promise<Map<string, CoinPaprikaRow> | null> {
  try {
    const res = await fetch('https://api.coinpaprika.com/v1/tickers?limit=150', {
      headers: API_HEADERS,
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    const rows = (await res.json()) as CoinPaprikaRow[];
    if (!Array.isArray(rows) || rows.length === 0) return null;
    const map = new Map<string, CoinPaprikaRow>();
    for (const r of rows) {
      const sym = String(r.symbol || '').toUpperCase();
      if (sym && !map.has(sym)) map.set(sym, r);
    }
    return map;
  } catch {
    return null;
  }
}

async function fetchCoinGeckoMarkets(): Promise<Map<string, CoinGeckoMarketRow> | null> {
  try {
    const ids = CRYPTO_MARKETS.map((m) => m.coinGeckoId).join(',');
    const url = `https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=${encodeURIComponent(
      ids
    )}&sparkline=true&price_change_percentage=24h`;
    const res = await fetch(url, {
      headers: API_HEADERS,
      cache: 'no-store',
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return null;
    const rows = (await res.json()) as CoinGeckoMarketRow[];
    if (!Array.isArray(rows) || rows.length === 0) return null;
    return new Map(rows.map((r) => [r.id, r]));
  } catch {
    return null;
  }
}

/**
 * Real-Time Crypto Market Feed Engine
 * -----------------------------------------------------------------------------
 * Polls live 24h market tickers by racing Binance Global & Binance Data Vision,
 * enriched with real-time CoinGecko market capitalization and 7d sparklines
 * (which also serve as an automatic price failover). Never injects fake quotes.
 */
class MarketFeedEngine {
  private indices: MarketIndex[] = [];
  private stocks: StockInstrument[] = CRYPTO_MARKETS.map(createPlaceholderInstrument);
  private tickCount = 0;
  private listeners = new Set<TickListener>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private syncPromise: Promise<boolean> | null = null;
  private lastUpstreamSyncMs = 0;
  private lastCoinGeckoSyncMs = 0;
  private coinGeckoCache: Map<string, CoinGeckoMarketRow> = new Map();
  private coinPaprikaCache: Map<string, CoinPaprikaRow> = new Map();
  private klineSparklines: Map<string, number[]> = new Map();
  private hasLiveSnapshot = false;

  private ensureRunning() {
    if (!this.timer) {
      this.timer = setInterval(() => {
        void this.stepSimulation();
      }, SYNC_INTERVAL_MS);
      if (typeof this.timer.unref === 'function') {
        this.timer.unref();
      }
    }
    if (
      (!this.hasLiveSnapshot || Date.now() - this.lastUpstreamSyncMs > SYNC_INTERVAL_MS) &&
      !this.syncPromise
    ) {
      void this.syncFromLiveExchange();
    }
  }

  public async ensureFreshSnapshot(maxAgeMs = SYNC_INTERVAL_MS): Promise<MarketTickSnapshot> {
    if (!this.hasLiveSnapshot || Date.now() - this.lastUpstreamSyncMs > maxAgeMs) {
      await this.syncFromLiveExchange();
    }
    return this.getMarketSnapshot();
  }

  public async syncFromLiveExchange(): Promise<boolean> {
    if (this.syncPromise) return this.syncPromise;

    this.syncPromise = (async () => {
      try {
        const pairList = this.stocks.map((s) => s.pairSymbol || `${s.symbol}USDT`);
        const shouldRefreshCg =
          this.coinGeckoCache.size === 0 ||
          Date.now() - this.lastCoinGeckoSyncMs > COINGECKO_REFRESH_MS;

        const [binanceRows, cgMap] = await Promise.all([
          fetchBinanceTickerRace(pairList),
          shouldRefreshCg ? fetchCoinGeckoMarkets() : Promise.resolve(null),
        ]);

        if (cgMap && cgMap.size > 0) {
          this.coinGeckoCache = cgMap;
          this.lastCoinGeckoSyncMs = Date.now();
        } else if (
          this.coinGeckoCache.size === 0 &&
          this.coinPaprikaCache.size === 0
        ) {
          const pap = await fetchCoinPaprikaBySymbol();
          if (pap && pap.size > 0) {
            this.coinPaprikaCache = pap;
          }
        }

        // If CoinGecko sparklines are unavailable on cold start, hydrate real 24h 1h klines from Binance
        if (this.coinGeckoCache.size === 0 && this.klineSparklines.size === 0 && binanceRows) {
          const klineResults = await Promise.allSettled(
            pairList.map(async (pair) => ({
              pair,
              pts: await fetchBinance1hSparkline(pair),
            }))
          );
          for (const res of klineResults) {
            if (res.status === 'fulfilled' && res.value.pts) {
              this.klineSparklines.set(res.value.pair, res.value.pts);
            }
          }
        }

        const cgById = this.coinGeckoCache;
        const binanceByPair = new Map(
          (binanceRows || []).map((r) => [r.symbol.toUpperCase(), r])
        );

        if (!binanceRows && cgById.size === 0 && this.coinPaprikaCache.size === 0) {
          return false;
        }

        const metaBySymbol = new Map(CRYPTO_MARKETS.map((m) => [m.symbol, m]));

        this.stocks = this.stocks.map((coin) => {
          const meta = metaBySymbol.get(coin.symbol);
          const pair = (coin.pairSymbol || `${coin.symbol}USDT`).toUpperCase();
          const live = binanceByPair.get(pair);
          const cg = meta ? cgById.get(meta.coinGeckoId) : undefined;
          const pap = this.coinPaprikaCache.get(coin.symbol)?.quotes?.USD;

          const rawCap = cg?.market_cap || pap?.market_cap || 0;
          const realMarketCapMillionUsd =
            rawCap > 0
              ? Math.round((rawCap / 1_000_000) * 100) / 100
              : coin.marketCapCr;

          const cgSpark = cg?.sparkline_in_7d?.price?.length
            ? cg.sparkline_in_7d.price.slice(-24).map(roundCryptoPrice)
            : this.klineSparklines.get(pair) || null;

          if (live && Number(live.lastPrice) > 0) {
            const lastPrice = roundCryptoPrice(Number(live.lastPrice));
            const prevClose = roundCryptoPrice(
              Number(live.prevClosePrice) || coin.prevClose || lastPrice
            );
            const dayOpen = roundCryptoPrice(
              Number(live.openPrice) || prevClose
            );
            const dayHigh = roundCryptoPrice(
              Number(live.highPrice) || Math.max(coin.dayHigh, lastPrice)
            );
            const dayLow = roundCryptoPrice(
              Number(live.lowPrice) || (coin.dayLow > 0 ? Math.min(coin.dayLow, lastPrice) : lastPrice)
            );
            const change = roundCryptoPrice(
              Number(live.priceChange) || lastPrice - prevClose
            );
            const changePct =
              Math.round((Number(live.priceChangePercent) || 0) * 100) / 100;
            const volume = Math.round(Number(live.quoteVolume) || coin.volume);

            const baseSpark =
              coin.sparkline.length >= 12
                ? coin.sparkline
                : cgSpark || (coin.sparkline.length >= 2 ? coin.sparkline : [prevClose, lastPrice]);

            return {
              ...coin,
              basePrice: lastPrice,
              lastPrice,
              prevClose,
              dayOpen,
              dayHigh,
              dayLow,
              change,
              changePct,
              volume,
              marketCapCr: realMarketCapMillionUsd,
              isLiveFeed: true,
              sparkline: [...baseSpark.slice(-23), lastPrice],
            };
          }

          if (cg && cg.current_price && cg.current_price > 0) {
            const lastPrice = roundCryptoPrice(cg.current_price);
            const change = roundCryptoPrice(cg.price_change_24h || 0);
            const prevClose = roundCryptoPrice(lastPrice - change);
            const changePct =
              Math.round((cg.price_change_percentage_24h || 0) * 100) / 100;
            const baseSpark =
              coin.sparkline.length >= 12
                ? coin.sparkline
                : cgSpark || [prevClose, lastPrice];

            return {
              ...coin,
              exchange: 'OKX',
              basePrice: lastPrice,
              lastPrice,
              prevClose,
              dayOpen: prevClose,
              dayHigh: roundCryptoPrice(cg.high_24h || lastPrice),
              dayLow: roundCryptoPrice(cg.low_24h || lastPrice),
              change,
              changePct,
              volume: Math.round(cg.total_volume || coin.volume),
              marketCapCr: realMarketCapMillionUsd,
              isLiveFeed: true,
              sparkline: [...baseSpark.slice(-23), lastPrice],
            };
          }

          if (pap && pap.price && pap.price > 0) {
            const lastPrice = roundCryptoPrice(pap.price);
            const changePct = Math.round((pap.percent_change_24h || 0) * 100) / 100;
            const prevClose = roundCryptoPrice(lastPrice / (1 + changePct / 100));
            const baseSpark =
              coin.sparkline.length >= 12
                ? coin.sparkline
                : cgSpark || [prevClose, lastPrice];

            return {
              ...coin,
              exchange: 'OKX',
              basePrice: lastPrice,
              lastPrice,
              prevClose,
              dayOpen: prevClose,
              dayHigh: lastPrice,
              dayLow: prevClose,
              change: roundCryptoPrice(lastPrice - prevClose),
              changePct,
              volume: Math.round(pap.volume_24h || coin.volume),
              marketCapCr: realMarketCapMillionUsd,
              isLiveFeed: true,
              sparkline: [...baseSpark.slice(-23), lastPrice],
            };
          }

          return coin;
        });

        this.hasLiveSnapshot = this.stocks.some((s) => s.lastPrice > 0);
        this.indices = buildIndicesFromInstruments(this.stocks);
        this.lastUpstreamSyncMs = Date.now();
        return this.hasLiveSnapshot;
      } catch {
        return false;
      } finally {
        this.syncPromise = null;
      }
    })();

    return this.syncPromise;
  }

  public async stepSimulation(): Promise<MarketTickSnapshot> {
    this.tickCount += 1;
    const isFresh =
      this.hasLiveSnapshot && Date.now() - this.lastUpstreamSyncMs <= 1200;
    const synced = isFresh ? true : await this.syncFromLiveExchange();

    if (!synced) {
      this.stocks = this.stocks.map((coin) => ({
        ...coin,
        isLiveFeed: false,
      }));
    }

    const snapshot = this.getMarketSnapshot();
    for (const listener of this.listeners) {
      try {
        listener(snapshot);
      } catch {
        // Ignore disconnected listeners
      }
    }
    return snapshot;
  }

  public dispose() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.listeners.clear();
  }

  public getMarketSnapshot(): MarketTickSnapshot {
    this.ensureRunning();
    const liveStocks = this.stocks.filter((s) => s.lastPrice > 0);
    return {
      timestamp: new Date().toISOString(),
      tickCount: this.tickCount,
      indices: this.indices.map((i) => ({ ...i, sparkline: [...i.sparkline] })),
      stocks: liveStocks.map((s) => ({ ...s, sparkline: [...s.sparkline] })),
    };
  }

  public getStockBySymbol(symbol: string): StockInstrument | undefined {
    this.ensureRunning();
    const upper = symbol.trim().toUpperCase().replace(/USDT$/, '');
    const hit = this.stocks.find((s) => s.symbol === upper);
    return hit && hit.lastPrice > 0 ? hit : undefined;
  }

  public subscribeTicks(listener: TickListener): () => void {
    this.ensureRunning();
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
}

const ENGINE_VERSION = 'crypto-realtime-v3';

const globalForFeed = globalThis as unknown as {
  __nexCoinMarketFeed?: MarketFeedEngine;
  __nexCoinMarketFeedVersion?: string;
};

if (
  globalForFeed.__nexCoinMarketFeed &&
  globalForFeed.__nexCoinMarketFeedVersion !== ENGINE_VERSION
) {
  const legacy = globalForFeed.__nexCoinMarketFeed as unknown as {
    dispose?: () => void;
    timer?: ReturnType<typeof setInterval> | null;
  };
  if (typeof legacy.dispose === 'function') {
    legacy.dispose();
  } else if (legacy.timer) {
    clearInterval(legacy.timer);
  }
  globalForFeed.__nexCoinMarketFeed = undefined;
}

export const marketFeed =
  globalForFeed.__nexCoinMarketFeed ?? new MarketFeedEngine();

if (!globalForFeed.__nexCoinMarketFeed) {
  globalForFeed.__nexCoinMarketFeed = marketFeed;
  globalForFeed.__nexCoinMarketFeedVersion = ENGINE_VERSION;
}
