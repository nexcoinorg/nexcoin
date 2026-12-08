import type { AdminAccountSummary, PaymentPurpose } from '@/types/trading';

/**
 * Single Administrator Treasury Configuration
 * -----------------------------------------------------------------------------
 * Every direct Card (Visa/Mastercard), UPI, and Bank Transfer deposit routes
 * exclusively to this platform treasury beneficiary before admin verification
 * and user wallet settlement.
 */
function maskBankAccount(accountNumber: string, fallbackLabel: string): string {
  const digits = accountNumber.replace(/\s+/g, '');
  if (digits.length >= 4) {
    return `XXXX XXXX ${digits.slice(-4)}`;
  }
  return fallbackLabel || 'Treasury Account';
}

const rawUpi = (process.env.ADMIN_BENEFICIARY_UPI || '').trim();
const rawBank = (process.env.ADMIN_BENEFICIARY_BANK || '').trim();
const rawAcc = (process.env.ADMIN_BENEFICIARY_ACCOUNT_NO || '').trim();
const rawIfsc = (process.env.ADMIN_BENEFICIARY_IFSC || '').trim().toUpperCase();

export const ADMIN_PAYMENT_ACCOUNT = {
  supabaseAdminUserId:
    process.env.ADMIN_SUPABASE_USER_ID || '00000000-0000-0000-0000-000000000001',

  accountLabel:
    process.env.ADMIN_BENEFICIARY_NAME || 'NexCoin Master Treasury',

  ownerName: 'Platform Administrator',

  email: (process.env.ADMIN_BENEFICIARY_EMAIL || 'treasury@nexcoin.in').trim(),

  treasuryAccountId:
    process.env.ADMIN_ACCOUNT_ID || 'NX_ADMIN_TREASURY_01',

  upiId: rawUpi,

  bankName: rawBank,
  accountNumber: rawAcc,
  ifscCode: rawIfsc,

  settlementAccountMasked: maskBankAccount(rawAcc, rawUpi),
  routingPolicy: 'SINGLE_ADMIN_BENEFICIARY' as const,
  allowThirdPartySplits: false as const,
} as const;

export function getPublicAdminAccountSummary(
  totalCreditedInr = 0,
  redactPaymentDetails = false
): AdminAccountSummary {
  return {
    id: ADMIN_PAYMENT_ACCOUNT.supabaseAdminUserId,
    accountLabel: ADMIN_PAYMENT_ACCOUNT.accountLabel,
    ownerName: ADMIN_PAYMENT_ACCOUNT.ownerName,
    email: redactPaymentDetails ? '' : ADMIN_PAYMENT_ACCOUNT.email,
    treasuryAccountId: ADMIN_PAYMENT_ACCOUNT.treasuryAccountId,
    upiId: redactPaymentDetails ? '' : ADMIN_PAYMENT_ACCOUNT.upiId,
    bankName: redactPaymentDetails ? '' : ADMIN_PAYMENT_ACCOUNT.bankName,
    accountNumber: redactPaymentDetails ? '' : ADMIN_PAYMENT_ACCOUNT.accountNumber,
    ifscCode: redactPaymentDetails ? '' : ADMIN_PAYMENT_ACCOUNT.ifscCode,
    settlementAccountMasked: redactPaymentDetails
      ? ''
      : ADMIN_PAYMENT_ACCOUNT.settlementAccountMasked,
    routingPolicy: ADMIN_PAYMENT_ACCOUNT.routingPolicy,
    totalCreditedInr,
  };
}

export function buildAdminRoutingNotes(
  purpose: PaymentPurpose,
  userId: string,
  extra: Record<string, string | number | boolean> = {}
): Record<string, string | number | boolean> {
  return {
    routing_policy: ADMIN_PAYMENT_ACCOUNT.routingPolicy,
    allow_third_party_splits: ADMIN_PAYMENT_ACCOUNT.allowThirdPartySplits,
    beneficiary_admin_id: ADMIN_PAYMENT_ACCOUNT.supabaseAdminUserId,
    beneficiary_treasury_account: ADMIN_PAYMENT_ACCOUNT.treasuryAccountId,
    beneficiary_label: ADMIN_PAYMENT_ACCOUNT.accountLabel,
    beneficiary_upi: ADMIN_PAYMENT_ACCOUNT.upiId,
    source_user_id: userId,
    purpose,
    ...extra,
  };
}
