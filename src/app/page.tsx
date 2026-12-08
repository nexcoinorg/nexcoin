/**
 * =============================================================================
 * NexCoin — Main Entry File (`src/app/page.tsx`)
 * =============================================================================
 *
 * 1. DESIGN CHOICES & VISUAL SYSTEM
 *    - Combines a Dhan-inspired web terminal layout (high-density tabular numbers,
 *      color-tagged watchlists, multi-pane order ticket, and Dark/Light switcher)
 *      with a modern exchange/biexc-style onboarding flow (split-screen hero,
 *      instant phone/email CTA, 6-digit OTP step, and PAN/Aadhaar KYC status).
 *    - Default obsidian dark theme (`#080b12` / `#0f1420`) with toggleable light
 *      mode (`src/app/globals.css`), emerald bullish (`#00d09c`), rose bearish
 *      (`#f43f5e`), and electric indigo (`#6366f1`) primary accents.
 *
 * 2. BRANDING & CRYPTO CATALOGUE
 *    - Neutral company brand name: "NexCoin" (configured centrally in
 *      `src/config/brand.ts` — edit `BRAND_CONFIG` to swap name, copy, stats,
 *      or Pro plan pricing).
 *    - Supported USDT Spot & Alpha crypto pairs are declared in
 *      `src/config/crypto-markets.ts` and populated exclusively with real-time
 *      prices, volumes, market caps, candlesticks, and order books from live
 *      public crypto exchange APIs & WebSockets.
 *
 * 3. ADMINISTRATOR PAYMENT ACCOUNT CONFIGURATION (SINGLE BENEFICIARY)
 *    - Every deposit, direct crypto purchase, and Pro subscription routes 100%
 *      of credited value to the configured administrator account in
 *      `src/config/admin-account.ts` (`ADMIN_PAYMENT_ACCOUNT`) using `.env.local`
 *      or Vercel Environment Variables.
 *    - All Card (Visa/Mastercard), UPI & Bank Transfer settlements are logged
 *      immutably in `admin_ledger` and governed in `/admin`.
 *
 * 4. DIRECT PAYMENT METHODS & ADMIN PANEL
 *    - Checkout supports Card (Visa/Mastercard), UPI, and Bank Transfer with
 *      real-time Email OTP authorization (`src/app/api/payments/direct/route.ts`).
 *    - The Admin Panel (`src/app/admin/page.tsx`) lets administrators add P2P
 *      merchants (including auto-revealed UPI/Bank details), view full KYC
 *      documents & photos, and approve deposits, P2P orders, & withdrawals.
 *
 * 5. LIVE MARKET FEED & SUPABASE POSTGRES
 *    - `src/lib/market-feed.ts` fetches live 24h crypto tickers, klines, depth,
 *      and trades on USDT pairs and streams updates to `MarketProvider`
 *      (`src/components/MarketProvider.tsx`) via SSE and polling.
 *    - Run `supabase/schema.sql`, `supabase/admin_p2p_migration.sql`, and
 *      `supabase/crypto_usdt_migration.sql` in Supabase SQL Editor.
 * =============================================================================
 */

import React from 'react';
import { LandingShowcase } from '@/components/LandingShowcase';

export default function HomePage() {
  return <LandingShowcase />;
}
