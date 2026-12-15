import crypto from 'crypto';
import { ADMIN_PAYMENT_ACCOUNT } from '@/config/admin-account';
import {
  adjustWalletBalanceForEarn,
  assertUserActiveAndNotSuspended,
  creditVerifiedP2PSettlement,
} from '@/lib/store';
import {
  createServerSupabaseAdminClient,
  isSupabaseServerConfigured,
} from '@/lib/supabase/server';
import type {
  EarnPoolConfig,
  EarnSubscriptionRecord,
  P2PChatMessage,
  P2POffer,
  P2POrderRecord,
  P2POrderStatus,
  P2PPaymentMethod,
  WithdrawalRequestRecord,
  WithdrawLimitsConfig,
} from '@/types/trading';

const INDIAN_UPI_DUMMY_SEED_SPECS: Array<{
  merchantName: string;
  fullName: string;
  upiId: string;
  side: 'BUY' | 'SELL';
  priceInr: number;
  minLimitInr: number;
  maxLimitInr: number;
  availableUnits: number;
  ordersCount: number;
  completionRatePct: number;
  paymentMethods: P2PPaymentMethod[];
  isTopPick: boolean;
}> = [
  { merchantName: 'Aarav_Sharma_p2p', fullName: 'Aarav Sharma', upiId: 'aarav.sharma@okaxis', side: 'BUY', priceInr: 100.40, minLimitInr: 200, maxLimitInr: 50000, availableUnits: 14500, ordersCount: 412, completionRatePct: 99.4, paymentMethods: ['UPI', 'Google Pay', 'PhonePe', 'Paytm'], isTopPick: true },
  { merchantName: 'Vivaan_Patel_p2p', fullName: 'Vivaan Patel', upiId: 'vivaan.patel@ybl', side: 'BUY', priceInr: 100.65, minLimitInr: 500, maxLimitInr: 45000, availableUnits: 9800, ordersCount: 328, completionRatePct: 99.1, paymentMethods: ['UPI', 'PhonePe', 'Paytm'], isTopPick: true },
  { merchantName: 'Rohan_Verma_p2p', fullName: 'Rohan Verma', upiId: 'rohan.verma@okicici', side: 'BUY', priceInr: 100.80, minLimitInr: 200, maxLimitInr: 35000, availableUnits: 8400, ordersCount: 276, completionRatePct: 98.7, paymentMethods: ['UPI', 'Google Pay', 'Paytm'], isTopPick: false },
  { merchantName: 'Kabir_Malhotra_p2p', fullName: 'Kabir Malhotra', upiId: 'kabir.malhotra@paytm', side: 'BUY', priceInr: 100.95, minLimitInr: 500, maxLimitInr: 60000, availableUnits: 16200, ordersCount: 519, completionRatePct: 99.6, paymentMethods: ['UPI', 'Google Pay', 'PhonePe', 'Paytm'], isTopPick: true },
  { merchantName: 'Arjun_Desai_p2p', fullName: 'Arjun Desai', upiId: 'arjun.desai@okhdfcbank', side: 'BUY', priceInr: 101.10, minLimitInr: 200, maxLimitInr: 40000, availableUnits: 7300, ordersCount: 194, completionRatePct: 98.2, paymentMethods: ['UPI', 'Google Pay', 'PhonePe'], isTopPick: false },
  { merchantName: 'Pranav_Kulkarni_p2p', fullName: 'Pranav Kulkarni', upiId: 'pranav.kulkarni@ybl', side: 'BUY', priceInr: 101.20, minLimitInr: 300, maxLimitInr: 50000, availableUnits: 11200, ordersCount: 365, completionRatePct: 99.0, paymentMethods: ['UPI', 'PhonePe', 'Paytm'], isTopPick: false },
  { merchantName: 'Siddharth_Iyer_p2p', fullName: 'Siddharth Iyer', upiId: 'siddharth.iyer@oksbi', side: 'BUY', priceInr: 101.35, minLimitInr: 500, maxLimitInr: 30000, availableUnits: 6750, ordersCount: 158, completionRatePct: 97.9, paymentMethods: ['UPI', 'Google Pay'], isTopPick: false },
  { merchantName: 'Karan_Mehta_p2p', fullName: 'Karan Mehta', upiId: 'karan.mehta@paytm', side: 'BUY', priceInr: 101.40, minLimitInr: 200, maxLimitInr: 50000, availableUnits: 12900, ordersCount: 447, completionRatePct: 99.3, paymentMethods: ['UPI', 'Google Pay', 'PhonePe', 'Paytm'], isTopPick: true },
  { merchantName: 'Nikhil_Joshi_p2p', fullName: 'Nikhil Joshi', upiId: 'nikhil.joshi@ybl', side: 'BUY', priceInr: 101.55, minLimitInr: 400, maxLimitInr: 25000, availableUnits: 5400, ordersCount: 129, completionRatePct: 97.4, paymentMethods: ['UPI', 'PhonePe'], isTopPick: false },
  { merchantName: 'Vikram_Nair_p2p', fullName: 'Vikram Nair', upiId: 'vikram.nair@okaxis', side: 'BUY', priceInr: 101.60, minLimitInr: 200, maxLimitInr: 55000, availableUnits: 15100, ordersCount: 389, completionRatePct: 98.9, paymentMethods: ['UPI', 'Google Pay', 'PhonePe', 'Paytm'], isTopPick: false },
  { merchantName: 'Yash_Agarwal_p2p', fullName: 'Yash Agarwal', upiId: 'yash.agarwal@okicici', side: 'BUY', priceInr: 101.70, minLimitInr: 500, maxLimitInr: 40000, availableUnits: 8900, ordersCount: 243, completionRatePct: 98.5, paymentMethods: ['UPI', 'Google Pay', 'Paytm'], isTopPick: false },
  { merchantName: 'Deepak_Choudhary_p2p', fullName: 'Deepak Choudhary', upiId: 'deepak.choudhary@paytm', side: 'BUY', priceInr: 101.85, minLimitInr: 200, maxLimitInr: 35000, availableUnits: 7100, ordersCount: 176, completionRatePct: 97.8, paymentMethods: ['UPI', 'PhonePe', 'Paytm'], isTopPick: false },
  { merchantName: 'Manish_Rathore_p2p', fullName: 'Manish Rathore', upiId: 'manish.rathore@ybl', side: 'BUY', priceInr: 101.90, minLimitInr: 500, maxLimitInr: 50000, availableUnits: 10400, ordersCount: 301, completionRatePct: 99.1, paymentMethods: ['UPI', 'Google Pay', 'PhonePe'], isTopPick: false },
  { merchantName: 'Suresh_Yadav_p2p', fullName: 'Suresh Yadav', upiId: 'suresh.yadav@oksbi', side: 'BUY', priceInr: 102.00, minLimitInr: 200, maxLimitInr: 30000, availableUnits: 6200, ordersCount: 142, completionRatePct: 97.2, paymentMethods: ['UPI', 'PhonePe', 'Paytm'], isTopPick: false },
  { merchantName: 'Ananya_Kapoor_p2p', fullName: 'Ananya Kapoor', upiId: 'ananya.kapoor@okhdfcbank', side: 'BUY', priceInr: 101.15, minLimitInr: 200, maxLimitInr: 50000, availableUnits: 13800, ordersCount: 478, completionRatePct: 99.5, paymentMethods: ['UPI', 'Google Pay', 'PhonePe', 'Paytm'], isTopPick: true },
  { merchantName: 'Priya_Bansal_p2p', fullName: 'Priya Bansal', upiId: 'priya.bansal@okaxis', side: 'BUY', priceInr: 101.25, minLimitInr: 300, maxLimitInr: 40000, availableUnits: 9200, ordersCount: 284, completionRatePct: 98.8, paymentMethods: ['UPI', 'Google Pay', 'Paytm'], isTopPick: false },
  { merchantName: 'Tushar_Goyal_p2p', fullName: 'Tushar Goyal', upiId: 'tushar.goyal@paytm', side: 'BUY', priceInr: 101.50, minLimitInr: 500, maxLimitInr: 45000, availableUnits: 8100, ordersCount: 215, completionRatePct: 98.4, paymentMethods: ['UPI', 'PhonePe', 'Paytm'], isTopPick: false },
  { merchantName: 'Harshit_Pandey_p2p', fullName: 'Harshit Pandey', upiId: 'harshit.pandey@ybl', side: 'BUY', priceInr: 101.75, minLimitInr: 200, maxLimitInr: 35000, availableUnits: 7400, ordersCount: 169, completionRatePct: 98.0, paymentMethods: ['UPI', 'Google Pay', 'PhonePe'], isTopPick: false },
  { merchantName: 'Abhishek_Mishra_p2p', fullName: 'Abhishek Mishra', upiId: 'abhishek.mishra@okicici', side: 'BUY', priceInr: 101.95, minLimitInr: 500, maxLimitInr: 50000, availableUnits: 11800, ordersCount: 354, completionRatePct: 99.2, paymentMethods: ['UPI', 'Google Pay', 'PhonePe', 'Paytm'], isTopPick: false },
  { merchantName: 'Nitin_Srivastava_p2p', fullName: 'Nitin Srivastava', upiId: 'nitin.srivastava@oksbi', side: 'BUY', priceInr: 102.10, minLimitInr: 200, maxLimitInr: 30000, availableUnits: 5900, ordersCount: 118, completionRatePct: 97.5, paymentMethods: ['UPI', 'Paytm'], isTopPick: false },
  { merchantName: 'Rahul_Tiwari_p2p', fullName: 'Rahul Tiwari', upiId: 'rahul.tiwari@okaxis', side: 'SELL', priceInr: 98.90, minLimitInr: 200, maxLimitInr: 50000, availableUnits: 12400, ordersCount: 386, completionRatePct: 99.3, paymentMethods: ['UPI', 'Google Pay', 'PhonePe', 'Paytm'], isTopPick: true },
  { merchantName: 'Amit_Bhardwaj_p2p', fullName: 'Amit Bhardwaj', upiId: 'amit.bhardwaj@ybl', side: 'SELL', priceInr: 98.75, minLimitInr: 500, maxLimitInr: 45000, availableUnits: 9600, ordersCount: 294, completionRatePct: 99.0, paymentMethods: ['UPI', 'PhonePe', 'Paytm'], isTopPick: true },
  { merchantName: 'Deepanshu_Verma_p2p', fullName: 'Deepanshu Verma', upiId: 'deepanshu.verma@okicici', side: 'SELL', priceInr: 98.60, minLimitInr: 200, maxLimitInr: 35000, availableUnits: 8100, ordersCount: 238, completionRatePct: 98.6, paymentMethods: ['UPI', 'Google Pay', 'Paytm'], isTopPick: false },
  { merchantName: 'Gaurav_Saxena_p2p', fullName: 'Gaurav Saxena', upiId: 'gaurav.saxena@paytm', side: 'SELL', priceInr: 98.50, minLimitInr: 500, maxLimitInr: 60000, availableUnits: 15800, ordersCount: 492, completionRatePct: 99.5, paymentMethods: ['UPI', 'Google Pay', 'PhonePe', 'Paytm'], isTopPick: true },
  { merchantName: 'Rishabh_Gupta_p2p', fullName: 'Rishabh Gupta', upiId: 'rishabh.gupta@okhdfcbank', side: 'SELL', priceInr: 98.40, minLimitInr: 200, maxLimitInr: 40000, availableUnits: 7900, ordersCount: 211, completionRatePct: 98.4, paymentMethods: ['UPI', 'Google Pay', 'PhonePe'], isTopPick: false },
  { merchantName: 'Ankit_Chauhan_p2p', fullName: 'Ankit Chauhan', upiId: 'ankit.chauhan@ybl', side: 'SELL', priceInr: 98.35, minLimitInr: 300, maxLimitInr: 50000, availableUnits: 10900, ordersCount: 342, completionRatePct: 98.9, paymentMethods: ['UPI', 'PhonePe', 'Paytm'], isTopPick: false },
  { merchantName: 'Neha_Deshmukh_p2p', fullName: 'Neha Deshmukh', upiId: 'neha.deshmukh@oksbi', side: 'SELL', priceInr: 98.25, minLimitInr: 500, maxLimitInr: 30000, availableUnits: 6400, ordersCount: 164, completionRatePct: 98.1, paymentMethods: ['UPI', 'Google Pay'], isTopPick: false },
  { merchantName: 'Shreya_Joshi_p2p', fullName: 'Shreya Joshi', upiId: 'shreya.joshi@paytm', side: 'SELL', priceInr: 98.80, minLimitInr: 200, maxLimitInr: 50000, availableUnits: 13200, ordersCount: 429, completionRatePct: 99.4, paymentMethods: ['UPI', 'Google Pay', 'PhonePe', 'Paytm'], isTopPick: true },
  { merchantName: 'Akash_Bhatt_p2p', fullName: 'Akash Bhatt', upiId: 'akash.bhatt@ybl', side: 'SELL', priceInr: 98.10, minLimitInr: 400, maxLimitInr: 25000, availableUnits: 5300, ordersCount: 135, completionRatePct: 97.6, paymentMethods: ['UPI', 'PhonePe'], isTopPick: false },
  { merchantName: 'Rajat_Singhal_p2p', fullName: 'Rajat Singhal', upiId: 'rajat.singhal@okaxis', side: 'SELL', priceInr: 98.05, minLimitInr: 200, maxLimitInr: 55000, availableUnits: 14200, ordersCount: 368, completionRatePct: 99.0, paymentMethods: ['UPI', 'Google Pay', 'PhonePe', 'Paytm'], isTopPick: false },
  { merchantName: 'Varun_Khanna_p2p', fullName: 'Varun Khanna', upiId: 'varun.khanna@okicici', side: 'SELL', priceInr: 97.95, minLimitInr: 500, maxLimitInr: 40000, availableUnits: 8700, ordersCount: 251, completionRatePct: 98.5, paymentMethods: ['UPI', 'Google Pay', 'Paytm'], isTopPick: false },
  { merchantName: 'Kunal_Dutta_p2p', fullName: 'Kunal Dutta', upiId: 'kunal.dutta@paytm', side: 'SELL', priceInr: 97.90, minLimitInr: 200, maxLimitInr: 35000, availableUnits: 6900, ordersCount: 183, completionRatePct: 97.9, paymentMethods: ['UPI', 'PhonePe', 'Paytm'], isTopPick: false },
  { merchantName: 'Mayank_Tripathi_p2p', fullName: 'Mayank Tripathi', upiId: 'mayank.tripathi@ybl', side: 'SELL', priceInr: 97.80, minLimitInr: 500, maxLimitInr: 50000, availableUnits: 10100, ordersCount: 289, completionRatePct: 98.8, paymentMethods: ['UPI', 'Google Pay', 'PhonePe'], isTopPick: false },
  { merchantName: 'Sandeep_Bisht_p2p', fullName: 'Sandeep Bisht', upiId: 'sandeep.bisht@oksbi', side: 'SELL', priceInr: 97.70, minLimitInr: 200, maxLimitInr: 30000, availableUnits: 5800, ordersCount: 147, completionRatePct: 97.5, paymentMethods: ['UPI', 'PhonePe', 'Paytm'], isTopPick: false },
  { merchantName: 'Tarun_Chopra_p2p', fullName: 'Tarun Chopra', upiId: 'tarun.chopra@okhdfcbank', side: 'SELL', priceInr: 98.70, minLimitInr: 200, maxLimitInr: 50000, availableUnits: 13100, ordersCount: 455, completionRatePct: 99.2, paymentMethods: ['UPI', 'Google Pay', 'PhonePe', 'Paytm'], isTopPick: true },
  { merchantName: 'Pankaj_Rana_p2p', fullName: 'Pankaj Rana', upiId: 'pankaj.rana@okaxis', side: 'SELL', priceInr: 98.20, minLimitInr: 300, maxLimitInr: 40000, availableUnits: 8900, ordersCount: 267, completionRatePct: 98.7, paymentMethods: ['UPI', 'Google Pay', 'Paytm'], isTopPick: false },
  { merchantName: 'Gopal_Upadhyay_p2p', fullName: 'Gopal Upadhyay', upiId: 'gopal.upadhyay@paytm', side: 'SELL', priceInr: 97.85, minLimitInr: 500, maxLimitInr: 45000, availableUnits: 7600, ordersCount: 204, completionRatePct: 98.3, paymentMethods: ['UPI', 'PhonePe', 'Paytm'], isTopPick: false },
  { merchantName: 'Saurav_Nandi_p2p', fullName: 'Saurav Nandi', upiId: 'saurav.nandi@ybl', side: 'SELL', priceInr: 97.65, minLimitInr: 200, maxLimitInr: 35000, availableUnits: 6800, ordersCount: 162, completionRatePct: 97.9, paymentMethods: ['UPI', 'Google Pay', 'PhonePe'], isTopPick: false },
  { merchantName: 'Manoj_Sengar_p2p', fullName: 'Manoj Sengar', upiId: 'manoj.sengar@okicici', side: 'SELL', priceInr: 97.55, minLimitInr: 500, maxLimitInr: 50000, availableUnits: 11200, ordersCount: 339, completionRatePct: 99.1, paymentMethods: ['UPI', 'Google Pay', 'PhonePe', 'Paytm'], isTopPick: false },
  { merchantName: 'Riya_Awasthi_p2p', fullName: 'Riya Awasthi', upiId: 'riya.awasthi@oksbi', side: 'SELL', priceInr: 97.50, minLimitInr: 200, maxLimitInr: 30000, availableUnits: 5600, ordersCount: 124, completionRatePct: 97.4, paymentMethods: ['UPI', 'Paytm'], isTopPick: false },
];

