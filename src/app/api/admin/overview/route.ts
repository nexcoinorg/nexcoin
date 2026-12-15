import { NextResponse } from 'next/server';
import { getAuthenticatedAdminEmail } from '@/lib/admin-auth';
import {
  adminApproveOrRejectPayment,
  adminDeleteTransaction,
  adminGetFullPlatformData,
  adminReplySupportTicket,
  adminSendP2PChatMessage,
  adminUpdateSupportStatus,
  adminUpdateUserControl,
  adminUpdateWithdrawalStatus,
  deleteAdminP2POrder,
  seedDummyIndianP2PSellers,
  updateUserP2POrder,
  updateWithdrawLimits,
} from '@/lib/admin-store';
import {
  createAdminP2PMerchant,
  updateAdminP2PMerchant,
} from '@/lib/post-kyc-store';
import type { KycStatus, P2PPaymentMethod } from '@/types/trading';

export async function GET() {
  const adminEmail = await getAuthenticatedAdminEmail();
  if (!adminEmail) {
    return NextResponse.json(
      { error: 'Admin authentication required.' },
      { status: 401 }
    );
  }

  const data = await adminGetFullPlatformData();
  return NextResponse.json(
    { adminEmail, ...data },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function POST(request: Request) {
  const adminEmail = await getAuthenticatedAdminEmail();
  if (!adminEmail) {
    return NextResponse.json(
      { error: 'Admin authentication required.' },
      { status: 401 }
    );
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const action = String(body.action || '');

    if (action === 'add_p2p_merchant') {
      await createAdminP2PMerchant({
        merchantName: String(body.merchantName || ''),
        fullName: String(body.fullName || ''),
        upiId: String(body.upiId || ''),
        phone: String(body.phone || ''),
        bankName: String(body.bankName || ''),
        accountNumber: String(body.accountNumber || ''),
        ifscCode: String(body.ifscCode || ''),
        side: body.side === 'SELL' ? 'SELL' : 'BUY',
        assetSymbol: String(body.assetSymbol || 'INR-ESCROW'),
        priceInr: Number(body.priceInr || 1),
        minLimitInr: Number(body.minLimitInr || 1000),
        maxLimitInr: Number(body.maxLimitInr || 50000),
        availableUnits: Number(body.availableUnits || 100000),
        paymentMethods: Array.isArray(body.paymentMethods)
          ? (body.paymentMethods as P2PPaymentMethod[])
          : ['UPI', 'Google Pay', 'PhonePe', 'Paytm'],
        releaseMinutes: Number(body.releaseMinutes || 15),
        ordersCount:
          body.ordersCount != null ? Number(body.ordersCount) : undefined,
        completionRatePct:
          body.completionRatePct != null
            ? Number(body.completionRatePct)
            : undefined,
        isTopPick: Boolean(body.isTopPick),
        isFastRelease: body.isFastRelease !== false,
      });
    } else if (action === 'update_p2p_merchant') {
      await updateAdminP2PMerchant({
        id: String(body.id || ''),
        isActive:
          typeof body.isActive === 'boolean' ? body.isActive : undefined,
        upiId: typeof body.upiId === 'string' ? body.upiId : undefined,
        merchantName:
          typeof body.merchantName === 'string' ? body.merchantName : undefined,
        fullName:
          typeof body.fullName === 'string' ? body.fullName : undefined,
        phone: typeof body.phone === 'string' ? body.phone : undefined,
        bankName: typeof body.bankName === 'string' ? body.bankName : undefined,
        accountNumber:
          typeof body.accountNumber === 'string' ? body.accountNumber : undefined,
        ifscCode: typeof body.ifscCode === 'string' ? body.ifscCode : undefined,
        side:
          body.side === 'BUY' || body.side === 'SELL' ? body.side : undefined,
        assetSymbol:
          typeof body.assetSymbol === 'string' ? body.assetSymbol : undefined,
        priceInr: body.priceInr != null ? Number(body.priceInr) : undefined,
        minLimitInr:
          body.minLimitInr != null ? Number(body.minLimitInr) : undefined,
        maxLimitInr:
          body.maxLimitInr != null ? Number(body.maxLimitInr) : undefined,
        availableUnits:
          body.availableUnits != null ? Number(body.availableUnits) : undefined,
        paymentMethods: Array.isArray(body.paymentMethods)
          ? (body.paymentMethods as P2PPaymentMethod[])
          : undefined,
        releaseMinutes:
          body.releaseMinutes != null ? Number(body.releaseMinutes) : undefined,
        ordersCount:
          body.ordersCount != null ? Number(body.ordersCount) : undefined,
        completionRatePct:
          body.completionRatePct != null
            ? Number(body.completionRatePct)
            : undefined,
        isTopPick:
          typeof body.isTopPick === 'boolean' ? body.isTopPick : undefined,
        isFastRelease:
          typeof body.isFastRelease === 'boolean'
            ? body.isFastRelease
            : undefined,
        delete: Boolean(body.delete),
      });
    } else if (action === 'manage_p2p_order') {
      const op = String(body.operation || 'complete');
      if (op === 'delete' || op === 'clear_proof') {
        await deleteAdminP2POrder({
          userId: String(body.userId || ''),
          orderId: String(body.orderId || ''),
          proofOnly: op === 'clear_proof',
        });
      } else if (op === 'admin_chat') {
        await adminSendP2PChatMessage({
          userId: String(body.userId || ''),
          orderId: String(body.orderId || ''),
          message: String(body.message || ''),
        });
      } else {
        await updateUserP2POrder({
          userId: String(body.userId || ''),
          orderId: String(body.orderId || ''),
          action:
            op === 'cancel'
              ? 'cancel'
              : op === 'dispute'
                ? 'dispute'
                : op === 'reject_proof'
                  ? 'reject_proof'
                  : 'complete_escrow',
        });
      }
    } else if (action === 'manage_transaction') {
      if (body.operation === 'delete') {
        await adminDeleteTransaction({
          userId: String(body.userId || ''),
          paymentOrderId: String(body.paymentOrderId || ''),
        });
      } else {
        await adminApproveOrRejectPayment({
          userId: String(body.userId || ''),
          paymentOrderId: String(body.paymentOrderId || ''),
          action: body.operation === 'reject' ? 'reject' : 'approve',
        });
      }
    } else if (action === 'manage_withdrawal') {
      await adminUpdateWithdrawalStatus({
        withdrawalId: String(body.withdrawalId || ''),
        userId: String(body.userId || ''),
        status: body.status === 'FAILED' ? 'FAILED' : 'SETTLED',
      });
    } else if (action === 'update_withdraw_limit') {
      await updateWithdrawLimits({
        minWithdrawUsdt: Number(body.minWithdrawUsdt || 0),
        maxWithdrawUsdt:
          body.maxWithdrawUsdt != null ? Number(body.maxWithdrawUsdt) : undefined,
      });
    } else if (action === 'seed_indian_p2p_sellers') {
      await seedDummyIndianP2PSellers();
    } else if (action === 'manage_user') {
      await adminUpdateUserControl({
        userId: String(body.userId || ''),
        kycStatus: body.kycStatus as KycStatus | undefined,
        planTier:
          body.planTier === 'pro' || body.planTier === 'free'
            ? body.planTier
            : undefined,
        isSuspended:
          typeof body.isSuspended === 'boolean' ? body.isSuspended : undefined,
        walletAdjustmentInr:
          body.walletAdjustmentInr != null
            ? Number(body.walletAdjustmentInr)
            : undefined,
      });
    } else if (action === 'reply_support') {
      await adminReplySupportTicket({
        userId: String(body.userId || ''),
        adminEmail,
        text: String(body.message || ''),
      });
    } else if (action === 'resolve_support') {
      await adminUpdateSupportStatus({
        userId: String(body.userId || ''),
        status:
          body.status === 'OPEN'
            ? 'OPEN'
            : body.status === 'REPLIED'
              ? 'REPLIED'
              : 'RESOLVED',
      });
    } else {
      return NextResponse.json(
        { error: `Unknown admin action: ${action}` },
        { status: 400 }
      );
    }

    const updated = await adminGetFullPlatformData();
    return NextResponse.json({ success: true, adminEmail, ...updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Admin operation failed.' },
      { status: 400 }
    );
  }
}
