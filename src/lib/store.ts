import crypto from 'crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  ADMIN_PAYMENT_ACCOUNT,
  getPublicAdminAccountSummary,
} from '@/config/admin-account';
import {
  createPlaceholderInstrument,
  CRYPTO_MARKET_MAP,
} from '@/config/crypto-markets';
import { roundCryptoPrice, roundQty } from '@/lib/format';
import { marketFeed } from '@/lib/market-feed';
import {
  createServerSupabaseAdminClient,
  isSupabaseServerConfigured,
} from '@/lib/supabase/server';
import type {
  AdminLedgerEntry,
  DirectPaymentChannel,
  HoldingItem,
  KycVerificationRecord,
  OrderRecord,
  OrderSide,
  OrderType,
  PaymentPurpose,
  PortfolioSnapshot,
  ProductType,
  TransactionRecord,
  UserProfile,
  WalletBalance,
  WatchlistColor,
  WatchlistItem,
} from '@/types/trading';

interface RuntimeStoreState {
  users: Map<string, UserProfile>;
  wallets: Map<string, WalletBalance>;
  holdings: Map<
    string,
    Array<{ id: string; symbol: string; quantity: number; avgPrice: number }>
  >;
  watchlists: Map<string, WatchlistItem[]>;
  orders: Map<string, OrderRecord[]>;
  transactions: Map<string, TransactionRecord[]>;
  adminLedger: AdminLedgerEntry[];
  adminTotalCreditedInr: number;
  pendingOtps: Map<string, { otp: string; expiresAt: number }>;
  kycVerifications: Map<string, KycVerificationRecord>;
}

function createInitialStore(): RuntimeStoreState {
  return {
    users: new Map(),
    wallets: new Map(),
    holdings: new Map(),
    watchlists: new Map(),
    orders: new Map(),
    transactions: new Map(),
    adminLedger: [],
    adminTotalCreditedInr: 0,
    pendingOtps: new Map(),
    kycVerifications: new Map(),
  };
}

const globalForStore = globalThis as unknown as {
  __nexCoinRuntimeStore?: RuntimeStoreState;
};

export function getRuntimeStore(): RuntimeStoreState {
  if (!globalForStore.__nexCoinRuntimeStore) {
    globalForStore.__nexCoinRuntimeStore = createInitialStore();
  }
  return globalForStore.__nexCoinRuntimeStore;
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

function enrichHoldings(
  rawHoldings: Array<{ id: string; symbol: string; quantity: number; avgPrice: number }>
): HoldingItem[] {
  const snapshot = marketFeed.getMarketSnapshot();
  const stockMap = new Map(snapshot.stocks.map((s) => [s.symbol, s]));

  return rawHoldings
    .filter((h) => h.quantity > 0)
    .map((h) => {
      const stock = stockMap.get(h.symbol);
      const lastPrice = stock ? stock.lastPrice : h.avgPrice;
      const prevClose = stock ? stock.prevClose : h.avgPrice;
      const investedValue = round2(h.quantity * h.avgPrice);
      const currentValue = round2(h.quantity * lastPrice);
      const unrealizedPnl = round2(currentValue - investedValue);
      const unrealizedPnlPct =
        investedValue > 0 ? round2((unrealizedPnl / investedValue) * 100) : 0;
      const dayPnl = round2(h.quantity * (lastPrice - prevClose));

      return {
        id: h.id,
        symbol: h.symbol,
        name: stock?.name || h.symbol,
        exchange: stock?.exchange || 'BINANCE',
        sector: stock?.sector || 'Crypto',
        quantity: h.quantity,
        avgPrice: h.avgPrice,
        lastPrice,
        investedValue,
        currentValue,
        unrealizedPnl,
        unrealizedPnlPct,
        dayPnl,
      };
    });
}

function emptyPortfolioSnapshot(
  storageMode: 'supabase' | 'memory',
  adminTotalCreditedInr = 0
): PortfolioSnapshot {
  return {
    authenticated: false,
    storageMode,
    paymentGatewayMode: 'direct-bank-upi-card',
    user: null,
    kycVerification: null,
    wallet: null,
    holdings: [],
    watchlist: [],
    orders: [],
    transactions: [],
    adminLedger: [],
    adminAccount: getPublicAdminAccountSummary(adminTotalCreditedInr, true),
  };
}

function parsePaymentChannel(metadata: Record<string, unknown> | null | undefined): DirectPaymentChannel {
  const ch = String(metadata?.payment_channel || metadata?.channel || 'UPI').toUpperCase();
  if (ch === 'CARD_VISA') return 'CARD_VISA';
  if (ch === 'CARD_MASTERCARD') return 'CARD_MASTERCARD';
  if (ch === 'BANK_TRANSFER') return 'BANK_TRANSFER';
  return 'UPI';
}

/**
 * Ensures required foreign-key parent rows (`admin_accounts` and `market_instruments`)
 * exist in Supabase when tables have been created via `supabase/schema.sql`.
 */
async function ensureSupabaseParentRows(supabase: SupabaseClient): Promise<void> {
  await supabase.from('admin_accounts').upsert(
    {
      id: ADMIN_PAYMENT_ACCOUNT.supabaseAdminUserId,
      account_label: ADMIN_PAYMENT_ACCOUNT.accountLabel,
      owner_name: ADMIN_PAYMENT_ACCOUNT.ownerName,
      email: ADMIN_PAYMENT_ACCOUNT.email,
      razorpay_account_id: ADMIN_PAYMENT_ACCOUNT.treasuryAccountId,
      upi_id: ADMIN_PAYMENT_ACCOUNT.upiId,
      settlement_account_masked: ADMIN_PAYMENT_ACCOUNT.settlementAccountMasked,
      routing_policy: ADMIN_PAYMENT_ACCOUNT.routingPolicy,
    },
    { onConflict: 'id', ignoreDuplicates: true }
  );
}

async function ensureSupabaseInstrumentRow(
  supabase: SupabaseClient,
  symbol: string
): Promise<void> {
  const live = marketFeed.getStockBySymbol(symbol);
  const meta = CRYPTO_MARKET_MAP.get(symbol);
  const seed = live || (meta ? createPlaceholderInstrument(meta) : null);
  if (!seed) return;

  const baseRow = {
    symbol: seed.symbol,
    name: seed.name,
    exchange: seed.exchange,
    segment: seed.segment,
    sector: seed.sector,
    base_price: seed.basePrice,
    last_price: seed.lastPrice,
    prev_close: seed.prevClose,
    day_open: seed.dayOpen,
    day_high: seed.dayHigh,
    day_low: seed.dayLow,
    volume: seed.volume,
    market_cap_cr: seed.marketCapCr,
    pe_ratio: seed.peRatio,
    sparkline: seed.sparkline,
  };

  const first = await supabase
    .from('market_instruments')
    .upsert(baseRow, { onConflict: 'symbol', ignoreDuplicates: true });

  if (first.error) {
    // Fallback if older Postgres CHECK constraint only permits ('EQUITY','ETF','FUTURES')
    await supabase
      .from('market_instruments')
      .upsert(
        {
          ...baseRow,
          segment:
            seed.segment === 'SPOT' || seed.segment === 'ALPHA'
              ? 'EQUITY'
              : seed.segment,
        },
        { onConflict: 'symbol', ignoreDuplicates: true }
      );
  }
}

/**
 * Hydrates user profile, wallet, holdings, watchlists, orders, and transactions
 * from Supabase into runtime cache if missing (e.g. after a server restart).
 */
export async function hydrateUserFromSupabase(userId: string): Promise<UserProfile | null> {
  const store = getRuntimeStore();
  if (store.users.has(userId)) {
    return store.users.get(userId)!;
  }
  if (!isSupabaseServerConfigured()) return null;

  const supabase = createServerSupabaseAdminClient();
  if (!supabase) return null;

  const [
    { data: profileRow },
    { data: walletRow },
    { data: holdingRows },
    { data: watchlistRows },
    { data: orderRows },
    { data: txRows },
  ] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
    supabase.from('wallets').select('*').eq('user_id', userId).maybeSingle(),
    supabase.from('holdings').select('*').eq('user_id', userId),
    supabase.from('watchlists').select('*').eq('user_id', userId),
    supabase
      .from('orders')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(30),
    supabase
      .from('transactions')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(30),
  ]);

  if (!profileRow) return null;

  const user: UserProfile = {
    id: profileRow.id,
    email: profileRow.email || '',
    phone: profileRow.phone || '',
    fullName: profileRow.full_name || 'Trader',
    kycStatus: profileRow.kyc_status,
    panMasked: profileRow.pan_masked,
    aadhaarLast4: profileRow.aadhaar_last4,
    bankMasked: profileRow.bank_masked,
    planTier: profileRow.plan_tier || 'free',
    isSuspended: Boolean(profileRow.is_suspended),
    otpVerifiedAt: profileRow.otp_verified_at,
    createdAt: profileRow.created_at,
  };
  store.users.set(userId, user);

  store.wallets.set(
    userId,
    walletRow
      ? {
        userId,
        availableBalanceInr: Number(walletRow.available_balance_inr),
        marginUsedInr: Number(walletRow.margin_used_inr),
        totalDepositedInr: Number(walletRow.total_deposited_inr),
        updatedAt: walletRow.updated_at,
      }
      : {
        userId,
        availableBalanceInr: 0,
        marginUsedInr: 0,
        totalDepositedInr: 0,
        updatedAt: new Date().toISOString(),
      }
  );

  store.holdings.set(
    userId,
    (holdingRows || []).map((h) => ({
      id: h.id,
      symbol: h.symbol,
      quantity: Number(h.quantity),
      avgPrice: Number(h.avg_price),
    }))
  );

  store.watchlists.set(
    userId,
    (watchlistRows || []).map((w) => ({
      id: w.id,
      symbol: w.symbol,
      colorTag: w.color_tag,
      createdAt: w.created_at,
    }))
  );

  store.orders.set(
    userId,
    (orderRows || []).map((o) => ({
      id: o.id,
      userId: o.user_id,
      symbol: o.symbol,
      side: o.side,
      orderType: o.order_type,
      product: o.product,
      quantity: Number(o.quantity),
      price: Number(o.price),
      totalAmount: Number(o.total_amount),
      status: o.status,
      createdAt: o.created_at,
    }))
  );

  store.transactions.set(
    userId,
    (txRows || []).map((t) => ({
      id: t.id,
      userId: t.user_id,
      adminAccountId: t.admin_account_id,
      purpose: t.purpose,
      amountInr: Number(t.amount_inr),
      currency: 'INR',
      paymentOrderId: t.razorpay_order_id,
      paymentRefId: t.razorpay_payment_id,
      paymentChannel: parsePaymentChannel(t.metadata),
      signatureVerified: Boolean(t.signature_verified),
      creditedToAdmin: Boolean(t.credited_to_admin),
      status: t.status,
      metadata: t.metadata || {},
      createdAt: t.created_at,
    }))
  );

  return user;
}