export const DEFAULT_P2P_OFFERS: P2POffer[] = INDIAN_UPI_DUMMY_SEED_SPECS.map((s, idx) => ({
  id: `00000000-0000-4000-8000-${String(idx + 1).padStart(12, '0')}`,
  merchantName: s.merchantName,
  fullName: s.fullName,
  upiId: s.upiId,
  phone: '',
  bankName: '',
  accountNumber: '',
  ifscCode: '',
  side: s.side,
  assetSymbol: 'USDT',
  unitLabel: 'USDT',
  priceInr: s.priceInr,
  minLimitInr: s.minLimitInr,
  maxLimitInr: s.maxLimitInr,
  availableUnits: s.availableUnits,
  paymentMethods: s.paymentMethods,
  releaseMinutes: 15,
  ordersCount: s.ordersCount,
  completionRatePct: s.completionRatePct,
  isTopPick: s.isTopPick,
  isFastRelease: true,
  isActive: true,
}));

export const EARN_POOLS: EarnPoolConfig[] = [
  {
    id: 'pool-usdt-liquid',
    name: 'USDT Flexible Treasury Pool',
    assetSymbol: 'USDT',
    badge: 'Flexible • Daily Rewards',
    apyPct: 7.25,
    durationDays: 0,
    minStakeInr: 10,
    totalPoolInr: 4250000,
    description:
      'Stake idle USDT into NexCoin liquidity vaults with flexible redemption at any time.',
  },
  {
    id: 'pool-btc-vault',
    name: 'Bitcoin (BTC) Staking Launchpool',
    assetSymbol: 'BTC',
    badge: '30D Boosted Pool',
    apyPct: 9.4,
    durationDays: 30,
    minStakeInr: 25,
    totalPoolInr: 2890000,
    description:
      'Automated BTC yield pool distributing pro-rata daily USDT rewards.',
  },
  {
    id: 'pool-sol-farm',
    name: 'Solana & TON Validator Pool',
    assetSymbol: 'SOL',
    badge: '90D Validator Lock',
    apyPct: 11.8,
    durationDays: 90,
    minStakeInr: 15,
    totalPoolInr: 1940000,
    description:
      'Proof-of-Stake validator vault compounding daily USDT farm yields on SOL & TON.',
  },
];

