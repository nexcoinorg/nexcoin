import crypto from 'crypto';
import {
  ADMIN_PAYMENT_ACCOUNT,
  getPublicAdminAccountSummary,
} from '@/config/admin-account';
import {
  adminSendP2PChatMessage,
  adminUpdateWithdrawalStatus,
  deleteAdminP2POrder,
  getWithdrawLimits,
  listAllP2POrdersForAdmin,
  listAllWithdrawalsForAdmin,
  listP2PMerchants,
  seedDummyIndianP2PSellers,
  updateUserP2POrder,
  updateWithdrawLimits,
} from '@/lib/post-kyc-store';
import {
  adminReplySupportTicket,
  adminUpdateSupportStatus,
  listAllSupportTicketsForAdmin,
} from '@/lib/support-store';
import { signDirectPaymentReference } from '@/lib/direct-payment';
import {
  adjustWalletBalanceForEarn,
  getRuntimeStore,
  rejectPaymentTransaction,
  settleVerifiedAdminPayment,
} from '@/lib/store';
import {
  createServerSupabaseAdminClient,
  isSupabaseServerConfigured,
} from '@/lib/supabase/server';
import type {
  AdminLedgerEntry,
  DirectPaymentChannel,
  KycStatus,
  KycVerificationRecord,
  OrderRecord,
  TransactionRecord,
  UserProfile,
  WalletBalance,
} from '@/types/trading';

export interface AdminUserFullBundle {
  user: UserProfile;
  wallet: WalletBalance;
  kyc: KycVerificationRecord | null;
  holdingsCount: number;
  ordersCount: number;
  transactionsCount: number;
}

function parseChannel(meta: Record<string, unknown> | null | undefined): DirectPaymentChannel {
  const ch = String(meta?.payment_channel || meta?.channel || 'UPI').toUpperCase();
  if (ch === 'CARD_VISA') return 'CARD_VISA';
  if (ch === 'CARD_MASTERCARD') return 'CARD_MASTERCARD';
  if (ch === 'BANK_TRANSFER') return 'BANK_TRANSFER';
  return 'UPI';
}