export async function getPortfolioSnapshot(
  userId: string | null
): Promise<PortfolioSnapshot> {
  const configuredStorage = isSupabaseServerConfigured() ? 'supabase' : 'memory';
  const store = getRuntimeStore();

  if (!userId) {
    return emptyPortfolioSnapshot(
      configuredStorage,
      store.adminTotalCreditedInr
    );
  }

  if (isSupabaseServerConfigured()) {
    const supabase = createServerSupabaseAdminClient();
    if (supabase) {
      try {
        const [
          { data: profileRow },
          { data: walletRow },
          { data: holdingRows },
          { data: watchlistRows },
          { data: orderRows },
          { data: txRows },
          { data: ledgerRows },
          { data: adminRow },
          { data: kycRow },
        ] = await Promise.all([
          supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
          supabase.from('wallets').select('*').eq('user_id', userId).maybeSingle(),
          supabase.from('holdings').select('*').eq('user_id', userId),
          supabase
            .from('watchlists')
            .select('*')
            .eq('user_id', userId)
            .order('created_at', { ascending: true }),
          supabase
            .from('orders')
            .select('*')
            .eq('user_id', userId)
            .order('created_at', { ascending: false })
            .limit(30),
          supabase
            .from('transactions')
            .select('*')
            .eq('user_id', userId)
            .order('created_at', { ascending: false })
            .limit(30),
          supabase
            .from('admin_ledger')
            .select('*')
            .eq('source_user_id', userId)
            .order('created_at', { ascending: false })
            .limit(30),
          supabase
            .from('admin_accounts')
            .select('*')
            .eq('id', ADMIN_PAYMENT_ACCOUNT.supabaseAdminUserId)
            .maybeSingle(),
          supabase
            .from('kyc_verifications')
            .select('*')
            .eq('user_id', userId)
            .maybeSingle(),
        ]);

        if (profileRow) {
          const user: UserProfile = {
            id: profileRow.id,
            email: profileRow.email || '',
            phone: profileRow.phone || '',
            fullName: profileRow.full_name || 'Trader',
            kycStatus: profileRow.kyc_status,
            panMasked: profileRow.pan_masked,
            aadhaarLast4: profileRow.aadhaar_last4,
            bankMasked: profileRow.bank_masked,
            planTier: profileRow.plan_tier || 'free',
            otpVerifiedAt: profileRow.otp_verified_at,
            createdAt: profileRow.created_at,
          };

          const wallet: WalletBalance = walletRow
            ? {
              userId,
              availableBalanceInr: Number(walletRow.available_balance_inr),
              marginUsedInr: Number(walletRow.margin_used_inr),
              totalDepositedInr: Number(walletRow.total_deposited_inr),
              updatedAt: walletRow.updated_at,
            }
            : {
              userId,
              availableBalanceInr: 0,
              marginUsedInr: 0,
              totalDepositedInr: 0,
              updatedAt: new Date().toISOString(),
            };

          const holdings = enrichHoldings(
            (holdingRows || []).map((h) => ({
              id: h.id,
              symbol: h.symbol,
              quantity: Number(h.quantity),
              avgPrice: Number(h.avg_price),
            }))
          );

          const watchlist: WatchlistItem[] = (watchlistRows || []).map((w) => ({
            id: w.id,
            symbol: w.symbol,
            colorTag: w.color_tag,
            createdAt: w.created_at,
          }));

          const orders: OrderRecord[] = (orderRows || []).map((o) => ({
            id: o.id,
            userId: o.user_id,
            symbol: o.symbol,
            side: o.side,
            orderType: o.order_type,
            product: o.product,
            quantity: Number(o.quantity),
            price: Number(o.price),
            totalAmount: Number(o.total_amount),
            status: o.status,
            createdAt: o.created_at,
          }));

          const transactions: TransactionRecord[] = (txRows || []).map((t) => ({
            id: t.id,
            userId: t.user_id,
            adminAccountId: t.admin_account_id,
            purpose: t.purpose,
            amountInr: Number(t.amount_inr),
            currency: 'INR',
            paymentOrderId: t.razorpay_order_id,
            paymentRefId: t.razorpay_payment_id,
            paymentChannel: parsePaymentChannel(t.metadata),
            signatureVerified: Boolean(t.signature_verified),
            creditedToAdmin: Boolean(t.credited_to_admin),
            status: t.status,
            metadata: t.metadata || {},
            createdAt: t.created_at,
          }));

          const adminLedger: AdminLedgerEntry[] = (ledgerRows || []).map((l) => ({
            id: l.id,
            adminAccountId: l.admin_account_id,
            transactionId: l.transaction_id,
            sourceUserId: l.source_user_id,
            purpose: l.purpose,
            amountInr: Number(l.amount_inr),
            paymentRefId: l.razorpay_payment_id,
            treasuryAccountId: l.razorpay_account_id,
            notes: l.notes || {},
            createdAt: l.created_at,
          }));

          const adminCreditedTotal = adminRow
            ? Number(adminRow.total_credited_inr)
            : adminLedger.reduce((acc, row) => acc + row.amountInr, 0);

          const kycVerification: KycVerificationRecord | null = kycRow
            ? {
              userId: kycRow.user_id,
              documentType: kycRow.document_type,
              documentSha256: kycRow.document_sha256,
              documentImageData: kycRow.document_image_data || null,
              secondaryDocumentType: kycRow.secondary_document_type || null,
              secondaryDocumentSha256: kycRow.secondary_document_sha256 || null,
              secondaryDocumentImageData: kycRow.secondary_document_image_data || null,
              ocrExtractedPan: kycRow.ocr_extracted_pan,
              ocrConfidence: Number(kycRow.ocr_confidence || 0),
              ocrRawText: kycRow.ocr_raw_text || null,
              fullPanNumber: kycRow.full_pan_number || null,
              aadhaarMasked: kycRow.aadhaar_masked || null,
              fullBankAccount: kycRow.full_bank_account || null,
              livenessPassed: Boolean(kycRow.liveness_passed),
              livenessScore: Number(kycRow.liveness_score || 0),
              selfieSha256: kycRow.selfie_sha256,
              selfieImageData: kycRow.selfie_image_data || null,
              faceMatchScore: Number(kycRow.face_match_score || 0),
              ifscCode: kycRow.ifsc_code,
              verificationProvider: kycRow.verification_provider,
              status: kycRow.status,
              verifiedAt: kycRow.verified_at,
            }
            : null;

          return {
            authenticated: true,
            storageMode: 'supabase',
            paymentGatewayMode: 'direct-bank-upi-card',
            user,
            kycVerification,
            wallet,
            holdings,
            watchlist,
            orders,
            transactions,
            adminLedger,
            adminAccount: getPublicAdminAccountSummary(adminCreditedTotal),
          };
        }
      } catch (err) {
        console.warn('[NexCoin Store] Supabase query fallback:', err);
      }
    }
  }

  const user = store.users.get(userId);
  if (!user) {
    return emptyPortfolioSnapshot(
      'memory',
      store.adminTotalCreditedInr
    );
  }

  const wallet = store.wallets.get(userId) || {
    userId,
    availableBalanceInr: 0,
    marginUsedInr: 0,
    totalDepositedInr: 0,
    updatedAt: new Date().toISOString(),
  };

  return {
    authenticated: true,
    storageMode: 'memory',
    paymentGatewayMode: 'direct-bank-upi-card',
    user,
    kycVerification: store.kycVerifications.get(userId) || null,
    wallet,
    holdings: enrichHoldings(store.holdings.get(userId) || []),
    watchlist: store.watchlists.get(userId) || [],
    orders: store.orders.get(userId) || [],
    transactions: store.transactions.get(userId) || [],
    adminLedger: store.adminLedger.filter((e) => e.sourceUserId === userId),
    adminAccount: getPublicAdminAccountSummary(store.adminTotalCreditedInr),
  };
}

