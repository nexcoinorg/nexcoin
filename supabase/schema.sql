-- ==============================================================================
-- NexCoin — Supabase PostgreSQL Schema
-- ==============================================================================
-- Run this script in your Supabase SQL Editor to create all tables, indexes,
-- constraints, and Row Level Security (RLS) policies.
--
-- Payment Routing Architecture:
--   All Razorpay deposits, direct stock purchases, and subscriptions credit
--   exclusively to the single administrator account configured in
--   `admin_accounts` (matching `src/config/admin-account.ts`).
-- ==============================================================================

create extension if not exists "pgcrypto";

-- ------------------------------------------------------------------------------
-- 1. Single Administrator Payment Beneficiary Table
-- ------------------------------------------------------------------------------
create table if not exists public.admin_accounts (
  id uuid primary key,
  account_label text not null,
  owner_name text not null,
  email text not null,
  razorpay_account_id text not null,
  upi_id text not null,
  settlement_account_masked text not null,
  routing_policy text not null default 'SINGLE_ADMIN_BENEFICIARY',
  total_credited_inr numeric(14, 2) not null default 0,
  updated_at timestamptz not null default now()
);

-- ------------------------------------------------------------------------------
-- 2. User Profiles & KYC Verification Status
-- ------------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  email text unique,
  phone text unique,
  full_name text not null default 'Trader',
  kyc_status text not null default 'unverified'
    check (kyc_status in ('unverified', 'otp_verified', 'kyc_pending', 'verified')),
  pan_masked text,
  aadhaar_last4 text,
  bank_masked text,
  plan_tier text not null default 'free'
    check (plan_tier in ('free', 'pro')),
  otp_verified_at timestamptz,
  is_suspended boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ------------------------------------------------------------------------------
-- 3. User Trading Wallets
-- ------------------------------------------------------------------------------
create table if not exists public.wallets (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  available_balance_inr numeric(14, 2) not null default 0,
  margin_used_inr numeric(14, 2) not null default 0,
  total_deposited_inr numeric(14, 2) not null default 0,
  updated_at timestamptz not null default now()
);

-- ------------------------------------------------------------------------------
-- 4. Market Instruments (Seeded Equities & ETFs for Simulated Feed)
-- ------------------------------------------------------------------------------
create table if not exists public.market_instruments (
  symbol text primary key,
  name text not null,
  exchange text not null default 'NSE',
  segment text not null default 'EQUITY'
    check (segment in ('EQUITY', 'ETF', 'FUTURES')),
  sector text not null,
  base_price numeric(12, 2) not null,
  last_price numeric(12, 2) not null,
  prev_close numeric(12, 2) not null,
  day_open numeric(12, 2) not null,
  day_high numeric(12, 2) not null,
  day_low numeric(12, 2) not null,
  volume bigint not null default 0,
  market_cap_cr numeric(12, 2) not null default 0,
  pe_ratio numeric(8, 2),
  sparkline jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

-- ------------------------------------------------------------------------------
-- 5. User Color-Tagged Watchlists
-- ------------------------------------------------------------------------------
create table if not exists public.watchlists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  symbol text not null references public.market_instruments(symbol) on delete cascade,
  color_tag text not null default 'emerald'
    check (color_tag in ('emerald', 'indigo', 'amber', 'rose')),
  created_at timestamptz not null default now(),
  unique (user_id, symbol)
);

-- ------------------------------------------------------------------------------
-- 6. User Holdings
-- ------------------------------------------------------------------------------
create table if not exists public.holdings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  symbol text not null references public.market_instruments(symbol) on delete cascade,
  quantity integer not null check (quantity >= 0),
  avg_price numeric(12, 2) not null check (avg_price >= 0),
  updated_at timestamptz not null default now(),
  unique (user_id, symbol)
);

-- ------------------------------------------------------------------------------
-- 7. Trade Orders
-- ------------------------------------------------------------------------------
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  symbol text not null references public.market_instruments(symbol) on delete cascade,
  side text not null check (side in ('BUY', 'SELL')),
  order_type text not null check (order_type in ('MARKET', 'LIMIT')),
  product text not null default 'DELIVERY' check (product in ('DELIVERY', 'INTRADAY')),
  quantity integer not null check (quantity > 0),
  price numeric(12, 2) not null check (price > 0),
  total_amount numeric(14, 2) not null check (total_amount > 0),
  status text not null default 'EXECUTED'
    check (status in ('EXECUTED', 'OPEN', 'CANCELLED')),
  created_at timestamptz not null default now()
);

-- ------------------------------------------------------------------------------
-- 8. Razorpay Transactions (All Verified Payments Credit Single Admin Account)
-- ------------------------------------------------------------------------------
create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  admin_account_id uuid not null references public.admin_accounts(id),
  purpose text not null check (purpose in ('deposit', 'stock_purchase', 'pro_subscription')),
  amount_inr numeric(14, 2) not null check (amount_inr > 0),
  currency text not null default 'INR',
  razorpay_order_id text not null unique,
  razorpay_payment_id text,
  razorpay_signature text,
  signature_verified boolean not null default false,
  credited_to_admin boolean not null default false,
  status text not null default 'created'
    check (status in ('created', 'verified', 'failed')),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- ------------------------------------------------------------------------------