interface PostKycState {
  p2pMerchants: P2POffer[] | null;
  p2pOrders: Map<string, P2POrderRecord[]>;
  earnSubs: Map<string, EarnSubscriptionRecord[]>;
  checkIns: Map<string, { streak: number; points: number; lastDate: string }>;
  withdrawals: Map<string, WithdrawalRequestRecord[]>;
  withdrawLimits: WithdrawLimitsConfig;
}

const g = globalThis as unknown as { __nexCoinPostKyc?: PostKycState };

function getPostKycState(): PostKycState {
  if (!g.__nexCoinPostKyc) {
    g.__nexCoinPostKyc = {
      p2pMerchants: null,
      p2pOrders: new Map(),
      earnSubs: new Map(),
      checkIns: new Map(),
      withdrawals: new Map(),
      withdrawLimits: {
        minWithdrawUsdt: 200,
        maxWithdrawUsdt: 50000,
      },
    };
  }
  return g.__nexCoinPostKyc;
}

function mapDbMerchantRow(r: Record<string, unknown>): P2POffer {
  const pm = Array.isArray(r.payment_methods)
    ? (r.payment_methods as P2PPaymentMethod[])
    : (['UPI', 'Google Pay', 'PhonePe'] as P2PPaymentMethod[]);
  return {
    id: String(r.id),
    merchantName: String(r.merchant_name),
    fullName: String(r.full_name || r.merchant_name),
    upiId: String(r.upi_id),
    phone: String(r.phone || ''),
    bankName: String(r.bank_name || ''),
    accountNumber: String(r.account_number || ''),
    ifscCode: String(r.ifsc_code || ''),
    side: r.side === 'SELL' ? 'SELL' : 'BUY',
    assetSymbol: String(r.asset_symbol || 'INR-ESCROW'),
    unitLabel: String(r.unit_label || 'NX-INR'),
    priceInr: Number(r.price_inr || 1),
    minLimitInr: Number(r.min_limit_inr || 1000),
    maxLimitInr: Number(r.max_limit_inr || 50000),
    availableUnits: Number(r.available_units || 100000),
    paymentMethods: pm,
    releaseMinutes: Number(r.release_minutes || 15),
    ordersCount: Number(r.orders_count || 0),
    completionRatePct: Number(r.completion_rate_pct || 100),
    isTopPick: Boolean(r.is_top_pick),
    isFastRelease: Boolean(r.is_fast_release),
    isActive: r.is_active !== false,
    createdAt: r.created_at ? String(r.created_at) : undefined,
  };
}

/**
 * Lists all registered P2P merchants/persons.
 * Reads from Supabase `p2p_merchants` first; falls back to runtime defaults cleanly.
 */
export async function listP2PMerchants(includeInactive = false): Promise<P2POffer[]> {
  const state = getPostKycState();

  if (isSupabaseServerConfigured()) {
    const supabase = createServerSupabaseAdminClient();
    if (supabase) {
      let query = supabase
        .from('p2p_merchants')
        .select('*')
        .order('created_at', { ascending: false });
      if (!includeInactive) {
        query = query.eq('is_active', true);
      }
      const { data, error } = await query;
      if (!error && data) {
        const dbList = data.map((r) => mapDbMerchantRow(r as Record<string, unknown>));
        state.p2pMerchants = dbList;
        return includeInactive ? dbList : dbList.filter((m) => m.isActive);
      }
    }
  }

  if (!state.p2pMerchants) {
    state.p2pMerchants = [...DEFAULT_P2P_OFFERS];
  }
  return includeInactive
    ? state.p2pMerchants
    : state.p2pMerchants.filter((m) => m.isActive);
}

/**
 * Seeds the 20 dummy Indian P2P sellers (UPI / GPay / PhonePe / Paytm only, no bank)
 * cleanly without duplicating existing merchant names or UPI IDs.
 */
export async function seedDummyIndianP2PSellers(): Promise<{
  inserted: number;
  total: number;
}> {
  const existing = await listP2PMerchants(true);
  const existingNames = new Set(existing.map((m) => m.merchantName.toLowerCase()));
  const existingUpis = new Set(existing.map((m) => m.upiId.toLowerCase()));
  let inserted = 0;

  for (const seed of DEFAULT_P2P_OFFERS) {
    if (
      existingNames.has(seed.merchantName.toLowerCase()) ||
      existingUpis.has(seed.upiId.toLowerCase())
    ) {
      continue;
    }
    await createAdminP2PMerchant({
      merchantName: seed.merchantName,
      fullName: seed.fullName,
      upiId: seed.upiId,
      phone: '',
      bankName: '',
      accountNumber: '',
      ifscCode: '',
      side: seed.side,
      assetSymbol: seed.assetSymbol,
      unitLabel: seed.unitLabel,
      priceInr: seed.priceInr,
      minLimitInr: seed.minLimitInr,
      maxLimitInr: seed.maxLimitInr,
      availableUnits: seed.availableUnits,
      paymentMethods: seed.paymentMethods,
      releaseMinutes: seed.releaseMinutes,
      ordersCount: seed.ordersCount,
      completionRatePct: seed.completionRatePct,
      isTopPick: seed.isTopPick,
      isFastRelease: seed.isFastRelease,
    });
    inserted += 1;
  }

  const next = await listP2PMerchants(true);
  return { inserted, total: next.length };
}

