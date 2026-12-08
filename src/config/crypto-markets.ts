import type { MarketIndex, StockInstrument } from '@/types/trading';

/**
 * Real-Time Crypto Markets Registry (Metadata Only)
 * -----------------------------------------------------------------------------
 * Defines the supported USDT Spot & Alpha pairs and benchmark indices.
 * All prices, 24h deltas, highs/lows, volumes, market caps, and sparklines
 * are fetched dynamically from live public exchange APIs (Binance & CoinGecko).
 */

export interface CryptoMarketMeta {
  symbol: string;
  pairSymbol: string;
  coinGeckoId: string;
  coinbasePair?: string;
  name: string;
  sector: string;
  segment: 'SPOT' | 'ALPHA';
  quoteAsset: 'USDT';
}

export const BENCHMARK_CRYPTO_SYMBOLS = ['BTC', 'ETH', 'SOL', 'BNB', 'TON'] as const;

export const CRYPTO_MARKETS: CryptoMarketMeta[] = [
  {
    symbol: 'BTC',
    pairSymbol: 'BTCUSDT',
    coinGeckoId: 'bitcoin',
    coinbasePair: 'BTC-USD',
    name: 'Bitcoin',
    sector: 'Layer 1',
    segment: 'SPOT',
    quoteAsset: 'USDT',
  },
  {
    symbol: 'ETH',
    pairSymbol: 'ETHUSDT',
    coinGeckoId: 'ethereum',
    coinbasePair: 'ETH-USD',
    name: 'Ethereum',
    sector: 'Smart Contracts',
    segment: 'SPOT',
    quoteAsset: 'USDT',
  },
  {
    symbol: 'BNB',
    pairSymbol: 'BNBUSDT',
    coinGeckoId: 'binancecoin',
    name: 'BNB',
    sector: 'Exchange & L1',
    segment: 'SPOT',
    quoteAsset: 'USDT',
  },
  {
    symbol: 'SOL',
    pairSymbol: 'SOLUSDT',
    coinGeckoId: 'solana',
    coinbasePair: 'SOL-USD',
    name: 'Solana',
    sector: 'Layer 1',
    segment: 'SPOT',
    quoteAsset: 'USDT',
  },
  {
    symbol: 'XRP',
    pairSymbol: 'XRPUSDT',
    coinGeckoId: 'ripple',
    coinbasePair: 'XRP-USD',
    name: 'Ripple XRP',
    sector: 'Payments',
    segment: 'SPOT',
    quoteAsset: 'USDT',
  },
  {
    symbol: 'TON',
    pairSymbol: 'TONUSDT',
    coinGeckoId: 'the-open-network',
    name: 'Toncoin',
    sector: 'Layer 1',
    segment: 'ALPHA',
    quoteAsset: 'USDT',
  },
  {
    symbol: 'DOGE',
    pairSymbol: 'DOGEUSDT',
    coinGeckoId: 'dogecoin',
    coinbasePair: 'DOGE-USD',
    name: 'Dogecoin',
    sector: 'Meme & Payments',
    segment: 'SPOT',
    quoteAsset: 'USDT',
  },
  {
    symbol: 'ADA',
    pairSymbol: 'ADAUSDT',
    coinGeckoId: 'cardano',
    coinbasePair: 'ADA-USD',
    name: 'Cardano',
    sector: 'Smart Contracts',
    segment: 'SPOT',
    quoteAsset: 'USDT',
  },
  {
    symbol: 'AVAX',
    pairSymbol: 'AVAXUSDT',
    coinGeckoId: 'avalanche-2',
    coinbasePair: 'AVAX-USD',
    name: 'Avalanche',
    sector: 'Layer 1',
    segment: 'SPOT',
    quoteAsset: 'USDT',
  },
  {
    symbol: 'LINK',
    pairSymbol: 'LINKUSDT',
    coinGeckoId: 'chainlink',
    coinbasePair: 'LINK-USD',
    name: 'Chainlink',
    sector: 'DeFi & Oracles',
    segment: 'SPOT',
    quoteAsset: 'USDT',
  },
  {
    symbol: 'LTC',
    pairSymbol: 'LTCUSDT',
    coinGeckoId: 'litecoin',
    coinbasePair: 'LTC-USD',
    name: 'Litecoin',
    sector: 'Payments',
    segment: 'SPOT',
    quoteAsset: 'USDT',
  },
  {
    symbol: 'DOT',
    pairSymbol: 'DOTUSDT',
    coinGeckoId: 'polkadot',
    coinbasePair: 'DOT-USD',
    name: 'Polkadot',
    sector: 'Interoperability',
    segment: 'SPOT',
    quoteAsset: 'USDT',
  },
  {
    symbol: 'TRX',
    pairSymbol: 'TRXUSDT',
    coinGeckoId: 'tron',
    name: 'TRON',
    sector: 'Payments',
    segment: 'SPOT',
    quoteAsset: 'USDT',
  },
  {
    symbol: 'SUI',
    pairSymbol: 'SUIUSDT',
    coinGeckoId: 'sui',
    coinbasePair: 'SUI-USD',
    name: 'Sui Network',
    sector: 'Layer 1',
    segment: 'ALPHA',
    quoteAsset: 'USDT',
  },
  {
    symbol: 'NEAR',
    pairSymbol: 'NEARUSDT',
    coinGeckoId: 'near',
    coinbasePair: 'NEAR-USD',
    name: 'NEAR Protocol',
    sector: 'AI & Layer 1',
    segment: 'ALPHA',
    quoteAsset: 'USDT',
  },
  {
    symbol: 'UNI',
    pairSymbol: 'UNIUSDT',
    coinGeckoId: 'uniswap',
    coinbasePair: 'UNI-USD',
    name: 'Uniswap',
    sector: 'DeFi & DEX',
    segment: 'SPOT',
    quoteAsset: 'USDT',
  },
  {
    symbol: 'SHIB',
    pairSymbol: 'SHIBUSDT',
    coinGeckoId: 'shiba-inu',
    coinbasePair: 'SHIB-USD',
    name: 'Shiba Inu',
    sector: 'Meme & Payments',
    segment: 'SPOT',
    quoteAsset: 'USDT',
  },
  {
    symbol: 'PEPE',
    pairSymbol: 'PEPEUSDT',
    coinGeckoId: 'pepe',
    coinbasePair: 'PEPE-USD',
    name: 'Pepe',
    sector: 'Meme & Community',
    segment: 'ALPHA',
    quoteAsset: 'USDT',
  },
];

