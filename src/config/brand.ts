/**
 * Brand & Platform Copy Configuration
 * -----------------------------------------------------------------------------
 * Centralized branding, headlines, plan pricing, and USDT crypto copy.
 */
export const BRAND_CONFIG = {
  companyName: process.env.NEXT_PUBLIC_APP_NAME || 'NexCoin',
  shortMark: 'NX',
  tagline: 'Global Crypto Spot, Perpetual Futures & P2P Trading Platform (USDT)',
  heroBadge: 'Real-Time Crypto Feed • Spot, Perps & P2P USDT',
  heroHeadline: 'Trade Bitcoin, Ethereum & Altcoins in Real Time.',
  heroSubheadline:
    'Built for active crypto traders. Live exchange charts, real-time order books and trades, USDT-denominated wallets, automated KYC verification, and Card, UPI, or Bank deposits.',
  supportEmail: 'support@nexcoin.in',
  complianceNotice:
    'Digital asset markets are volatile. Verify wallet addresses, UPI handles, and transaction hashes before confirming transfers.',
  proPlanPriceInr: 15,
  proPlanLabel: 'NexCoin Pro Terminal (15 USDT / Month)',
  stats: [
    { label: 'Account Opening', value: '0 USDT', detail: '100% paperless KYC' },
    { label: 'Live Crypto Feed', value: 'Real-Time', detail: 'Exchange ticker & klines' },
    { label: 'Markets', value: 'Spot & Perps', detail: 'Up to 20x leverage' },
    { label: 'Settlement Unit', value: 'USDT', detail: 'Card, UPI, Bank & P2P' },
  ],
} as const;