export async function createAdminP2PMerchant(input: {
  merchantName: string;
  fullName: string;
  upiId: string;
  phone?: string;
  bankName?: string;
  accountNumber?: string;
  ifscCode?: string;
  side: 'BUY' | 'SELL';
  assetSymbol?: string;
  unitLabel?: string;
  priceInr: number;
  minLimitInr: number;
  maxLimitInr: number;
  availableUnits: number;
  paymentMethods: P2PPaymentMethod[];
  releaseMinutes?: number;
  ordersCount?: number;
  completionRatePct?: number;
  isTopPick?: boolean;
  isFastRelease?: boolean;
}): Promise<P2POffer> {
  const merchantName = input.merchantName.trim();
  const fullName = input.fullName.trim() || merchantName;
  const upiId = input.upiId.trim();
  if (merchantName.length < 2) {
    throw new Error('Display / Desk name must be at least 2 characters.');
  }
  if (!upiId.includes('@')) {
    throw new Error('Enter a valid UPI ID (e.g. name@okaxis or merchant@ybl).');
  }

  const ordersCount = Number.isFinite(Number(input.ordersCount))
    ? Math.max(0, Math.floor(Number(input.ordersCount)))
    : 0;
  const completionRateRaw = Number(input.completionRatePct);
  const completionRatePct =
    input.completionRatePct != null && Number.isFinite(completionRateRaw)
      ? Math.min(100, Math.max(0, Math.round(completionRateRaw * 100) / 100))
      : 100;

  const offer: P2POffer = {
    id: crypto.randomUUID(),
    merchantName,
    fullName,
    upiId,
    phone: (input.phone || '').trim(),
    bankName: (input.bankName || '').trim(),
    accountNumber: (input.accountNumber || '').trim(),
    ifscCode: (input.ifscCode || '').trim().toUpperCase(),
    side: input.side === 'SELL' ? 'SELL' : 'BUY',
    assetSymbol: (input.assetSymbol || 'USDT').trim().toUpperCase(),
    unitLabel: (input.unitLabel || (input.assetSymbol && input.assetSymbol !== 'INR-ESCROW' ? input.assetSymbol : 'USDT')).trim().toUpperCase(),
    priceInr: Math.max(0.000001, Number(input.priceInr || 1)),
    minLimitInr: Math.max(10, Number(input.minLimitInr || 10)),
    maxLimitInr: Math.max(10, Number(input.maxLimitInr || 50000)),
    availableUnits: Math.max(0.0001, Number(input.availableUnits || 100000)),
    paymentMethods:
      input.paymentMethods.length > 0
        ? input.paymentMethods
        : ['UPI', 'Google Pay', 'PhonePe'],
    releaseMinutes: Math.max(5, Number(input.releaseMinutes || 15)),
    ordersCount,
    completionRatePct,
    isTopPick: Boolean(input.isTopPick),
    isFastRelease: input.isFastRelease !== false,
    isActive: true,
    createdAt: new Date().toISOString(),
  };

  if (isSupabaseServerConfigured()) {
    const supabase = createServerSupabaseAdminClient();
    if (supabase) {
      await supabase.from('p2p_merchants').insert({
        id: offer.id,
        merchant_name: offer.merchantName,
        full_name: offer.fullName,
        upi_id: offer.upiId,
        phone: offer.phone,
        bank_name: offer.bankName,
        account_number: offer.accountNumber,
        ifsc_code: offer.ifscCode,
        side: offer.side,
        asset_symbol: offer.assetSymbol,
        unit_label: offer.unitLabel,
        price_inr: offer.priceInr,
        min_limit_inr: offer.minLimitInr,
        max_limit_inr: offer.maxLimitInr,
        available_units: offer.availableUnits,
        payment_methods: offer.paymentMethods,
        release_minutes: offer.releaseMinutes,
        orders_count: offer.ordersCount,
        completion_rate_pct: offer.completionRatePct,
        is_top_pick: offer.isTopPick,
        is_fast_release: offer.isFastRelease,
        is_active: true,
      });
    }
  }

  const existing = await listP2PMerchants(true);
  const state = getPostKycState();
  state.p2pMerchants = [offer, ...existing.filter((x) => x.id !== offer.id)];
  return offer;
}

export async function updateAdminP2PMerchant(params: {
  id: string;
  isActive?: boolean;
  upiId?: string;
  merchantName?: string;
  fullName?: string;
  phone?: string;
  bankName?: string;
  accountNumber?: string;
  ifscCode?: string;
  side?: 'BUY' | 'SELL';
  assetSymbol?: string;
  unitLabel?: string;
  priceInr?: number;
  minLimitInr?: number;
  maxLimitInr?: number;
  availableUnits?: number;
  paymentMethods?: P2PPaymentMethod[];
  releaseMinutes?: number;
  ordersCount?: number;
  completionRatePct?: number;
  isTopPick?: boolean;
  isFastRelease?: boolean;
  delete?: boolean;
}): Promise<P2POffer[]> {
  const list = await listP2PMerchants(true);
  const state = getPostKycState();

  if (params.delete) {
    if (isSupabaseServerConfigured()) {
      const supabase = createServerSupabaseAdminClient();
      await supabase?.from('p2p_merchants').delete().eq('id', params.id);
    }
    const next = list.filter((m) => m.id !== params.id);
    state.p2pMerchants = next;
    return next;
  }

  const idx = list.findIndex((m) => m.id === params.id);
  if (idx < 0) throw new Error('P2P merchant not found.');

  const cur = { ...list[idx] };
  if (typeof params.isActive === 'boolean') cur.isActive = params.isActive;
  if (params.upiId?.trim()) {
    if (!params.upiId.includes('@')) {
      throw new Error('Enter a valid UPI ID (e.g. name@okaxis).');
    }
    cur.upiId = params.upiId.trim();
  }
  if (params.merchantName?.trim()) cur.merchantName = params.merchantName.trim();
  if (params.fullName?.trim()) cur.fullName = params.fullName.trim();
  if (typeof params.phone === 'string') cur.phone = params.phone.trim();
  if (typeof params.bankName === 'string') cur.bankName = params.bankName.trim();
  if (typeof params.accountNumber === 'string') cur.accountNumber = params.accountNumber.trim();
  if (typeof params.ifscCode === 'string') cur.ifscCode = params.ifscCode.trim().toUpperCase();
  if (params.side === 'BUY' || params.side === 'SELL') cur.side = params.side;
  if (params.assetSymbol?.trim()) {
    cur.assetSymbol = params.assetSymbol.trim().toUpperCase();
    cur.unitLabel = params.unitLabel?.trim().toUpperCase() || cur.assetSymbol;
  }
  if (params.priceInr && params.priceInr > 0) cur.priceInr = Number(params.priceInr);
  if (params.minLimitInr && params.minLimitInr > 0) cur.minLimitInr = Number(params.minLimitInr);
  if (params.maxLimitInr && params.maxLimitInr > 0) cur.maxLimitInr = Number(params.maxLimitInr);
  if (params.availableUnits != null && params.availableUnits >= 0) {
    cur.availableUnits = Number(params.availableUnits);
  }
  if (Array.isArray(params.paymentMethods) && params.paymentMethods.length > 0) {
    cur.paymentMethods = params.paymentMethods;
  }
  if (params.releaseMinutes && params.releaseMinutes >= 1) {
    cur.releaseMinutes = Number(params.releaseMinutes);
  }
  if (params.ordersCount != null && Number.isFinite(Number(params.ordersCount))) {
    cur.ordersCount = Math.max(0, Math.floor(Number(params.ordersCount)));
  }
  if (params.completionRatePct != null && Number.isFinite(Number(params.completionRatePct))) {
    cur.completionRatePct = Math.min(
      100,
      Math.max(0, Math.round(Number(params.completionRatePct) * 100) / 100)
    );
  }
  if (typeof params.isTopPick === 'boolean') cur.isTopPick = params.isTopPick;
  if (typeof params.isFastRelease === 'boolean') cur.isFastRelease = params.isFastRelease;

  list[idx] = cur;
  state.p2pMerchants = list;

  if (isSupabaseServerConfigured()) {
    const supabase = createServerSupabaseAdminClient();
    await supabase
      ?.from('p2p_merchants')
      .update({
        merchant_name: cur.merchantName,
        full_name: cur.fullName,
        upi_id: cur.upiId,
        phone: cur.phone,
        bank_name: cur.bankName,
        account_number: cur.accountNumber,
        ifsc_code: cur.ifscCode,
        side: cur.side,
        asset_symbol: cur.assetSymbol,
        unit_label: cur.unitLabel,
        price_inr: cur.priceInr,
        min_limit_inr: cur.minLimitInr,
        max_limit_inr: cur.maxLimitInr,
        available_units: cur.availableUnits,
        payment_methods: cur.paymentMethods,
        release_minutes: cur.releaseMinutes,
        orders_count: cur.ordersCount,
        completion_rate_pct: cur.completionRatePct,
        is_top_pick: cur.isTopPick,
        is_fast_release: cur.isFastRelease,
        is_active: cur.isActive,
        updated_at: new Date().toISOString(),
      })
      .eq('id', cur.id);
  }

  return list;
}

