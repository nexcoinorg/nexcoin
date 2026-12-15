'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Ban,
  Building2,
  CheckCircle2,
  Crown,
  Eye,
  FileCheck2,
  Headphones,
  Lock,
  LogOut,
  Pencil,
  Plus,
  RefreshCw,
  Send,
  Shield,
  ShieldCheck,
  Trash2,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { formatFiatInr, formatInr } from '@/lib/format';
import type { AdminUserFullBundle } from '@/lib/admin-store';
import type {
  AdminAccountSummary,
  AdminLedgerEntry,
  KycStatus,
  OrderRecord,
  P2POffer,
  P2POrderRecord,
  P2PPaymentMethod,
  SupportTicketRecord,
  TransactionRecord,
  WithdrawalRequestRecord,
  WithdrawLimitsConfig,
} from '@/types/trading';

const ALL_METHODS: P2PPaymentMethod[] = [
  'UPI',
  'Google Pay',
  'PhonePe',
  'Paytm',
  'IMPS',
  'Bank Transfer',
];

interface AdminOverviewResponse {
  adminEmail: string;
  storageMode: 'supabase' | 'memory';
  users: AdminUserFullBundle[];
  merchants: P2POffer[];
  p2pOrders: P2POrderRecord[];
  transactions: TransactionRecord[];
  orders: OrderRecord[];
  withdrawals: WithdrawalRequestRecord[];
  withdrawLimits?: WithdrawLimitsConfig;
  supportTickets?: SupportTicketRecord[];
  adminLedger: AdminLedgerEntry[];
  adminAccount: AdminAccountSummary;
}