-- 9. Immutable Administrator Payment Routing Ledger
-- ------------------------------------------------------------------------------
create table if not exists public.admin_ledger (
  id uuid primary key default gen_random_uuid(),
  admin_account_id uuid not null references public.admin_accounts(id),
  transaction_id uuid not null unique references public.transactions(id) on delete cascade,
  source_user_id uuid not null references public.profiles(id) on delete cascade,
  purpose text not null check (purpose in ('deposit', 'stock_purchase', 'pro_subscription')),
  amount_inr numeric(14, 2) not null check (amount_inr > 0),
  razorpay_payment_id text not null,
  razorpay_account_id text not null,
  notes jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- ------------------------------------------------------------------------------
-- 10. Biometric & Document OCR KYC Verification Audit Records
-- ------------------------------------------------------------------------------
create table if not exists public.kyc_verifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  document_type text not null check (document_type in ('PAN_CARD', 'AADHAAR_CARD', 'PASSPORT')),
  document_sha256 text not null,
  document_image_data text,
  ocr_extracted_pan text,
  ocr_confidence numeric(5, 2) not null default 0,
  ocr_raw_text text,
  full_pan_number text,
  full_bank_account text,
  liveness_passed boolean not null default false,
  liveness_score numeric(5, 2) not null default 0,
  selfie_sha256 text not null,
  selfie_image_data text,
  face_match_score numeric(5, 2) not null default 0,
  ifsc_code text,
  verification_provider text not null default 'CLIENT_OCR_WEBCAM_V1',
  status text not null default 'verified' check (status in ('pending', 'verified', 'rejected')),
  verified_at timestamptz not null default now()
);

-- ------------------------------------------------------------------------------
-- 11. Email OTP Challenges (for SMTP / Resend Custom Branded OTP)
-- ------------------------------------------------------------------------------
create table if not exists public.otp_challenges (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  purpose text not null check (purpose in ('signup', 'login', 'recovery', 'kyc', 'payment')),
  otp_hash text not null,
  attempts_left integer not null default 5,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);

-- ------------------------------------------------------------------------------
-- Indexes
-- ------------------------------------------------------------------------------
create index if not exists idx_watchlists_user on public.watchlists(user_id);
create index if not exists idx_holdings_user on public.holdings(user_id);
create index if not exists idx_orders_user_created on public.orders(user_id, created_at desc);
create index if not exists idx_transactions_user_created on public.transactions(user_id, created_at desc);
create index if not exists idx_admin_ledger_created on public.admin_ledger(created_at desc);
create index if not exists idx_kyc_verifications_user on public.kyc_verifications(user_id);
create index if not exists idx_otp_challenges_lookup on public.otp_challenges(email, purpose, created_at desc);

-- ------------------------------------------------------------------------------
-- Row Level Security (RLS)
-- ------------------------------------------------------------------------------
alter table public.admin_accounts enable row level security;
alter table public.profiles enable row level security;
alter table public.wallets enable row level security;
alter table public.market_instruments enable row level security;
alter table public.watchlists enable row level security;
alter table public.holdings enable row level security;
alter table public.orders enable row level security;
alter table public.transactions enable row level security;
alter table public.admin_ledger enable row level security;
alter table public.kyc_verifications enable row level security;
alter table public.otp_challenges enable row level security;

-- Public read-only access for seeded market instruments
drop policy if exists "Public can view market instruments" on public.market_instruments;
create policy "Public can view market instruments"
  on public.market_instruments for select using (true);

-- Authenticated user policies (used when Supabase Auth JWT matches profiles.id)
drop policy if exists "Users can view own profile" on public.profiles;
create policy "Users can view own profile"
  on public.profiles for select using (auth.uid() = id);

drop policy if exists "Users can view own wallet" on public.wallets;
create policy "Users can view own wallet"
  on public.wallets for select using (auth.uid() = user_id);

drop policy if exists "Users can manage own watchlists" on public.watchlists;
create policy "Users can manage own watchlists"
  on public.watchlists for all using (auth.uid() = user_id);

drop policy if exists "Users can view own holdings" on public.holdings;
create policy "Users can view own holdings"
  on public.holdings for select using (auth.uid() = user_id);

drop policy if exists "Users can view own orders" on public.orders;
create policy "Users can view own orders"
  on public.orders for select using (auth.uid() = user_id);

drop policy if exists "Users can view own transactions" on public.transactions;
create policy "Users can view own transactions"
  on public.transactions for select using (auth.uid() = user_id);

drop policy if exists "Users can view own kyc record" on public.kyc_verifications;
create policy "Users can view own kyc record"
  on public.kyc_verifications for select using (auth.uid() = user_id);