function mapDbP2PRow(row: Record<string, unknown>): P2POrderRecord {
  return {
    id: String(row.id),
    orderNumber: String(row.order_number),
    userId: String(row.user_id),
    offerId: String(row.offer_id),
    merchantName: String(row.merchant_name),
    side: row.side === 'SELL' ? 'SELL' : 'BUY',
    assetSymbol: String(row.asset_symbol),
    unitLabel: String(row.unit_label),
    fiatAmountInr: Number(row.fiat_amount_inr),
    unitPriceInr: Number(row.unit_price_inr),
    quantityUnits: Number(row.quantity_units),
    paymentMethod: String(row.payment_method) as P2PPaymentMethod,
    beneficiaryUpi: String(row.beneficiary_upi),
    beneficiaryName: String(row.beneficiary_name || row.merchant_name || ''),
    beneficiaryPhone: String(row.beneficiary_phone || ''),
    beneficiaryBankName: String(row.beneficiary_bank || ''),
    beneficiaryAccountNumber: String(row.beneficiary_account || ''),
    beneficiaryIfsc: String(row.beneficiary_ifsc || ''),
    status: String(row.status) as P2POrderStatus,
    paymentProofName: row.payment_proof_name ? String(row.payment_proof_name) : null,
    paymentProofData: row.payment_proof_data ? String(row.payment_proof_data) : null,
    paymentProofSha256: row.payment_proof_sha256 ? String(row.payment_proof_sha256) : null,
    utrReference: row.utr_reference ? String(row.utr_reference) : null,
    rating: row.rating != null ? Number(row.rating) : null,
    reviewNote: row.review_note ? String(row.review_note) : null,
    expiresAt: String(row.expires_at),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    chatMessages: Array.isArray(row.chat_messages)
      ? (row.chat_messages as P2PChatMessage[])
      : [],
  };
}

export async function listUserP2POrders(userId: string): Promise<P2POrderRecord[]> {
  if (isSupabaseServerConfigured()) {
    const supabase = createServerSupabaseAdminClient();
    if (supabase) {
      const { data, error } = await supabase
        .from('p2p_orders')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(40);
      if (!error && data) {
        const mapped = data.map((r) => mapDbP2PRow(r as Record<string, unknown>));
        getPostKycState().p2pOrders.set(userId, mapped);
        return mapped;
      }
    }
  }
  return getPostKycState().p2pOrders.get(userId) || [];
}

export async function listAllP2POrdersForAdmin(): Promise<P2POrderRecord[]> {
  if (isSupabaseServerConfigured()) {
    const supabase = createServerSupabaseAdminClient();
    if (supabase) {
      const { data, error } = await supabase
        .from('p2p_orders')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100);
      if (!error && data) {
        return data.map((r) => mapDbP2PRow(r as Record<string, unknown>));
      }
    }
  }
  const all: P2POrderRecord[] = [];
  for (const list of getPostKycState().p2pOrders.values()) {
    all.push(...list);
  }
  return all.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

export async function createUserP2POrder(params: {
  userId: string;
  offerId: string;
  fiatAmountInr: number;
  paymentMethod: P2PPaymentMethod;
}): Promise<P2POrderRecord> {
  await assertUserActiveAndNotSuspended(params.userId);
  const offers = await listP2PMerchants(false);
  const offer = offers.find((o) => o.id === params.offerId);
  if (!offer) {
    throw new Error('Selected P2P merchant is no longer active.');
  }
  const amount = Math.round(Number(params.fiatAmountInr) * 100) / 100;
  if (!Number.isFinite(amount) || amount < offer.minLimitInr || amount > offer.maxLimitInr) {
    throw new Error(
      `Order amount must be between ₹${offer.minLimitInr.toLocaleString('en-IN')} and ₹${offer.maxLimitInr.toLocaleString('en-IN')} INR.`
    );
  }

  const now = new Date();
  const expires = new Date(now.getTime() + 30 * 60 * 1000);
  const orderNumber = Math.floor(100000000 + Math.random() * 899999999).toString();
  const quantityUnits = Math.round((amount / offer.priceInr) * 1_000_000) / 1_000_000;

  const order: P2POrderRecord = {
    id: crypto.randomUUID(),
    orderNumber,
    userId: params.userId,
    offerId: offer.id,
    merchantName: offer.merchantName,
    side: offer.side,
    assetSymbol: offer.assetSymbol,
    unitLabel: offer.unitLabel,
    fiatAmountInr: amount,
    unitPriceInr: offer.priceInr,
    quantityUnits,
    paymentMethod: params.paymentMethod,
    beneficiaryUpi: offer.upiId,
    beneficiaryName: offer.fullName,
    beneficiaryPhone: offer.phone,
    beneficiaryBankName: offer.bankName,
    beneficiaryAccountNumber: offer.accountNumber,
    beneficiaryIfsc: offer.ifscCode,
    status: 'PENDING_PAYMENT',
    paymentProofName: null,
    paymentProofData: null,
    paymentProofSha256: null,
    utrReference: null,
    rating: null,
    reviewNote: null,
    expiresAt: expires.toISOString(),
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    chatMessages: [
      {
        id: crypto.randomUUID(),
        sender: 'system',
        text: `Escrow order #${orderNumber} opened for ₹${amount.toLocaleString('en-IN')} INR (${quantityUnits} ${offer.unitLabel}) via ${params.paymentMethod} with ${offer.merchantName}. Tap "Request ${params.paymentMethod} details" or message in chat to receive payment details.`,
        timestamp: now.toISOString(),
      },
    ],
  };

  if (isSupabaseServerConfigured()) {
    const supabase = createServerSupabaseAdminClient();
    if (supabase) {
      const insertBase = {
        id: order.id,
        order_number: order.orderNumber,
        user_id: order.userId,
        offer_id: order.offerId,
        merchant_name: order.merchantName,
        side: order.side,
        asset_symbol: order.assetSymbol,
        unit_label: order.unitLabel,
        fiat_amount_inr: order.fiatAmountInr,
        unit_price_inr: order.unitPriceInr,
        quantity_units: order.quantityUnits,
        payment_method: order.paymentMethod,
        beneficiary_upi: order.beneficiaryUpi,
        status: order.status,
        chat_messages: order.chatMessages,
        expires_at: order.expiresAt,
        created_at: order.createdAt,
        updated_at: order.updatedAt,
      };
      const ext = await supabase.from('p2p_orders').insert({
        ...insertBase,
        beneficiary_name: order.beneficiaryName,
        beneficiary_phone: order.beneficiaryPhone,
        beneficiary_bank: order.beneficiaryBankName,
        beneficiary_account: order.beneficiaryAccountNumber,
        beneficiary_ifsc: order.beneficiaryIfsc,
      });
      if (ext.error) {
        await supabase.from('p2p_orders').insert(insertBase);
      }
    }
  }

  const state = getPostKycState();
  const prev = state.p2pOrders.get(params.userId) || [];
  state.p2pOrders.set(params.userId, [order, ...prev]);
  return order;
}

