-- ==============================================================================
-- NexCoin — Complete Migration for Admin Panel, P2P Merchants, KYC Doc View,
-- Direct Card/UPI/Bank Payments, Earn Pools & Withdrawals
-- Run in Supabase Dashboard -> SQL Editor (100% safe & idempotent)
-- ==============================================================================

-- 1. Extend profiles & kyc_verifications so Admin Panel can inspect full user info & documents
alter table public.profiles
  add column if not exists is_suspended boolean not null default false;

alter table public.kyc_verifications
  add column if not exists document_image_data text,
  add column if not exists selfie_image_data text,
  add column if not exists full_pan_number text,
  add column if not exists full_bank_account text,
  add column if not exists ocr_raw_text text;

-- 2. Admin-Registered P2P Merchants / Persons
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

-- 3. P2P Orders (linked dynamically to registered P2P merchant UPI/bank details)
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

alter table public.p2p_orders
  add column if not exists beneficiary_name text not null default '',
  add column if not exists beneficiary_phone text not null default '',
  add column if not exists beneficiary_bank text not null default '',
  add column if not exists beneficiary_account text not null default '',
  add column if not exists beneficiary_ifsc text not null default '',
  add column if not exists payment_proof_data text;

-- 4. Launchpool Earn & Daily Check-Ins & Withdrawals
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
