'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  buildIndicesFromInstruments,
  CRYPTO_MARKETS,
} from '@/config/crypto-markets';
import { formatCryptoPrice, roundCryptoPrice } from '@/lib/format';
import type {
  HoldingItem,
  MarketIndex,
  MarketTickSnapshot,
  PaymentPurpose,
  PortfolioSnapshot,
  StockInstrument,
  WatchlistColor,
} from '@/types/trading';

export interface CheckoutRequest {
  purpose: PaymentPurpose;
  amountInr?: number;
  symbol?: string;
  quantity?: number;
  p2pOrderId?: string;
}

export interface PriceAlertRule {
  id: string;
  symbol: string;
  targetPrice: number;
  direction: 'above' | 'below';
  triggered: boolean;
}

export type MarketStreamStatus = 'live-ws' | 'live-sse' | 'polling' | 'connecting';

interface MarketContextValue {
  indices: MarketIndex[];
  stocks: StockInstrument[];
  tickCount: number;
  lastUpdated: string;
  streamStatus: MarketStreamStatus;
  priceDirection: Record<string, 'up' | 'down' | 'flat'>;
  portfolio: PortfolioSnapshot | null;
  liveHoldings: HoldingItem[];
  portfolioSummary: {
    investedTotal: number;
    currentTotal: number;
    unrealizedPnl: number;
    unrealizedPnlPct: number;
    dayPnl: number;
  };
  theme: 'dark' | 'light';
  toggleTheme: () => void;
  refreshPortfolio: () => Promise<void>;
  toggleWatchlist: (symbol: string, colorTag?: WatchlistColor) => Promise<void>;
  checkoutModal: CheckoutRequest | null;
  openCheckout: (req: CheckoutRequest) => void;
  closeCheckout: () => void;
  priceAlerts: PriceAlertRule[];
  addPriceAlert: (symbol: string, targetPrice: number, direction: 'above' | 'below') => void;
  removePriceAlert: (id: string) => void;
  lastAlertNotification: string | null;
  dismissAlertNotification: () => void;
}

function safeGetStoredTheme(): 'dark' | 'light' {
  try {
    const saved = window.localStorage.getItem('nexcoin-theme');
    return saved === 'dark' || saved === 'light' ? saved : 'light';
  } catch {
    return 'light';
  }
}

function safeSetStoredTheme(theme: 'dark' | 'light'): void {
  try {
    window.localStorage.setItem('nexcoin-theme', theme);
  } catch {
    // Ignore storage errors in private / restricted mobile webviews
  }
}

const WS_BASES = [
  'wss://stream.binance.com:9443/stream',
  'wss://data-stream.binance.vision/stream',
];

const MarketContext = createContext<MarketContextValue | null>(null);