export async function updateUserP2POrder(params: {
  userId: string;
  orderId: string;
  action:
    | 'send_message'
    | 'submit_proof'
    | 'cancel'
    | 'review'
    | 'dispute'
    | 'complete_escrow'
    | 'reject_proof';
  message?: string;
  paymentProofName?: string;
  paymentProofData?: string;
  paymentProofSha256?: string;
  utrReference?: string;
  rating?: number;
  reviewNote?: string;
}): Promise<P2POrderRecord | null> {
  const list = await listUserP2POrders(params.userId);
  const idx = list.findIndex((o) => o.id === params.orderId);
  if (idx < 0) {
    if (params.action === 'complete_escrow') return null;
    throw new Error('P2P order not found.');
  }

  const order = { ...list[idx], chatMessages: [...list[idx].chatMessages] };
  const now = new Date().toISOString();

  if (params.action === 'send_message') {
    const text = (params.message || '').trim();
    if (!text) throw new Error('Message cannot be empty.');
    order.chatMessages.push({
      id: crypto.randomUUID(),
      sender: 'buyer',
      text,
      timestamp: now,
    });
  } else if (params.action === 'submit_proof') {
    if (order.status === 'CANCELLED') {
      throw new Error('Cancelled orders cannot accept payment proof.');
    }
    if (order.status === 'COMPLETED') {
      throw new Error('This order has already been completed.');
    }
    const cleanRef = String(params.utrReference || '').trim();
    const hasScreenshot = Boolean(
      params.paymentProofData && params.paymentProofData.startsWith('data:image/')
    );
    if (cleanRef.length < 6 || !hasScreenshot) {
      throw new Error(
        'Both Reference Number (min 6 characters) and Payment Screenshot image are required for proof.'
      );
    }
    order.paymentProofName = params.paymentProofName || 'payment-proof.jpg';
    order.paymentProofData = params.paymentProofData || null;
    order.paymentProofSha256 = params.paymentProofSha256 || null;
    order.utrReference = cleanRef;
    order.status = 'PROOF_SUBMITTED';
    order.chatMessages.push({
      id: crypto.randomUUID(),
      sender: 'buyer',
      text: `Uploaded payment proof (${order.paymentProofName}) • Ref: ${cleanRef}.`,
      attachmentName: order.paymentProofName,
      timestamp: now,
    });
    order.chatMessages.push({
      id: crypto.randomUUID(),
      sender: 'system',
      text: `Verifying... Your payment proof (${order.paymentProofName} • Ref: ${cleanRef}) is under Admin verification. Payment completes right after Admin verification.`,
      timestamp: now,
    });
  } else if (params.action === 'complete_escrow') {
    if (order.status !== 'COMPLETED') {
      order.status = 'COMPLETED';
      if (order.side === 'BUY') {
        await creditVerifiedP2PSettlement({
          userId: order.userId,
          assetSymbol: order.assetSymbol,
          fiatAmountInr: order.fiatAmountInr,
          quantityUnits: order.quantityUnits,
          unitPriceInr: order.unitPriceInr,
        });
      }
      order.chatMessages.push({
        id: crypto.randomUUID(),
        sender: 'system',
        text: `Escrow order #${order.orderNumber} completed. ${order.quantityUnits} ${order.unitLabel} has been released to your account.`,
        timestamp: now,
      });
    }
  } else if (params.action === 'reject_proof') {
    if (order.status === 'COMPLETED') {
      throw new Error('Completed orders cannot be rejected.');
    }
    order.status = 'PENDING_PAYMENT';
    order.chatMessages.push({
      id: crypto.randomUUID(),
      sender: 'system',
      text: 'Payment failed',
      timestamp: now,
    });
  } else if (params.action === 'cancel') {
    order.status = 'CANCELLED';
    order.chatMessages.push({
      id: crypto.randomUUID(),
      sender: 'system',
      text: 'Order cancelled and escrow lock released.',
      timestamp: now,
    });
  } else if (params.action === 'review') {
    order.rating = Math.min(5, Math.max(1, Number(params.rating || 5)));
    order.reviewNote = (params.reviewNote || '').trim() || 'Fast & smooth desk response';
  } else if (params.action === 'dispute') {
    order.status = 'DISPUTED';
    order.chatMessages.push({
      id: crypto.randomUUID(),
      sender: 'system',
      text: 'Dispute flagged for NexCoin Admin Desk review.',
      timestamp: now,
    });
  }

  order.updatedAt = now;
  list[idx] = order;
  getPostKycState().p2pOrders.set(params.userId, list);

  if (isSupabaseServerConfigured()) {
    const supabase = createServerSupabaseAdminClient();
    if (supabase) {
      const baseUpd = {
        status: order.status,
        payment_proof_name: order.paymentProofName,
        payment_proof_sha256: order.paymentProofSha256,
        utr_reference: order.utrReference,
        rating: order.rating,
        review_note: order.reviewNote,
        chat_messages: order.chatMessages,
        updated_at: order.updatedAt,
      };
      const ext = await supabase
        .from('p2p_orders')
        .update({
          ...baseUpd,
          payment_proof_data: order.paymentProofData,
        })
        .eq('id', order.id)
        .eq('user_id', params.userId);
      if (ext.error) {
        await supabase
          .from('p2p_orders')
          .update(baseUpd)
          .eq('id', order.id)
          .eq('user_id', params.userId);
      }
    }
  }

  return order;
}

export async function adminSendP2PChatMessage(params: {
  userId: string;
  orderId: string;
  message: string;
}): Promise<P2POrderRecord> {
  const cleanMsg = params.message.trim().slice(0, 2000);
  if (!cleanMsg) {
    throw new Error('Reply message cannot be empty.');
  }

  const list = await listUserP2POrders(params.userId);
  const idx = list.findIndex((o) => o.id === params.orderId);
  if (idx < 0) {
    throw new Error('P2P order not found.');
  }

  const now = new Date().toISOString();
  const order = { ...list[idx], chatMessages: [...list[idx].chatMessages] };

  order.chatMessages.push({
    id: crypto.randomUUID(),
    sender: 'merchant',
    text: cleanMsg,
    timestamp: now,
  });

  const upiMatch = cleanMsg.match(/([a-zA-Z0-9._-]{2,}@[a-zA-Z0-9.-]{2,})/i);
  if (upiMatch?.[1]) {
    order.beneficiaryUpi = upiMatch[1].trim();
  }

  order.updatedAt = now;
  list[idx] = order;
  getPostKycState().p2pOrders.set(params.userId, list);

  if (isSupabaseServerConfigured()) {
    const supabase = createServerSupabaseAdminClient();
    await supabase
      ?.from('p2p_orders')
      .update({
        beneficiary_upi: order.beneficiaryUpi,
        chat_messages: order.chatMessages,
        updated_at: order.updatedAt,
      })
      .eq('id', order.id)
      .eq('user_id', params.userId);
  }

  return order;
}