export async function findOrCreateUserProfile(params: {
  email?: string;
  phone?: string;
  fullName?: string;
}): Promise<{ user: UserProfile; isNew: boolean }> {
  const emailNorm = params.email?.trim().toLowerCase() || '';
  const phoneNorm = params.phone?.replace(/\s+/g, '') || '';
  const store = getRuntimeStore();

  let matchedUser: UserProfile | undefined;
  for (const u of store.users.values()) {
    if (
      (emailNorm && u.email.toLowerCase() === emailNorm) ||
      (phoneNorm && u.phone.replace(/\s+/g, '') === phoneNorm)
    ) {
      matchedUser = u;
      break;
    }
  }

  if (!matchedUser && isSupabaseServerConfigured()) {
    const supabase = createServerSupabaseAdminClient();
    if (supabase) {
      if (emailNorm) {
        const { data } = await supabase
          .from('profiles')
          .select('id')
          .eq('email', emailNorm)
          .maybeSingle();
        if (data) matchedUser = (await hydrateUserFromSupabase(data.id)) || undefined;
      }
      if (!matchedUser && phoneNorm) {
        const { data } = await supabase
          .from('profiles')
          .select('id')
          .eq('phone', phoneNorm)
          .maybeSingle();
        if (data) matchedUser = (await hydrateUserFromSupabase(data.id)) || undefined;
      }
    }
  }

  if (matchedUser) {
    // Attach missing email/phone if user supplied both on signup
    if ((emailNorm && !matchedUser.email) || (phoneNorm && !matchedUser.phone)) {
      const patched: UserProfile = {
        ...matchedUser,
        email: matchedUser.email || emailNorm,
        phone: matchedUser.phone || phoneNorm,
      };
      store.users.set(patched.id, patched);
      if (isSupabaseServerConfigured()) {
        const supabase = createServerSupabaseAdminClient();
        await supabase
          ?.from('profiles')
          .update({
            email: patched.email || null,
            phone: patched.phone || null,
          })
          .eq('id', patched.id);
      }
      return { user: patched, isNew: false };
    }
    return { user: matchedUser, isNew: false };
  }

  const newId = crypto.randomUUID();
  const displayName =
    params.fullName?.trim() ||
    (emailNorm ? emailNorm.split('@')[0] : 'Trader');

  const created: UserProfile = {
    id: newId,
    email: emailNorm,
    phone: phoneNorm,
    fullName: displayName,
    kycStatus: 'unverified',
    panMasked: null,
    aadhaarLast4: null,
    bankMasked: null,
    planTier: 'free',
    otpVerifiedAt: null,
    createdAt: new Date().toISOString(),
  };

  store.users.set(newId, created);
  store.wallets.set(newId, {
    userId: newId,
    availableBalanceInr: 0,
    marginUsedInr: 0,
    totalDepositedInr: 0,
    updatedAt: new Date().toISOString(),
  });
  store.holdings.set(newId, []);
  store.watchlists.set(newId, []);
  store.orders.set(newId, []);
  store.transactions.set(newId, []);

  if (isSupabaseServerConfigured()) {
    const supabase = createServerSupabaseAdminClient();
    if (supabase) {
      await supabase.from('profiles').upsert({
        id: created.id,
        email: created.email || null,
        phone: created.phone || null,
        full_name: created.fullName,
        kyc_status: created.kycStatus,
        plan_tier: 'free',
      });
      await supabase.from('wallets').upsert({
        user_id: created.id,
        available_balance_inr: 0,
        margin_used_inr: 0,
        total_deposited_inr: 0,
      });
    }
  }

  return { user: created, isNew: true };
}

