'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BarChart2,
  CandlestickChart,
  Crosshair,
  Grid,
  Maximize2,
  Minimize2,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  AreaSeries,
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineSeries,
  PriceScaleMode,
  createChart,
  type IChartApi,
  type ISeriesApi,
  type UTCTimestamp,
} from 'lightweight-charts';
import { useMarket } from '@/components/MarketProvider';
import {
  formatCompactVolume,
  formatCryptoPrice,
  roundCryptoPrice,
  smartPriceDecimals,
} from '@/lib/format';
import type { StockInstrument } from '@/types/trading';

export type ChartTimeframe = '1m' | '5m' | '15m' | '1h' | '4h' | '1D' | '1W';
type ChartMode = 'candles' | 'area';
export type ChartFeedSource =
  | 'binance-live'
  | 'coinbase-live'
  | 'cached'
  | 'unavailable';

export interface CandlePoint {
  time: number;
  timeMs?: number;
  timeLabel: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

interface PriceChartProps {
  stock: StockInstrument;
  externalCandles?: CandlePoint[] | null;
  feedSource?: ChartFeedSource;
  timeframe?: ChartTimeframe;
  onTimeframeChange?: (tf: ChartTimeframe) => void;
}

const TIMEFRAMES: ChartTimeframe[] = ['1m', '5m', '15m', '1h', '4h', '1D', '1W'];

function computeMaPoints(candles: CandlePoint[], period: number) {
  const out: Array<{ time: UTCTimestamp; value: number }> = [];
  let rolling = 0;
  for (let i = 0; i < candles.length; i++) {
    rolling += candles[i].close;
    if (i >= period) {
      rolling -= candles[i - period].close;
    }
    if (i + 1 >= period) {
      out.push({
        time: candles[i].time as UTCTimestamp,
        value: roundCryptoPrice(rolling / period),
      });
    }
  }
  return out;
}

function normalizeCandles(raw: CandlePoint[] | null | undefined): CandlePoint[] {
  if (!raw || raw.length === 0) return [];
  const byTime = new Map<number, CandlePoint>();
  for (const c of raw) {
    if (!Number.isFinite(c.time) || !Number.isFinite(c.close)) continue;
    byTime.set(Math.floor(c.time), {
      ...c,
      time: Math.floor(c.time),
    });
  }
  return Array.from(byTime.values()).sort((a, b) => a.time - b.time);
}

export function PriceChart({
  stock,
  externalCandles,
  feedSource,
  timeframe: controlledTf,
  onTimeframeChange,
}: PriceChartProps) {
  const { theme } = useMarket();

  const [internalTf, setInternalTf] = useState<ChartTimeframe>('15m');
  const timeframe = controlledTf ?? internalTf;
  const setTimeframe = (tf: ChartTimeframe) => {
    setInternalTf(tf);
    onTimeframeChange?.(tf);
  };

  const [mode, setMode] = useState<ChartMode>('candles');
  const [showMa, setShowMa] = useState(true);
  const [showVol, setShowVol] = useState(true);
  const [showGrid, setShowGrid] = useState(true);
  const [logScale, setLogScale] = useState(false);
  const [magnetCrosshair, setMagnetCrosshair] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [hoveredCandle, setHoveredCandle] = useState<CandlePoint | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null);
  const areaSeriesRef = useRef<ISeriesApi<'Area'> | null>(null);
  const ma7SeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
  const ma25SeriesRef = useRef<ISeriesApi<'Line'> | null>(null);
  const volSeriesRef = useRef<ISeriesApi<'Histogram'> | null>(null);

  const candles = useMemo(() => {
    const clean = normalizeCandles(externalCandles);
    if (clean.length === 0) return [];
    if (stock.lastPrice > 0) {
      const last = { ...clean[clean.length - 1] };
      last.close = stock.lastPrice;
      last.high = Math.max(last.high, stock.lastPrice);
      last.low = Math.min(last.low, stock.lastPrice);
      clean[clean.length - 1] = last;
    }
    return clean;
  }, [externalCandles, stock.lastPrice]);

  const candleMap = useMemo(
    () => new Map(candles.map((c) => [c.time, c])),
    [candles]
  );
  const candleMapRef = useRef(candleMap);
  useEffect(() => {
    candleMapRef.current = candleMap;
  }, [candleMap]);