export const CRYPTO_MARKET_MAP = new Map(
  CRYPTO_MARKETS.map((m) => [m.symbol, m])
);

export function createPlaceholderInstrument(meta: CryptoMarketMeta): StockInstrument {
  return {
    symbol: meta.symbol,
    pairSymbol: meta.pairSymbol,
    name: meta.name,
    exchange: 'BINANCE',
    segment: meta.segment,
    sector: meta.sector,
    quoteAsset: meta.quoteAsset,
    basePrice: 0,
    lastPrice: 0,
    prevClose: 0,
    dayOpen: 0,
    dayHigh: 0,
    dayLow: 0,
    change: 0,
    changePct: 0,
    volume: 0,
    marketCapCr: 0,
    peRatio: null,
    isLiveFeed: false,
    sparkline: [],
  };
}

export function buildIndicesFromInstruments(
  stocks: StockInstrument[]
): MarketIndex[] {
  const bySymbol = new Map(stocks.map((s) => [s.symbol, s]));
  return BENCHMARK_CRYPTO_SYMBOLS.flatMap((sym) => {
    const coin = bySymbol.get(sym);
    if (!coin || coin.lastPrice <= 0) return [];
    return [
      {
        symbol: `${coin.symbol}/USDT`,
        name: `${coin.name} Spot`,
        value: coin.lastPrice,
        prevClose: coin.prevClose,
        change: coin.change,
        changePct: coin.changePct,
        high: coin.dayHigh,
        low: coin.dayLow,
        sparkline: [...coin.sparkline],
      },
    ];
  });
}