export async function getUserProfileById(
  userId: string
): Promise<UserProfile | null> {
  const store = getRuntimeStore();
  return store.users.get(userId) || (await hydrateUserFromSupabase(userId));
}

export async function assertUserActiveAndNotSuspended(
  userId: string
): Promise<UserProfile> {
  const user = await getUserProfileById(userId);
  if (!user) {
    throw new Error('Active user account not found. Please sign in again.');
  }
  if (user.isSuspended) {
    throw new Error(
      'This account is temporarily suspended. Contact compliance support.'
    );
  }
  return user;
}

export async function markUserOtpVerified(
  userId: string
): Promise<UserProfile | null> {
  const store = getRuntimeStore();
  const user = store.users.get(userId) || (await hydrateUserFromSupabase(userId));
  if (!user) return null;

  const nextStatus = user.kycStatus === 'verified' ? 'verified' : 'otp_verified';
  const nowIso = new Date().toISOString();
  const updated: UserProfile = {
    ...user,
    kycStatus: nextStatus,
    otpVerifiedAt: nowIso,
  };
  store.users.set(userId, updated);
  store.pendingOtps.delete(userId);

  if (isSupabaseServerConfigured()) {
    const supabase = createServerSupabaseAdminClient();
    await supabase
      ?.from('profiles')
      .update({
        kyc_status: nextStatus,
        otp_verified_at: nowIso,
      })
      .eq('id', userId);
  }

  return updated;
}

export async function submitUserKyc(params: {
  userId: string;
  proof: {
    fullName: string;
    panUpper?: string;
    panMasked: string;
    aadhaarLast4: string;
    aadhaarMasked?: string;
    bankDigits?: string;
    bankMasked: string;
    ifscCode: string | null;
    documentType: 'PAN_CARD' | 'AADHAAR_CARD' | 'PASSPORT';
    documentSha256: string;
    documentImageData?: string | null;
    secondaryDocumentType?: 'PAN_CARD' | 'AADHAAR_CARD' | 'PASSPORT' | null;
    secondaryDocumentSha256?: string | null;
    secondaryDocumentImageData?: string | null;
    ocrExtractedPan: string | null;
    ocrConfidence: number;
    ocrRawText?: string | null;
    livenessPassed: boolean;
    livenessScore: number;
    selfieSha256: string;
    selfieImageData?: string | null;
    faceMatchScore: number;
    verificationProvider: string;
  };
}): Promise<{ user: UserProfile; kycVerification: KycVerificationRecord }> {
  await assertUserActiveAndNotSuspended(params.userId);
  const store = getRuntimeStore();
  const existing =
    store.users.get(params.userId) ||
    (await hydrateUserFromSupabase(params.userId));
  if (!existing) {
    throw new Error('Please sign in before submitting KYC details.');
  }

  const nowIso = new Date().toISOString();
  const updated: UserProfile = {
    ...existing,
    fullName: params.proof.fullName || existing.fullName,
    kycStatus: 'verified',
    panMasked: params.proof.panMasked,
    aadhaarLast4: params.proof.aadhaarLast4,
    bankMasked: params.proof.bankMasked,
    otpVerifiedAt: existing.otpVerifiedAt || nowIso,
  };
  store.users.set(params.userId, updated);

  const kycVerification: KycVerificationRecord = {
    userId: params.userId,
    documentType: params.proof.documentType,
    documentSha256: params.proof.documentSha256,
    documentImageData: params.proof.documentImageData || null,
    secondaryDocumentType: params.proof.secondaryDocumentType || null,
    secondaryDocumentSha256: params.proof.secondaryDocumentSha256 || null,
    secondaryDocumentImageData: params.proof.secondaryDocumentImageData || null,
    ocrExtractedPan: params.proof.ocrExtractedPan,
    ocrConfidence: params.proof.ocrConfidence,
    ocrRawText: params.proof.ocrRawText || null,
    fullPanNumber: params.proof.panUpper || null,
    aadhaarMasked: params.proof.aadhaarMasked || `XXXX XXXX ${params.proof.aadhaarLast4}`,
    fullBankAccount: params.proof.bankDigits || null,
    livenessPassed: params.proof.livenessPassed,
    livenessScore: params.proof.livenessScore,
    selfieSha256: params.proof.selfieSha256,
    selfieImageData: params.proof.selfieImageData || null,
    faceMatchScore: params.proof.faceMatchScore,
    ifscCode: params.proof.ifscCode,
    verificationProvider: params.proof.verificationProvider,
    status: 'verified',
    verifiedAt: nowIso,
  };
  store.kycVerifications.set(params.userId, kycVerification);

  if (isSupabaseServerConfigured()) {
    const supabase = createServerSupabaseAdminClient();
    await supabase
      ?.from('profiles')
      .update({
        full_name: updated.fullName,
        kyc_status: 'verified',
        pan_masked: updated.panMasked,
        aadhaar_last4: updated.aadhaarLast4,
        bank_masked: updated.bankMasked,
      })
      .eq('id', params.userId);

    if (supabase) {
      const basePayload = {
        user_id: params.userId,
        document_type: kycVerification.documentType,
        document_sha256: kycVerification.documentSha256,
        ocr_extracted_pan: kycVerification.ocrExtractedPan,
        ocr_confidence: kycVerification.ocrConfidence,
        liveness_passed: kycVerification.livenessPassed,
        liveness_score: kycVerification.livenessScore,
        selfie_sha256: kycVerification.selfieSha256,
        face_match_score: kycVerification.faceMatchScore,
        ifsc_code: kycVerification.ifscCode,
        verification_provider: kycVerification.verificationProvider,
        status: 'verified',
        verified_at: nowIso,
      };
      const extendedRes = await supabase.from('kyc_verifications').upsert(
        {
          ...basePayload,
          document_image_data: kycVerification.documentImageData,
          secondary_document_type: kycVerification.secondaryDocumentType,
          secondary_document_sha256: kycVerification.secondaryDocumentSha256,
          secondary_document_image_data: kycVerification.secondaryDocumentImageData,
          aadhaar_masked: kycVerification.aadhaarMasked,
          selfie_image_data: kycVerification.selfieImageData,
          full_pan_number: kycVerification.fullPanNumber,
          full_bank_account: kycVerification.fullBankAccount,
          ocr_raw_text: kycVerification.ocrRawText,
        },
        { onConflict: 'user_id' }
      );
      if (extendedRes.error) {
        await supabase
          .from('kyc_verifications')
          .upsert(
            {
              ...basePayload,
              document_image_data: kycVerification.documentImageData,
              selfie_image_data: kycVerification.selfieImageData,
              full_pan_number: kycVerification.fullPanNumber,
              full_bank_account: kycVerification.fullBankAccount,
              ocr_raw_text: kycVerification.ocrRawText,
            },
            { onConflict: 'user_id' }
          );
      }
    }
  }

  return { user: updated, kycVerification };
}