export async function adminGetFullPlatformData() {
  const store = getRuntimeStore();
  const [merchants, p2pOrders, withdrawals, supportTickets, withdrawLimits] =
    await Promise.all([
      listP2PMerchants(true),
      listAllP2POrdersForAdmin(),
      listAllWithdrawalsForAdmin(),
      listAllSupportTicketsForAdmin(),
      getWithdrawLimits(),
    ]);

  if (isSupabaseServerConfigured()) {
    const supabase = createServerSupabaseAdminClient();
    if (supabase) {
      const [
        { data: profiles },
        { data: wallets },
        { data: kycs },
        { data: holdings },
        { data: orders },
        { data: txs },
        { data: ledger },
        { data: adminAcc },
      ] = await Promise.all([
        supabase.from('profiles').select('*').order('created_at', { ascending: false }),
        supabase.from('wallets').select('*'),
        supabase.from('kyc_verifications').select('*'),
        supabase.from('holdings').select('*'),
        supabase.from('orders').select('*').order('created_at', { ascending: false }).limit(200),
        supabase.from('transactions').select('*').order('created_at', { ascending: false }).limit(200),
        supabase.from('admin_ledger').select('*').order('created_at', { ascending: false }).limit(200),
        supabase
          .from('admin_accounts')
          .select('*')
          .eq('id', ADMIN_PAYMENT_ACCOUNT.supabaseAdminUserId)
          .maybeSingle(),
      ]);

      if (profiles) {
        const walletMap = new Map(
          (wallets || []).map((w) => [
            String(w.user_id),
            {
              userId: String(w.user_id),
              availableBalanceInr: Number(w.available_balance_inr || 0),
              marginUsedInr: Number(w.margin_used_inr || 0),
              totalDepositedInr: Number(w.total_deposited_inr || 0),
              updatedAt: String(w.updated_at || new Date().toISOString()),
            } as WalletBalance,
          ])
        );

        const kycMap = new Map(
          (kycs || []).map((k) => [
            String(k.user_id),
            {
              userId: String(k.user_id),
              documentType: k.document_type,
              documentSha256: k.document_sha256,
              documentImageData: k.document_image_data || null,
              secondaryDocumentType: k.secondary_document_type || null,
              secondaryDocumentSha256: k.secondary_document_sha256 || null,
              secondaryDocumentImageData: k.secondary_document_image_data || null,
              ocrExtractedPan: k.ocr_extracted_pan || null,
              ocrConfidence: Number(k.ocr_confidence || 0),
              ocrRawText: k.ocr_raw_text || null,
              fullPanNumber: k.full_pan_number || null,
              aadhaarMasked: k.aadhaar_masked || null,
              fullBankAccount: k.full_bank_account || null,
              livenessPassed: Boolean(k.liveness_passed),
              livenessScore: Number(k.liveness_score || 0),
              selfieSha256: k.selfie_sha256,
              selfieImageData: k.selfie_image_data || null,
              faceMatchScore: Number(k.face_match_score || 0),
              ifscCode: k.ifsc_code || null,
              verificationProvider: k.verification_provider,
              status: k.status,
              verifiedAt: k.verified_at,
            } as KycVerificationRecord,
          ])
        );

        const users: AdminUserFullBundle[] = profiles.map((p) => {
          const uid = String(p.id);
          const user: UserProfile = {
            id: uid,
            email: String(p.email || ''),
            phone: String(p.phone || ''),
            fullName: String(p.full_name || 'Trader'),
            kycStatus: p.kyc_status as KycStatus,
            panMasked: p.pan_masked || null,
            aadhaarLast4: p.aadhaar_last4 || null,
            bankMasked: p.bank_masked || null,
            planTier: p.plan_tier === 'pro' ? 'pro' : 'free',
            isSuspended: Boolean(p.is_suspended),
            otpVerifiedAt: p.otp_verified_at || null,
            createdAt: String(p.created_at),
          };
          const memKyc = store.kycVerifications.get(uid);
          const dbKyc = kycMap.get(uid) || null;
          return {
            user,
            wallet: walletMap.get(uid) || {
              userId: uid,
              availableBalanceInr: 0,
              marginUsedInr: 0,
              totalDepositedInr: 0,
              updatedAt: user.createdAt,
            },
            kyc: dbKyc
              ? {
                  ...dbKyc,
                  documentImageData: dbKyc.documentImageData || memKyc?.documentImageData || null,
                  secondaryDocumentType: dbKyc.secondaryDocumentType || memKyc?.secondaryDocumentType || null,
                  secondaryDocumentSha256: dbKyc.secondaryDocumentSha256 || memKyc?.secondaryDocumentSha256 || null,
                  secondaryDocumentImageData: dbKyc.secondaryDocumentImageData || memKyc?.secondaryDocumentImageData || null,
                  aadhaarMasked: dbKyc.aadhaarMasked || memKyc?.aadhaarMasked || null,
                  selfieImageData: dbKyc.selfieImageData || memKyc?.selfieImageData || null,
                  fullPanNumber: dbKyc.fullPanNumber || memKyc?.fullPanNumber || null,
                  fullBankAccount: dbKyc.fullBankAccount || memKyc?.fullBankAccount || null,
                  ocrRawText: dbKyc.ocrRawText || memKyc?.ocrRawText || null,
                }
              : memKyc || null,
            holdingsCount: (holdings || []).filter((h) => h.user_id === uid && Number(h.quantity) > 0).length,
            ordersCount: (orders || []).filter((o) => o.user_id === uid).length,
            transactionsCount: (txs || []).filter((t) => t.user_id === uid).length,
          };
        });

        const transactions: TransactionRecord[] = (txs || []).map((t) => ({
          id: String(t.id),
          userId: String(t.user_id),
          adminAccountId: String(t.admin_account_id),
          purpose: t.purpose,
          amountInr: Number(t.amount_inr),
          currency: 'INR',
          paymentOrderId: String(t.razorpay_order_id),
          paymentRefId: t.razorpay_payment_id ? String(t.razorpay_payment_id) : null,
          paymentChannel: parseChannel(t.metadata),
          signatureVerified: Boolean(t.signature_verified),
          creditedToAdmin: Boolean(t.credited_to_admin),
          status: t.status,
          metadata: (t.metadata as Record<string, string | number | boolean | null>) || {},
          createdAt: String(t.created_at),
        }));

        const adminLedger: AdminLedgerEntry[] = (ledger || []).map((l) => ({
          id: String(l.id),
          adminAccountId: String(l.admin_account_id),
          transactionId: String(l.transaction_id),
          sourceUserId: String(l.source_user_id),
          purpose: l.purpose,
          amountInr: Number(l.amount_inr),
          paymentRefId: String(l.razorpay_payment_id),
          treasuryAccountId: String(l.razorpay_account_id),
          notes: (l.notes as Record<string, string | number | boolean | null>) || {},
          createdAt: String(l.created_at),
        }));

        const mappedOrders: OrderRecord[] = (orders || []).map((o) => ({
          id: String(o.id),
          userId: String(o.user_id),
          symbol: String(o.symbol),
          side: o.side,
          orderType: o.order_type,
          product: o.product,
          quantity: Number(o.quantity),
          price: Number(o.price),
          totalAmount: Number(o.total_amount),
          status: o.status,
          createdAt: String(o.created_at),
        }));

        const totalCredited = adminAcc
          ? Number(adminAcc.total_credited_inr || 0)
          : adminLedger.reduce((acc, row) => acc + row.amountInr, 0);

        return {
          storageMode: 'supabase' as const,
          users,
          merchants,
          p2pOrders,
          transactions,
          orders: mappedOrders,
          withdrawals,
          withdrawLimits,
          supportTickets,
          adminLedger,
          adminAccount: getPublicAdminAccountSummary(totalCredited),
        };
      }
    }
  }

  // Runtime memory fallback
  const users: AdminUserFullBundle[] = Array.from(store.users.values()).map((user) => ({
    user,
    wallet: store.wallets.get(user.id) || {
      userId: user.id,
      availableBalanceInr: 0,
      marginUsedInr: 0,
      totalDepositedInr: 0,
      updatedAt: user.createdAt,
    },
    kyc: store.kycVerifications.get(user.id) || null,
    holdingsCount: (store.holdings.get(user.id) || []).length,
    ordersCount: (store.orders.get(user.id) || []).length,
    transactionsCount: (store.transactions.get(user.id) || []).length,
  }));

  const transactions: TransactionRecord[] = [];
  for (const list of store.transactions.values()) {
    transactions.push(...list);
  }
  const orders: OrderRecord[] = [];
  for (const list of store.orders.values()) {
    orders.push(...list);
  }

  return {
    storageMode: 'memory' as const,
    users,
    merchants,
    p2pOrders,
    transactions: transactions.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    ),
    orders: orders.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    ),
    withdrawals,
    withdrawLimits,
    supportTickets,
    adminLedger: store.adminLedger,
    adminAccount: getPublicAdminAccountSummary(store.adminTotalCreditedInr),
  };
}