-- ------------------------------------------------------------------------------
-- 12. Admin-Registered P2P Merchants & Orders
-- ------------------------------------------------------------------------------
create table if not exists public.p2p_merchants (
  id uuid primary key default gen_random_uuid(),
  merchant_name text not null,
  full_name text not null,
  upi_id text not null,
  phone text not null default '',
  bank_name text not null default '',
  account_number text not null default '',
  ifsc_code text not null default '',
  side text not null default 'BUY' check (side in ('BUY', 'SELL')),
  asset_symbol text not null default 'INR-ESCROW',
  unit_label text not null default 'NX-INR',
  price_inr numeric(14, 4) not null default 1.0000,
  min_limit_inr numeric(14, 2) not null default 1000,
  max_limit_inr numeric(14, 2) not null default 50000,
  available_units numeric(16, 4) not null default 100000,
  payment_methods jsonb not null default '["UPI","Google Pay","PhonePe","Paytm","IMPS","Bank Transfer"]'::jsonb,
  release_minutes integer not null default 15,
  orders_count integer not null default 0,
  completion_rate_pct numeric(5, 2) not null default 100,
  is_top_pick boolean not null default false,
  is_fast_release boolean not null default true,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.p2p_orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  user_id uuid not null references public.profiles(id) on delete cascade,
  offer_id text not null,
  merchant_name text not null,
  side text not null check (side in ('BUY', 'SELL')),
  asset_symbol text not null,
  unit_label text not null,
  fiat_amount_inr numeric(14, 2) not null check (fiat_amount_inr > 0),
  unit_price_inr numeric(14, 4) not null check (unit_price_inr > 0),
  quantity_units numeric(16, 4) not null check (quantity_units > 0),
  payment_method text not null,
  beneficiary_upi text not null,
  beneficiary_name text not null default '',
  beneficiary_phone text not null default '',
  beneficiary_bank text not null default '',
  beneficiary_account text not null default '',
  beneficiary_ifsc text not null default '',
  status text not null default 'PENDING_PAYMENT'
    check (status in ('PENDING_PAYMENT', 'PROOF_SUBMITTED', 'COMPLETED', 'CANCELLED', 'DISPUTED')),
  payment_proof_name text,
  payment_proof_data text,
  payment_proof_sha256 text,
  utr_reference text,
  rating integer,
  review_note text,
  chat_messages jsonb not null default '[]'::jsonb,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ------------------------------------------------------------------------------
-- 13. Launchpool / Earn Subscriptions & Daily Check-Ins
-- ------------------------------------------------------------------------------
create table if not exists public.earn_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  pool_id text not null,
  pool_name text not null,
  asset_symbol text not null,
  amount_inr numeric(14, 2) not null check (amount_inr > 0),
  apy_pct numeric(6, 2) not null,
  duration_days integer not null default 0,
  status text not null default 'ACTIVE' check (status in ('ACTIVE', 'REDEEMED')),
  estimated_daily_reward_inr numeric(12, 2) not null default 0,
  created_at timestamptz not null default now(),
  redeemed_at timestamptz
);

create table if not exists public.daily_checkins (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  streak integer not null default 0,
  points integer not null default 0,
  last_date text not null default '',
  updated_at timestamptz not null default now()
);

-- ------------------------------------------------------------------------------
-- 14. User Withdrawal Requests (Bank / UPI Payouts)
-- ------------------------------------------------------------------------------
create table if not exists public.withdrawal_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  amount_inr numeric(14, 2) not null check (amount_inr >= 100),
  payout_method text not null check (payout_method in ('UPI', 'IMPS', 'BANK')),
  destination text not null,
  status text not null default 'PROCESSING' check (status in ('PROCESSING', 'SETTLED', 'FAILED')),
  reference_id text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_p2p_merchants_active on public.p2p_merchants(is_active, created_at desc);
create index if not exists idx_p2p_orders_user_created on public.p2p_orders(user_id, created_at desc);
create index if not exists idx_earn_subs_user_created on public.earn_subscriptions(user_id, created_at desc);
create index if not exists idx_withdrawals_user_created on public.withdrawal_requests(user_id, created_at desc);

alter table public.p2p_merchants enable row level security;
alter table public.p2p_orders enable row level security;
alter table public.earn_subscriptions enable row level security;
alter table public.daily_checkins enable row level security;
alter table public.withdrawal_requests enable row level security;

drop policy if exists "Public can view active p2p merchants" on public.p2p_merchants;
create policy "Public can view active p2p merchants"
  on public.p2p_merchants for select using (is_active = true);

drop policy if exists "Users can view own p2p orders" on public.p2p_orders;
create policy "Users can view own p2p orders"
  on public.p2p_orders for select using (auth.uid() = user_id);

drop policy if exists "Users can view own earn subscriptions" on public.earn_subscriptions;
create policy "Users can view own earn subscriptions"
  on public.earn_subscriptions for select using (auth.uid() = user_id);

drop policy if exists "Users can view own checkins" on public.daily_checkins;
create policy "Users can view own checkins"
  on public.daily_checkins for select using (auth.uid() = user_id);

drop policy if exists "Users can view own withdrawals" on public.withdrawal_requests;
create policy "Users can view own withdrawals"
  on public.withdrawal_requests for select using (auth.uid() = user_id);