export async function deleteAdminP2POrder(params: {
  userId: string;
  orderId: string;
  proofOnly?: boolean;
}): Promise<void> {
  if (!params.orderId) {
    throw new Error('P2P Order ID is required.');
  }
  const state = getPostKycState();

  if (params.proofOnly) {
    const userOrders = state.p2pOrders.get(params.userId);
    if (userOrders) {
      state.p2pOrders.set(
        params.userId,
        userOrders.map((o) =>
          o.id === params.orderId
            ? {
                ...o,
                paymentProofData: null,
                paymentProofName: null,
                paymentProofSha256: null,
                updatedAt: new Date().toISOString(),
              }
            : o
        )
      );
    }
    if (isSupabaseServerConfigured()) {
      const supabase = createServerSupabaseAdminClient();
      await supabase
        ?.from('p2p_orders')
        .update({
          payment_proof_data: null,
          payment_proof_name: null,
          payment_proof_sha256: null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', params.orderId);
    }
    return;
  }

  if (params.userId) {
    const prev = state.p2pOrders.get(params.userId) || [];
    state.p2pOrders.set(
      params.userId,
      prev.filter((o) => o.id !== params.orderId)
    );
  } else {
    for (const [uid, list] of state.p2pOrders.entries()) {
      state.p2pOrders.set(
        uid,
        list.filter((o) => o.id !== params.orderId)
      );
    }
  }

  if (isSupabaseServerConfigured()) {
    const supabase = createServerSupabaseAdminClient();
    await supabase?.from('p2p_orders').delete().eq('id', params.orderId);
  }
}

export async function listUserEarnSubscriptions(
  userId: string
): Promise<EarnSubscriptionRecord[]> {
  if (isSupabaseServerConfigured()) {
    const supabase = createServerSupabaseAdminClient();
    if (supabase) {
      const { data, error } = await supabase
        .from('earn_subscriptions')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(40);
      if (!error && data) {
        const mapped: EarnSubscriptionRecord[] = data.map((r) => ({
          id: String(r.id),
          userId: String(r.user_id),
          poolId: String(r.pool_id),
          poolName: String(r.pool_name),
          assetSymbol: String(r.asset_symbol),
          amountInr: Number(r.amount_inr),
          apyPct: Number(r.apy_pct),
          durationDays: Number(r.duration_days),
          status: r.status === 'REDEEMED' ? 'REDEEMED' : 'ACTIVE',
          estimatedDailyRewardInr: Number(r.estimated_daily_reward_inr),
          createdAt: String(r.created_at),
          redeemedAt: r.redeemed_at ? String(r.redeemed_at) : null,
        }));
        getPostKycState().earnSubs.set(userId, mapped);
        return mapped;
      }
    }
  }
  return getPostKycState().earnSubs.get(userId) || [];
}

export async function subscribeUserToEarnPool(params: {
  userId: string;
  poolId: string;
  amountInr: number;
}) {
  await assertUserActiveAndNotSuspended(params.userId);
  const pool = EARN_POOLS.find((p) => p.id === params.poolId);
  if (!pool) throw new Error('Selected Launchpool vault not found.');

  const amount = Math.round(Number(params.amountInr) * 100) / 100;
  if (!Number.isFinite(amount) || amount < pool.minStakeInr) {
    throw new Error(`Minimum allocation for ${pool.name} is ${pool.minStakeInr} USDT.`);
  }

  const wallet = await adjustWalletBalanceForEarn({
    userId: params.userId,
    deltaInr: -amount,
  });

  const dailyReward = Math.round(((amount * (pool.apyPct / 100)) / 365) * 100) / 100;
  const sub: EarnSubscriptionRecord = {
    id: crypto.randomUUID(),
    userId: params.userId,
    poolId: pool.id,
    poolName: pool.name,
    assetSymbol: pool.assetSymbol,
    amountInr: amount,
    apyPct: pool.apyPct,
    durationDays: pool.durationDays,
    status: 'ACTIVE',
    estimatedDailyRewardInr: dailyReward,
    createdAt: new Date().toISOString(),
    redeemedAt: null,
  };

  if (isSupabaseServerConfigured()) {
    const supabase = createServerSupabaseAdminClient();
    if (supabase) {
      await supabase.from('earn_subscriptions').insert({
        id: sub.id,
        user_id: sub.userId,
        pool_id: sub.poolId,
        pool_name: sub.poolName,
        asset_symbol: sub.assetSymbol,
        amount_inr: sub.amountInr,
        apy_pct: sub.apyPct,
        duration_days: sub.durationDays,
        status: sub.status,
        estimated_daily_reward_inr: sub.estimatedDailyRewardInr,
        created_at: sub.createdAt,
      });
    }
  }

  const state = getPostKycState();
  const prev = await listUserEarnSubscriptions(params.userId);
  const next = [sub, ...prev.filter((x) => x.id !== sub.id)];
  state.earnSubs.set(params.userId, next);

  return { subscription: sub, wallet, subscriptions: next };
}

export async function redeemUserEarnSubscription(params: {
  userId: string;
  subscriptionId: string;
}) {
  const list = await listUserEarnSubscriptions(params.userId);
  const idx = list.findIndex((s) => s.id === params.subscriptionId);
  if (idx < 0) throw new Error('Launchpool position not found.');
  if (list[idx].status === 'REDEEMED') {
    throw new Error('This position has already been redeemed.');
  }

  const sub = { ...list[idx] };
  const wallet = await adjustWalletBalanceForEarn({
    userId: params.userId,
    deltaInr: sub.amountInr,
  });

  sub.status = 'REDEEMED';
  sub.redeemedAt = new Date().toISOString();
  list[idx] = sub;
  getPostKycState().earnSubs.set(params.userId, list);

  if (isSupabaseServerConfigured()) {
    const supabase = createServerSupabaseAdminClient();
    if (supabase) {
      await supabase
        .from('earn_subscriptions')
        .update({
          status: 'REDEEMED',
          redeemed_at: sub.redeemedAt,
        })
        .eq('id', sub.id)
        .eq('user_id', params.userId);
    }
  }

  return { subscription: sub, wallet, subscriptions: list };
}

export async function getOrClaimDailyCheckIn(userId: string, claim: boolean) {
  const today = new Date().toISOString().slice(0, 10);
  const state = getPostKycState();
  let current = state.checkIns.get(userId) || { streak: 0, points: 0, lastDate: '' };

  if (isSupabaseServerConfigured()) {
    const supabase = createServerSupabaseAdminClient();
    if (supabase) {
      const { data } = await supabase
        .from('daily_checkins')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle();
      if (data) {
        current = {
          streak: Number(data.streak || 0),
          points: Number(data.points || 0),
          lastDate: String(data.last_date || ''),
        };
      }
    }
  }

  if (claim && current.lastDate !== today) {
    const updated = {
      streak: current.streak + 1,
      points: current.points + 25,
      lastDate: today,
    };
    state.checkIns.set(userId, updated);
    if (isSupabaseServerConfigured()) {
      const supabase = createServerSupabaseAdminClient();
      if (supabase) {
        await supabase.from('daily_checkins').upsert(
          {
            user_id: userId,
            streak: updated.streak,
            points: updated.points,
            last_date: updated.lastDate,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'user_id' }
        );
      }
    }
    return { ...updated, claimedToday: true };
  }

  state.checkIns.set(userId, current);
  return { ...current, claimedToday: current.lastDate === today };
}

function mapDbWithdrawalRow(r: Record<string, unknown>): WithdrawalRequestRecord {
  const rawMethod = String(r.payout_method || 'USDT • TRC20');
  const rawDest = String(r.destination || '');
  const cryptoMatch = rawDest.match(/^\[CRYPTO:([^\]]+)\]\s*(.+)$/);
  const payoutMethod = cryptoMatch ? cryptoMatch[1].trim() : rawMethod;
  const destination = cryptoMatch ? cryptoMatch[2].trim() : rawDest;
  const [assetPart, netPart] = payoutMethod.split('•').map((s) => s.trim());

  return {
    id: String(r.id),
    userId: String(r.user_id),
    amountInr: Number(r.amount_inr),
    assetSymbol: assetPart || 'USDT',
    network: netPart || undefined,
    withdrawType: payoutMethod.toLowerCase().includes('nexcoin user')
      ? 'NEXCOIN_USER'
      : 'ADDRESS',
    payoutMethod,
    destination,
    status:
      (String(r.status) as 'PROCESSING' | 'SETTLED' | 'FAILED') || 'PROCESSING',
    referenceId: String(r.reference_id),
    createdAt: String(r.created_at),
  };
}

export async function getWithdrawLimits(): Promise<WithdrawLimitsConfig> {
  const state = getPostKycState();
  if (isSupabaseServerConfigured()) {
    const supabase = createServerSupabaseAdminClient();
    if (supabase) {
      const { data, error } = await supabase
        .from('admin_accounts')
        .select('min_withdraw_usdt, max_withdraw_usdt')
        .eq('id', ADMIN_PAYMENT_ACCOUNT.supabaseAdminUserId)
        .maybeSingle();
      if (!error && data) {
        const minW = Number(data.min_withdraw_usdt);
        const maxW = Number(data.max_withdraw_usdt);
        if (Number.isFinite(minW) && minW >= 1) {
          state.withdrawLimits.minWithdrawUsdt = Math.round(minW * 100) / 100;
        }
        if (
          Number.isFinite(maxW) &&
          maxW >= state.withdrawLimits.minWithdrawUsdt
        ) {
          state.withdrawLimits.maxWithdrawUsdt = Math.round(maxW * 100) / 100;
        }
      }
    }
  }
  return { ...state.withdrawLimits };
}

export async function updateWithdrawLimits(params: {
  minWithdrawUsdt: number;
  maxWithdrawUsdt?: number;
}): Promise<WithdrawLimitsConfig> {
  const minW = Math.round(Number(params.minWithdrawUsdt) * 100) / 100;
  if (!Number.isFinite(minW) || minW < 1) {
    throw new Error('Minimum withdrawal limit must be at least 1.00 USDT.');
  }
  const current = await getWithdrawLimits();
  const maxRaw =
    params.maxWithdrawUsdt != null
      ? Number(params.maxWithdrawUsdt)
      : Math.max(current.maxWithdrawUsdt, minW);
  const maxW = Math.round(maxRaw * 100) / 100;
  if (!Number.isFinite(maxW) || maxW < minW) {
    throw new Error(
      'Maximum withdrawal limit must be greater than or equal to the minimum limit.'
    );
  }

  const next: WithdrawLimitsConfig = {
    minWithdrawUsdt: minW,
    maxWithdrawUsdt: maxW,
  };
  getPostKycState().withdrawLimits = next;

  if (isSupabaseServerConfigured()) {
    const supabase = createServerSupabaseAdminClient();
    await supabase
      ?.from('admin_accounts')
      .update({
        min_withdraw_usdt: next.minWithdrawUsdt,
        max_withdraw_usdt: next.maxWithdrawUsdt,
        updated_at: new Date().toISOString(),
      })
      .eq('id', ADMIN_PAYMENT_ACCOUNT.supabaseAdminUserId);
  }

  return { ...next };
}

export async function listUserWithdrawals(
  userId: string
): Promise<WithdrawalRequestRecord[]> {
  if (isSupabaseServerConfigured()) {
    const supabase = createServerSupabaseAdminClient();
    if (supabase) {
      const { data, error } = await supabase
        .from('withdrawal_requests')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(30);
      if (!error && data) {
        const mapped: WithdrawalRequestRecord[] = data.map((r) =>
          mapDbWithdrawalRow(r as Record<string, unknown>)
        );
        getPostKycState().withdrawals.set(userId, mapped);
        return mapped;
      }
    }
  }
  return getPostKycState().withdrawals.get(userId) || [];
}

export async function listAllWithdrawalsForAdmin(): Promise<WithdrawalRequestRecord[]> {
  if (isSupabaseServerConfigured()) {
    const supabase = createServerSupabaseAdminClient();
    if (supabase) {
      const { data, error } = await supabase
        .from('withdrawal_requests')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100);
      if (!error && data) {
        return data.map((r) => mapDbWithdrawalRow(r as Record<string, unknown>));
      }
    }
  }
  const all: WithdrawalRequestRecord[] = [];
  for (const list of getPostKycState().withdrawals.values()) {
    all.push(...list);
  }
  return all;
}