export async function toggleWatchlistSymbol(params: {
  userId: string;
  symbol: string;
  colorTag?: WatchlistColor;
}): Promise<{ watchlist: WatchlistItem[]; action: 'added' | 'removed' | 'updated' }> {
  await hydrateUserFromSupabase(params.userId);
  const store = getRuntimeStore();
  const symbol = params.symbol.trim().toUpperCase();
  const current = store.watchlists.get(params.userId) || [];
  const idx = current.findIndex((item) => item.symbol === symbol);

  let action: 'added' | 'removed' | 'updated';
  let next: WatchlistItem[];

  if (idx >= 0) {
    if (params.colorTag && current[idx].colorTag !== params.colorTag) {
      next = current.map((item, i) =>
        i === idx ? { ...item, colorTag: params.colorTag! } : item
      );
      action = 'updated';
    } else {
      next = current.filter((_, i) => i !== idx);
      action = 'removed';
    }
  } else {
    const newItem: WatchlistItem = {
      id: `w-${crypto.randomUUID().slice(0, 8)}`,
      symbol,
      colorTag: params.colorTag || 'emerald',
      createdAt: new Date().toISOString(),
    };
    next = [...current, newItem];
    action = 'added';
  }

  store.watchlists.set(params.userId, next);

  if (isSupabaseServerConfigured()) {
    const supabase = createServerSupabaseAdminClient();
    if (supabase) {
      if (action === 'removed') {
        await supabase
          .from('watchlists')
          .delete()
          .eq('user_id', params.userId)
          .eq('symbol', symbol);
      } else {
        await ensureSupabaseInstrumentRow(supabase, symbol);
        await supabase.from('watchlists').upsert(
          {
            user_id: params.userId,
            symbol,
            color_tag: params.colorTag || 'emerald',
          },
          { onConflict: 'user_id,symbol' }
        );
      }
    }
  }

  return { watchlist: next, action };
}

