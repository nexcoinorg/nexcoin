# NexCoin — Real-Time Crypto Trading & Admin Treasury Platform

A production-ready Next.js (App Router + Turbopack), Supabase (PostgreSQL), and TradingView Lightweight Charts crypto trading platform supporting USDT Spot, Perpetual Futures, P2P Escrow, Launchpool Earn, Biometric KYC, and Card (Visa/Mastercard) / UPI / Bank Transfer deposits.

## Key Architecture

1. **100% Real-Time Market Data (Zero Mock Market Seed Data)**
   - [`src/config/crypto-markets.ts`](src/config/crypto-markets.ts) declares only supported coin metadata (`BTC`, `ETH`, `SOL`, `BNB`, `TON`, etc.).
   - [`src/lib/market-feed.ts`](src/lib/market-feed.ts) races live Binance endpoints (`api.binance.com` & `data-api.binance.vision`) and enriches market caps & historical sparklines from CoinGecko (`/api/v3/coins/markets`), with Coinbase Exchange public candles/orderbook backup.
   - Browser components connect to real-time Binance WebSockets (`wss://stream.binance.com:9443/stream`) with automatic SSE (`/api/market/stream`) and REST (`/api/market/quotes`) failover.
   - Interactive adjustable candlestick & area charts use TradingView [`lightweight-charts`](https://www.npmjs.com/package/lightweight-charts) with pan, wheel/pinch zoom, draggable price axis, Log/Linear scale, MA7/MA25, and live candle streaming.

2. **Single Administrator Payment Beneficiary & Admin Panel**
   - Card (Visa/Mastercard), UPI, and Bank Transfer deposits route strictly to the administrator treasury configured in [`src/config/admin-account.ts`](src/config/admin-account.ts).
   - Every user payment proof requires both a 6+ char reference/UTR and an uploaded screenshot image before transitioning `Verifying...` → Admin approval (`Completed`) or rejection (`Payment failed`).
   - `/admin` allows administrators to register P2P merchants (auto-disclosed UPI/Bank details inside order chat), inspect full user KYC documents/selfies, and verify deposits, P2P orders, and withdrawals.

3. **Real-Time Email OTP & Supabase Persistence**
   - Sign-up, login, account recovery, KYC, and payment authorization require real-time Email OTP verification via SMTP, Resend, or Supabase Auth.
   - Run [`supabase/schema.sql`](supabase/schema.sql), [`supabase/admin_p2p_migration.sql`](supabase/admin_p2p_migration.sql), and [`supabase/crypto_usdt_migration.sql`](supabase/crypto_usdt_migration.sql) in your Supabase SQL Editor and configure environment variables as documented in [`.env.example`](.env.example).

## Quick Start

```bash
cp .env.example .env.local
npm install
npm run dev
```

Open `http://localhost:3000`.
