export type DisplayCurrency = 'USDT' | 'BTC' | 'USD' | 'INR';

export function smartPriceDecimals(price: number): number {
  const abs = Math.abs(price);
  if (abs === 0) return 2;
  if (abs >= 100) return 2;
  if (abs >= 1) return 3;
  if (abs >= 0.01) return 4;
  if (abs >= 0.0001) return 6;
  return 8;
}

export function roundCryptoPrice(price: number): number {
  if (!Number.isFinite(price)) return 0;
  const d = smartPriceDecimals(price);
  const f = 10 ** d;
  return Math.round(price * f) / f;
}

export function roundQty(qty: number): number {
  if (!Number.isFinite(qty)) return 0;
  return Math.round(qty * 100_000_000) / 100_000_000;
}

export function formatCryptoPrice(price: number): string {
  const safe = Number.isFinite(price) ? price : 0;
  const d = smartPriceDecimals(safe);
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: d,
    maximumFractionDigits: d,
  }).format(safe);
}

export function formatUsdt(amount: number, decimals = 2): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(safe);
  return `${formatted} USDT`;
}

export function formatUsd(amount: number, decimals?: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const d = decimals ?? smartPriceDecimals(safe);
  return `$${new Intl.NumberFormat('en-US', {
    minimumFractionDigits: d,
    maximumFractionDigits: d,
  }).format(safe)}`;
}

/**
 * Formats an amount stored in USDT into the selected display currency
 * (`USDT`, `BTC`, `USD`, or `INR`).
 */
export function formatDisplayCurrency(
  usdtAmount: number,
  currency: DisplayCurrency = 'USDT',
  btcUsdtPrice = 47500,
  usdtToInr = 85
): string {
  const safe = Number.isFinite(usdtAmount) ? usdtAmount : 0;
  if (currency === 'BTC') {
    const btc = btcUsdtPrice > 0 ? safe / btcUsdtPrice : 0;
    return `${btc.toFixed(6)} BTC`;
  }
  if (currency === 'USD') {
    return `${safe.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD`;
  }
  if (currency === 'INR') {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(safe * usdtToInr);
  }
  return `${new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe)} USDT`;
}

/**
 * Backward-compatible alias formatting amounts natively in USDT across the platform.
 */
export function formatInr(amount: number, decimals?: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const d = decimals ?? (Math.abs(safe) > 0 && Math.abs(safe) < 1 ? smartPriceDecimals(safe) : 2);
  return formatUsdt(safe, d);
}

/**
 * Format fiat INR amounts (used for P2P local payment pricing, limits, and receipts).
 */
export function formatFiatInr(amount: number, decimals = 2): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(safe);
}

export function formatNumberIn(num: number, decimals?: number): string {
  const safe = Number.isFinite(num) ? num : 0;
  const d = decimals ?? smartPriceDecimals(safe);
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: d,
    maximumFractionDigits: d,
  }).format(safe);
}

export function formatCompactVolume(vol: number): string {
  if (!Number.isFinite(vol)) return '0';
  if (vol >= 1_000_000_000) return `${(vol / 1_000_000_000).toFixed(2)}B`;
  if (vol >= 1_000_000) return `${(vol / 1_000_000).toFixed(2)}M`;
  if (vol >= 1_000) return `${(vol / 1_000).toFixed(1)}K`;
  return String(Math.round(vol));
}

export function formatSignedPct(pct: number): string {
  const safe = Number.isFinite(pct) ? pct : 0;
  const sign = safe > 0 ? '+' : '';
  return `${sign}${safe.toFixed(2)}%`;
}

export function formatSignedInr(val: number): string {
  const safe = Number.isFinite(val) ? val : 0;
  const sign = safe > 0 ? '+' : safe < 0 ? '-' : '';
  return `${sign}${formatUsdt(Math.abs(safe), 2)}`;
}
