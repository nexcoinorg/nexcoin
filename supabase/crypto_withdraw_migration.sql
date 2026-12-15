-- ==============================================================================
-- NexCoin — Crypto Wallet Withdrawals & Admin Withdraw Limits Migration
-- Removes legacy UPI/IMPS/BANK restriction from withdrawal_requests and adds
-- admin-managed min_withdraw_usdt / max_withdraw_usdt columns to admin_accounts.
-- Run in Supabase Dashboard -> SQL Editor (idempotent & safe).
-- ==============================================================================

alter table public.admin_accounts
  add column if not exists min_withdraw_usdt numeric(14, 2) not null default 200,
  add column if not exists max_withdraw_usdt numeric(14, 2) not null default 50000;

alter table public.withdrawal_requests
  drop constraint if exists withdrawal_requests_payout_method_check;

alter table public.withdrawal_requests
  drop constraint if exists withdrawal_requests_amount_inr_check;

alter table public.withdrawal_requests
  add constraint withdrawal_requests_amount_inr_check
  check (amount_inr >= 1);
