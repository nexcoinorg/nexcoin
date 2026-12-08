-- ==============================================================================
-- NexCoin — Initial Database Seed
-- ==============================================================================
-- Run this after `supabase/schema.sql` to register the single Administrator
-- Beneficiary account and populate initial NSE equities & ETF instruments.
-- ==============================================================================

-- 1. Single Administrator Payment Account (matches src/config/admin-account.ts)
insert into public.admin_accounts (
  id,
  account_label,
  owner_name,
  email,
  razorpay_account_id,
  upi_id,
  settlement_account_masked,
  routing_policy,
  total_credited_inr
) values (
  '00000000-0000-0000-0000-000000000001',
  'NexCoin Master Treasury',
  'Platform Administrator',
  'treasury@nexcoin.in',
  'acc_ADMIN_TEST_0001',
  'nexcoin.treasury@axisbank',
  'XXXX XXXX 8842',
  'SINGLE_ADMIN_BENEFICIARY',
  0.00
)
on conflict (id) do update set
  account_label = excluded.account_label,
  razorpay_account_id = excluded.razorpay_account_id,
  upi_id = excluded.upi_id;

-- 2. NSE Equity & ETF Market Instruments
insert into public.market_instruments (
  symbol, name, exchange, segment, sector,
  base_price, last_price, prev_close, day_open, day_high, day_low,
  volume, market_cap_cr, pe_ratio, sparkline
) values
  ('RELIANCE', 'Reliance Industries Ltd', 'NSE', 'EQUITY', 'Energy & Conglomerate', 2948.50, 2948.50, 2912.20, 2918.00, 2962.40, 2909.80, 6421800, 1994500, 28.4, '[2912,2918,2924,2919,2931,2938,2944,2941,2952,2948.5]'::jsonb),
  ('TCS', 'Tata Consultancy Services', 'NSE', 'EQUITY', 'IT Services', 4184.25, 4184.25, 4142.00, 4150.00, 4198.00, 4136.50, 2184900, 1514200, 31.2, '[4142,4148,4156,4151,4163,4172,4169,4178,4181,4184.25]'::jsonb),
  ('HDFCBANK', 'HDFC Bank Ltd', 'NSE', 'EQUITY', 'Banking & Finance', 1732.80, 1732.80, 1744.10, 1741.00, 1749.00, 1726.40, 11420500, 1318400, 18.6, '[1744,1741,1739,1743,1737,1734,1736,1731,1729,1732.8]'::jsonb),
  ('INFY', 'Infosys Ltd', 'NSE', 'EQUITY', 'IT Services', 1894.60, 1894.60, 1868.40, 1872.00, 1901.50, 1869.00, 5814300, 786900, 26.8, '[1868,1872,1877,1881,1879,1885,1889,1892,1890,1894.6]'::jsonb),
  ('ICICIBANK', 'ICICI Bank Ltd', 'NSE', 'EQUITY', 'Banking & Finance', 1296.40, 1296.40, 1281.50, 1284.00, 1301.20, 1280.10, 9321400, 912300, 19.4, '[1281,1284,1286,1289,1291,1288,1293,1295,1294,1296.4]'::jsonb),
  ('TATAMOTORS', 'Tata Motors Ltd', 'NSE', 'EQUITY', 'Automobiles', 942.15, 942.15, 918.60, 922.00, 949.80, 919.50, 14820100, 346800, 11.8, '[918,922,927,925,931,935,933,939,944,942.15]'::jsonb),
  ('BAJFINANCE', 'Bajaj Finance Ltd', 'NSE', 'EQUITY', 'NBFC & Lending', 7184.00, 7184.00, 7248.50, 7235.00, 7259.00, 7162.00, 1124500, 444900, 29.7, '[7248,7238,7225,7231,7216,7204,7198,7191,7180,7184]'::jsonb),
  ('BHARTIARTL', 'Bharti Airtel Ltd', 'NSE', 'EQUITY', 'Telecom', 1648.90, 1648.90, 1621.30, 1625.00, 1656.00, 1622.80, 4912800, 938400, 52.1, '[1621,1625,1630,1634,1638,1641,1644,1643,1647,1648.9]'::jsonb),
  ('SBIN', 'State Bank of India', 'NSE', 'EQUITY', 'Public Sector Bank', 836.75, 836.75, 828.40, 830.00, 841.20, 827.10, 12940000, 746200, 10.9, '[828,830,831,829,833,835,834,837,838,836.75]'::jsonb),
  ('LT', 'Larsen & Toubro Ltd', 'NSE', 'EQUITY', 'Infrastructure', 3692.40, 3692.40, 3654.00, 3660.00, 3708.00, 3651.20, 1984300, 507400, 36.5, '[3654,3660,3668,3672,3670,3679,3684,3689,3690,3692.4]'::jsonb),
  ('ITC', 'ITC Limited', 'NSE', 'EQUITY', 'FMCG & Consumer', 488.35, 488.35, 491.80, 491.00, 493.40, 486.90, 10248000, 610200, 28.9, '[491.8,491,490.2,490.8,489.6,489.1,488.9,488.5,488.1,488.35]'::jsonb),
  ('WIPRO', 'Wipro Limited', 'NSE', 'EQUITY', 'IT Services', 564.90, 564.90, 558.20, 559.50, 568.40, 557.80, 6721000, 295100, 23.4, '[558.2,559.5,560.4,561.2,562.8,562.1,563.5,564.2,565.1,564.9]'::jsonb),
  ('NIFTYBEES', 'Nippon India Nifty 50 ETF', 'NSE', 'ETF', 'Index ETF', 274.65, 274.65, 272.40, 272.80, 275.30, 272.20, 4521000, 32400, null, '[272.4,272.8,273.1,273.4,273.8,274.1,274.0,274.4,274.5,274.65]'::jsonb),
  ('GOLDBEES', 'Nippon India Gold ETF', 'NSE', 'ETF', 'Commodity ETF', 64.82, 64.82, 64.35, 64.40, 65.05, 64.28, 8140200, 12800, null, '[64.35,64.4,64.48,64.52,64.61,64.58,64.7,64.76,64.79,64.82]'::jsonb)
on conflict (symbol) do nothing;
