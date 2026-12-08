-- ==============================================================================
-- NexCoin — Email OTP Challenges Table Migration
-- ==============================================================================
-- Run this in Supabase SQL Editor if you configure custom SMTP or Resend for
-- custom-branded HTML Email OTP delivery. (Supabase Auth built-in Email OTP
-- also works automatically without this table.)
-- ==============================================================================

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

create index if not exists idx_otp_challenges_lookup
  on public.otp_challenges(email, purpose, created_at desc);

alter table public.otp_challenges enable row level security;
