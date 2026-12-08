'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AlertCircle,
  ArrowLeft,
  ArrowLeftRight,
  Bell,
  CheckCircle2,
  ChevronDown,
  LayoutPanelLeft,
  Lock,
  Search,
  Star,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import { useMarket } from '@/components/MarketProvider';
import {
  PriceChart,
  type CandlePoint,
  type ChartFeedSource,
  type ChartTimeframe,
} from '@/components/PriceChart';
import {
  formatCompactVolume,
  formatCryptoPrice,
  formatSignedPct,
  formatUsdt,
  roundCryptoPrice,
  roundQty,
} from '@/lib/format';
import type {
  OrderSide,
  OrderType,
  ProductType,
  WatchlistColor,
} from '@/types/trading';

type TopSegment = 'spot' | 'futures' | 'convert';
type SubTab = 'chart' | 'overview' | 'data' | 'feed';

interface DepthLevel {
  price: number;
  qty: number;
}

interface LiveTradeRow {
  id: string;
  time: string;
  price: number;
  qty: number;
  quoteQty: number;
  isBuy: boolean;
}

const COLOR_BADGE: Record<WatchlistColor, string> = {
  emerald: 'bg-emerald-400',
  indigo: 'bg-indigo-400',
  amber: 'bg-amber-400',
  rose: 'bg-rose-400',
};

function defaultQtyForPrice(price: number): number {
  if (price >= 10000) return 0.01;
  if (price >= 500) return 0.1;
  if (price >= 10) return 1;
  if (price >= 0.1) return 10;
  return 1000;
}