export async function adminApproveOrRejectPayment(params: {
  userId: string;
  paymentOrderId: string;
  action: 'approve' | 'reject';
}) {
  if (params.action === 'reject') {
    await rejectPaymentTransaction({
      userId: params.userId,
      paymentOrderId: params.paymentOrderId,
    });
    return { status: 'failed' };
  }

  const refId = `adm_settle_${crypto.randomBytes(5).toString('hex')}`;
  const sig = signDirectPaymentReference(params.paymentOrderId, refId);
  return settleVerifiedAdminPayment({
    userId: params.userId,
    paymentOrderId: params.paymentOrderId,
    paymentRefId: refId,
    paymentSignature: sig,
  });
}

export async function adminDeleteTransaction(params: {
  userId: string;
  paymentOrderId: string;
}) {
  const store = getRuntimeStore();
  if (params.userId) {
    const cur = store.transactions.get(params.userId) || [];
    store.transactions.set(
      params.userId,
      cur.filter((t) => t.paymentOrderId !== params.paymentOrderId)
    );
  }
  if (isSupabaseServerConfigured()) {
    const supabase = createServerSupabaseAdminClient();
    await supabase
      ?.from('transactions')
      .delete()
      .eq('razorpay_order_id', params.paymentOrderId);
  }
}

export async function adminUpdateUserControl(params: {
  userId: string;
  kycStatus?: KycStatus;
  planTier?: 'free' | 'pro';
  isSuspended?: boolean;
  walletAdjustmentInr?: number;
}) {
  const store = getRuntimeStore();
  const memUser = store.users.get(params.userId);
  if (memUser) {
    store.users.set(params.userId, {
      ...memUser,
      kycStatus: params.kycStatus || memUser.kycStatus,
      planTier: params.planTier || memUser.planTier,
      isSuspended:
        typeof params.isSuspended === 'boolean'
          ? params.isSuspended
          : memUser.isSuspended,
    });
  }

  if (
    typeof params.walletAdjustmentInr === 'number' &&
    params.walletAdjustmentInr !== 0
  ) {
    await adjustWalletBalanceForEarn({
      userId: params.userId,
      deltaInr: params.walletAdjustmentInr,
    });
  }

  if (isSupabaseServerConfigured()) {
    const supabase = createServerSupabaseAdminClient();
    if (supabase) {
      const updates: Record<string, string | boolean> = {};
      if (params.kycStatus) updates.kyc_status = params.kycStatus;
      if (params.planTier) updates.plan_tier = params.planTier;
      if (typeof params.isSuspended === 'boolean') {
        updates.is_suspended = params.isSuspended;
      }
      if (Object.keys(updates).length > 0) {
        const res = await supabase
          .from('profiles')
          .update(updates)
          .eq('id', params.userId);
        if (res.error && 'is_suspended' in updates) {
          delete updates.is_suspended;
          if (Object.keys(updates).length > 0) {
            await supabase.from('profiles').update(updates).eq('id', params.userId);
          }
        }
      }
    }
  }
}

export {
  adminReplySupportTicket,
  adminSendP2PChatMessage,
  adminUpdateSupportStatus,
  adminUpdateWithdrawalStatus,
  deleteAdminP2POrder,
  seedDummyIndianP2PSellers,
  updateUserP2POrder,
  updateWithdrawLimits,
};
