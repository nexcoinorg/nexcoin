-- ==============================================================================
-- NexCoin — Live User-to-Admin Customer Support & Dual-Document KYC Columns
-- Run in Supabase Dashboard -> SQL Editor (idempotent & safe)
-- ==============================================================================

-- 1. Persistent two-way Customer Support Tickets (User <-> Admin Desk)
create table if not exists public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  user_name text not null default 'Trader',
  user_email text not null default '',
  subject text not null default 'General Support',
  status text not null default 'OPEN' check (status in ('OPEN', 'REPLIED', 'RESOLVED')),
  messages jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_support_tickets_status_updated
  on public.support_tickets(status, updated_at desc);

alter table public.support_tickets enable row level security;

drop policy if exists "Users can view own support ticket" on public.support_tickets;
create policy "Users can view own support ticket"
  on public.support_tickets for select using (auth.uid() = user_id);

-- 2. Extend kyc_verifications to persist mandatory Secondary Document (Aadhaar/ID)
alter table public.kyc_verifications
  add column if not exists secondary_document_type text,
  add column if not exists secondary_document_sha256 text,
  add column if not exists secondary_document_image_data text,
  add column if not exists aadhaar_masked text;