export async function createWithdrawalRequest(params: {
  userId: string;
  amountInr: number;
  assetSymbol?: string;
  network?: string;
  withdrawType?: 'ADDRESS' | 'NEXCOIN_USER';
  payoutMethod?: string;
  destination: string;
}) {
  await assertUserActiveAndNotSuspended(params.userId);
  const limits = await getWithdrawLimits();
  const amount = Math.round(Number(params.amountInr) * 100) / 100;
  if (!Number.isFinite(amount) || amount < limits.minWithdrawUsdt) {
    throw new Error(
      `Minimum withdrawal amount is ${limits.minWithdrawUsdt.toFixed(2)} USDT.`
    );
  }
  if (amount > limits.maxWithdrawUsdt) {
    throw new Error(
      `Maximum withdrawal amount is ${limits.maxWithdrawUsdt.toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })} USDT.`
    );
  }

  const rawLegacyMethod = String(params.payoutMethod || '').trim().toUpperCase();
  if (
    rawLegacyMethod === 'UPI' ||
    rawLegacyMethod === 'IMPS' ||
    rawLegacyMethod === 'BANK'
  ) {
    throw new Error(
      'UPI and Bank withdrawals are disabled. Withdraw to a crypto wallet address or NexCoin user.'
    );
  }

  const assetSymbol = String(params.assetSymbol || 'USDT')
    .trim()
    .toUpperCase() || 'USDT';
  const withdrawType: 'ADDRESS' | 'NEXCOIN_USER' =
    params.withdrawType === 'NEXCOIN_USER' ? 'NEXCOIN_USER' : 'ADDRESS';
  const network = String(params.network || '').trim();
  const dest = params.destination.trim();

  if (withdrawType === 'ADDRESS') {
    if (!network) {
      throw new Error('Select a destination blockchain network.');
    }
    if (dest.includes('@') || dest.length < 16 || /\s/.test(dest)) {
      throw new Error(
        'Enter a valid external crypto wallet address (UPI/bank destinations are not supported).'
      );
    }
  } else if (dest.length < 4) {
    throw new Error('Enter a valid NexCoin User Email or UID.');
  }

  const methodLabel =
    withdrawType === 'NEXCOIN_USER'
      ? `${assetSymbol} • NexCoin User`
      : `${assetSymbol} • ${network}`;

  const wallet = await adjustWalletBalanceForEarn({
    userId: params.userId,
    deltaInr: -amount,
  });

  const record: WithdrawalRequestRecord = {
    id: crypto.randomUUID(),
    userId: params.userId,
    amountInr: amount,
    assetSymbol,
    network: withdrawType === 'ADDRESS' ? network : undefined,
    withdrawType,
    payoutMethod: methodLabel,
    destination: dest,
    status: 'PROCESSING',
    referenceId: `WDR-${Date.now().toString(36).toUpperCase()}`,
    createdAt: new Date().toISOString(),
  };

  if (isSupabaseServerConfigured()) {
    const supabase = createServerSupabaseAdminClient();
    if (supabase) {
      const ins = await supabase.from('withdrawal_requests').insert({
        id: record.id,
        user_id: record.userId,
        amount_inr: record.amountInr,
        payout_method: record.payoutMethod,
        destination: record.destination,
        status: record.status,
        reference_id: record.referenceId,
        created_at: record.createdAt,
      });
      if (ins.error) {
        await supabase.from('withdrawal_requests').insert({
          id: record.id,
          user_id: record.userId,
          amount_inr: record.amountInr,
          payout_method: 'BANK',
          destination: `[CRYPTO:${record.payoutMethod}] ${record.destination}`,
          status: record.status,
          reference_id: record.referenceId,
          created_at: record.createdAt,
        });
      }
    }
  }

  const state = getPostKycState();
  const prev = state.withdrawals.get(params.userId) || [];
  const next = [record, ...prev];
  state.withdrawals.set(params.userId, next);

  return { withdrawal: record, wallet, withdrawals: next };
}

export async function adminUpdateWithdrawalStatus(params: {
  withdrawalId: string;
  userId: string;
  status: 'SETTLED' | 'FAILED';
}) {
  const list = await listUserWithdrawals(params.userId);
  const idx = list.findIndex((w) => w.id === params.withdrawalId);
  if (idx < 0) throw new Error('Withdrawal request not found.');
  const cur = { ...list[idx] };
  if (cur.status !== 'PROCESSING') {
    return cur;
  }

  if (params.status === 'FAILED') {
    await adjustWalletBalanceForEarn({
      userId: params.userId,
      deltaInr: cur.amountInr,
    });
  }

  cur.status = params.status;
  list[idx] = cur;
  getPostKycState().withdrawals.set(params.userId, list);

  if (isSupabaseServerConfigured()) {
    const supabase = createServerSupabaseAdminClient();
    await supabase
      ?.from('withdrawal_requests')
      .update({ status: params.status })
      .eq('id', params.withdrawalId);
  }
  return cur;
}