export function MarketProvider({ children }: { children: React.ReactNode }) {
  const [indices, setIndices] = useState<MarketIndex[]>([]);
  const [stocks, setStocks] = useState<StockInstrument[]>([]);
  const [tickCount, setTickCount] = useState(0);
  const [lastUpdated, setLastUpdated] = useState<string>('');
  const [streamStatus, setStreamStatus] = useState<MarketStreamStatus>('connecting');
  const [priceDirection, setPriceDirection] = useState<
    Record<string, 'up' | 'down' | 'flat'>
  >({});
  const [portfolio, setPortfolio] = useState<PortfolioSnapshot | null>(null);
  const [theme, setTheme] = useState<'dark' | 'light'>('light');
  const [checkoutModal, setCheckoutModal] = useState<CheckoutRequest | null>(null);
  const [priceAlerts, setPriceAlerts] = useState<PriceAlertRule[]>([]);
  const [lastAlertNotification, setLastAlertNotification] = useState<string | null>(null);

  const prevPricesRef = useRef<Record<string, number>>({});
  const stocksRef = useRef<StockInstrument[]>([]);
  const tickCountRef = useRef(0);
  const alertsRef = useRef<PriceAlertRule[]>([]);

  const applySnapshot = useCallback((snapshot: MarketTickSnapshot) => {
    if (!snapshot.stocks || snapshot.stocks.length === 0) return;

    const nextDirections: Record<string, 'up' | 'down' | 'flat'> = {};

    for (const s of snapshot.stocks) {
      const prev = prevPricesRef.current[s.symbol];
      if (prev !== undefined) {
        nextDirections[s.symbol] =
          s.lastPrice > prev ? 'up' : s.lastPrice < prev ? 'down' : 'flat';
      }
      prevPricesRef.current[s.symbol] = s.lastPrice;
    }

    for (const idx of snapshot.indices) {
      const prev = prevPricesRef.current[idx.symbol];
      if (prev !== undefined) {
        nextDirections[idx.symbol] =
          idx.value > prev ? 'up' : idx.value < prev ? 'down' : 'flat';
      }
      prevPricesRef.current[idx.symbol] = idx.value;
    }

    if (alertsRef.current.length > 0) {
      const stockMap = new Map(snapshot.stocks.map((st) => [st.symbol, st.lastPrice]));
      let hitMsg: string | null = null;
      let changed = false;
      const updatedAlerts = alertsRef.current.map((al) => {
        if (al.triggered) return al;
        const p = stockMap.get(al.symbol);
        if (p === undefined) return al;
        const hit =
          (al.direction === 'above' && p >= al.targetPrice) ||
          (al.direction === 'below' && p <= al.targetPrice);
        if (hit) {
          changed = true;
          hitMsg = `Price Alert: ${al.symbol}/USDT reached ${formatCryptoPrice(p)} USDT (target ${al.direction} ${formatCryptoPrice(al.targetPrice)} USDT)`;
          return { ...al, triggered: true };
        }
        return al;
      });
      if (changed) {
        alertsRef.current = updatedAlerts;
        setPriceAlerts(updatedAlerts);
        if (hitMsg) setLastAlertNotification(hitMsg);
      }
    }

    stocksRef.current = snapshot.stocks;
    tickCountRef.current = Math.max(tickCountRef.current + 1, snapshot.tickCount);
    setIndices(snapshot.indices);
    setStocks(snapshot.stocks);
    setTickCount(tickCountRef.current);
    setLastUpdated(snapshot.timestamp);
    setPriceDirection(nextDirections);
  }, []);

  const refreshPortfolio = useCallback(async () => {
    try {
      const res = await fetch('/api/portfolio', { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as PortfolioSnapshot;
        setPortfolio(data);
      }
    } catch {
      // Ignore transient network errors
    }
  }, []);

  useEffect(() => {
    const resolved = safeGetStoredTheme();
    document.documentElement.setAttribute('data-theme', resolved);
    Promise.resolve().then(() => {
      setTheme(resolved);
    });
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      safeSetStoredTheme(next);
      return next;
    });
  }, []);

  useEffect(() => {
    let active = true;
    fetch('/api/portfolio', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: PortfolioSnapshot | null) => {
        if (active && data) {
          setPortfolio(data);
        }
      })
      .catch(() => {
        // Ignore transient network errors
      });
    return () => {
      active = false;
    };
  }, []);

  const hasVerifyingPayments = Boolean(
    portfolio?.transactions?.some((tx) => tx.status === 'created')
  );

  useEffect(() => {
    if (!hasVerifyingPayments) return;
    const timer = setInterval(() => {
      refreshPortfolio();
    }, 4000);
    return () => clearInterval(timer);
  }, [hasVerifyingPayments, refreshPortfolio]);

  useEffect(() => {
    let ws: WebSocket | null = null;
    let eventSource: EventSource | null = null;
    let pollTimer: ReturnType<typeof setInterval> | null = null;
    let flushTimer: ReturnType<typeof setInterval> | null = null;
    let wsIdx = 0;
    let wsDirty = false;
    let closed = false;

    const startPollingFallback = () => {
      if (pollTimer || closed) return;
      setStreamStatus('polling');
      pollTimer = setInterval(async () => {
        try {
          const res = await fetch('/api/market/quotes?advance=1', {
            cache: 'no-store',
          });
          if (res.ok) {
            const snap = (await res.json()) as MarketTickSnapshot;
            applySnapshot(snap);
          }
        } catch {
          // Ignore polling glitch
        }
      }, 2500);
    };

    const startSseFallback = () => {
      if (eventSource || closed) return;
      try {
        eventSource = new EventSource('/api/market/stream');
        eventSource.addEventListener('open', () => {
          if (!closed) setStreamStatus('live-sse');
        });
        eventSource.addEventListener('tick', (evt) => {
          try {
            const snap = JSON.parse((evt as MessageEvent).data) as MarketTickSnapshot;
            setStreamStatus('live-sse');
            applySnapshot(snap);
          } catch {
            // Ignore malformed event
          }
        });
        eventSource.onerror = () => {
          if (eventSource) {
            eventSource.close();
            eventSource = null;
          }
          startPollingFallback();
        };
      } catch {
        startPollingFallback();
      }
    };

    const connectLiveWebSocket = () => {
      if (closed || typeof WebSocket === 'undefined') {
        startSseFallback();
        return;
      }
      if (wsIdx >= WS_BASES.length) {
        startSseFallback();
        return;
      }

      const streams = CRYPTO_MARKETS.map(
        (m) => `${m.pairSymbol.toLowerCase()}@miniTicker`
      ).join('/');
      const url = `${WS_BASES[wsIdx]}?streams=${streams}`;
      let opened = false;

      try {
        ws = new WebSocket(url);
        ws.onopen = () => {
          opened = true;
          if (!closed) setStreamStatus('live-ws');
        };
        ws.onmessage = (evt) => {
          if (closed || stocksRef.current.length === 0) return;
          try {
            const msg = JSON.parse(String(evt.data)) as {
              data?: {
                s?: string;
                c?: string;
                o?: string;
                h?: string;
                l?: string;
                q?: string;
              };
            };
            const d = msg?.data;
            if (!d?.s || !d.c) return;
            const sym = d.s.toUpperCase().replace(/USDT$/, '');
            const idx = stocksRef.current.findIndex((st) => st.symbol === sym);
            if (idx < 0) return;

            const cur = stocksRef.current[idx];
            const nextPrice = roundCryptoPrice(Number(d.c));
            if (!(nextPrice > 0)) return;
            const openPrice = roundCryptoPrice(Number(d.o) || cur.prevClose || nextPrice);
            const change = roundCryptoPrice(nextPrice - openPrice);
            const changePct =
              openPrice > 0
                ? Math.round((change / openPrice) * 10000) / 100
                : cur.changePct;

            stocksRef.current[idx] = {
              ...cur,
              lastPrice: nextPrice,
              prevClose: openPrice,
              dayOpen: openPrice,
              dayHigh: roundCryptoPrice(Number(d.h) || Math.max(cur.dayHigh, nextPrice)),
              dayLow: roundCryptoPrice(Number(d.l) || Math.min(cur.dayLow, nextPrice)),
              change,
              changePct,
              volume: Math.round(Number(d.q) || cur.volume),
              isLiveFeed: true,
              sparkline:
                cur.sparkline.length > 0
                  ? [...cur.sparkline.slice(0, -1), nextPrice]
                  : [openPrice, nextPrice],
            };
            wsDirty = true;
          } catch {
            // Ignore malformed ticker packet
          }
        };
        ws.onerror = () => {
          ws?.close();
        };
        ws.onclose = () => {
          if (closed) return;
          ws = null;
          if (!opened) {
            wsIdx += 1;
            connectLiveWebSocket();
          } else {
            startSseFallback();
          }
        };
      } catch {
        wsIdx += 1;
        connectLiveWebSocket();
      }
    };

    flushTimer = setInterval(() => {
      if (!wsDirty || closed || stocksRef.current.length === 0) return;
      wsDirty = false;
      const cloned = [...stocksRef.current];
      applySnapshot({
        timestamp: new Date().toISOString(),
        tickCount: tickCountRef.current + 1,
        indices: buildIndicesFromInstruments(cloned),
        stocks: cloned,
      });
    }, 500);

    // 1. Hydrate initial real market prices + sparklines + market caps fast
    fetch('/api/market/quotes', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((snap: MarketTickSnapshot | null) => {
        if (!closed && snap?.stocks?.length) {
          applySnapshot(snap);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!closed) {
          connectLiveWebSocket();
        }
      });

    return () => {
      closed = true;
      if (ws) ws.close();
      if (eventSource) eventSource.close();
      if (pollTimer) clearInterval(pollTimer);
      if (flushTimer) clearInterval(flushTimer);
    };
  }, [applySnapshot]);

  const toggleWatchlist = useCallback(
    async (symbol: string, colorTag?: WatchlistColor) => {
      const res = await fetch('/api/watchlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ symbol, colorTag }),
      });
      if (res.ok) {
        await refreshPortfolio();
      }
    },
    [refreshPortfolio]
  );

  const liveHoldings = useMemo<HoldingItem[]>(() => {
    if (!portfolio) return [];
    const map = new Map(stocks.map((s) => [s.symbol, s]));
    return portfolio.holdings.map((h) => {
      const live = map.get(h.symbol);
      const lastPrice = live && live.lastPrice > 0 ? live.lastPrice : h.lastPrice;
      const prevClose = live && live.prevClose > 0 ? live.prevClose : h.lastPrice;
      const investedValue = Math.round(h.quantity * h.avgPrice * 100) / 100;
      const currentValue = Math.round(h.quantity * lastPrice * 100) / 100;
      const unrealizedPnl = Math.round((currentValue - investedValue) * 100) / 100;
      const unrealizedPnlPct =
        investedValue > 0
          ? Math.round((unrealizedPnl / investedValue) * 10000) / 100
          : 0;
      const dayPnl = Math.round(h.quantity * (lastPrice - prevClose) * 100) / 100;
      return {
        ...h,
        lastPrice,
        investedValue,
        currentValue,
        unrealizedPnl,
        unrealizedPnlPct,
        dayPnl,
      };
    });
  }, [portfolio, stocks]);

  const portfolioSummary = useMemo(() => {
    const investedTotal = liveHoldings.reduce((acc, h) => acc + h.investedValue, 0);
    const currentTotal = liveHoldings.reduce((acc, h) => acc + h.currentValue, 0);
    const unrealizedPnl = currentTotal - investedTotal;
    const unrealizedPnlPct =
      investedTotal > 0 ? (unrealizedPnl / investedTotal) * 100 : 0;
    const dayPnl = liveHoldings.reduce((acc, h) => acc + h.dayPnl, 0);
    return {
      investedTotal: Math.round(investedTotal * 100) / 100,
      currentTotal: Math.round(currentTotal * 100) / 100,
      unrealizedPnl: Math.round(unrealizedPnl * 100) / 100,
      unrealizedPnlPct: Math.round(unrealizedPnlPct * 100) / 100,
      dayPnl: Math.round(dayPnl * 100) / 100,
    };
  }, [liveHoldings]);

  const openCheckout = useCallback((req: CheckoutRequest) => {
    setCheckoutModal(req);
  }, []);

  const closeCheckout = useCallback(() => {
    setCheckoutModal(null);
  }, []);

  const addPriceAlert = useCallback(
    (symbol: string, targetPrice: number, direction: 'above' | 'below') => {
      const rule: PriceAlertRule = {
        id: `al-${Date.now().toString(36)}`,
        symbol: symbol.toUpperCase(),
        targetPrice,
        direction,
        triggered: false,
      };
      const next = [rule, ...alertsRef.current];
      alertsRef.current = next;
      setPriceAlerts(next);
    },
    []
  );

  const removePriceAlert = useCallback((id: string) => {
    const next = alertsRef.current.filter((a) => a.id !== id);
    alertsRef.current = next;
    setPriceAlerts(next);
  }, []);

  const dismissAlertNotification = useCallback(() => {
    setLastAlertNotification(null);
  }, []);

  const value = useMemo<MarketContextValue>(
    () => ({
      indices,
      stocks,
      tickCount,
      lastUpdated,
      streamStatus,
      priceDirection,
      portfolio,
      liveHoldings,
      portfolioSummary,
      theme,
      toggleTheme,
      refreshPortfolio,
      toggleWatchlist,
      checkoutModal,
      openCheckout,
      closeCheckout,
      priceAlerts,
      addPriceAlert,
      removePriceAlert,
      lastAlertNotification,
      dismissAlertNotification,
    }),
    [
      indices,
      stocks,
      tickCount,
      lastUpdated,
      streamStatus,
      priceDirection,
      portfolio,
      liveHoldings,
      portfolioSummary,
      theme,
      toggleTheme,
      refreshPortfolio,
      toggleWatchlist,
      checkoutModal,
      openCheckout,
      closeCheckout,
      priceAlerts,
      addPriceAlert,
      removePriceAlert,
      lastAlertNotification,
      dismissAlertNotification,
    ]
  );

  return <MarketContext.Provider value={value}>{children}</MarketContext.Provider>;
}

export function useMarket() {
  const ctx = useContext(MarketContext);
  if (!ctx) {
    throw new Error('useMarket must be used inside MarketProvider');
  }
  return ctx;
}