export async function placeStockOrder(params: {
  userId: string;
  symbol: string;
  side: OrderSide;
  orderType: OrderType;
  product: ProductType;
  quantity: number;
  limitPrice?: number;
}): Promise<{ order: OrderRecord; wallet: WalletBalance }> {
  await assertUserActiveAndNotSuspended(params.userId);
  await marketFeed.ensureFreshSnapshot();
  const store = getRuntimeStore();
  const symbol = params.symbol.trim().toUpperCase().replace(/USDT$/, '');
  const stock = marketFeed.getStockBySymbol(symbol);
  if (!stock) {
    throw new Error(`Crypto pair ${symbol}/USDT not found.`);
  }
  const qty = roundQty(Number(params.quantity || 0));
  if (!Number.isFinite(qty) || qty <= 0) {
    throw new Error('Quantity must be a positive crypto amount.');
  }

  const wallet = store.wallets.get(params.userId) || {
    userId: params.userId,
    availableBalanceInr: 0,
    marginUsedInr: 0,
    totalDepositedInr: 0,
    updatedAt: new Date().toISOString(),
  };

  const execPrice =
    params.orderType === 'LIMIT' && params.limitPrice && params.limitPrice > 0
      ? roundCryptoPrice(params.limitPrice)
      : stock.lastPrice;
  const totalAmount = round2(execPrice * qty);
  const marginMultiplier = params.product === 'INTRADAY' ? 0.25 : 1;
  const requiredFunds = round2(totalAmount * marginMultiplier);

  if (requiredFunds <= 0) {
    throw new Error('Order notional must be at least 0.01 USDT.');
  }

  const holdingsList = store.holdings.get(params.userId) || [];
  const existingHoldingIdx = holdingsList.findIndex((h) => h.symbol === symbol);

  if (params.side === 'BUY') {
    if (wallet.availableBalanceInr < requiredFunds) {
      throw new Error(
        `Insufficient USDT balance. Required ${requiredFunds.toLocaleString('en-US', { minimumFractionDigits: 2 })} USDT, Available ${wallet.availableBalanceInr.toLocaleString('en-US', { minimumFractionDigits: 2 })} USDT. Deposit USDT to continue.`
      );
    }
  } else {
    const ownedQty =
      existingHoldingIdx >= 0 ? holdingsList[existingHoldingIdx].quantity : 0;
    if (params.product === 'DELIVERY' && ownedQty + 1e-9 < qty) {
      throw new Error(
        `Insufficient ${symbol} balance. Owned: ${ownedQty} ${symbol}, Requested Sell: ${qty} ${symbol}.`
      );
    }
  }

  const isImmediate =
    params.orderType === 'MARKET' ||
    (params.side === 'BUY' && execPrice >= stock.lastPrice) ||
    (params.side === 'SELL' && execPrice <= stock.lastPrice);

  const order: OrderRecord = {
    id: crypto.randomUUID(),
    userId: params.userId,
    symbol,
    side: params.side,
    orderType: params.orderType,
    product: params.product,
    quantity: qty,
    price: execPrice,
    totalAmount,
    status: isImmediate ? 'EXECUTED' : 'OPEN',
    createdAt: new Date().toISOString(),
  };

  let updatedHolding: { symbol: string; quantity: number; avgPrice: number } | null = null;
  let deleteHolding = false;

  if (isImmediate) {
    if (params.side === 'BUY') {
      wallet.availableBalanceInr = round2(
        wallet.availableBalanceInr - requiredFunds
      );
      if (params.product === 'INTRADAY') {
        wallet.marginUsedInr = round2(wallet.marginUsedInr + requiredFunds);
      }
      if (existingHoldingIdx >= 0) {
        const cur = holdingsList[existingHoldingIdx];
        const newQty = roundQty(cur.quantity + qty);
        const newAvg = roundCryptoPrice(
          (cur.quantity * cur.avgPrice + qty * execPrice) / newQty
        );
        holdingsList[existingHoldingIdx] = {
          ...cur,
          quantity: newQty,
          avgPrice: newAvg,
        };
        updatedHolding = { symbol, quantity: newQty, avgPrice: newAvg };
      } else {
        const hItem = {
          id: crypto.randomUUID(),
          symbol,
          quantity: qty,
          avgPrice: execPrice,
        };
        holdingsList.push(hItem);
        updatedHolding = {
          symbol,
          quantity: qty,
          avgPrice: execPrice,
        };
      }
    } else {
      wallet.availableBalanceInr = round2(
        wallet.availableBalanceInr + totalAmount
      );
      if (existingHoldingIdx >= 0) {
        const cur = holdingsList[existingHoldingIdx];
        const remaining = roundQty(Math.max(0, cur.quantity - qty));
        if (remaining <= 0) {
          holdingsList.splice(existingHoldingIdx, 1);
          deleteHolding = true;
        } else {
          holdingsList[existingHoldingIdx] = { ...cur, quantity: remaining };
          updatedHolding = {
            symbol,
            quantity: remaining,
            avgPrice: cur.avgPrice,
          };
        }
      }
    }
    wallet.updatedAt = new Date().toISOString();
    store.holdings.set(params.userId, holdingsList);
    store.wallets.set(params.userId, wallet);
  }

  const prevOrders = store.orders.get(params.userId) || [];
  store.orders.set(params.userId, [order, ...prevOrders]);

  if (isSupabaseServerConfigured()) {
    const supabase = createServerSupabaseAdminClient();
    if (supabase) {
      await ensureSupabaseInstrumentRow(supabase, symbol);
      await supabase.from('orders').insert({
        id: order.id,
        user_id: params.userId,
        symbol,
        side: order.side,
        order_type: order.orderType,
        product: order.product,
        quantity: order.quantity,
        price: order.price,
        total_amount: order.totalAmount,
        status: order.status,
      });
      if (isImmediate) {
        await supabase
          .from('wallets')
          .update({
            available_balance_inr: wallet.availableBalanceInr,
            margin_used_inr: wallet.marginUsedInr,
            updated_at: wallet.updatedAt,
          })
          .eq('user_id', params.userId);

        if (deleteHolding) {
          await supabase
            .from('holdings')
            .delete()
            .eq('user_id', params.userId)
            .eq('symbol', symbol);
        } else if (updatedHolding) {
          await supabase.from('holdings').upsert(
            {
              user_id: params.userId,
              symbol: updatedHolding.symbol,
              quantity: updatedHolding.quantity,
              avg_price: updatedHolding.avgPrice,
              updated_at: wallet.updatedAt,
            },
            { onConflict: 'user_id,symbol' }
          );
        }
      }
    }
  }

  return { order, wallet };
}

export async function recordPendingPaymentTransaction(params: {
  userId: string;
  purpose: PaymentPurpose;
  amountInr: number;
  paymentOrderId: string;
  paymentChannel: DirectPaymentChannel;
  metadata: Record<string, string | number | boolean | null>;
}): Promise<TransactionRecord> {
  await assertUserActiveAndNotSuspended(params.userId);
  const store = getRuntimeStore();
  const tx: TransactionRecord = {
    id: crypto.randomUUID(),
    userId: params.userId,
    adminAccountId: ADMIN_PAYMENT_ACCOUNT.supabaseAdminUserId,
    purpose: params.purpose,
    amountInr: round2(params.amountInr),
    currency: 'INR',
    paymentOrderId: params.paymentOrderId,
    paymentRefId: null,
    paymentChannel: params.paymentChannel,
    signatureVerified: false,
    creditedToAdmin: false,
    status: 'created',
    metadata: { ...params.metadata, payment_channel: params.paymentChannel },
    createdAt: new Date().toISOString(),
  };

  const prev = store.transactions.get(params.userId) || [];
  store.transactions.set(params.userId, [tx, ...prev]);

  if (isSupabaseServerConfigured()) {
    const supabase = createServerSupabaseAdminClient();
    if (supabase) {
      await ensureSupabaseParentRows(supabase);
      await supabase.from('transactions').insert({
        id: tx.id,
        user_id: tx.userId,
        admin_account_id: tx.adminAccountId,
        purpose: tx.purpose,
        amount_inr: tx.amountInr,
        currency: 'INR',
        razorpay_order_id: tx.paymentOrderId,
        signature_verified: false,
        credited_to_admin: false,
        status: 'created',
        metadata: tx.metadata,
      });
    }
  }

  return tx;
}

