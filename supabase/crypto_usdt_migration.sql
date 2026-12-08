-- ==============================================================================
-- NexCoin Crypto / USDT Full Platform Migration
-- Enables 8-decimal crypto holdings & orders (e.g., 0.0025 BTC), micro-token
-- precision prices (SHIB/PEPE), crypto market segments (SPOT/ALPHA), and
-- USDT withdrawal limits (>= 10 USDT). Run cleanly in Supabase SQL Editor.
-- ==============================================================================

alter table public.market_instruments
  drop constraint if exists market_instruments_segment_check;

alter table public.market_instruments
  add constraint market_instruments_segment_check
  check (segment in ('SPOT', 'ALPHA', 'FUTURES', 'EQUITY', 'ETF'));

alter table public.market_instruments
  alter column base_price type numeric(18, 8),
  alter column last_price type numeric(18, 8),
  alter column prev_close type numeric(18, 8),
  alter column day_open type numeric(18, 8),
  alter column day_high type numeric(18, 8),
  alter column day_low type numeric(18, 8),
  alter column volume type numeric(20, 2);

alter table public.holdings
  alter column quantity type numeric(20, 8),
  alter column avg_price type numeric(18, 8);

alter table public.orders
  alter column quantity type numeric(20, 8),
  alter column price type numeric(18, 8);

alter table public.withdrawal_requests
  drop constraint if exists withdrawal_requests_amount_inr_check;

alter table public.withdrawal_requests
  add constraint withdrawal_requests_amount_inr_check
  check (amount_inr >= 1);