function LiveBookAndTrades({
  bids,
  asks,
  recentTrades,
  symbol,
  onSelectPrice,
}: {
  bids: DepthLevel[];
  asks: DepthLevel[];
  recentTrades: LiveTradeRow[];
  symbol: string;
  onSelectPrice: (p: number) => void;
}) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className="rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-surface)] p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--ct-text-muted)]">
            Live Order Book ({symbol}/USDT)
          </h3>
          <span className="font-mono text-[10px] text-[var(--ct-bull)]">
            Click level to set Limit
          </span>
        </div>
        <div className="grid grid-cols-2 gap-3 font-mono text-xs tabular-nums">
          <div>
            <div className="mb-1 flex justify-between text-[10px] text-[var(--ct-text-dim)]">
              <span>BID ({symbol})</span>
              <span>PRICE (USDT)</span>
            </div>
            {bids.length === 0 ? (
              <div className="py-6 text-center text-[11px] text-[var(--ct-text-dim)]">
                Loading bids...
              </div>
            ) : (
              bids.map((b, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => onSelectPrice(b.price)}
                  className="flex w-full justify-between rounded px-1.5 py-1 text-left text-[var(--ct-bull)] odd:bg-emerald-500/5 hover:bg-emerald-500/15"
                >
                  <span>{b.qty}</span>
                  <span>{formatCryptoPrice(b.price)}</span>
                </button>
              ))
            )}
          </div>
          <div>
            <div className="mb-1 flex justify-between text-[10px] text-[var(--ct-text-dim)]">
              <span>PRICE (USDT)</span>
              <span>ASK ({symbol})</span>
            </div>
            {asks.length === 0 ? (
              <div className="py-6 text-center text-[11px] text-[var(--ct-text-dim)]">
                Loading asks...
              </div>
            ) : (
              asks.map((a, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => onSelectPrice(a.price)}
                  className="flex w-full justify-between rounded px-1.5 py-1 text-left text-[var(--ct-bear)] odd:bg-rose-500/5 hover:bg-rose-500/15"
                >
                  <span>{formatCryptoPrice(a.price)}</span>
                  <span>{a.qty}</span>
                </button>
              ))
            )}
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-surface)] p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--ct-text-muted)]">
            Real-Time Market Trades
          </h3>
          <span className="font-mono text-[10px] text-[var(--ct-text-dim)]">
            Price / Qty ({symbol})
          </span>
        </div>
        <div className="max-h-[215px] space-y-1 overflow-y-auto pr-1 font-mono text-xs tabular-nums">
          {recentTrades.length === 0 ? (
            <div className="py-6 text-center text-[11px] text-[var(--ct-text-dim)]">
              Loading live market trades...
            </div>
          ) : (
            recentTrades.map((tr) => (
              <div
                key={tr.id}
                className="flex justify-between border-b border-[var(--ct-border)] py-1 last:border-b-0"
              >
                <span className="text-[var(--ct-text-dim)]">{tr.time}</span>
                <span
                  className={
                    tr.isBuy
                      ? 'font-bold text-[var(--ct-bull)]'
                      : 'font-bold text-[var(--ct-bear)]'
                  }
                >
                  {formatCryptoPrice(tr.price)}
                </span>
                <span className="text-[var(--ct-text)]">{tr.qty}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

export function TradingTerminalView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialSymbol = (searchParams.get('symbol') || 'BTC')
    .toUpperCase()
    .replace(/USDT$/, '');

  const {
    stocks,
    portfolio,
    liveHoldings,
    priceDirection,
    refreshPortfolio,
    toggleWatchlist,
    openCheckout,
    priceAlerts,
    addPriceAlert,
    removePriceAlert,
    lastAlertNotification,
    dismissAlertNotification,
  } = useMarket();

  const [manualSymbol, setManualSymbol] = useState<string | null>(null);
  const selectedSymbol = (manualSymbol ?? initialSymbol).toUpperCase();

  const [topSegment, setTopSegment] = useState<TopSegment>('spot');
  const [subTab, setSubTab] = useState<SubTab>('chart');
  const [chartTf, setChartTf] = useState<ChartTimeframe>('15m');
  const [showSidePanels, setShowSidePanels] = useState(true);
  const [symbolMenuOpen, setSymbolMenuOpen] = useState(false);

  const [sidebarMode, setSidebarMode] = useState<'all' | 'watchlist'>('all');
  const [sidebarQuery, setSidebarQuery] = useState('');

  // Order & Perpetuals state
  const [side, setSide] = useState<OrderSide>('BUY');
  const [orderType, setOrderType] = useState<OrderType>('MARKET');
  const [product, setProduct] = useState<ProductType>('DELIVERY');
  const [leverage, setLeverage] = useState<number>(5);
  const [quantity, setQuantity] = useState<number>(0.01);
  const [limitPrice, setLimitPrice] = useState<number>(0);

  // Convert state
  const [convertUsdt, setConvertUsdt] = useState<number>(100);
  const [convertTargetSymbol, setConvertTargetSymbol] = useState<string>('BTC');

  // Price alert popover state
  const [alertOpen, setAlertOpen] = useState(false);
  const [alertTargetPrice, setAlertTargetPrice] = useState<number>(0);
  const [alertDirection, setAlertDirection] = useState<'above' | 'below'>('above');

  // Live Exchange Chart + OrderBook + Trades state
  const [liveCandles, setLiveCandles] = useState<CandlePoint[] | null>(null);
  const [liveFeedSource, setLiveFeedSource] = useState<ChartFeedSource>('unavailable');
  const [liveBids, setLiveBids] = useState<DepthLevel[]>([]);
  const [liveAsks, setLiveAsks] = useState<DepthLevel[]>([]);
  const [liveTrades, setLiveTrades] = useState<LiveTradeRow[]>([]);

  const [submitting, setSubmitting] = useState(false);
  const [orderMessage, setOrderMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const activeStock = useMemo(
    () => stocks.find((s) => s.symbol === selectedSymbol) || stocks[0],
    [stocks, selectedSymbol]
  );

  // Sync 250 historical candles via REST + stream real-time Kline / Depth / Trades via WebSocket
  useEffect(() => {
    if (!activeStock?.symbol) return;
    let active = true;
    let ws: WebSocket | null = null;
    let wsIdx = 0;

    const loadChart = async () => {
      try {
        const res = await fetch(
          `/api/market/chart?symbol=${encodeURIComponent(activeStock.symbol)}&interval=${encodeURIComponent(chartTf)}`,
          { cache: 'no-store' }
        );
        if (!res.ok || !active) return;
        const d = await res.json();
        if (!active) return;
        setLiveCandles(d.candles || null);
        setLiveFeedSource(d.source || 'unavailable');
        setLiveBids(d.bids || []);
        setLiveAsks(d.asks || []);
        setLiveTrades(d.recentTrades || []);
      } catch {
        // Keep last chart snapshot on transient network hiccup
      }
    };

    const wsInterval =
      chartTf === '1D' ? '1d' : chartTf === '1W' ? '1w' : chartTf;
    const pairLower = `${activeStock.symbol.toLowerCase()}usdt`;
    const wsBases = [
      'wss://stream.binance.com:9443/stream',
      'wss://data-stream.binance.vision/stream',
    ];

    const connectChartWs = () => {
      if (!active || typeof WebSocket === 'undefined' || wsIdx >= wsBases.length) {
        return;
      }
      let opened = false;
      const url = `${wsBases[wsIdx]}?streams=${pairLower}@kline_${wsInterval}/${pairLower}@depth10@1000ms/${pairLower}@trade`;
      try {
        ws = new WebSocket(url);
        ws.onopen = () => {
          opened = true;
          if (active) setLiveFeedSource('binance-live');
        };
        ws.onmessage = (evt) => {
          if (!active) return;
          try {
            const msg = JSON.parse(String(evt.data)) as {
              stream?: string;
              data?: Record<string, unknown>;
            };
            const streamName = msg.stream || '';
            const payload = msg.data;
            if (!payload) return;

            if (streamName.includes('@kline_')) {
              const k = payload.k as
                | {
                    t: number;
                    o: string;
                    h: string;
                    l: string;
                    c: string;
                    v: string;
                  }
                | undefined;
              if (!k) return;
              const timeSec = Math.floor(Number(k.t) / 1000);
              const updatedBar: CandlePoint = {
                time: timeSec,
                timeMs: Number(k.t),
                timeLabel: new Date(Number(k.t)).toLocaleTimeString('en-US', {
                  hour12: false,
                  hour: '2-digit',
                  minute: '2-digit',
                }),
                open: roundCryptoPrice(Number(k.o)),
                high: roundCryptoPrice(Number(k.h)),
                low: roundCryptoPrice(Number(k.l)),
                close: roundCryptoPrice(Number(k.c)),
                volume: Number(k.v),
              };
              setLiveCandles((prev) => {
                if (!prev || prev.length === 0) return [updatedBar];
                const last = prev[prev.length - 1];
                if (last.time === timeSec) {
                  const next = [...prev];
                  next[next.length - 1] = updatedBar;
                  return next;
                }
                if (timeSec > last.time) {
                  return [...prev.slice(-249), updatedBar];
                }
                return prev;
              });
            } else if (streamName.includes('@depth10')) {
              const bids = payload.bids as Array<[string, string]> | undefined;
              const asks = payload.asks as Array<[string, string]> | undefined;
              if (Array.isArray(bids)) {
                setLiveBids(
                  bids.slice(0, 10).map(([p, q]) => ({
                    price: roundCryptoPrice(Number(p)),
                    qty: roundQty(Number(q)),
                  }))
                );
              }
              if (Array.isArray(asks)) {
                setLiveAsks(
                  asks.slice(0, 10).map(([p, q]) => ({
                    price: roundCryptoPrice(Number(p)),
                    qty: roundQty(Number(q)),
                  }))
                );
              }
            } else if (streamName.endsWith('@trade')) {
              const p = roundCryptoPrice(Number(payload.p));
              const q = roundQty(Number(payload.q));
              const tr: LiveTradeRow = {
                id: String(payload.t || Date.now()),
                time: new Date(Number(payload.T || Date.now())).toLocaleTimeString(
                  'en-US',
                  { hour12: false }
                ),
                price: p,
                qty: q,
                quoteQty: roundCryptoPrice(p * q),
                isBuy: !Boolean(payload.m),
              };
              setLiveTrades((prev) => [tr, ...prev.slice(0, 15)]);
            }
          } catch {
            // Ignore malformed socket packet
          }
        };
        ws.onerror = () => {
          ws?.close();
        };
        ws.onclose = () => {
          if (!active) return;
          ws = null;
          if (!opened) {
            wsIdx += 1;
            connectChartWs();
          }
        };
      } catch {
        wsIdx += 1;
        connectChartWs();
      }
    };

    void loadChart();
    connectChartWs();
    const timer = setInterval(loadChart, 8000);
    return () => {
      active = false;
      clearInterval(timer);
      ws?.close();
    };
  }, [activeStock?.symbol, chartTf]);

  const watchMap = useMemo(() => {
    const map = new Map<string, WatchlistColor>();
    for (const w of portfolio?.watchlist || []) {
      map.set(w.symbol, w.colorTag);
    }
    return map;
  }, [portfolio]);

  const sidebarStocks = useMemo(() => {
    const q = sidebarQuery.trim().toLowerCase();
    return stocks.filter((s) => {
      const inMode = sidebarMode === 'all' || watchMap.has(s.symbol);
      const matches =
        !q ||
        s.symbol.toLowerCase().includes(q) ||
        s.name.toLowerCase().includes(q) ||
        s.sector.toLowerCase().includes(q);
      return inMode && matches;
    });
  }, [stocks, sidebarMode, sidebarQuery, watchMap]);

  if (!activeStock) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16 text-center">
        <div className="rounded-3xl border border-[var(--ct-border)] bg-[var(--ct-surface)] p-10 text-sm text-[var(--ct-text-muted)]">
          Connecting to live exchange market feeds...
        </div>
      </div>
    );
  }

  const isUp = activeStock.change >= 0;
  const effectivePrice =
    orderType === 'LIMIT' && limitPrice > 0 ? limitPrice : activeStock.lastPrice;
  const grossValue = Math.round(effectivePrice * quantity * 100) / 100;
  const effectiveProduct: ProductType =
    topSegment === 'futures' ? 'INTRADAY' : product;
  const requiredMargin =
    effectiveProduct === 'INTRADAY'
      ? Math.round((grossValue / (topSegment === 'futures' ? leverage : 4)) * 100) / 100
      : grossValue;
  const availableUsdt = portfolio?.wallet?.availableBalanceInr || 0;
  const isAuthenticated = Boolean(portfolio?.authenticated && portfolio.user);
  const ownedHolding = liveHoldings.find((h) => h.symbol === activeStock.symbol);

  const selectCoin = (sym: string, price: number) => {
    setManualSymbol(sym);
    setLimitPrice(price);
    setQuantity(defaultQtyForPrice(price));
    setOrderMessage(null);
  };

  const executeOrder = async (execSide: OrderSide, customQty?: number) => {
    if (!isAuthenticated) {
      router.push('/auth/login');
      return;
    }
    const finalQty = roundQty(customQty ?? quantity);
    setSide(execSide);
    setSubmitting(true);
    setOrderMessage(null);
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          symbol: activeStock.symbol,
          side: execSide,
          orderType,
          product: effectiveProduct,
          quantity: finalQty,
          limitPrice: orderType === 'LIMIT' ? limitPrice : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setOrderMessage({
          type: 'error',
          text: data.error || 'Order could not be placed',
        });
        return;
      }
      setOrderMessage({
        type: 'success',
        text: `${execSide} ${finalQty} ${activeStock.symbol} (${data.order.status}) @ ${formatCryptoPrice(data.order.price)} USDT`,
      });
      await refreshPortfolio();
    } catch (err) {
      setOrderMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Order execution failed',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSetMarginPct = (pct: number) => {
    if (side === 'BUY') {
      const div = effectiveProduct === 'INTRADAY' ? (topSegment === 'futures' ? leverage : 4) : 1;
      const unitCost = effectivePrice / div;
      const maxQty = roundQty((availableUsdt * pct) / Math.max(0.00000001, unitCost));
      setQuantity(maxQty > 0 ? maxQty : defaultQtyForPrice(effectivePrice));
    } else if (ownedHolding) {
      const q = roundQty(ownedHolding.quantity * pct);
      setQuantity(q > 0 ? q : ownedHolding.quantity);
    }
  };

  const convertTargetStock =
    stocks.find((s) => s.symbol === convertTargetSymbol) || activeStock;
  const convertQty = roundQty(
    convertUsdt / Math.max(0.00000001, convertTargetStock.lastPrice)
  );

  return (
    <div className="mx-auto max-w-[1440px] space-y-4 px-4 py-5">
      {/* Triggered Live Price Alert Banner */}
      {lastAlertNotification && (
        <div className="flex items-center justify-between rounded-2xl border border-[#F0B90B]/50 bg-[#FCD535]/20 px-4 py-2.5 text-xs font-bold text-[var(--ct-text)]">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-[#D97706]" />
            <span>{lastAlertNotification}</span>
          </div>
          <button
            type="button"
            onClick={dismissAlertNotification}
            className="rounded p-1 hover:bg-black/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* TOP SEGMENT TABS: Spot | Futures | Convert */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--ct-border)] pb-3">
        <div className="flex items-center gap-6">
          {(
            [
              { id: 'spot', label: 'Spot' },
              { id: 'futures', label: 'Futures' },
              { id: 'convert', label: 'Convert' },
            ] as Array<{ id: TopSegment; label: string }>
          ).map((seg) => (
            <button
              key={seg.id}
              type="button"
              onClick={() => {
                setTopSegment(seg.id);
                setOrderMessage(null);
              }}
              className={`pb-1 text-sm font-bold transition ${
                topSegment === seg.id
                  ? 'border-b-2 border-[#FCD535] text-[var(--ct-text)]'
                  : 'text-[var(--ct-text-dim)] hover:text-[var(--ct-text)]'
              }`}
            >
              {seg.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setShowSidePanels((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--ct-border)] bg-[var(--ct-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--ct-text-muted)] hover:text-[var(--ct-text)]"
        >
          <LayoutPanelLeft className="h-3.5 w-3.5" />
          <span>{showSidePanels ? 'Full Chart View' : 'Show Order Ticket'}</span>
        </button>
      </div>

      {/* CONVERT TAB MODE */}
      {topSegment === 'convert' ? (
        <div className="mx-auto max-w-xl rounded-3xl border border-[var(--ct-border)] bg-[var(--ct-surface)] p-6 shadow-xl">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h2 className="text-xl font-extrabold text-[var(--ct-text)]">
                Instant USDT ⇄ Crypto Convert
              </h2>
              <p className="text-xs text-[var(--ct-text-muted)]">
                Convert your USDT balance into BTC, ETH, SOL, TON, or altcoins at live exchange price.
              </p>
            </div>
            <ArrowLeftRight className="h-5 w-5 text-[#F0B90B]" />
          </div>

          <div className="space-y-4">
            <div className="rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-card)] p-4">
              <div className="mb-1 flex justify-between text-xs text-[var(--ct-text-dim)]">
                <span>Spend (USDT Wallet)</span>
                <span>Available: {formatUsdt(availableUsdt)}</span>
              </div>
              <input
                type="number"
                min={1}
                step="any"
                value={convertUsdt}
                onChange={(e) => setConvertUsdt(Math.max(0, Number(e.target.value)))}
                className="w-full bg-transparent font-mono text-2xl font-extrabold text-[var(--ct-text)] outline-none"
              />
            </div>

            <div className="rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-card)] p-4">
              <div className="mb-1 flex justify-between text-xs text-[var(--ct-text-dim)]">
                <span>Receive (Estimated Crypto)</span>
                <span>
                  1 {convertTargetStock.symbol} = {formatCryptoPrice(convertTargetStock.lastPrice)} USDT
                </span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <div className="font-mono text-2xl font-extrabold text-[var(--ct-bull)]">
                  {convertQty} {convertTargetStock.symbol}
                </div>
                <select
                  value={convertTargetSymbol}
                  onChange={(e) => setConvertTargetSymbol(e.target.value)}
                  className="rounded-xl border border-[var(--ct-border)] bg-[var(--ct-surface)] px-3 py-2 text-xs font-bold text-[var(--ct-text)] outline-none"
                >
                  {stocks.map((s) => (
                    <option key={s.symbol} value={s.symbol}>
                      {s.symbol} / USDT
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {orderMessage && (
              <div
                className={`rounded-xl border p-3 text-xs ${
                  orderMessage.type === 'success'
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-[var(--ct-bull)]'
                    : 'border-rose-500/30 bg-rose-500/10 text-[var(--ct-bear)]'
                }`}
              >
                {orderMessage.text}
              </div>
            )}

            <div className="grid gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => {
                  setManualSymbol(convertTargetStock.symbol);
                  executeOrder('BUY', convertQty);
                }}
                className="rounded-xl bg-[#FCD535] py-3.5 text-sm font-bold text-[#181A20] hover:bg-[#F0B90B] disabled:opacity-50"
              >
                Convert via USDT Wallet
              </button>
              <button
                type="button"
                onClick={() =>
                  isAuthenticated
                    ? openCheckout({
                        purpose: 'stock_purchase',
                        symbol: convertTargetStock.symbol,
                        quantity: convertQty,
                      })
                    : router.push('/auth/login')
                }
                className="rounded-xl bg-[var(--ct-bull)] py-3.5 text-sm font-bold text-white hover:opacity-90"
              >
                Buy via Card / UPI / Bank
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* SPOT / FUTURES TERMINAL LAYOUT */
        <>
          {/* PAIR HEADER BAR */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-surface)] px-4 py-3">
            <div className="relative flex items-center gap-3">
              <Link
                href="/markets"
                className="rounded-lg p-1.5 text-[var(--ct-text-muted)] hover:bg-[var(--ct-card)] hover:text-[var(--ct-text)]"
                title="Back to Markets"
              >
                <ArrowLeft className="h-4 w-4" />
              </Link>

              <button
                type="button"
                onClick={() => setSymbolMenuOpen((v) => !v)}
                className="flex items-center gap-2.5 text-left"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#FCD535]/20 font-mono text-xs font-extrabold text-[#8F6B00] dark:text-[#FCD535]">
                  {activeStock.symbol.slice(0, 3)}
                </span>
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-base font-extrabold text-[var(--ct-text)]">
                      {activeStock.symbol}/USDT
                    </span>
                    <ChevronDown className="h-4 w-4 text-[var(--ct-text-dim)]" />
                    {topSegment === 'futures' && (
                      <span className="rounded bg-[#FCD535]/25 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#8F6B00] dark:text-[#FCD535]">
                        PERP {leverage}x
                      </span>
                    )}
                  </div>
                  <div
                    className={`font-mono text-xs font-bold ${
                      isUp ? 'text-[var(--ct-bull)]' : 'text-[var(--ct-bear)]'
                    }`}
                  >
                    {formatSignedPct(activeStock.changePct)}
                  </div>
                </div>
              </button>

              {symbolMenuOpen && (
                <div className="absolute left-8 top-full z-40 mt-2 max-h-72 w-64 overflow-y-auto rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-surface)] p-1.5 shadow-2xl">
                  {stocks.map((s) => (
                    <button
                      key={s.symbol}
                      type="button"
                      onClick={() => {
                        selectCoin(s.symbol, s.lastPrice);
                        setSymbolMenuOpen(false);
                      }}
                      className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs hover:bg-[var(--ct-card)]"
                    >
                      <span className="font-bold text-[var(--ct-text)]">
                        {s.symbol}/USDT
                      </span>
                      <span className="font-mono text-[var(--ct-text-muted)]">
                        {formatCryptoPrice(s.lastPrice)}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              <span className="rounded-md bg-[var(--ct-bull)] px-2 py-0.5 font-mono text-[11px] font-bold text-white">
                {liveFeedSource === 'binance-live' ? 'REAL-TIME' : 'LIVE'}
              </span>
              <span className="rounded-md border border-[var(--ct-border)] bg-[var(--ct-card)] px-2 py-0.5 font-mono text-[11px] text-[var(--ct-text-muted)]">
                0% Maker
              </span>
            </div>
          </div>

          {/* SUB-TABS WITH GOLD UNDERLINE + QUICK ACTION ICONS */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--ct-border)] px-1">
            <div className="flex items-center gap-6">
              {(
                [
                  { id: 'chart', label: 'Chart & Trades' },
                  { id: 'overview', label: 'Overview' },
                  { id: 'data', label: 'Order Book & Depth' },
                  { id: 'feed', label: 'Feed' },
                ] as Array<{ id: SubTab; label: string }>
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSubTab(t.id)}
                  className={`pb-2.5 text-xs font-bold transition ${
                    subTab === t.id
                      ? 'border-b-2 border-[#FCD535] text-[var(--ct-text)]'
                      : 'text-[var(--ct-text-dim)] hover:text-[var(--ct-text)]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="relative flex items-center gap-3 pb-2">
              <button
                type="button"
                onClick={() => setShowSidePanels(true)}
                title="Flash Order Ticket"
                className="rounded-lg p-1 text-[#F0B90B] hover:bg-[var(--ct-card)]"
              >
                <Zap className="h-4 w-4" fill="currentColor" />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!isAuthenticated) {
                    router.push('/auth/login');
                    return;
                  }
                  toggleWatchlist(activeStock.symbol);
                }}
                title="Toggle Watchlist"
                className={`rounded-lg p-1 ${
                  watchMap.has(activeStock.symbol)
                    ? 'text-[#F0B90B]'
                    : 'text-[var(--ct-text-dim)]'
                }`}
              >
                <Star
                  className="h-4 w-4"
                  fill={watchMap.has(activeStock.symbol) ? 'currentColor' : 'none'}
                />
              </button>
              <button
                type="button"
                onClick={() => {
                  setAlertTargetPrice(roundCryptoPrice(activeStock.lastPrice * 1.005));
                  setAlertOpen((v) => !v);
                }}
                title="Price Alerts"
                className="relative rounded-lg p-1 text-[var(--ct-text-muted)] hover:text-[var(--ct-text)]"
              >
                <Bell className="h-4 w-4" />
                {priceAlerts.filter((a) => a.symbol === activeStock.symbol).length > 0 && (
                  <span className="absolute right-0.5 top-0.5 h-1.5 w-1.5 rounded-full bg-[#F0B90B]" />
                )}
              </button>

              {alertOpen && (
                <div className="absolute right-0 top-full z-40 mt-2 w-72 rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-surface)] p-4 shadow-2xl">
                  <div className="mb-2 flex items-center justify-between text-xs font-bold text-[var(--ct-text)]">
                    <span>Set {activeStock.symbol}/USDT Alert</span>
                    <button type="button" onClick={() => setAlertOpen(false)}>
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="space-y-2 text-xs">
                    <div className="grid grid-cols-2 gap-1.5">
                      {(['above', 'below'] as const).map((dir) => (
                        <button
                          key={dir}
                          type="button"
                          onClick={() => setAlertDirection(dir)}
                          className={`rounded-lg py-1.5 font-semibold capitalize ${
                            alertDirection === dir
                              ? 'bg-[#FCD535] text-[#181A20]'
                              : 'bg-[var(--ct-card)] text-[var(--ct-text-muted)]'
                          }`}
                        >
                          Price {dir}
                        </button>
                      ))}
                    </div>
                    <input
                      type="number"
                      step="any"
                      value={alertTargetPrice}
                      onChange={(e) => setAlertTargetPrice(Number(e.target.value))}
                      className="w-full rounded-xl border border-[var(--ct-border)] bg-[var(--ct-card)] px-3 py-2 font-mono font-bold text-[var(--ct-text)] outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        addPriceAlert(
                          activeStock.symbol,
                          alertTargetPrice,
                          alertDirection
                        );
                        setAlertOpen(false);
                      }}
                      className="w-full rounded-xl bg-[#FCD535] py-2 font-bold text-[#181A20]"
                    >
                      Create Alert
                    </button>

                    {priceAlerts.length > 0 && (
                      <div className="border-t border-[var(--ct-border)] pt-2">
                        {priceAlerts.slice(0, 3).map((al) => (
                          <div
                            key={al.id}
                            className="flex items-center justify-between py-1 text-[11px]"
                          >
                            <span>
                              {al.symbol} {al.direction} {formatCryptoPrice(al.targetPrice)} USDT
                            </span>
                            <button
                              type="button"
                              onClick={() => removePriceAlert(al.id)}
                              className="text-[var(--ct-bear)]"
                            >
                              Remove
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* LARGE PRICE HEADER + 24H STATS */}
          <div className="flex flex-wrap items-end justify-between gap-4 px-1">
            <div>
              <div className="flex items-center gap-2">
                <span
                  className={`h-2 w-2 rounded-full ${
                    isUp ? 'bg-[var(--ct-bull)]' : 'bg-[var(--ct-bear)]'
                  }`}
                />
                <span
                  className={`font-mono text-3xl font-extrabold tabular-nums ${
                    isUp ? 'text-[var(--ct-bull)]' : 'text-[var(--ct-bear)]'
                  }`}
                >
                  {formatCryptoPrice(activeStock.lastPrice)}
                </span>
                <span className="font-mono text-sm font-bold text-[var(--ct-text-dim)]">
                  USDT
                </span>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-4 text-[11px] text-[var(--ct-text-muted)]">
                <span>
                  24h High{' '}
                  <strong className="font-mono text-[var(--ct-text)]">
                    {formatCryptoPrice(activeStock.dayHigh)}
                  </strong>
                </span>
                <span>
                  24h Low{' '}
                  <strong className="font-mono text-[var(--ct-text)]">
                    {formatCryptoPrice(activeStock.dayLow)}
                  </strong>
                </span>
                <span>
                  24h Volume{' '}
                  <strong className="font-mono text-[var(--ct-text)]">
                    ${formatCompactVolume(activeStock.volume)} USDT
                  </strong>
                </span>
              </div>
            </div>
          </div>

          {/* MAIN WORKSPACE GRID */}
          <div className="grid gap-5 lg:grid-cols-12">
            {/* LEFT MARKETS WATCHLIST */}
            {showSidePanels && (
              <aside className="flex flex-col rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-surface)] p-3.5 lg:col-span-3">
                <div className="mb-2.5 flex items-center justify-between">
                  <span className="text-xs font-bold text-[var(--ct-text)]">
                    Crypto Pairs
                  </span>
                  <div className="flex rounded-lg border border-[var(--ct-border)] bg-[var(--ct-card)] p-0.5 text-[11px] font-semibold">
                    <button
                      type="button"
                      onClick={() => setSidebarMode('all')}
                      className={`rounded-md px-2 py-0.5 ${
                        sidebarMode === 'all'
                          ? 'bg-[#FCD535] text-[#181A20]'
                          : 'text-[var(--ct-text-muted)]'
                      }`}
                    >
                      All
                    </button>
                    <button
                      type="button"
                      onClick={() => setSidebarMode('watchlist')}
                      className={`rounded-md px-2 py-0.5 ${
                        sidebarMode === 'watchlist'
                          ? 'bg-[#FCD535] text-[#181A20]'
                          : 'text-[var(--ct-text-muted)]'
                      }`}
                    >
                      Saved ({watchMap.size})
                    </button>
                  </div>
                </div>

                <div className="mb-2.5 flex items-center gap-2 rounded-xl border border-[var(--ct-border)] bg-[var(--ct-card)] px-2.5 py-1.5">
                  <Search className="h-3.5 w-3.5 text-[var(--ct-text-dim)]" />
                  <input
                    type="text"
                    value={sidebarQuery}
                    onChange={(e) => setSidebarQuery(e.target.value)}
                    placeholder="Filter BTC, ETH, SOL, TON..."
                    className="w-full bg-transparent text-xs text-[var(--ct-text)] outline-none"
                  />
                </div>

                <div className="max-h-[430px] space-y-1 overflow-y-auto pr-1">
                  {sidebarStocks.map((s) => {
                    const selected = s.symbol === activeStock.symbol;
                    const up = s.change >= 0;
                    const tagColor = watchMap.get(s.symbol);
                    const dir = priceDirection[s.symbol];
                    const pulse =
                      dir === 'up'
                        ? 'animate-tick-up'
                        : dir === 'down'
                          ? 'animate-tick-down'
                          : '';
                    return (
                      <button
                        key={s.symbol}
                        type="button"
                        onClick={() => selectCoin(s.symbol, s.lastPrice)}
                        className={`flex w-full items-center justify-between rounded-xl border px-2.5 py-2 text-left transition ${pulse} ${
                          selected
                            ? 'border-[#F0B90B] bg-[#FCD535]/15'
                            : 'border-transparent hover:bg-[var(--ct-card)]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            {tagColor && (
                              <span
                                className={`h-2 w-2 rounded-full ${COLOR_BADGE[tagColor]}`}
                              />
                            )}
                            <span className="text-xs font-bold text-[var(--ct-text)]">
                              {s.symbol}/USDT
                            </span>
                          </div>
                          <div className="truncate text-[10px] text-[var(--ct-text-dim)]">
                            {s.name} • {s.sector}
                          </div>
                        </div>
                        <div className="text-right font-mono tabular-nums">
                          <div className="text-xs font-bold text-[var(--ct-text)]">
                            {formatCryptoPrice(s.lastPrice)}
                          </div>
                          <div
                            className={`text-[10px] font-semibold ${
                              up ? 'text-[var(--ct-bull)]' : 'text-[var(--ct-bear)]'
                            }`}
                          >
                            {formatSignedPct(s.changePct)}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </aside>
            )}

            {/* CENTER CHART + LIVE TRADES + OVERVIEW + DEPTH */}
            <section
              className={`space-y-4 ${
                showSidePanels ? 'lg:col-span-6' : 'lg:col-span-12'
              }`}
            >
              {subTab === 'chart' && (
                <>
                  <PriceChart
                    stock={activeStock}
                    externalCandles={liveCandles}
                    feedSource={liveFeedSource}
                    timeframe={chartTf}
                    onTimeframeChange={setChartTf}
                  />
                  <LiveBookAndTrades
                    bids={liveBids}
                    asks={liveAsks}
                    recentTrades={liveTrades}
                    symbol={activeStock.symbol}
                    onSelectPrice={(p) => {
                      setOrderType('LIMIT');
                      setLimitPrice(p);
                    }}
                  />
                </>
              )}

              {subTab === 'overview' && (
                <div className="space-y-4 rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-surface)] p-5">
                  <h3 className="text-base font-extrabold text-[var(--ct-text)]">
                    {activeStock.name} ({activeStock.symbol}/USDT) Token Info
                  </h3>
                  <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
                    <div className="rounded-xl border border-[var(--ct-border)] bg-[var(--ct-card)] p-3">
                      <span className="text-[var(--ct-text-dim)]">Feed / Segment</span>
                      <div className="mt-1 font-bold text-[var(--ct-text)]">
                        {activeStock.exchange} • {activeStock.segment}
                      </div>
                    </div>
                    <div className="rounded-xl border border-[var(--ct-border)] bg-[var(--ct-card)] p-3">
                      <span className="text-[var(--ct-text-dim)]">Category</span>
                      <div className="mt-1 font-bold text-[var(--ct-text)]">
                        {activeStock.sector}
                      </div>
                    </div>
                    <div className="rounded-xl border border-[var(--ct-border)] bg-[var(--ct-card)] p-3">
                      <span className="text-[var(--ct-text-dim)]">Market Cap</span>
                      <div className="mt-1 font-mono font-bold text-[var(--ct-text)]">
                        ${formatCompactVolume(activeStock.marketCapCr * 1_000_000)}
                      </div>
                    </div>
                    <div className="rounded-xl border border-[var(--ct-border)] bg-[var(--ct-card)] p-3">
                      <span className="text-[var(--ct-text-dim)]">Quote Currency</span>
                      <div className="mt-1 font-mono font-bold text-[var(--ct-text)]">
                        USDT (Tether)
                      </div>
                    </div>
                    <div className="rounded-xl border border-[var(--ct-border)] bg-[var(--ct-card)] p-3">
                      <span className="text-[var(--ct-text-dim)]">24h Turnover</span>
                      <div className="mt-1 font-mono font-bold text-[var(--ct-text)]">
                        ${formatCompactVolume(activeStock.volume)}
                      </div>
                    </div>
                    <div className="rounded-xl border border-[var(--ct-border)] bg-[var(--ct-card)] p-3">
                      <span className="text-[var(--ct-text-dim)]">24h Open</span>
                      <div className="mt-1 font-mono font-bold text-[var(--ct-text)]">
                        {formatCryptoPrice(activeStock.dayOpen)} USDT
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {subTab === 'data' && (
                <LiveBookAndTrades
                  bids={liveBids}
                  asks={liveAsks}
                  recentTrades={liveTrades}
                  symbol={activeStock.symbol}
                  onSelectPrice={(p) => {
                    setOrderType('LIMIT');
                    setLimitPrice(p);
                  }}
                />
              )}

              {subTab === 'feed' && (
                <div className="space-y-3 rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-surface)] p-5">
                  <h3 className="text-sm font-extrabold text-[var(--ct-text)]">
                    {activeStock.symbol}/USDT Real-Time Market Pulse
                  </h3>
                  {[
                    {
                      tag: '24H VOLUME',
                      title: `${activeStock.symbol}/USDT 24h spot turnover is $${formatCompactVolume(activeStock.volume)} USDT.`,
                      time: 'Live',
                    },
                    {
                      tag: 'RANGE WATCH',
                      title: `24h trading range spans ${formatCryptoPrice(activeStock.dayLow)} – ${formatCryptoPrice(activeStock.dayHigh)} USDT.`,
                      time: 'Real-Time',
                    },
                    {
                      tag: 'SETTLEMENT',
                      title: `Instant USDT spot and perp execution active for ${activeStock.symbol}/USDT.`,
                      time: '24/7 Active',
                    },
                  ].map((item) => (
                    <div
                      key={item.tag}
                      className="rounded-xl border border-[var(--ct-border)] bg-[var(--ct-card)] p-3.5"
                    >
                      <div className="flex items-center justify-between text-[10px] font-bold">
                        <span className="text-[#8F6B00] dark:text-[#FCD535]">
                          {item.tag}
                        </span>
                        <span className="text-[var(--ct-text-dim)]">{item.time}</span>
                      </div>
                      <p className="mt-1 text-xs text-[var(--ct-text)]">{item.title}</p>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* RIGHT ORDER TICKET */}
            {showSidePanels && (
              <aside className="rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-surface)] p-4 lg:col-span-3">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    executeOrder(side);
                  }}
                  className="space-y-3.5"
                >
                  <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-[var(--ct-border)] bg-[var(--ct-card)] p-1">
                    {(['BUY', 'SELL'] as OrderSide[]).map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setSide(s)}
                        className={`rounded-lg py-2 text-xs font-extrabold transition ${
                          side === s
                            ? s === 'BUY'
                              ? 'bg-[var(--ct-bull)] text-white'
                              : 'bg-[var(--ct-bear)] text-white'
                            : 'text-[var(--ct-text-muted)]'
                        }`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>

                  {topSegment === 'futures' ? (
                    <div className="flex items-center justify-between rounded-xl border border-[var(--ct-border)] bg-[var(--ct-card)] px-3 py-2 text-xs">
                      <span className="font-semibold text-[var(--ct-text-muted)]">
                        Perp Leverage
                      </span>
                      <div className="flex gap-1">
                        {[5, 10, 20].map((lv) => (
                          <button
                            key={lv}
                            type="button"
                            onClick={() => setLeverage(lv)}
                            className={`rounded px-2 py-0.5 font-mono text-[11px] font-bold ${
                              leverage === lv
                                ? 'bg-[#FCD535] text-[#181A20]'
                                : 'text-[var(--ct-text-muted)]'
                            }`}
                          >
                            {lv}x
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      <div className="flex rounded-xl border border-[var(--ct-border)] bg-[var(--ct-card)] p-1 text-[11px] font-semibold">
                        {(['DELIVERY', 'INTRADAY'] as ProductType[]).map((p) => (
                          <button
                            key={p}
                            type="button"
                            onClick={() => setProduct(p)}
                            className={`flex-1 rounded-lg py-1 ${
                              product === p
                                ? 'bg-[#FCD535] text-[#181A20]'
                                : 'text-[var(--ct-text-muted)]'
                            }`}
                          >
                            {p === 'DELIVERY' ? 'Spot' : 'Margin'}
                          </button>
                        ))}
                      </div>
                      <div className="flex rounded-xl border border-[var(--ct-border)] bg-[var(--ct-card)] p-1 text-[11px] font-semibold">
                        {(['MARKET', 'LIMIT'] as OrderType[]).map((ot) => (
                          <button
                            key={ot}
                            type="button"
                            onClick={() => {
                              setOrderType(ot);
                              if (ot === 'LIMIT') setLimitPrice(activeStock.lastPrice);
                            }}
                            className={`flex-1 rounded-lg py-1 ${
                              orderType === ot
                                ? 'bg-[var(--ct-surface)] text-[var(--ct-text)] shadow-sm'
                                : 'text-[var(--ct-text-muted)]'
                            }`}
                          >
                            {ot}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div>
                    <div className="mb-1 flex justify-between text-xs font-semibold text-[var(--ct-text-muted)]">
                      <span>Amount ({activeStock.symbol})</span>
                      {ownedHolding && (
                        <span className="font-mono text-[10px]">
                          Owned: {ownedHolding.quantity}
                        </span>
                      )}
                    </div>
                    <input
                      type="number"
                      step="any"
                      min={0.0001}
                      value={quantity}
                      onChange={(e) =>
                        setQuantity(Math.max(0, Number(e.target.value)))
                      }
                      className="w-full rounded-xl border border-[var(--ct-border)] bg-[var(--ct-card)] px-3 py-2 font-mono text-sm font-bold text-[var(--ct-text)] outline-none focus:border-[#F0B90B]"
                    />
                    <div className="mt-1.5 grid grid-cols-4 gap-1">
                      {[0.25, 0.5, 0.75, 1].map((pct) => (
                        <button
                          key={pct}
                          type="button"
                          onClick={() => handleSetMarginPct(pct)}
                          className="rounded-lg border border-[var(--ct-border)] bg-[var(--ct-card)] py-1 font-mono text-[10px] font-semibold text-[var(--ct-text-muted)] hover:border-[#F0B90B]"
                        >
                          {pct * 100}%
                        </button>
                      ))}
                    </div>
                  </div>

                  {orderType === 'LIMIT' && (
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[var(--ct-text-muted)]">
                        Limit Price (USDT)
                      </label>
                      <input
                        type="number"
                        step="any"
                        min={0.00000001}
                        value={limitPrice}
                        onChange={(e) => setLimitPrice(Number(e.target.value))}
                        className="w-full rounded-xl border border-[var(--ct-border)] bg-[var(--ct-card)] px-3 py-2 font-mono text-sm font-bold text-[var(--ct-text)] outline-none focus:border-[#F0B90B]"
                      />
                    </div>
                  )}

                  <div className="space-y-1 rounded-xl border border-[var(--ct-border)] bg-[var(--ct-card)] p-3 text-xs">
                    <div className="flex justify-between">
                      <span className="text-[var(--ct-text-dim)]">Order Value</span>
                      <span className="font-mono font-semibold">
                        {formatUsdt(grossValue)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[var(--ct-text-dim)]">Margin Req.</span>
                      <span className="font-mono font-bold">
                        {formatUsdt(requiredMargin)}
                      </span>
                    </div>
                    <div className="flex justify-between border-t border-[var(--ct-border)] pt-1">
                      <span className="text-[var(--ct-text-dim)]">USDT Wallet</span>
                      <span className="font-mono font-bold text-[var(--ct-bull)]">
                        {formatUsdt(availableUsdt)}
                      </span>
                    </div>
                  </div>

                  {orderMessage && (
                    <div
                      className={`flex items-start gap-2 rounded-xl border p-2.5 text-xs ${
                        orderMessage.type === 'success'
                          ? 'border-emerald-500/30 bg-emerald-500/10 text-[var(--ct-bull)]'
                          : 'border-rose-500/30 bg-rose-500/10 text-[var(--ct-bear)]'
                      }`}
                    >
                      {orderMessage.type === 'success' ? (
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      ) : (
                        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      )}
                      <span>{orderMessage.text}</span>
                    </div>
                  )}

                  {!isAuthenticated ? (
                    <div className="grid grid-cols-2 gap-2">
                      <Link
                        href="/auth/login"
                        className="rounded-xl border border-[var(--ct-border)] bg-[var(--ct-card)] py-2.5 text-center text-xs font-bold text-[var(--ct-text)]"
                      >
                        Log In
                      </Link>
                      <Link
                        href="/auth/signup"
                        className="rounded-xl bg-[#FCD535] py-2.5 text-center text-xs font-bold text-[#181A20]"
                      >
                        Open Account
                      </Link>
                    </div>
                  ) : (
                    <>
                      <button
                        type="submit"
                        disabled={submitting}
                        className={`w-full rounded-xl py-3 text-xs font-extrabold text-white transition disabled:opacity-50 ${
                          side === 'BUY'
                            ? 'bg-[var(--ct-bull)]'
                            : 'bg-[var(--ct-bear)]'
                        }`}
                      >
                        {submitting
                          ? 'Executing...'
                          : `${side} ${quantity} ${activeStock.symbol}`}
                      </button>

                      <div className="space-y-1.5 border-t border-[var(--ct-border)] pt-2">
                        <button
                          type="button"
                          onClick={() =>
                            openCheckout({
                              purpose: 'stock_purchase',
                              symbol: activeStock.symbol,
                              quantity,
                            })
                          }
                          className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#FCD535] py-2 text-xs font-bold text-[#181A20] hover:bg-[#F0B90B]"
                        >
                          <Lock className="h-3.5 w-3.5" />
                          Buy with Card / UPI / Bank
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            openCheckout({ purpose: 'deposit', amountInr: 100 })
                          }
                          className="flex w-full items-center justify-center gap-1.5 py-1 text-[11px] font-semibold text-[var(--ct-text-muted)] hover:text-[var(--ct-text)]"
                        >
                          <Wallet className="h-3.5 w-3.5" />
                          Deposit USDT
                        </button>
                      </div>
                    </>
                  )}
                </form>
              </aside>
            )}
          </div>

          {/* BOTTOM STICKY ACTION PILL BAR (Buy | Qty ⇄ Coin | Sell) */}
          <div className="grid grid-cols-1 gap-3 rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-surface)] p-3 sm:grid-cols-3">
            <button
              type="button"
              disabled={submitting}
              onClick={() => executeOrder('BUY')}
              className="flex flex-col items-center justify-center rounded-full bg-[#0ECB81] px-6 py-2.5 text-white shadow-sm transition hover:opacity-95 disabled:opacity-50"
            >
              <span className="text-sm font-extrabold">Buy</span>
              <span className="font-mono text-xs font-semibold tabular-nums">
                {formatCryptoPrice(activeStock.lastPrice)} USDT
              </span>
            </button>

            <div className="flex items-center justify-center gap-2 rounded-full border border-[var(--ct-border)] bg-[var(--ct-card)] px-5 py-2">
              <span className="text-xs font-semibold text-[var(--ct-text-dim)]">
                Qty ⇄
              </span>
              <input
                type="number"
                step="any"
                min={0.0001}
                value={quantity}
                onChange={(e) => setQuantity(Math.max(0, Number(e.target.value)))}
                aria-label="Quick quantity"
                className="w-20 bg-transparent text-center font-mono text-sm font-extrabold text-[var(--ct-text)] outline-none"
              />
              <span className="text-xs font-extrabold text-[var(--ct-text)]">
                {activeStock.symbol}
              </span>
            </div>

            <button
              type="button"
              disabled={submitting}
              onClick={() => executeOrder('SELL')}
              className="flex flex-col items-center justify-center rounded-full bg-[#F6465D] px-6 py-2.5 text-white shadow-sm transition hover:opacity-95 disabled:opacity-50"
            >
              <span className="text-sm font-extrabold">Sell</span>
              <span className="font-mono text-xs font-semibold tabular-nums">
                {formatCryptoPrice(activeStock.lastPrice)} USDT
              </span>
            </button>
          </div>
        </>
      )}
    </div>
  );
}