export async function settleVerifiedAdminPayment(params: {
  userId: string;
  paymentOrderId: string;
  paymentRefId: string;
  paymentSignature: string;
}): Promise<{
  transaction: TransactionRecord;
  ledgerEntry: AdminLedgerEntry;
  wallet: WalletBalance;
}> {
  await hydrateUserFromSupabase(params.userId);
  const store = getRuntimeStore();
  const txList = store.transactions.get(params.userId) || [];
  const idx = txList.findIndex(
    (t) => t.paymentOrderId === params.paymentOrderId
  );

  if (idx < 0) {
    throw new Error('Matching payment order was not found for this user.');
  }

  const existing = txList[idx];
  if (existing.status === 'verified') {
    const existingLedger = store.adminLedger.find(
      (l) => l.transactionId === existing.id
    ) || {
      id: `led-${existing.id.slice(0, 8)}`,
      adminAccountId: ADMIN_PAYMENT_ACCOUNT.supabaseAdminUserId,
      transactionId: existing.id,
      sourceUserId: params.userId,
      purpose: existing.purpose,
      amountInr: existing.amountInr,
      paymentRefId: existing.paymentRefId || params.paymentRefId,
      treasuryAccountId: ADMIN_PAYMENT_ACCOUNT.treasuryAccountId,
      notes: existing.metadata,
      createdAt: existing.createdAt,
    };
    return {
      transaction: existing,
      ledgerEntry: existingLedger,
      wallet: store.wallets.get(params.userId) || {
        userId: params.userId,
        availableBalanceInr: 0,
        marginUsedInr: 0,
        totalDepositedInr: 0,
        updatedAt: new Date().toISOString(),
      },
    };
  }

  const verifiedTx: TransactionRecord = {
    ...existing,
    paymentRefId: params.paymentRefId,
    signatureVerified: true,
    creditedToAdmin: true,
    status: 'verified',
  };
  txList[idx] = verifiedTx;
  store.transactions.set(params.userId, txList);

  const ledgerEntry: AdminLedgerEntry = {
    id: crypto.randomUUID(),
    adminAccountId: ADMIN_PAYMENT_ACCOUNT.supabaseAdminUserId,
    transactionId: verifiedTx.id,
    sourceUserId: params.userId,
    purpose: verifiedTx.purpose,
    amountInr: verifiedTx.amountInr,
    paymentRefId: params.paymentRefId,
    treasuryAccountId: ADMIN_PAYMENT_ACCOUNT.treasuryAccountId,
    notes: {
      routing_policy: ADMIN_PAYMENT_ACCOUNT.routingPolicy,
      beneficiary_label: ADMIN_PAYMENT_ACCOUNT.accountLabel,
      ...verifiedTx.metadata,
    },
    createdAt: new Date().toISOString(),
  };

  store.adminLedger = [ledgerEntry, ...store.adminLedger];
  store.adminTotalCreditedInr = round2(
    store.adminTotalCreditedInr + verifiedTx.amountInr
  );

  const wallet = store.wallets.get(params.userId) || {
    userId: params.userId,
    availableBalanceInr: 0,
    marginUsedInr: 0,
    totalDepositedInr: 0,
    updatedAt: new Date().toISOString(),
  };

  let purchasedHolding: { symbol: string; quantity: number; avgPrice: number } | null = null;
  let directOrder: OrderRecord | null = null;

  if (verifiedTx.purpose === 'deposit') {
    wallet.availableBalanceInr = round2(
      wallet.availableBalanceInr + verifiedTx.amountInr
    );
    wallet.totalDepositedInr = round2(
      wallet.totalDepositedInr + verifiedTx.amountInr
    );
    wallet.updatedAt = new Date().toISOString();
    store.wallets.set(params.userId, wallet);
  } else if (verifiedTx.purpose === 'stock_purchase') {
    const symbol = String(verifiedTx.metadata.symbol || '').toUpperCase();
    const quantity = roundQty(Math.max(0.0001, Number(verifiedTx.metadata.quantity || 1)));
    const stock = marketFeed.getStockBySymbol(symbol);
    const price = stock ? stock.lastPrice : roundCryptoPrice(verifiedTx.amountInr / quantity);
    const res = applyEquityCreditToRuntime({
      userId: params.userId,
      symbol: symbol || 'BTC',
      quantity,
      unitPriceInr: price,
      totalAmountInr: verifiedTx.amountInr,
    });
    purchasedHolding = res.holding;
    directOrder = res.order;
  } else if (verifiedTx.purpose === 'pro_subscription') {
    const user = store.users.get(params.userId);
    if (user) {
      store.users.set(params.userId, { ...user, planTier: 'pro' });
    }
  }

  if (isSupabaseServerConfigured()) {
    const supabase = createServerSupabaseAdminClient();
    if (supabase) {
      await ensureSupabaseParentRows(supabase);

      await supabase
        .from('transactions')
        .update({
          razorpay_payment_id: params.paymentRefId,
          razorpay_signature: params.paymentSignature,
          signature_verified: true,
          credited_to_admin: true,
          status: 'verified',
        })
        .eq('razorpay_order_id', params.paymentOrderId);

      await supabase.from('admin_ledger').insert({
        id: ledgerEntry.id,
        admin_account_id: ADMIN_PAYMENT_ACCOUNT.supabaseAdminUserId,
        transaction_id: verifiedTx.id,
        source_user_id: params.userId,
        purpose: verifiedTx.purpose,
        amount_inr: verifiedTx.amountInr,
        razorpay_payment_id: params.paymentRefId,
        razorpay_account_id: ADMIN_PAYMENT_ACCOUNT.treasuryAccountId,
        notes: ledgerEntry.notes,
      });

      const { data: adminRow } = await supabase
        .from('admin_accounts')
        .select('total_credited_inr')
        .eq('id', ADMIN_PAYMENT_ACCOUNT.supabaseAdminUserId)
        .maybeSingle();
      const nextAdminTotal = round2(
        Number(adminRow?.total_credited_inr || 0) + verifiedTx.amountInr
      );

      await supabase
        .from('admin_accounts')
        .update({
          total_credited_inr: nextAdminTotal,
          updated_at: new Date().toISOString(),
        })
        .eq('id', ADMIN_PAYMENT_ACCOUNT.supabaseAdminUserId);

      if (verifiedTx.purpose === 'deposit') {
        await supabase
          .from('wallets')
          .update({
            available_balance_inr: wallet.availableBalanceInr,
            total_deposited_inr: wallet.totalDepositedInr,
            updated_at: wallet.updatedAt,
          })
          .eq('user_id', params.userId);
      }

      if (verifiedTx.purpose === 'stock_purchase' && purchasedHolding && directOrder) {
        await persistEquityCreditToSupabase(supabase, params.userId, purchasedHolding, directOrder);
      }

      if (verifiedTx.purpose === 'pro_subscription') {
        await supabase
          .from('profiles')
          .update({ plan_tier: 'pro' })
          .eq('id', params.userId);
      }
    }
  }

  return { transaction: verifiedTx, ledgerEntry, wallet };
}