export default function AdminPanelPage() {
  const [authChecked, setAuthChecked] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminConfigured, setAdminConfigured] = useState(true);

  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [data, setData] = useState<AdminOverviewResponse | null>(null);
  const [activeTab, setActiveTab] = useState<
    | 'users'
    | 'support'
    | 'merchants'
    | 'p2p_orders'
    | 'transactions'
    | 'withdrawals'
    | 'ledger'
  >('users');
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);
  const [userSearch, setUserSearch] = useState('');
  const [supportDrafts, setSupportDrafts] = useState<Record<string, string>>({});
  const [p2pChatDrafts, setP2pChatDrafts] = useState<Record<string, string>>({});

  // Full User & KYC Document Inspector Drawer/Modal
  const [inspectedUserId, setInspectedUserId] = useState<string | null>(null);
  const [walletAdjInput, setWalletAdjInput] = useState<string>('100');
  const [proofPreviewUrl, setProofPreviewUrl] = useState<string | null>(null);

  // Add / Edit P2P Merchant Form
  const [editingMerchantId, setEditingMerchantId] = useState<string | null>(null);
  const [mName, setMName] = useState('');
  const [mFullName, setMFullName] = useState('');
  const [mUpiId, setMUpiId] = useState('');
  const [mPhone, setMPhone] = useState('');
  const [mBankName, setMBankName] = useState('');
  const [mAccountNo, setMAccountNo] = useState('');
  const [mIfsc, setMIfsc] = useState('');
  const [mSide, setMSide] = useState<'BUY' | 'SELL'>('BUY');
  const [mAsset, setMAsset] = useState('USDT');
  const [mPrice, setMPrice] = useState('1');
  const [mMinLimit, setMMinLimit] = useState('10');
  const [mMaxLimit, setMMaxLimit] = useState('50000');
  const [mAvailUnits, setMAvailUnits] = useState('100000');
  const [mOrdersCount, setMOrdersCount] = useState('0');
  const [mCompletionRate, setMCompletionRate] = useState('100');
  const [mMethods, setMMethods] = useState<P2PPaymentMethod[]>([
    'UPI',
    'Google Pay',
    'PhonePe',
    'Paytm',
  ]);
  const [mTopPick, setMTopPick] = useState(true);
  const [minWithdrawInput, setMinWithdrawInput] = useState('200');
  const [maxWithdrawInput, setMaxWithdrawInput] = useState('50000');
  const limitsLoadedRef = React.useRef(false);

  const loadOverview = async () => {
    const res = await fetch('/api/admin/overview', { cache: 'no-store' });
    if (res.ok) {
      const json = (await res.json()) as AdminOverviewResponse;
      setData(json);
      if (json.withdrawLimits && !limitsLoadedRef.current) {
        limitsLoadedRef.current = true;
        setMinWithdrawInput(String(json.withdrawLimits.minWithdrawUsdt));
        setMaxWithdrawInput(String(json.withdrawLimits.maxWithdrawUsdt));
      }
    }
  };

  useEffect(() => {
    const syncAdmin = () => {
      fetch('/api/admin/auth', { cache: 'no-store' })
        .then((r) => r.json())
        .then((d) => {
          setIsAdmin(Boolean(d.authenticated));
          setAdminConfigured(d.adminConfigured !== false);
          if (d.authenticated) {
            loadOverview();
          }
        })
        .finally(() => setAuthChecked(true));
    };
    syncAdmin();
    const onPageShow = () => syncAdmin();
    window.addEventListener('pageshow', onPageShow);
    return () => window.removeEventListener('pageshow', onPageShow);
  }, []);

  useEffect(() => {
    if (!isAdmin) return;
    const timer = setInterval(() => {
      loadOverview();
    }, 5000);
    return () => clearInterval(timer);
  }, [isAdmin]);

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setAuthError(null);
    try {
      const res = await fetch('/api/admin/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      const json = await res.json();
      if (!res.ok) {
        setAuthError(json.error || 'Authentication failed.');
        return;
      }
      setIsAdmin(true);
      await loadOverview();
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = async () => {
    await fetch('/api/admin/auth', { method: 'DELETE' });
    setIsAdmin(false);
    setData(null);
  };

  const runAdminAction = async (
    payload: Record<string, unknown>,
    successLabel: string
  ) => {
    setBusy(true);
    setBannerMsg(null);
    try {
      const res = await fetch('/api/admin/overview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setBannerMsg(`Error: ${json.error || 'Operation failed.'}`);
        return false;
      }
      setData(json as AdminOverviewResponse);
      setBannerMsg(successLabel);
      return true;
    } finally {
      setBusy(false);
    }
  };

  const resetMerchantForm = () => {
    setEditingMerchantId(null);
    setMName('');
    setMFullName('');
    setMUpiId('');
    setMPhone('');
    setMBankName('');
    setMAccountNo('');
    setMIfsc('');
    setMSide('BUY');
    setMAsset('USDT');
    setMPrice('1');
    setMMinLimit('10');
    setMMaxLimit('50000');
    setMAvailUnits('100000');
    setMOrdersCount('0');
    setMCompletionRate('100');
    setMMethods(['UPI', 'Google Pay', 'PhonePe', 'Paytm']);
    setMTopPick(true);
  };

  const handleStartEditMerchant = (m: P2POffer) => {
    setEditingMerchantId(m.id);
    setMName(m.merchantName);
    setMFullName(m.fullName);
    setMUpiId(m.upiId);
    setMPhone(m.phone || '');
    setMBankName(m.bankName || '');
    setMAccountNo(m.accountNumber || '');
    setMIfsc(m.ifscCode || '');
    setMSide(m.side);
    setMAsset(m.assetSymbol);
    setMPrice(String(m.priceInr));
    setMMinLimit(String(m.minLimitInr));
    setMMaxLimit(String(m.maxLimitInr));
    setMAvailUnits(String(m.availableUnits));
    setMOrdersCount(String(m.ordersCount ?? 0));
    setMCompletionRate(String(m.completionRatePct ?? 100));
    setMMethods(m.paymentMethods.length > 0 ? m.paymentMethods : ['UPI']);
    setMTopPick(m.isTopPick);
  };

  const handleAddOrUpdateMerchant = async (e: React.FormEvent) => {
    e.preventDefault();
    const isEditing = Boolean(editingMerchantId);
    const ok = await runAdminAction(
      {
        action: isEditing ? 'update_p2p_merchant' : 'add_p2p_merchant',
        ...(isEditing ? { id: editingMerchantId } : {}),
        merchantName: mName,
        fullName: mFullName,
        upiId: mUpiId,
        phone: mPhone,
        bankName: mBankName,
        accountNumber: mAccountNo,
        ifscCode: mIfsc,
        side: mSide,
        assetSymbol: mAsset,
        priceInr: Number(mPrice || 1),
        minLimitInr: Number(mMinLimit || 10),
        maxLimitInr: Number(mMaxLimit || 50000),
        availableUnits: Number(mAvailUnits || 100000),
        ordersCount: Math.max(0, Math.floor(Number(mOrdersCount || 0))),
        completionRatePct: Math.min(
          100,
          Math.max(0, Number(mCompletionRate === '' ? 100 : mCompletionRate))
        ),
        paymentMethods: mMethods,
        isTopPick: mTopPick,
      },
      isEditing
        ? `Updated P2P person "${mName}" (${mUpiId})!`
        : `Registered P2P person "${mName}" with UPI ID ${mUpiId}!`
    );
    if (ok) {
      resetMerchantForm();
    }
  };

  const filteredUsers = useMemo(() => {
    const list = data?.users || [];
    const q = userSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (u) =>
        u.user.fullName.toLowerCase().includes(q) ||
        u.user.email.toLowerCase().includes(q) ||
        u.user.phone.toLowerCase().includes(q) ||
        (u.user.panMasked || '').toLowerCase().includes(q)
    );
  }, [data, userSearch]);

  const inspectedUser = useMemo(
    () => (data?.users || []).find((u) => u.user.id === inspectedUserId) || null,
    [data, inspectedUserId]
  );

  const userMap = useMemo(
    () => new Map((data?.users || []).map((b) => [b.user.id, b.user])),
    [data]
  );

  if (!authChecked) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center text-xs text-[var(--ct-text-muted)]">
        Checking Admin security session...
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-md px-4 py-12">
        <div className="rounded-3xl border border-[var(--ct-border-strong)] bg-[var(--ct-surface)] p-7 shadow-2xl">
          <div className="mb-5 flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#FCD535] text-[#181A20]">
              <Shield className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-[var(--ct-text)]">
                NexCoin Admin Panel
              </h1>
              <p className="text-xs text-[var(--ct-text-muted)]">
                Full Platform &amp; P2P Governance Portal
              </p>
            </div>
          </div>

          {authError && (
            <div className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-[var(--ct-bear)]">
              {authError}
            </div>
          )}

          <form onSubmit={handleAdminLogin} className="space-y-4 text-xs">
            <div>
              <label className="mb-1 block font-bold text-[var(--ct-text-muted)]">
                Admin Email or Username
              </label>
              <input
                type="text"
                required
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="admin@yourdomain.com"
                className="w-full rounded-xl border border-[var(--ct-border-strong)] bg-[var(--ct-card)] px-3.5 py-2.5 text-sm text-[var(--ct-text)] outline-none focus:border-[#FCD535]"
              />
            </div>

            <div>
              <label className="mb-1 block font-bold text-[var(--ct-text-muted)]">
                Admin Password
              </label>
              <input
                type="password"
                required
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="Enter Admin password"
                className="w-full rounded-xl border border-[var(--ct-border-strong)] bg-[var(--ct-card)] px-3.5 py-2.5 text-sm text-[var(--ct-text)] outline-none focus:border-[#FCD535]"
              />
            </div>

            {!adminConfigured && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-[11px] text-[var(--ct-bear)]">
                Admin credentials are not configured in server environment variables (<code className="font-mono">ADMIN_PANEL_EMAIL</code> and <code className="font-mono">ADMIN_PANEL_PASSWORD</code>).
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#FCD535] py-3 text-sm font-extrabold text-[#181A20] hover:bg-[#F0B90B] disabled:opacity-50"
            >
              <Lock className="h-4 w-4" />
              {busy ? 'Authenticating...' : 'Sign In to Admin Panel'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:py-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-[var(--ct-border-strong)] bg-[var(--ct-surface)] p-5 shadow-xl">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1 text-[11px] font-bold text-[var(--ct-bull)]">
            <ShieldCheck className="h-3.5 w-3.5" />
            Super Admin Access • {data?.storageMode || 'supabase'}
          </div>
          <h1 className="mt-2 text-2xl font-extrabold text-[var(--ct-text)]">
            NexCoin Platform Command &amp; Control
          </h1>
          <p className="text-xs text-[var(--ct-text-muted)]">
            Register P2P persons with UPI/Bank details, inspect full KYC documents &amp; photos, approve Card/UPI/Bank payments, and govern every account.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadOverview}
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--ct-border)] bg-[var(--ct-card)] px-3.5 py-2 text-xs font-bold text-[var(--ct-text)] hover:border-[#FCD535]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs font-bold text-[var(--ct-bear)]"
          >
            <LogOut className="h-3.5 w-3.5" />
            Admin Sign Out
          </button>
        </div>
      </div>

      {/* KPI Metrics */}
      {data && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[
            { label: 'Total Users', val: data.users.length },
            {
              label: 'KYC Verified',
              val: data.users.filter((u) => u.user.kycStatus === 'verified').length,
            },
            { label: 'P2P Merchants', val: data.merchants.length },
            { label: 'P2P Orders', val: data.p2pOrders.length },
            {
              label: 'Pending Payments',
              val: data.transactions.filter((t) => t.status === 'created').length,
            },
            {
              label: 'Treasury Settled',
              val: formatInr(data.adminAccount.totalCreditedInr),
            },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-surface)] p-4"
            >
              <div className="text-[11px] font-semibold text-[var(--ct-text-dim)]">
                {stat.label}
              </div>
              <div className="mt-1 font-mono text-lg font-extrabold text-[var(--ct-text)]">
                {stat.val}
              </div>
            </div>
          ))}
        </div>
      )}

      {bannerMsg && (
        <div className="flex items-center justify-between rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs font-bold text-[var(--ct-bull)]">
          <span>{bannerMsg}</span>
          <button type="button" onClick={() => setBannerMsg(null)}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex gap-2 overflow-x-auto rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-surface)] p-1.5 text-xs font-bold">
        {[
          { id: 'users', label: `Users & KYC Docs (${data?.users.length || 0})` },
          {
            id: 'support',
            label: `Support Inbox (${(data?.supportTickets || []).filter((t) => t.status === 'OPEN').length} Open / ${(data?.supportTickets || []).length})`,
          },
          { id: 'merchants', label: `P2P Persons (${data?.merchants.length || 0})` },
          { id: 'p2p_orders', label: `P2P Orders (${data?.p2pOrders.length || 0})` },
          { id: 'transactions', label: `Card/UPI/Bank Payments (${data?.transactions.length || 0})` },
          { id: 'withdrawals', label: `Withdrawals (${data?.withdrawals.length || 0})` },
          { id: 'ledger', label: `Orders & Ledger (${data?.adminLedger.length || 0})` },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() =>
              setActiveTab(
                tab.id as
                  | 'users'
                  | 'support'
                  | 'merchants'
                  | 'p2p_orders'
                  | 'transactions'
                  | 'withdrawals'
                  | 'ledger'
              )
            }
            className={`shrink-0 rounded-xl px-4 py-2 transition ${
              activeTab === tab.id
                ? 'bg-[#FCD535] text-[#181A20]'
                : 'text-[var(--ct-text-muted)] hover:text-[var(--ct-text)]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* ================================================================= */}
      {/* TAB 1: FULL USERS DIRECTORY & DOCUMENT VIEWER                     */}
      {/* ================================================================= */}
      {activeTab === 'users' && (
        <div className="space-y-4 rounded-3xl border border-[var(--ct-border)] bg-[var(--ct-surface)] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-base font-extrabold text-[var(--ct-text)]">
              <Users className="h-4 w-4 text-[#F0B90B]" />
              Registered Users &amp; Full KYC Documents
            </h2>
            <input
              type="text"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder="Search user name, email, phone, PAN..."
              className="w-full max-w-xs rounded-xl border border-[var(--ct-border)] bg-[var(--ct-card)] px-3.5 py-2 text-xs text-[var(--ct-text)] outline-none"
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--ct-border)] text-[11px] font-bold uppercase text-[var(--ct-text-dim)]">
                  <th className="py-2.5">User</th>
                  <th className="py-2.5">Contact</th>
                  <th className="py-2.5">KYC &amp; PAN</th>
                  <th className="py-2.5 text-right">Wallet INR</th>
                  <th className="py-2.5 text-center">Plan / State</th>
                  <th className="py-2.5 text-right">Inspect Docs &amp; Control</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--ct-border)]">
                {filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-[var(--ct-text-muted)]">
                      No matching users found.
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map((bundle) => (
                    <tr key={bundle.user.id} className="hover:bg-[var(--ct-card)]/60">
                      <td className="py-3">
                        <div className="font-bold text-[var(--ct-text)]">
                          {bundle.user.fullName}
                        </div>
                        <div className="font-mono text-[10px] text-[var(--ct-text-dim)]">
                          {bundle.user.id}
                        </div>
                      </td>
                      <td className="py-3">
                        <div className="text-[var(--ct-text)]">{bundle.user.email}</div>
                        <div className="font-mono text-[11px] text-[var(--ct-text-dim)]">
                          {bundle.user.phone || '—'}
                        </div>
                      </td>
                      <td className="py-3">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                            bundle.user.kycStatus === 'verified'
                              ? 'bg-emerald-500/15 text-[var(--ct-bull)]'
                              : 'bg-amber-500/15 text-[var(--ct-amber)]'
                          }`}
                        >
                          {bundle.user.kycStatus}
                        </span>
                        <div className="mt-1 font-mono text-[11px] text-[var(--ct-text-muted)]">
                          {bundle.kyc?.fullPanNumber || bundle.user.panMasked || 'No PAN'} •{' '}
                          {bundle.kyc ? 'Doc + Selfie Stored' : 'No Doc'}
                        </div>
                      </td>
                      <td className="py-3 text-right font-mono font-bold text-[var(--ct-text)]">
                        {formatInr(bundle.wallet.availableBalanceInr)}
                      </td>
                      <td className="py-3 text-center">
                        <span className="font-mono text-[10px] font-bold uppercase">
                          {bundle.user.planTier}
                        </span>
                        {bundle.user.isSuspended && (
                          <div className="text-[10px] font-bold text-[var(--ct-bear)]">
                            SUSPENDED
                          </div>
                        )}
                      </td>
                      <td className="py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setInspectedUserId(bundle.user.id)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#FCD535] px-3 py-1.5 text-xs font-extrabold text-[#181A20] hover:bg-[#F0B90B]"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          View Info &amp; Docs
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: REGISTER & MANAGE P2P PERSONS / MERCHANTS                  */}
      {/* ================================================================= */}
      {activeTab === 'merchants' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleAddOrUpdateMerchant}
            className="space-y-3 rounded-3xl border border-[var(--ct-border-strong)] bg-[var(--ct-surface)] p-5 text-xs lg:col-span-5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-extrabold text-[var(--ct-text)]">
                {editingMerchantId ? (
                  <Pencil className="h-4 w-4 text-[#F0B90B]" />
                ) : (
                  <Plus className="h-4 w-4 text-[#F0B90B]" />
                )}
                <span>
                  {editingMerchantId
                    ? 'Edit P2P Person / Merchant'
                    : 'Register New P2P Person / Merchant'}
                </span>
              </div>
              {editingMerchantId && (
                <button
                  type="button"
                  onClick={resetMerchantForm}
                  className="rounded-lg border border-[var(--ct-border)] bg-[var(--ct-card)] px-2.5 py-1 text-[11px] font-bold text-[var(--ct-text-muted)] hover:text-[var(--ct-text)]"
                >
                  Cancel Edit
                </button>
              )}
            </div>
            <p className="text-[11px] text-[var(--ct-text-muted)]">
              When any user opens an order with this P2P person and requests payment/UPI details, the system automatically returns the UPI &amp; bank details saved here.
            </p>

            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="text"
                required
                value={mName}
                onChange={(e) => setMName(e.target.value)}
                placeholder="Desk Handle (e.g. Rahul_P2P)"
                className="rounded-xl border border-[var(--ct-border)] bg-[var(--ct-card)] px-3 py-2 outline-none"
              />
              <input
                type="text"
                required
                value={mFullName}
                onChange={(e) => setMFullName(e.target.value)}
                placeholder="Registered Full Name"
                className="rounded-xl border border-[var(--ct-border)] bg-[var(--ct-card)] px-3 py-2 outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="text"
                required
                value={mUpiId}
                onChange={(e) => setMUpiId(e.target.value)}
                placeholder="UPI ID (e.g. rahul@okaxis)"
                className="rounded-xl border border-emerald-500/40 bg-[var(--ct-card)] px-3 py-2 font-mono font-bold outline-none"
              />
              <input
                type="text"
                value={mPhone}
                onChange={(e) => setMPhone(e.target.value)}
                placeholder="Phone (+91...)"
                className="rounded-xl border border-[var(--ct-border)] bg-[var(--ct-card)] px-3 py-2 font-mono outline-none"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <input
                type="text"
                value={mBankName}
                onChange={(e) => setMBankName(e.target.value)}
                placeholder="Bank Name"
                className="rounded-xl border border-[var(--ct-border)] bg-[var(--ct-card)] px-2.5 py-2 outline-none"
              />
              <input
                type="text"
                value={mAccountNo}
                onChange={(e) => setMAccountNo(e.target.value)}
                placeholder="Account Number"
                className="rounded-xl border border-[var(--ct-border)] bg-[var(--ct-card)] px-2.5 py-2 font-mono outline-none"
              />
              <input
                type="text"
                value={mIfsc}
                onChange={(e) => setMIfsc(e.target.value.toUpperCase())}
                placeholder="IFSC Code"
                className="rounded-xl border border-[var(--ct-border)] bg-[var(--ct-card)] px-2.5 py-2 font-mono outline-none"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <select
                value={mSide}
                onChange={(e) => setMSide(e.target.value as 'BUY' | 'SELL')}
                className="rounded-xl border border-[var(--ct-border)] bg-[var(--ct-card)] px-2.5 py-2 font-bold outline-none"
              >
                <option value="BUY">User BUYS</option>
                <option value="SELL">User SELLS</option>
              </select>
              <select
                value={mAsset}
                onChange={(e) => setMAsset(e.target.value)}
                className="rounded-xl border border-[var(--ct-border)] bg-[var(--ct-card)] px-2.5 py-2 font-bold outline-none"
              >
                <option value="USDT">USDT</option>
                <option value="BTC">BTC</option>
                <option value="ETH">ETH</option>
                <option value="SOL">SOL</option>
                <option value="TON">TON</option>
                <option value="BNB">BNB</option>
              </select>
              <input
                type="number"
                step="any"
                value={mPrice}
                onChange={(e) => setMPrice(e.target.value)}
                placeholder="Rate INR (₹)"
                className="rounded-xl border border-[var(--ct-border)] bg-[var(--ct-card)] px-2.5 py-2 font-mono outline-none"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <input
                type="number"
                value={mMinLimit}
                onChange={(e) => setMMinLimit(e.target.value)}
                placeholder="Min INR (₹)"
                className="rounded-xl border border-[var(--ct-border)] bg-[var(--ct-card)] px-2.5 py-2 font-mono outline-none"
              />
              <input
                type="number"
                value={mMaxLimit}
                onChange={(e) => setMMaxLimit(e.target.value)}
                placeholder="Max INR (₹)"
                className="rounded-xl border border-[var(--ct-border)] bg-[var(--ct-card)] px-2.5 py-2 font-mono outline-none"
              />
              <input
                type="number"
                value={mAvailUnits}
                onChange={(e) => setMAvailUnits(e.target.value)}
                placeholder="Avail Units"
                className="rounded-xl border border-[var(--ct-border)] bg-[var(--ct-card)] px-2.5 py-2 font-mono outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[var(--ct-text-muted)]">
                  Completed Orders Count
                </label>
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={mOrdersCount}
                  onChange={(e) => setMOrdersCount(e.target.value)}
                  placeholder="Orders (e.g. 120)"
                  className="w-full rounded-xl border border-[var(--ct-border)] bg-[var(--ct-card)] px-2.5 py-2 font-mono outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-[var(--ct-text-muted)]">
                  Completion Rate (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step="0.01"
                  value={mCompletionRate}
                  onChange={(e) => setMCompletionRate(e.target.value)}
                  placeholder="100"
                  className="w-full rounded-xl border border-[var(--ct-border)] bg-[var(--ct-card)] px-2.5 py-2 font-mono outline-none"
                />
              </div>
            </div>

            <div>
              <div className="mb-1.5 font-bold text-[var(--ct-text-muted)]">
                Supported Payment Methods:
              </div>
              <div className="flex flex-wrap gap-1.5">
                {ALL_METHODS.map((pm) => {
                  const checked = mMethods.includes(pm);
                  return (
                    <button
                      key={pm}
                      type="button"
                      onClick={() =>
                        setMMethods((prev) =>
                          prev.includes(pm)
                            ? prev.filter((x) => x !== pm)
                            : [...prev, pm]
                        )
                      }
                      className={`rounded-lg border px-2.5 py-1 font-semibold ${
                        checked
                          ? 'border-[#F0B90B] bg-[#FCD535]/20 text-[var(--ct-text)]'
                          : 'border-[var(--ct-border)] bg-[var(--ct-card)] text-[var(--ct-text-dim)]'
                      }`}
                    >
                      {pm}
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="flex items-center gap-2 font-semibold text-[var(--ct-text-muted)]">
              <input
                type="checkbox"
                checked={mTopPick}
                onChange={(e) => setMTopPick(e.target.checked)}
                className="accent-[#FCD535]"
              />
              Highlight as Top Pick on P2P Marketplace
            </label>

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-[#FCD535] py-3 font-extrabold text-[#181A20] hover:bg-[#F0B90B] disabled:opacity-50"
            >
              {editingMerchantId
                ? 'Save P2P Person Changes'
                : 'Add P2P Person to Marketplace'}
            </button>
          </form>

          {/* Registered Merchants List */}
          <div className="space-y-3 rounded-3xl border border-[var(--ct-border)] bg-[var(--ct-surface)] p-5 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-extrabold text-[var(--ct-text)]">
                Registered P2P Persons ({data?.merchants.length || 0})
              </h2>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  runAdminAction(
                    { action: 'seed_indian_p2p_sellers' },
                    'Verified 20 Indian UPI P2P sellers (without bank) are registered!'
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#FCD535]/50 bg-[#FCD535]/15 px-3 py-1.5 text-[11px] font-extrabold text-[#B45309] hover:bg-[#FCD535]/25 disabled:opacity-50 dark:text-[#FCD535]"
              >
                <Plus className="h-3.5 w-3.5" />
                Seed 20 Indian UPI Sellers
              </button>
            </div>
            <div className="space-y-2.5">
              {(data?.merchants || []).map((m) => (
                <div
                  key={m.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-card)] p-3.5 text-xs"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2 font-extrabold text-[var(--ct-text)]">
                      <span>{m.merchantName}</span>
                      <span className="text-[11px] font-normal text-[var(--ct-text-dim)]">
                        ({m.fullName})
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                          m.side === 'BUY'
                            ? 'bg-emerald-500/15 text-[var(--ct-bull)]'
                            : 'bg-rose-500/15 text-[var(--ct-bear)]'
                        }`}
                      >
                        {m.side} {m.assetSymbol}
                      </span>
                    </div>
                    <div className="font-mono text-[11px] font-bold text-[var(--ct-bull)]">
                      Auto-UPI: {m.upiId}
                      {m.phone ? ` • ${m.phone}` : ''}
                    </div>
                    {m.bankName && (
                      <div className="font-mono text-[10px] text-[var(--ct-text-dim)]">
                        {m.bankName} • A/C {m.accountNumber} • IFSC {m.ifscCode}
                      </div>
                    )}
                    <div className="text-[10px] text-[var(--ct-text-muted)]">
                      Rate: {formatFiatInr(m.priceInr)}/{m.unitLabel} | Limits:{' '}
                      {formatFiatInr(m.minLimitInr)} – {formatFiatInr(m.maxLimitInr)} | Orders:{' '}
                      {m.ordersCount} ({m.completionRatePct}%) | Methods: {m.paymentMethods.join(', ')}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleStartEditMerchant(m)}
                      className="inline-flex items-center gap-1 rounded-xl border border-[var(--ct-border)] bg-[var(--ct-surface)] px-3 py-1.5 font-bold text-[var(--ct-text)] hover:border-[#FCD535]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        runAdminAction(
                          {
                            action: 'update_p2p_merchant',
                            id: m.id,
                            isActive: !m.isActive,
                          },
                          `Updated status for ${m.merchantName}`
                        )
                      }
                      className={`rounded-xl px-3 py-1.5 font-bold ${
                        m.isActive
                          ? 'bg-emerald-500/15 text-[var(--ct-bull)]'
                          : 'bg-amber-500/15 text-[var(--ct-amber)]'
                      }`}
                    >
                      {m.isActive ? 'Active' : 'Paused'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        runAdminAction(
                          {
                            action: 'update_p2p_merchant',
                            id: m.id,
                            delete: true,
                          },
                          `Removed P2P person ${m.merchantName}`
                        )
                      }
                      aria-label="Delete merchant"
                      className="rounded-xl border border-rose-500/30 p-1.5 text-[var(--ct-bear)] hover:bg-rose-500/10"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 3: P2P ESCROW ORDERS & PAYMENT PROOFS                         */}
      {/* ================================================================= */}
      {activeTab === 'p2p_orders' && (
        <div className="space-y-3 rounded-3xl border border-[var(--ct-border)] bg-[var(--ct-surface)] p-5">
          <h2 className="text-base font-extrabold text-[var(--ct-text)]">
            All User P2P Orders &amp; Uploaded Payment Proofs
          </h2>
          {(data?.p2pOrders || []).length === 0 ? (
            <div className="py-10 text-center text-xs text-[var(--ct-text-muted)]">
              No P2P orders placed yet.
            </div>
          ) : (
            <div className="space-y-3">
              {data!.p2pOrders.map((ord) => {
                const buyer = userMap.get(ord.userId);
                return (
                  <div
                    key={ord.id}
                    className={`flex flex-wrap items-start justify-between gap-4 rounded-2xl border p-4 text-xs ${
                      ord.status === 'PROOF_SUBMITTED'
                        ? 'border-amber-500/50 bg-amber-500/5'
                        : 'border-[var(--ct-border)] bg-[var(--ct-card)]'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 font-extrabold text-[var(--ct-text)]">
                        <span>
                          #{ord.orderNumber} • {ord.side} {ord.assetSymbol}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase ${
                            ord.status === 'COMPLETED'
                              ? 'bg-emerald-500/15 text-[var(--ct-bull)]'
                              : ord.status === 'PROOF_SUBMITTED'
                                ? 'bg-amber-500/20 text-[#B45309] dark:text-[#FCD535]'
                                : ord.status === 'CANCELLED' || ord.status === 'DISPUTED'
                                  ? 'bg-rose-500/15 text-[var(--ct-bear)]'
                                  : 'bg-[var(--ct-surface)] text-[var(--ct-text-muted)]'
                          }`}
                        >
                          {ord.status === 'PROOF_SUBMITTED'
                            ? 'Verifying • Proof Uploaded'
                            : ord.status === 'PENDING_PAYMENT'
                              ? 'Awaiting User Proof'
                              : ord.status}
                        </span>
                      </div>
                      <div className="text-[11px] font-semibold text-[var(--ct-text)]">
                        User: {buyer ? `${buyer.fullName} (${buyer.email})` : ord.userId}
                      </div>
                      <div className="font-mono text-[11px] text-[var(--ct-text-muted)]">
                        Merchant: {ord.merchantName} ({ord.beneficiaryUpi}) • Method: {ord.paymentMethod}
                      </div>
                      <div className="font-mono text-sm font-extrabold text-[var(--ct-bull)]">
                        {formatFiatInr(ord.fiatAmountInr)} ({ord.quantityUnits} {ord.unitLabel} @ {formatFiatInr(ord.unitPriceInr)})
                      </div>
                      {(ord.utrReference || ord.paymentProofName) && (
                        <div className="font-mono text-[11px] text-[var(--ct-text)]">
                          {ord.paymentProofName ? `Proof: ${ord.paymentProofName}` : ''}
                          {ord.paymentProofName && ord.utrReference ? ' • ' : ''}
                          {ord.utrReference ? `UTR Ref: ${ord.utrReference}` : ''}
                        </div>
                      )}
                      {ord.paymentProofData && (
                        <div className="pt-2">
                          <button
                            type="button"
                            onClick={() => setProofPreviewUrl(ord.paymentProofData)}
                            className="group relative inline-block overflow-hidden rounded-xl border border-[var(--ct-border)]"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={ord.paymentProofData}
                              alt="User payment screenshot proof"
                              className="h-28 rounded-xl object-cover transition group-hover:opacity-90"
                            />
                            <span className="mt-1 block text-center text-[10px] font-bold text-[#B45309] dark:text-[#FCD535]">
                              Click to Enlarge Proof
                            </span>
                          </button>
                        </div>
                      )}

                      {/* Live Buyer <-> Admin Payment Details Conversation */}
                      <div className="mt-3 w-full max-w-xl space-y-2 rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-surface)] p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-extrabold text-[var(--ct-text)]">
                            Live Order Chat ({ord.chatMessages.length})
                          </span>
                          {ord.status === 'PENDING_PAYMENT' &&
                            ord.chatMessages[ord.chatMessages.length - 1]?.sender === 'buyer' && (
                              <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-500">
                                User Waiting for Payment Details
                              </span>
                            )}
                        </div>

                        <div className="max-h-40 space-y-1.5 overflow-y-auto rounded-xl border border-[var(--ct-border)] bg-[var(--ct-card)] p-2.5 text-[11px]">
                          {ord.chatMessages.map((cm) => (
                            <div
                              key={cm.id}
                              className={`rounded-lg px-2.5 py-1.5 ${
                                cm.sender === 'merchant'
                                  ? 'ml-4 border border-emerald-500/30 bg-emerald-500/10'
                                  : cm.sender === 'buyer'
                                    ? 'mr-4 border border-[#FCD535]/40 bg-[#FCD535]/10'
                                    : 'bg-[var(--ct-surface)] text-[var(--ct-text-dim)]'
                              }`}
                            >
                              <div className="flex justify-between text-[9px] font-bold uppercase text-[var(--ct-text-dim)]">
                                <span>
                                  {cm.sender === 'merchant'
                                    ? 'Admin (Merchant Desk)'
                                    : cm.sender === 'buyer'
                                      ? buyer?.fullName || 'Buyer'
                                      : 'System'}
                                </span>
                                <span className="font-mono">
                                  {new Date(cm.timestamp).toLocaleTimeString([], {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })}
                                </span>
                              </div>
                              <div className="mt-0.5 whitespace-pre-wrap text-[var(--ct-text)]">
                                {cm.text}
                              </div>
                            </div>
                          ))}
                        </div>

                        {ord.status !== 'CANCELLED' && (
                          <form
                            onSubmit={async (e) => {
                              e.preventDefault();
                              const draft = (p2pChatDrafts[ord.id] || '').trim();
                              if (!draft) return;
                              const ok = await runAdminAction(
                                {
                                  action: 'manage_p2p_order',
                                  userId: ord.userId,
                                  orderId: ord.id,
                                  operation: 'admin_chat',
                                  message: draft,
                                },
                                `Sent payment reply to order #${ord.orderNumber}`
                              );
                              if (ok) {
                                setP2pChatDrafts((prev) => ({ ...prev, [ord.id]: '' }));
                              }
                            }}
                            className="flex flex-wrap gap-1.5"
                          >
                            <input
                              type="text"
                              value={p2pChatDrafts[ord.id] || ''}
                              onChange={(e) =>
                                setP2pChatDrafts((prev) => ({
                                  ...prev,
                                  [ord.id]: e.target.value,
                                }))
                              }
                              placeholder="Type UPI ID, bank details, or message..."
                              className="min-w-[180px] flex-1 rounded-xl border border-[var(--ct-border)] bg-[var(--ct-card)] px-3 py-1.5 text-xs text-[var(--ct-text)] outline-none focus:border-[#FCD535]"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const bankTxt =
                                  ord.beneficiaryBankName && ord.beneficiaryAccountNumber
                                    ? ` | Bank: ${ord.beneficiaryBankName} A/C ${ord.beneficiaryAccountNumber} IFSC ${ord.beneficiaryIfsc}`
                                    : '';
                                const phoneTxt = ord.beneficiaryPhone
                                  ? ` | Mobile: ${ord.beneficiaryPhone}`
                                  : '';
                                setP2pChatDrafts((prev) => ({
                                  ...prev,
                                  [ord.id]: `Payment Details for Order #${ord.orderNumber}: UPI ID: ${ord.beneficiaryUpi} (${ord.beneficiaryName || ord.merchantName})${phoneTxt}${bankTxt}. Please transfer ₹${ord.fiatAmountInr.toLocaleString('en-IN')} INR and upload your UTR + screenshot.`,
                                }));
                              }}
                              className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-bold text-[var(--ct-bull)] hover:bg-emerald-500/20"
                            >
                              Insert Reg. UPI
                            </button>
                            <button
                              type="submit"
                              disabled={busy || !(p2pChatDrafts[ord.id] || '').trim()}
                              className="inline-flex items-center gap-1 rounded-xl bg-[#FCD535] px-3 py-1.5 text-[11px] font-extrabold text-[#181A20] hover:bg-[#F0B90B] disabled:opacity-50"
                            >
                              <Send className="h-3 w-3" />
                              Send
                            </button>
                          </form>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {ord.status !== 'COMPLETED' && ord.status !== 'CANCELLED' && (
                        <>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              runAdminAction(
                                {
                                  action: 'manage_p2p_order',
                                  userId: ord.userId,
                                  orderId: ord.id,
                                  operation: 'complete',
                                },
                                `Verified & completed P2P order #${ord.orderNumber} and credited user account!`
                              )
                            }
                            className="rounded-xl bg-[#0ECB81] px-3.5 py-2 font-bold text-white"
                          >
                            Verify &amp; Complete
                          </button>
                          {(ord.status === 'PROOF_SUBMITTED' ||
                            ord.status === 'DISPUTED') && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                runAdminAction(
                                  {
                                    action: 'manage_p2p_order',
                                    userId: ord.userId,
                                    orderId: ord.id,
                                    operation: 'reject_proof',
                                  },
                                  `Payment failed — rejected proof for #${ord.orderNumber}.`
                                )
                              }
                              className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 font-bold text-[#B45309] dark:text-[#FCD535]"
                            >
                              Reject Proof
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              runAdminAction(
                                {
                                  action: 'manage_p2p_order',
                                  userId: ord.userId,
                                  orderId: ord.id,
                                  operation: 'cancel',
                                },
                                `Cancelled P2P order #${ord.orderNumber}`
                              )
                            }
                            className="rounded-xl border border-rose-500/40 px-3 py-2 font-bold text-[var(--ct-bear)]"
                          >
                            Cancel
                          </button>
                        </>
                      )}

                      {ord.paymentProofData && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            runAdminAction(
                              {
                                action: 'manage_p2p_order',
                                userId: ord.userId,
                                orderId: ord.id,
                                operation: 'clear_proof',
                              },
                              `Deleted uploaded proof image from P2P order #${ord.orderNumber} to free database storage.`
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-xl border border-[var(--ct-border)] bg-[var(--ct-surface)] px-3 py-2 font-bold text-[var(--ct-text-muted)] hover:border-rose-500/40 hover:text-[var(--ct-bear)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete Proof
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          runAdminAction(
                            {
                              action: 'manage_p2p_order',
                              userId: ord.userId,
                              orderId: ord.id,
                              operation: 'delete',
                            },
                            `Deleted P2P order #${ord.orderNumber} from database.`
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 font-bold text-[var(--ct-bear)] hover:bg-rose-500/20"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete Order
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 4: DIRECT CARD / UPI / BANK PAYMENTS APPROVAL QUEUE           */}
      {/* ================================================================= */}
      {activeTab === 'transactions' && (
        <div className="space-y-3 rounded-3xl border border-[var(--ct-border)] bg-[var(--ct-surface)] p-5">
          <h2 className="text-base font-extrabold text-[var(--ct-text)]">
            Direct Payments Queue (Card Visa/Mastercard, UPI, Bank Transfer)
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--ct-border)] text-[11px] font-bold uppercase text-[var(--ct-text-dim)]">
                  <th className="py-2.5">Order ID</th>
                  <th className="py-2.5">Channel</th>
                  <th className="py-2.5">Purpose / Ref</th>
                  <th className="py-2.5 text-right">Amount</th>
                  <th className="py-2.5 text-center">Status</th>
                  <th className="py-2.5 text-right">Admin Settlement</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--ct-border)]">
                {(data?.transactions || []).map((tx) => {
                  const txUser = userMap.get(tx.userId);
                  return (
                  <tr key={tx.id}>
                    <td className="py-3 font-mono text-[var(--ct-text-muted)]">
                      {tx.paymentOrderId}
                    </td>
                    <td className="py-3 font-bold text-[var(--ct-text)]">
                      {tx.paymentChannel.replace('_', ' ')}
                    </td>
                    <td className="py-3">
                      <div className="font-semibold uppercase">
                        {tx.purpose}{' '}
                        {txUser ? (
                          <span className="font-normal normal-case text-[var(--ct-text-muted)]">
                            ({txUser.fullName})
                          </span>
                        ) : null}
                      </div>
                      <div className="font-mono text-[10px] text-[var(--ct-text-dim)]">
                        {tx.metadata?.utr_reference
                          ? `UTR: ${tx.metadata.utr_reference}`
                          : tx.metadata?.card_last4
                            ? `${tx.metadata.card_brand || 'Card'} •••• ${tx.metadata.card_last4}`
                            : txUser?.email || tx.userId}
                      </div>
                    </td>
                    <td className="py-3 text-right font-mono font-bold text-[var(--ct-text)]">
                      {formatInr(tx.amountInr)}
                    </td>
                    <td className="py-3 text-center font-mono uppercase">
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                          tx.status === 'verified'
                            ? 'bg-emerald-500/15 text-[var(--ct-bull)]'
                            : tx.status === 'failed'
                              ? 'bg-rose-500/15 text-[var(--ct-bear)]'
                              : 'bg-amber-500/15 text-[#B45309] dark:text-[#FCD535]'
                        }`}
                      >
                        {tx.status === 'verified'
                          ? 'Completed'
                          : tx.status === 'failed'
                            ? 'Rejected'
                            : 'Verifying (Awaiting Admin)'}
                      </span>
                    </td>
                    <td className="py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {tx.status === 'created' && (
                          <>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                runAdminAction(
                                  {
                                    action: 'manage_transaction',
                                    userId: tx.userId,
                                    paymentOrderId: tx.paymentOrderId,
                                    operation: 'approve',
                                  },
                                  `Verified & completed ${formatInr(tx.amountInr)} into user account!`
                                )
                              }
                              className="rounded-lg bg-[#0ECB81] px-2.5 py-1.5 font-bold text-white"
                            >
                              Verify &amp; Credit
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                runAdminAction(
                                  {
                                    action: 'manage_transaction',
                                    userId: tx.userId,
                                    paymentOrderId: tx.paymentOrderId,
                                    operation: 'reject',
                                  },
                                  `Rejected payment ${tx.paymentOrderId}`
                                )
                              }
                              className="rounded-lg border border-rose-500/40 px-2.5 py-1.5 font-bold text-[var(--ct-bear)]"
                            >
                              Reject
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          disabled={busy}
                          title="Delete transaction record"
                          onClick={() =>
                            runAdminAction(
                              {
                                action: 'manage_transaction',
                                userId: tx.userId,
                                paymentOrderId: tx.paymentOrderId,
                                operation: 'delete',
                              },
                              `Deleted transaction ${tx.paymentOrderId}`
                            )
                          }
                          className="rounded-lg border border-[var(--ct-border)] p-1.5 text-[var(--ct-text-dim)] hover:border-rose-500/40 hover:text-[var(--ct-bear)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 5: WITHDRAWALS DESK                                           */}
      {/* ================================================================= */}
      {activeTab === 'withdrawals' && (
        <div className="space-y-4">
          {/* Admin Withdraw Limit Configuration */}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const ok = await runAdminAction(
                {
                  action: 'update_withdraw_limit',
                  minWithdrawUsdt: Number(minWithdrawInput || 200),
                  maxWithdrawUsdt: Number(maxWithdrawInput || 50000),
                },
                `Updated crypto withdrawal limits: Min ${Number(minWithdrawInput || 200).toFixed(2)} USDT • Max ${Number(maxWithdrawInput || 50000).toLocaleString()} USDT`
              );
              if (ok) {
                limitsLoadedRef.current = false;
              }
            }}
            className="rounded-3xl border border-[var(--ct-border)] bg-[var(--ct-surface)] p-5 text-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-extrabold text-[var(--ct-text)]">
                  Crypto Withdrawal Limit Settings (USDT)
                </h2>
                <p className="text-[11px] text-[var(--ct-text-muted)]">
                  Current active range:{' '}
                  <strong className="font-mono text-[var(--ct-text)]">
                    {(data?.withdrawLimits?.minWithdrawUsdt ?? 200).toFixed(2)} USDT
                  </strong>{' '}
                  –{' '}
                  <strong className="font-mono text-[var(--ct-text)]">
                    {(data?.withdrawLimits?.maxWithdrawUsdt ?? 50000).toLocaleString('en-US', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}{' '}
                    USDT
                  </strong>
                </p>
              </div>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block font-bold text-[var(--ct-text-muted)]">
                  Minimum Withdraw (USDT)
                </label>
                <input
                  type="number"
                  min={1}
                  step="any"
                  required
                  value={minWithdrawInput}
                  onChange={(e) => setMinWithdrawInput(e.target.value)}
                  className="w-full rounded-xl border border-[var(--ct-border)] bg-[var(--ct-card)] px-3 py-2 font-mono font-bold text-[var(--ct-text)] outline-none focus:border-[#FCD535]"
                />
              </div>
              <div>
                <label className="mb-1 block font-bold text-[var(--ct-text-muted)]">
                  Maximum Withdraw (USDT)
                </label>
                <input
                  type="number"
                  min={1}
                  step="any"
                  required
                  value={maxWithdrawInput}
                  onChange={(e) => setMaxWithdrawInput(e.target.value)}
                  className="w-full rounded-xl border border-[var(--ct-border)] bg-[var(--ct-card)] px-3 py-2 font-mono font-bold text-[var(--ct-text)] outline-none focus:border-[#FCD535]"
                />
              </div>
              <div className="flex items-end">
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-xl bg-[#FCD535] px-4 py-2.5 font-extrabold text-[#181A20] hover:bg-[#F0B90B] disabled:opacity-50"
                >
                  Save Withdraw Limits
                </button>
              </div>
            </div>
          </form>

          {/* Crypto Withdrawals Queue */}
          <div className="space-y-3 rounded-3xl border border-[var(--ct-border)] bg-[var(--ct-surface)] p-5">
            <h2 className="text-base font-extrabold text-[var(--ct-text)]">
              User Crypto Withdrawals Queue
            </h2>
            {(data?.withdrawals || []).length === 0 ? (
              <div className="py-10 text-center text-xs text-[var(--ct-text-muted)]">
                No withdrawal requests yet.
              </div>
            ) : (
              <div className="space-y-2.5">
                {data!.withdrawals.map((w) => (
                  <div
                    key={w.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-card)] p-4 text-xs"
                  >
                    <div>
                      <div className="font-mono font-extrabold text-[var(--ct-text)]">
                        {w.referenceId} • {formatInr(w.amountInr)}
                      </div>
                      <div className="font-mono text-[11px] text-[var(--ct-text-muted)]">
                        {w.payoutMethod}: {w.destination} • User: {w.userId}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold uppercase text-[var(--ct-amber)]">
                        {w.status}
                      </span>
                      {w.status === 'PROCESSING' && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              runAdminAction(
                                {
                                  action: 'manage_withdrawal',
                                  withdrawalId: w.id,
                                  userId: w.userId,
                                  status: 'SETTLED',
                                },
                                `Marked withdrawal ${w.referenceId} SETTLED`
                              )
                            }
                            className="rounded-lg bg-[#0ECB81] px-3 py-1.5 font-bold text-white"
                          >
                            Mark Settled
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              runAdminAction(
                                {
                                  action: 'manage_withdrawal',
                                  withdrawalId: w.id,
                                  userId: w.userId,
                                  status: 'FAILED',
                                },
                                `Refunded ${formatInr(w.amountInr)} to user wallet`
                              )
                            }
                            className="rounded-lg border border-rose-500/40 px-3 py-1.5 font-bold text-[var(--ct-bear)]"
                          >
                            Reject &amp; Refund
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: LIVE USER-TO-ADMIN CUSTOMER SUPPORT INBOX                  */}
      {/* ================================================================= */}
      {activeTab === 'support' && (
        <div className="space-y-4 rounded-3xl border border-[var(--ct-border)] bg-[var(--ct-surface)] p-5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-base font-extrabold text-[var(--ct-text)]">
                <Headphones className="h-4 w-4 text-[#F0B90B]" />
                Live Customer Support Desk ({(data?.supportTickets || []).length})
              </h2>
              <p className="text-[11px] text-[var(--ct-text-muted)]">
                User messages from /support arrive here in real time. Reply directly below.
              </p>
            </div>
          </div>

          {(data?.supportTickets || []).length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--ct-border)] p-8 text-center text-[var(--ct-text-dim)]">
              No live user support messages yet. When a user sends a chat on /support, it will appear here.
            </div>
          ) : (
            <div className="space-y-4">
              {(data?.supportTickets || []).map((ticket) => {
                const draft = supportDrafts[ticket.userId] || '';
                return (
                  <div
                    key={ticket.id}
                    className="space-y-3 rounded-2xl border border-[var(--ct-border-strong)] bg-[var(--ct-card)] p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--ct-border)] pb-2.5">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-extrabold text-[var(--ct-text)]">
                            {ticket.userName}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                              ticket.status === 'OPEN'
                                ? 'bg-amber-500/15 text-amber-500'
                                : ticket.status === 'REPLIED'
                                  ? 'bg-emerald-500/15 text-[var(--ct-bull)]'
                                  : 'bg-slate-500/15 text-[var(--ct-text-muted)]'
                            }`}
                          >
                            {ticket.status}
                          </span>
                        </div>
                        <div className="font-mono text-[11px] text-[var(--ct-text-dim)]">
                          {ticket.userEmail} • Topic: {ticket.subject} • Updated{' '}
                          {new Date(ticket.updatedAt).toLocaleString()}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setInspectedUserId(ticket.userId)}
                          className="rounded-xl border border-[var(--ct-border)] bg-[var(--ct-surface)] px-3 py-1.5 font-bold text-[var(--ct-text)] hover:border-[#FCD535]"
                        >
                          <Eye className="mr-1 inline h-3.5 w-3.5" />
                          Inspect User
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            runAdminAction(
                              {
                                action: 'resolve_support',
                                userId: ticket.userId,
                                status:
                                  ticket.status === 'RESOLVED' ? 'OPEN' : 'RESOLVED',
                              },
                              `Updated support status for ${ticket.userName}`
                            )
                          }
                          className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 font-bold text-[var(--ct-bull)]"
                        >
                          {ticket.status === 'RESOLVED'
                            ? 'Reopen Ticket'
                            : 'Mark Resolved'}
                        </button>
                      </div>
                    </div>

                    <div className="max-h-64 space-y-2 overflow-y-auto rounded-xl border border-[var(--ct-border)] bg-[var(--ct-surface)] p-3">
                      {ticket.messages.map((msg) => (
                        <div
                          key={msg.id}
                          className={`rounded-xl px-3 py-2 text-xs ${
                            msg.sender === 'admin'
                              ? 'ml-6 border border-emerald-500/30 bg-emerald-500/10'
                              : 'mr-6 border border-[var(--ct-border)] bg-[var(--ct-card)]'
                          }`}
                        >
                          <div className="mb-1 flex justify-between text-[10px] font-bold text-[var(--ct-text-dim)]">
                            <span>
                              {msg.sender === 'admin'
                                ? `ADMIN (${msg.senderName})`
                                : `${ticket.userName}`}
                            </span>
                            <span className="font-mono">
                              {new Date(msg.timestamp).toLocaleTimeString()}
                            </span>
                          </div>
                          <div className="whitespace-pre-wrap text-[var(--ct-text)]">
                            {msg.text}
                          </div>
                          {msg.attachmentData && (
                            <button
                              type="button"
                              onClick={() =>
                                setProofPreviewUrl(msg.attachmentData || null)
                              }
                              className="mt-2 inline-flex items-center gap-1 rounded-lg border border-[#FCD535]/50 bg-[#FCD535]/15 px-2.5 py-1 text-[10px] font-bold text-[#8F6B00] dark:text-[#FCD535]"
                            >
                              <Eye className="h-3 w-3" />
                              View Attached Screenshot ({msg.attachmentName || 'image'})
                            </button>
                          )}
                        </div>
                      ))}
                    </div>

                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (!draft.trim()) return;
                        const ok = await runAdminAction(
                          {
                            action: 'reply_support',
                            userId: ticket.userId,
                            message: draft.trim(),
                          },
                          `Sent Admin reply to ${ticket.userName}`
                        );
                        if (ok) {
                          setSupportDrafts((prev) => ({
                            ...prev,
                            [ticket.userId]: '',
                          }));
                        }
                      }}
                      className="flex gap-2"
                    >
                      <input
                        type="text"
                        value={draft}
                        onChange={(e) =>
                          setSupportDrafts((prev) => ({
                            ...prev,
                            [ticket.userId]: e.target.value,
                          }))
                        }
                        placeholder={`Reply directly to ${ticket.userName}...`}
                        className="flex-1 rounded-xl border border-[var(--ct-border)] bg-[var(--ct-surface)] px-3.5 py-2 text-xs text-[var(--ct-text)] outline-none focus:border-[#FCD535]"
                      />
                      <button
                        type="submit"
                        disabled={busy || !draft.trim()}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#FCD535] px-4 py-2 font-extrabold text-[#181A20] hover:bg-[#F0B90B] disabled:opacity-50"
                      >
                        <Send className="h-3.5 w-3.5" />
                        Send Reply
                      </button>
                    </form>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 6: PLATFORM TRADE ORDERS & TREASURY LEDGER                    */}
      {/* ================================================================= */}
      {activeTab === 'ledger' && (
        <div className="space-y-6 rounded-3xl border border-[var(--ct-border)] bg-[var(--ct-surface)] p-5 text-xs">
          {data?.adminAccount && (
            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-4">
              <div className="flex items-center gap-2 font-bold text-[var(--ct-bull)]">
                <Building2 className="h-4 w-4" />
                <span>{data.adminAccount.accountLabel}</span>
              </div>
              <div className="mt-1 font-mono text-[11px] text-[var(--ct-text-muted)]">
                UPI: {data.adminAccount.upiId} • Bank: {data.adminAccount.bankName} ({data.adminAccount.accountNumber} / {data.adminAccount.ifscCode})
              </div>
            </div>
          )}

          <div>
            <h3 className="mb-2 text-sm font-extrabold text-[var(--ct-text)]">
              Verified Treasury Ledger ({data?.adminLedger.length || 0})
            </h3>
            <div className="space-y-1.5">
              {(data?.adminLedger || []).map((entry) => (
                <div
                  key={entry.id}
                  className="flex justify-between rounded-xl border border-[var(--ct-border)] bg-[var(--ct-card)] px-3.5 py-2.5 font-mono"
                >
                  <span>
                    {entry.purpose.toUpperCase()} • {entry.paymentRefId}
                  </span>
                  <span className="font-bold text-[var(--ct-bull)]">
                    +{formatInr(entry.amountInr)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* FULL USER INFO & KYC DOCUMENT / SELFIE INSPECTOR MODAL            */}
      {/* ================================================================= */}
      {inspectedUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          onClick={() => setInspectedUserId(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-3xl border border-[var(--ct-border-strong)] bg-[var(--ct-surface)] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between border-b border-[var(--ct-border)] pb-3">
              <div>
                <h2 className="text-lg font-extrabold text-[var(--ct-text)]">
                  {inspectedUser.user.fullName} — Complete User &amp; Document Dossier
                </h2>
                <div className="font-mono text-xs text-[var(--ct-text-dim)]">
                  ID: {inspectedUser.user.id}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInspectedUserId(null)}
                className="rounded-xl p-1.5 text-[var(--ct-text-dim)] hover:bg-[var(--ct-card)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid gap-4 text-xs sm:grid-cols-2">
              <div className="space-y-2 rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-card)] p-4">
                <div className="font-extrabold text-[var(--ct-text)]">
                  Identity, Contact &amp; Financial Profile
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--ct-text-dim)]">Email</span>
                  <span className="font-mono font-bold">{inspectedUser.user.email}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--ct-text-dim)]">Phone</span>
                  <span className="font-mono font-bold">
                    {inspectedUser.user.phone || '—'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--ct-text-dim)]">Full PAN</span>
                  <span className="font-mono font-bold text-[var(--ct-bull)]">
                    {inspectedUser.kyc?.fullPanNumber ||
                      inspectedUser.user.panMasked ||
                      '—'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--ct-text-dim)]">Verified Aadhaar</span>
                  <span className="font-mono font-bold">
                    {inspectedUser.kyc?.aadhaarMasked ||
                      (inspectedUser.user.aadhaarLast4
                        ? `XXXX XXXX ${inspectedUser.user.aadhaarLast4}`
                        : '—')}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--ct-text-dim)]">Bank Account</span>
                  <span className="font-mono font-bold">
                    {inspectedUser.kyc?.fullBankAccount ||
                      inspectedUser.user.bankMasked ||
                      '—'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--ct-text-dim)]">IFSC</span>
                  <span className="font-mono font-bold">
                    {inspectedUser.kyc?.ifscCode || '—'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--ct-text-dim)]">Wallet Cash</span>
                  <span className="font-mono font-extrabold text-[var(--ct-text)]">
                    {formatInr(inspectedUser.wallet.availableBalanceInr)}
                  </span>
                </div>
              </div>

              {/* Admin Governance Actions on User */}
              <div className="space-y-3 rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-card)] p-4">
                <div className="font-extrabold text-[var(--ct-text)]">
                  Admin Account Controls
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      runAdminAction(
                        {
                          action: 'manage_user',
                          userId: inspectedUser.user.id,
                          kycStatus: 'verified' as KycStatus,
                        },
                        `Marked KYC VERIFIED for ${inspectedUser.user.fullName}`
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-xl bg-[#0ECB81] px-3 py-1.5 font-bold text-white"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Verify KYC
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      runAdminAction(
                        {
                          action: 'manage_user',
                          userId: inspectedUser.user.id,
                          planTier:
                            inspectedUser.user.planTier === 'pro' ? 'free' : 'pro',
                        },
                        `Toggled plan tier for ${inspectedUser.user.fullName}`
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-xl bg-[#FCD535] px-3 py-1.5 font-bold text-[#181A20]"
                  >
                    <Crown className="h-3.5 w-3.5" />
                    {inspectedUser.user.planTier === 'pro' ? 'Set Free' : 'Grant Pro'}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      runAdminAction(
                        {
                          action: 'manage_user',
                          userId: inspectedUser.user.id,
                          isSuspended: !inspectedUser.user.isSuspended,
                        },
                        `Updated suspension state for ${inspectedUser.user.fullName}`
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-xl border border-rose-500/40 px-3 py-1.5 font-bold text-[var(--ct-bear)]"
                  >
                    <Ban className="h-3.5 w-3.5" />
                    {inspectedUser.user.isSuspended ? 'Unsuspend' : 'Suspend'}
                  </button>
                </div>

                <div className="border-t border-[var(--ct-border)] pt-2">
                  <div className="mb-1 flex items-center gap-1 font-bold text-[var(--ct-text-muted)]">
                    <Wallet className="h-3.5 w-3.5" />
                    Direct Wallet Adjustment (+/- USDT)
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      step="any"
                      value={walletAdjInput}
                      onChange={(e) => setWalletAdjInput(e.target.value)}
                      className="flex-1 rounded-xl border border-[var(--ct-border)] bg-[var(--ct-surface)] px-3 py-1.5 font-mono font-bold outline-none"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        runAdminAction(
                          {
                            action: 'manage_user',
                            userId: inspectedUser.user.id,
                            walletAdjustmentInr: Number(walletAdjInput || 0),
                          },
                          `Adjusted wallet by ${walletAdjInput} USDT`
                        )
                      }
                      className="rounded-xl bg-[#FCD535] px-3 py-1.5 font-extrabold text-[#181A20]"
                    >
                      Apply
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Uploaded Document & Live Selfie Photos */}
            <div className="mt-4 rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-card)] p-4 text-xs">
              <div className="mb-3 flex items-center gap-2 font-extrabold text-[var(--ct-text)]">
                <FileCheck2 className="h-4 w-4 text-[var(--ct-bull)]" />
                <span>
                  Uploaded KYC Document &amp; Live Biometric Selfie
                </span>
              </div>

              {!inspectedUser.kyc ? (
                <div className="py-4 text-[var(--ct-text-muted)]">
                  This user has not submitted KYC documents or biometric selfie yet.
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="grid gap-4 sm:grid-cols-3">
                    <div className="space-y-1.5">
                      <div className="font-bold text-[var(--ct-text-muted)]">
                        Document 1 ({inspectedUser.kyc.documentType})
                      </div>
                      {inspectedUser.kyc.documentImageData ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={inspectedUser.kyc.documentImageData}
                          alt="User uploaded Primary ID document"
                          className="max-h-56 w-full rounded-xl border border-[var(--ct-border)] object-contain bg-black/10"
                        />
                      ) : (
                        <div className="rounded-xl border border-dashed border-[var(--ct-border)] p-4 text-center text-[var(--ct-text-dim)]">
                          Image not present • SHA-256:{' '}
                          {inspectedUser.kyc.documentSha256.slice(0, 16)}...
                        </div>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <div className="font-bold text-[var(--ct-text-muted)]">
                        Document 2 ({inspectedUser.kyc.secondaryDocumentType || 'AADHAAR_CARD'})
                      </div>
                      {inspectedUser.kyc.secondaryDocumentImageData ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={inspectedUser.kyc.secondaryDocumentImageData}
                          alt="User uploaded Secondary ID document"
                          className="max-h-56 w-full rounded-xl border border-[var(--ct-border)] object-contain bg-black/10"
                        />
                      ) : (
                        <div className="rounded-xl border border-dashed border-[var(--ct-border)] p-4 text-center text-[var(--ct-text-dim)]">
                          {inspectedUser.kyc.secondaryDocumentSha256
                            ? `SHA-256: ${inspectedUser.kyc.secondaryDocumentSha256.slice(0, 16)}...`
                            : 'Secondary ID not uploaded'}
                        </div>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <div className="font-bold text-[var(--ct-text-muted)]">
                        Live Selfie (Liveness {inspectedUser.kyc.livenessScore}% • Match{' '}
                        {inspectedUser.kyc.faceMatchScore}%)
                      </div>
                      {inspectedUser.kyc.selfieImageData ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={inspectedUser.kyc.selfieImageData}
                          alt="User live KYC selfie"
                          className="max-h-56 w-full rounded-xl border border-[var(--ct-border)] object-contain bg-black/10"
                        />
                      ) : (
                        <div className="rounded-xl border border-dashed border-[var(--ct-border)] p-4 text-center text-[var(--ct-text-dim)]">
                          Selfie snapshot not captured • SHA-256:{' '}
                          {inspectedUser.kyc.selfieSha256.slice(0, 16)}...
                        </div>
                      )}
                    </div>
                  </div>

                  {inspectedUser.kyc.ocrRawText && (
                    <div>
                      <div className="mb-1 text-[11px] font-bold text-[var(--ct-text-dim)]">
                        Extracted OCR Text ({inspectedUser.kyc.ocrConfidence}% confidence):
                      </div>
                      <pre className="max-h-32 overflow-y-auto whitespace-pre-wrap rounded-xl border border-[var(--ct-border)] bg-[var(--ct-surface)] p-3 font-mono text-[10px] text-[var(--ct-text-muted)]">
                        {inspectedUser.kyc.ocrRawText}
                      </pre>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      {proofPreviewUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setProofPreviewUrl(null)}
        >
          <div
            className="relative max-h-[90vh] max-w-2xl overflow-auto rounded-2xl border border-[var(--ct-border-strong)] bg-[var(--ct-surface)] p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-2 flex items-center justify-between text-xs font-bold text-[var(--ct-text)]">
              <span>User Payment Proof Screenshot</span>
              <button
                type="button"
                onClick={() => setProofPreviewUrl(null)}
                className="rounded-lg p-1 hover:bg-[var(--ct-card)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={proofPreviewUrl}
              alt="Full payment proof screenshot"
              className="max-h-[78vh] w-full rounded-xl object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}