  const ma7Data = useMemo(() => computeMaPoints(candles, 7), [candles]);
  const ma25Data = useMemo(() => computeMaPoints(candles, 25), [candles]);

  const latestCandle = candles[candles.length - 1] || null;
  const activeCandle = hoveredCandle || latestCandle;
  const activeMa7 = ma7Data[ma7Data.length - 1]?.value ?? null;
  const activeMa25 = ma25Data[ma25Data.length - 1]?.value ?? null;

  const prevDatasetKeyRef = useRef<string>('');
  const prevLengthRef = useRef<number>(0);

  const isDark = theme === 'dark';
  const chartHeight = expanded ? 480 : 340;
  const precision = smartPriceDecimals(stock.lastPrice || latestCandle?.close || 1);
  const minMove = Number((10 ** -precision).toFixed(precision));

  // Initialize TradingView lightweight-charts instance once
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const chart = createChart(el, {
      width: el.clientWidth || 720,
      height: chartHeight,
      layout: {
        background: { type: ColorType.Solid, color: 'transparent' },
        textColor: isDark ? '#94a3b8' : '#475569',
        fontFamily: 'var(--font-jetbrains-mono), monospace',
        fontSize: 11,
      },
      grid: {
        vertLines: {
          color: isDark ? 'rgba(148,163,184,0.08)' : 'rgba(15,23,42,0.06)',
          visible: showGrid,
        },
        horzLines: {
          color: isDark ? 'rgba(148,163,184,0.08)' : 'rgba(15,23,42,0.06)',
          visible: showGrid,
        },
      },
      crosshair: {
        mode: magnetCrosshair ? CrosshairMode.Magnet : CrosshairMode.Normal,
      },
      rightPriceScale: {
        borderColor: isDark ? 'rgba(148,163,184,0.16)' : 'rgba(15,23,42,0.12)',
        scaleMargins: { top: 0.1, bottom: showVol ? 0.24 : 0.08 },
      },
      timeScale: {
        borderColor: isDark ? 'rgba(148,163,184,0.16)' : 'rgba(15,23,42,0.12)',
        timeVisible: true,
        secondsVisible: timeframe === '1m',
        rightOffset: 6,
      },
      handleScroll: {
        mouseWheel: true,
        pressedMouseMove: true,
        horzTouchDrag: true,
        vertTouchDrag: true,
      },
      handleScale: {
        axisPressedMouseMove: { time: true, price: true },
        axisDoubleClickReset: { time: true, price: true },
        mouseWheel: true,
        pinch: true,
      },
    });

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: '#0ecb81',
      downColor: '#f6465d',
      borderUpColor: '#0ecb81',
      borderDownColor: '#f6465d',
      wickUpColor: '#0ecb81',
      wickDownColor: '#f6465d',
    });

    const areaSeries = chart.addSeries(AreaSeries, {
      lineColor: '#0ecb81',
      topColor: 'rgba(14, 203, 129, 0.28)',
      bottomColor: 'rgba(14, 203, 129, 0.01)',
      lineWidth: 2,
      visible: false,
    });

    const ma7Series = chart.addSeries(LineSeries, {
      color: '#f59e0b',
      lineWidth: 1,
      priceLineVisible: false,
      lastValueVisible: false,
    });

    const ma25Series = chart.addSeries(LineSeries, {
      color: '#6366f1',
      lineWidth: 1,
      priceLineVisible: false,
      lastValueVisible: false,
    });

    const volSeries = chart.addSeries(HistogramSeries, {
      priceFormat: { type: 'volume' },
      priceScaleId: 'vol',
      priceLineVisible: false,
      lastValueVisible: false,
    });
    volSeries.priceScale().applyOptions({
      scaleMargins: { top: 0.8, bottom: 0 },
    });

    chart.subscribeCrosshairMove((param) => {
      if (!param.time || typeof param.time !== 'number') {
        setHoveredCandle(null);
        return;
      }
      const match = candleMapRef.current.get(param.time) || null;
      setHoveredCandle(match);
    });

    chartRef.current = chart;
    candleSeriesRef.current = candleSeries;
    areaSeriesRef.current = areaSeries;
    ma7SeriesRef.current = ma7Series;
    ma25SeriesRef.current = ma25Series;
    volSeriesRef.current = volSeries;

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 0) {
          chart.applyOptions({ width: Math.floor(entry.contentRect.width) });
        }
      }
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      chart.remove();
      chartRef.current = null;
      candleSeriesRef.current = null;
      areaSeriesRef.current = null;
      ma7SeriesRef.current = null;
      ma25SeriesRef.current = null;
      volSeriesRef.current = null;
    };
    // Mount chart once; subsequent option updates run via applyOptions effects
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update visual/interaction options without destroying pan/zoom state
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;

    const gridColor = isDark
      ? 'rgba(148,163,184,0.08)'
      : 'rgba(15,23,42,0.06)';
    const borderColor = isDark
      ? 'rgba(148,163,184,0.16)'
      : 'rgba(15,23,42,0.12)';

    chart.applyOptions({
      height: chartHeight,
      layout: {
        textColor: isDark ? '#94a3b8' : '#475569',
      },
      grid: {
        vertLines: { color: gridColor, visible: showGrid },
        horzLines: { color: gridColor, visible: showGrid },
      },
      crosshair: {
        mode: magnetCrosshair ? CrosshairMode.Magnet : CrosshairMode.Normal,
      },
      rightPriceScale: {
        borderColor,
        mode: logScale ? PriceScaleMode.Logarithmic : PriceScaleMode.Normal,
        scaleMargins: { top: 0.1, bottom: showVol ? 0.24 : 0.08 },
      },
      timeScale: {
        borderColor,
        secondsVisible: timeframe === '1m',
      },
    });
  }, [isDark, chartHeight, showGrid, showVol, logScale, magnetCrosshair, timeframe]);

  // Toggle series visibility & dynamic decimal precision
  useEffect(() => {
    candleSeriesRef.current?.applyOptions({
      visible: mode === 'candles',
      priceFormat: { type: 'price', precision, minMove },
    });
    areaSeriesRef.current?.applyOptions({
      visible: mode === 'area',
      lineColor: stock.change >= 0 ? '#0ecb81' : '#f6465d',
      topColor:
        stock.change >= 0
          ? 'rgba(14, 203, 129, 0.28)'
          : 'rgba(246, 70, 93, 0.28)',
      bottomColor:
        stock.change >= 0
          ? 'rgba(14, 203, 129, 0.01)'
          : 'rgba(246, 70, 93, 0.01)',
      priceFormat: { type: 'price', precision, minMove },
    });
    ma7SeriesRef.current?.applyOptions({ visible: showMa });
    ma25SeriesRef.current?.applyOptions({ visible: showMa });
    volSeriesRef.current?.applyOptions({ visible: showVol });
  }, [mode, showMa, showVol, precision, minMove, stock.change]);

  // Sync candle + MA + volume data cleanly without breaking user scroll/zoom
  useEffect(() => {
    const chart = chartRef.current;
    const cs = candleSeriesRef.current;
    const as = areaSeriesRef.current;
    const m7 = ma7SeriesRef.current;
    const m25 = ma25SeriesRef.current;
    const vs = volSeriesRef.current;
    if (!chart || !cs || !as || !m7 || !m25 || !vs || candles.length === 0) return;

    const datasetKey = `${stock.symbol}:${timeframe}`;
    const isInitialOrSwitch =
      prevDatasetKeyRef.current !== datasetKey ||
      prevLengthRef.current === 0 ||
      Math.abs(candles.length - prevLengthRef.current) > 2;

    if (isInitialOrSwitch) {
      cs.setData(
        candles.map((c) => ({
          time: c.time as UTCTimestamp,
          open: c.open,
          high: c.high,
          low: c.low,
          close: c.close,
        }))
      );
      as.setData(
        candles.map((c) => ({
          time: c.time as UTCTimestamp,
          value: c.close,
        }))
      );
      m7.setData(ma7Data);
      m25.setData(ma25Data);
      vs.setData(
        candles.map((c) => ({
          time: c.time as UTCTimestamp,
          value: c.volume,
          color:
            c.close >= c.open
              ? 'rgba(14, 203, 129, 0.42)'
              : 'rgba(246, 70, 93, 0.42)',
        }))
      );

      // Start centered cleanly on the latest ~80 bars while keeping all 250 bars scrollable
      const total = candles.length;
      if (total > 80) {
        chart.timeScale().setVisibleLogicalRange({
          from: total - 80,
          to: total + 4,
        });
      } else {
        chart.timeScale().fitContent();
      }
      prevDatasetKeyRef.current = datasetKey;
      prevLengthRef.current = total;
      return;
    }

    // Incremental real-time bar update (preserves pan/zoom viewport!)
    const last = candles[candles.length - 1];
    cs.update({
      time: last.time as UTCTimestamp,
      open: last.open,
      high: last.high,
      low: last.low,
      close: last.close,
    });
    as.update({
      time: last.time as UTCTimestamp,
      value: last.close,
    });
    vs.update({
      time: last.time as UTCTimestamp,
      value: last.volume,
      color:
        last.close >= last.open
          ? 'rgba(14, 203, 129, 0.42)'
          : 'rgba(246, 70, 93, 0.42)',
    });
    const lastM7 = ma7Data[ma7Data.length - 1];
    if (lastM7) m7.update(lastM7);
    const lastM25 = ma25Data[ma25Data.length - 1];
    if (lastM25) m25.update(lastM25);
    prevLengthRef.current = candles.length;
  }, [candles, ma7Data, ma25Data, stock.symbol, timeframe]);

  const handleZoom = (factor: number) => {
    const ts = chartRef.current?.timeScale();
    if (!ts) return;
    const range = ts.getVisibleLogicalRange();
    if (!range) return;
    const span = range.to - range.from;
    const nextSpan = Math.max(12, Math.min(260, span * factor));
    const rightAnchor = range.to;
    ts.setVisibleLogicalRange({
      from: rightAnchor - nextSpan,
      to: rightAnchor,
    });
  };

  const handleResetView = () => {
    const chart = chartRef.current;
    if (!chart) return;
    chart.priceScale('right').applyOptions({ autoScale: true });
    if (candles.length > 80) {
      chart.timeScale().setVisibleLogicalRange({
        from: candles.length - 80,
        to: candles.length + 4,
      });
    } else {
      chart.timeScale().fitContent();
    }
  };

  return (
    <div className="rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-surface)] p-3 sm:p-4">
      {/* Timeframe & Interactive Toolbar */}
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--ct-border)] pb-2.5">
        <div className="flex flex-wrap items-center gap-1">
          {TIMEFRAMES.map((tf) => (
            <button
              key={tf}
              type="button"
              onClick={() => setTimeframe(tf)}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                timeframe === tf
                  ? 'bg-[#FCD535]/25 text-[#8F6B00] dark:text-[#FCD535]'
                  : 'text-[var(--ct-text-dim)] hover:text-[var(--ct-text)]'
              }`}
            >
              {tf}
            </button>
          ))}
          {(feedSource === 'binance-live' || feedSource === 'coinbase-live') && (
            <span className="ml-1 inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-[var(--ct-bull)]">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--ct-bull)]" />
              {feedSource === 'binance-live' ? 'REAL-TIME' : 'COINBASE LIVE'}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setMode((m) => (m === 'candles' ? 'area' : 'candles'))}
            title="Switch Candlestick / Area"
            className={`rounded-lg border px-2 py-1 text-xs font-semibold transition ${
              mode === 'candles'
                ? 'border-[#F0B90B]/50 bg-[#FCD535]/20 text-[var(--ct-text)]'
                : 'border-[var(--ct-border)] text-[var(--ct-text-muted)]'
            }`}
          >
            {mode === 'candles' ? (
              <CandlestickChart className="h-3.5 w-3.5" />
            ) : (
              <Activity className="h-3.5 w-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setShowMa((v) => !v)}
            title="Toggle MA7 / MA25"
            className={`rounded-lg border px-2 py-1 text-xs font-bold transition ${
              showMa
                ? 'border-[#F0B90B]/50 bg-[#FCD535]/25 text-[#8F6B00] dark:text-[#FCD535]'
                : 'border-[var(--ct-border)] text-[var(--ct-text-muted)]'
            }`}
          >
            MA
          </button>

          <button
            type="button"
            onClick={() => setShowVol((v) => !v)}
            title="Toggle Volume Histogram"
            className={`rounded-lg border p-1.5 transition ${
              showVol
                ? 'border-[#F0B90B]/50 bg-[#FCD535]/20 text-[var(--ct-text)]'
                : 'border-[var(--ct-border)] text-[var(--ct-text-muted)]'
            }`}
          >
            <BarChart2 className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setShowGrid((v) => !v)}
            title="Toggle Gridlines"
            className={`rounded-lg border p-1.5 transition ${
              showGrid
                ? 'border-[var(--ct-border-strong)] bg-[var(--ct-card)] text-[var(--ct-text)]'
                : 'border-[var(--ct-border)] text-[var(--ct-text-muted)]'
            }`}
          >
            <Grid className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setMagnetCrosshair((v) => !v)}
            title="Magnet Crosshair"
            className={`rounded-lg border p-1.5 transition ${
              magnetCrosshair
                ? 'border-[#F0B90B]/50 bg-[#FCD535]/20 text-[var(--ct-text)]'
                : 'border-[var(--ct-border)] text-[var(--ct-text-muted)]'
            }`}
          >
            <Crosshair className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setLogScale((v) => !v)}
            title="Toggle Logarithmic Price Scale"
            className={`rounded-lg border px-2 py-1 font-mono text-[11px] font-bold transition ${
              logScale
                ? 'border-[#F0B90B]/50 bg-[#FCD535]/25 text-[#8F6B00] dark:text-[#FCD535]'
                : 'border-[var(--ct-border)] text-[var(--ct-text-muted)]'
            }`}
          >
            Log
          </button>

          <button
            type="button"
            onClick={() => handleZoom(0.72)}
            title="Zoom In"
            className="rounded-lg border border-[var(--ct-border)] p-1.5 text-[var(--ct-text-muted)] hover:text-[var(--ct-text)]"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => handleZoom(1.38)}
            title="Zoom Out"
            className="rounded-lg border border-[var(--ct-border)] p-1.5 text-[var(--ct-text-muted)] hover:text-[var(--ct-text)]"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={handleResetView}
            title="Reset Auto-Scale & Fit"
            className="rounded-lg border border-[var(--ct-border)] p-1.5 text-[var(--ct-text-muted)] hover:text-[var(--ct-text)]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            title="Expand Chart Height"
            className="rounded-lg border border-[var(--ct-border)] p-1.5 text-[var(--ct-text-muted)] hover:text-[var(--ct-text)]"
          >
            {expanded ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Interactive OHLC Strip */}
      {activeCandle && (
        <div className="mb-1.5 flex flex-wrap items-center gap-3 font-mono text-[11px] tabular-nums text-[var(--ct-text-dim)]">
          <span>
            O{' '}
            <strong className="text-[var(--ct-text)]">
              {formatCryptoPrice(activeCandle.open)}
            </strong>
          </span>
          <span>
            H{' '}
            <strong className="text-[var(--ct-bull)]">
              {formatCryptoPrice(activeCandle.high)}
            </strong>
          </span>
          <span>
            L{' '}
            <strong className="text-[var(--ct-bear)]">
              {formatCryptoPrice(activeCandle.low)}
            </strong>
          </span>
          <span>
            C{' '}
            <strong className="text-[var(--ct-text)]">
              {formatCryptoPrice(activeCandle.close)}
            </strong>
          </span>
          <span className="ml-auto text-[10px]">
            {activeCandle.timeLabel} • Drag to pan, scroll to zoom, drag Y-axis to scale
          </span>
        </div>
      )}

      {/* TradingView Lightweight-Charts Interactive Canvas */}
      <div className="relative w-full overflow-hidden rounded-xl border border-[var(--ct-border)] bg-[var(--ct-surface)]">
        <div
          ref={containerRef}
          className="w-full"
          style={{ height: chartHeight }}
        />
        {candles.length === 0 && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-[var(--ct-surface)]/95 px-4 text-center text-xs text-[var(--ct-text-muted)]">
            <Activity className="h-5 w-5 animate-pulse text-[#F0B90B]" />
            <span>
              {feedSource === 'unavailable'
                ? `Reconnecting to live exchange ${timeframe} feed...`
                : `Loading real-time ${stock.symbol}/USDT ${timeframe} candlesticks...`}
            </span>
          </div>
        )}
      </div>

      {/* Bottom MA7 / MA25 / VOL Readout */}
      <div className="mt-2 flex flex-wrap items-center gap-4 font-mono text-[11px] tabular-nums">
        <span className="text-[#D97706] dark:text-[#FCD535]">
          MA7: {activeMa7 !== null ? formatCryptoPrice(activeMa7) : '—'}
        </span>
        <span className="text-indigo-500">
          MA25: {activeMa25 !== null ? formatCryptoPrice(activeMa25) : '—'}
        </span>
        <span className="text-[var(--ct-text-dim)]">
          VOL: {formatCompactVolume(activeCandle?.volume || stock.volume)}
        </span>
      </div>
    </div>
  );
}