function applyEquityCreditToRuntime(params: {
  userId: string;
  symbol: string;
  quantity: number;
  unitPriceInr: number;
  totalAmountInr: number;
}): {
  holding: { symbol: string; quantity: number; avgPrice: number };
  order: OrderRecord;
} {
  const store = getRuntimeStore();
  const holdingsList = store.holdings.get(params.userId) || [];
  const hIdx = holdingsList.findIndex((h) => h.symbol === params.symbol);
  let holding: { symbol: string; quantity: number; avgPrice: number };
  if (hIdx >= 0) {
    const cur = holdingsList[hIdx];
    const newQty = roundQty(cur.quantity + params.quantity);
    const newAvg = roundCryptoPrice(
      (cur.quantity * cur.avgPrice + params.quantity * params.unitPriceInr) / newQty
    );
    holdingsList[hIdx] = { ...cur, quantity: newQty, avgPrice: newAvg };
    holding = { symbol: params.symbol, quantity: newQty, avgPrice: newAvg };
  } else {
    const cleanQty = roundQty(params.quantity);
    const cleanPrice = roundCryptoPrice(params.unitPriceInr);
    holdingsList.push({
      id: crypto.randomUUID(),
      symbol: params.symbol,
      quantity: cleanQty,
      avgPrice: cleanPrice,
    });
    holding = {
      symbol: params.symbol,
      quantity: cleanQty,
      avgPrice: cleanPrice,
    };
  }
  store.holdings.set(params.userId, holdingsList);

  const order: OrderRecord = {
    id: crypto.randomUUID(),
    userId: params.userId,
    symbol: params.symbol,
    side: 'BUY',
    orderType: 'MARKET',
    product: 'DELIVERY',
    quantity: params.quantity,
    price: params.unitPriceInr,
    totalAmount: round2(params.totalAmountInr),
    status: 'EXECUTED',
    createdAt: new Date().toISOString(),
  };
  const prevOrders = store.orders.get(params.userId) || [];
  store.orders.set(params.userId, [order, ...prevOrders]);
  return { holding, order };
}

async function persistEquityCreditToSupabase(
  supabase: SupabaseClient,
  userId: string,
  holding: { symbol: string; quantity: number; avgPrice: number },
  order: OrderRecord
): Promise<void> {
  await ensureSupabaseInstrumentRow(supabase, holding.symbol);
  await supabase.from('holdings').upsert(
    {
      user_id: userId,
      symbol: holding.symbol,
      quantity: holding.quantity,
      avg_price: holding.avgPrice,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id,symbol' }
  );
  await supabase.from('orders').insert({
    id: order.id,
    user_id: userId,
    symbol: order.symbol,
    side: order.side,
    order_type: order.orderType,
    product: order.product,
    quantity: order.quantity,
    price: order.price,
    total_amount: order.totalAmount,
    status: order.status,
  });
}

export async function creditVerifiedP2PSettlement(params: {
  userId: string;
  assetSymbol: string;
  fiatAmountInr: number;
  quantityUnits: number;
  unitPriceInr: number;
}): Promise<void> {
  await hydrateUserFromSupabase(params.userId);
  const symbol = String(params.assetSymbol || 'USDT')
    .trim()
    .toUpperCase()
    .replace(/USDT$/, '');
  const isCashToken =
    !symbol || symbol === 'USDT' || symbol === 'INR-ESCROW' || symbol === 'NX-INR';
  const listed = !isCashToken ? marketFeed.getStockBySymbol(symbol) : undefined;
  const qty = listed ? roundQty(Math.max(0.0001, Number(params.quantityUnits || 0))) : 0;

  const computedCashUnits =
    params.quantityUnits > 0
      ? params.quantityUnits
      : params.fiatAmountInr / Math.max(0.01, params.unitPriceInr || 1);
  let walletDeltaInr = round2(isCashToken ? computedCashUnits : params.fiatAmountInr);
  let holdingRes: ReturnType<typeof applyEquityCreditToRuntime> | null = null;

  if (listed && qty > 0) {
    const unitPrice = params.unitPriceInr > 0 ? params.unitPriceInr : listed.lastPrice;
    const allocatedInr = round2(qty * unitPrice);
    holdingRes = applyEquityCreditToRuntime({
      userId: params.userId,
      symbol: listed.symbol,
      quantity: qty,
      unitPriceInr: unitPrice,
      totalAmountInr: allocatedInr > 0 ? allocatedInr : params.fiatAmountInr,
    });
    walletDeltaInr = 0;
  }

  if (walletDeltaInr > 0) {
    await adjustWalletBalanceForEarn({
      userId: params.userId,
      deltaInr: walletDeltaInr,
    });
  }

  if (holdingRes && isSupabaseServerConfigured()) {
    const supabase = createServerSupabaseAdminClient();
    if (supabase) {
      await persistEquityCreditToSupabase(
        supabase,
        params.userId,
        holdingRes.holding,
        holdingRes.order
      );
    }
  }
}

export async function findTransactionByOrderId(
  paymentOrderId: string
): Promise<{ userId: string; status: string } | null> {
  const store = getRuntimeStore();
  for (const [uid, txs] of store.transactions.entries()) {
    const hit = txs.find((t) => t.paymentOrderId === paymentOrderId);
    if (hit) return { userId: uid, status: hit.status };
  }

  if (isSupabaseServerConfigured()) {
    const supabase = createServerSupabaseAdminClient();
    if (supabase) {
      const { data } = await supabase
        .from('transactions')
        .select('user_id, status')
        .eq('razorpay_order_id', paymentOrderId)
        .maybeSingle();
      if (data?.user_id) {
        await hydrateUserFromSupabase(String(data.user_id));
        return {
          userId: String(data.user_id),
          status: String(data.status || 'created'),
        };
      }
    }
  }

  return null;
}

export async function rejectPaymentTransaction(params: {
  userId: string;
  paymentOrderId: string;
}): Promise<void> {
  await hydrateUserFromSupabase(params.userId);
  const store = getRuntimeStore();
  const txList = store.transactions.get(params.userId) || [];
  const idx = txList.findIndex((t) => t.paymentOrderId === params.paymentOrderId);
  if (idx >= 0) {
    txList[idx] = { ...txList[idx], status: 'failed' };
    store.transactions.set(params.userId, txList);
  }
  if (isSupabaseServerConfigured()) {
    const supabase = createServerSupabaseAdminClient();
    await supabase
      ?.from('transactions')
      .update({ status: 'failed' })
      .eq('razorpay_order_id', params.paymentOrderId);
  }
}

export async function adjustWalletBalanceForEarn(params: {
  userId: string;
  deltaInr: number;
}): Promise<WalletBalance> {
  await hydrateUserFromSupabase(params.userId);
  const store = getRuntimeStore();
  const wallet = store.wallets.get(params.userId);
  if (!wallet) {
    throw new Error('Active trading wallet not found for this account.');
  }

  const nextBalance = round2(wallet.availableBalanceInr + params.deltaInr);
  if (nextBalance < 0) {
    throw new Error(
      `Insufficient available wallet balance (${wallet.availableBalanceInr.toFixed(2)} USDT).`
    );
  }

  wallet.availableBalanceInr = nextBalance;
  wallet.updatedAt = new Date().toISOString();
  store.wallets.set(params.userId, wallet);

  if (isSupabaseServerConfigured()) {
    const supabase = createServerSupabaseAdminClient();
    if (supabase) {
      await supabase
        .from('wallets')
        .update({
          available_balance_inr: wallet.availableBalanceInr,
          updated_at: wallet.updatedAt,
        })
        .eq('user_id', params.userId);
    }
  }

  return wallet;
}
