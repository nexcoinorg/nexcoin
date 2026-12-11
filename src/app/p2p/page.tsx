'use client';

import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  FileText,
  Filter,
  HelpCircle,
  LayoutGrid,
  Loader2,
  Megaphone,
  MessageCircle,
  RefreshCw,
  Send,
  ShieldCheck,
  Star,
  ThumbsUp,
  User,
  X,
} from 'lucide-react';
import { useMarket } from '@/components/MarketProvider';
import { PaymentPlatformLogo } from '@/components/PaymentPlatformLogo';
import { QrCodeSvg } from '@/components/QrCodeSvg';
import { formatFiatInr } from '@/lib/format';
import { computeClientSha256Hex } from '@/lib/sha256-client';
import type {
  P2POffer,
  P2POrderRecord,
  P2PPaymentMethod,
} from '@/types/trading';

function P2PContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialSide = searchParams.get('side') === 'SELL' ? 'SELL' : 'BUY';

  const { portfolio, refreshPortfolio } = useMarket();
  const [offers, setOffers] = useState<P2POffer[]>([]);
  const [orders, setOrders] = useState<P2POrderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Top & Bottom P2P navigation
  const [deskMode, setDeskMode] = useState<'express' | 'p2p' | 'block'>('p2p');
  const [bottomTab, setBottomTab] = useState<'p2p' | 'orders' | 'ads' | 'profile'>('p2p');

  // Marketplace filters (Screenshot 5)
  const [side, setSide] = useState<'BUY' | 'SELL'>(initialSide);
  const [assetFilter, setAssetFilter] = useState<string>('ALL');
  const [methodFilter, setMethodFilter] = useState<string>('ALL');
  const [minAmountFilter, setMinAmountFilter] = useState<string>('');

  // Order Flow state (Screenshots 6-9)
  const [selectedOffer, setSelectedOffer] = useState<P2POffer | null>(null);
  const [orderTab, setOrderTab] = useState<'fiat' | 'crypto'>('fiat');
  const [orderAmountInput, setOrderAmountInput] = useState<string>('1200');
  const [selectedPayMethod, setSelectedPayMethod] = useState<P2PPaymentMethod>('UPI');
  const [payDropdownOpen, setPayDropdownOpen] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Active Order View (Screenshots 8-9)
  const [activeOrderId, setActiveOrderId] = useState<string | null>(null);
  const [uploadSheetOpen, setUploadSheetOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatDraft, setChatDraft] = useState('');
  const [utrInput, setUtrInput] = useState('');
  const [proofFileName, setProofFileName] = useState<string | null>(null);
  const [proofFileData, setProofFileData] = useState<string | null>(null);
  const [proofFileSha, setProofFileSha] = useState<string | null>(null);
  const [proofProcessing, setProofProcessing] = useState(false);
  const [copiedOrderNo, setCopiedOrderNo] = useState(false);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [faqOpen, setFaqOpen] = useState(false);
  const [ratingVal, setRatingVal] = useState(5);
  const [reviewNote, setReviewNote] = useState('');
  const [remainingSec, setRemainingSec] = useState(1722); // 28:42 display timer

  const proofInputRef = useRef<HTMLInputElement | null>(null);

  const prevOrdersRef = useRef<P2POrderRecord[]>([]);

  const reloadP2PData = React.useCallback(async () => {
    try {
      const res = await fetch('/api/p2p', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      const nextOrders: P2POrderRecord[] = data.orders || [];
      const justCompleted = nextOrders.some((nextOrd) => {
        const prev = prevOrdersRef.current.find((p) => p.id === nextOrd.id);
        return prev && prev.status !== 'COMPLETED' && nextOrd.status === 'COMPLETED';
      });
      prevOrdersRef.current = nextOrders;
      setOffers(data.offers || []);
      setOrders(nextOrders);
      if (justCompleted) {
        await refreshPortfolio();
      }
    } catch {
      // Ignore transient poll errors
    }
  }, [refreshPortfolio]);

  useEffect(() => {
    let active = true;
    fetch('/api/p2p', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data) {
          const nextOrders: P2POrderRecord[] = data.orders || [];
          prevOrdersRef.current = nextOrders;
          setOffers(data.offers || []);
          setOrders(nextOrders);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [portfolio?.wallet?.updatedAt]);

  const hasActiveOrVerifyingOrders = useMemo(
    () =>
      orders.some(
        (o) =>
          o.status === 'PROOF_SUBMITTED' ||
          (activeOrderId && o.id === activeOrderId && o.status === 'PENDING_PAYMENT')
      ),
    [orders, activeOrderId]
  );

  useEffect(() => {
    if (!hasActiveOrVerifyingOrders) return;
    const timer = setInterval(() => {
      reloadP2PData();
    }, 3000);
    return () => clearInterval(timer);
  }, [hasActiveOrVerifyingOrders, reloadP2PData]);

  const activeOrder = useMemo(
    () => orders.find((o) => o.id === activeOrderId) || null,
    [orders, activeOrderId]
  );

  // Countdown tick while viewing a pending order
  useEffect(() => {
    if (!activeOrder || activeOrder.status !== 'PENDING_PAYMENT') return;
    const updateTimer = () => {
      const diff = Math.max(
        0,
        Math.floor((new Date(activeOrder.expiresAt).getTime() - Date.now()) / 1000)
      );
      setRemainingSec(diff);
    };
    updateTimer();
    const t = setInterval(updateTimer, 1000);
    return () => clearInterval(t);
  }, [activeOrder]);

  const filteredOffers = useMemo(() => {
    const minAmt = Number(minAmountFilter || 0);
    return offers.filter((o) => {
      if (o.side !== side) return false;
      if (assetFilter !== 'ALL' && o.assetSymbol !== assetFilter) return false;
      if (
        methodFilter !== 'ALL' &&
        !o.paymentMethods.includes(methodFilter as P2PPaymentMethod)
      ) {
        return false;
      }
      if (minAmt > 0 && (minAmt < o.minLimitInr || minAmt > o.maxLimitInr)) {
        return false;
      }
      return true;
    });
  }, [offers, side, assetFilter, methodFilter, minAmountFilter]);

  const handleOpenOffer = (offer: P2POffer) => {
    if (!portfolio?.authenticated) {
      router.push('/auth/login');
      return;
    }
    setErrorMsg(null);
    setSelectedOffer(offer);
    setOrderTab('fiat');
    setOrderAmountInput(String(offer.minLimitInr));
    setSelectedPayMethod(offer.paymentMethods[0] || 'UPI');
    setPayDropdownOpen(true);
  };

  const handleCreateOrder = async () => {
    if (!selectedOffer) return;
    if (!portfolio?.authenticated) {
      router.push('/auth/login');
      return;
    }

    const rawAmount = Number(orderAmountInput || 0);
    const computedFiatInr =
      orderTab === 'crypto'
        ? Math.round(rawAmount * selectedOffer.priceInr * 100) / 100
        : rawAmount;

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/p2p', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create',
          offerId: selectedOffer.id,
          fiatAmountInr: computedFiatInr,
          paymentMethod: selectedPayMethod,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not create P2P order.');
        return;
      }
      const nextOrders = data.orders || [];
      prevOrdersRef.current = nextOrders;
      setOrders(nextOrders);
      setActiveOrderId(data.order.id);
      setSelectedOffer(null);
    } finally {
      setSubmitting(false);
    }
  };

  const runOrderAction = async (
    payload: {
      action: 'send_message' | 'submit_proof' | 'cancel' | 'review' | 'dispute';
      message?: string;
      paymentProofName?: string;
      paymentProofData?: string;
      paymentProofSha256?: string;
      utrReference?: string;
      rating?: number;
      reviewNote?: string;
    }
  ) => {
    if (!activeOrder) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/p2p', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: activeOrder.id,
          ...payload,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not update P2P order.');
        return;
      }
      const nextOrders = data.orders || [];
      prevOrdersRef.current = nextOrders;
      setOrders(nextOrders);
      if (payload.action === 'submit_proof') {
        setUploadSheetOpen(false);
        setProofFileName(null);
        setProofFileData(null);
        setProofFileSha(null);
        setUtrInput('');
      }
      if (payload.action === 'review') {
        setReviewOpen(false);
      }
      if (payload.action === 'send_message') {
        setChatDraft('');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleProofFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProofFileName(file.name);
    setProofProcessing(true);
    try {
      const buf = await file.arrayBuffer();
      const sha = await computeClientSha256Hex(buf);
      setProofFileSha(sha);

      await new Promise<void>((resolve) => {
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
          URL.revokeObjectURL(url);
          const w = Math.min(640, img.naturalWidth || 640);
          const h = Math.max(
            1,
            Math.round(((img.naturalHeight || 480) / Math.max(1, img.naturalWidth || 640)) * w)
          );
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          canvas.getContext('2d')?.drawImage(img, 0, 0, w, h);
          setProofFileData(canvas.toDataURL('image/jpeg', 0.7));
          resolve();
        };
        img.onerror = () => {
          URL.revokeObjectURL(url);
          resolve();
        };
        img.src = url;
      });
    } catch {
      setProofFileSha('local-preview');
    } finally {
      setProofProcessing(false);
    }
    e.target.value = '';
  };

  const formatCountdown = (sec: number) => {
    const m = Math.floor(sec / 60)
      .toString()
      .padStart(2, '0');
    const s = (sec % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  // =========================================================================
  // VIEW C & D: PENDING FOR PAYMENT (SCREENSHOT 8) & SUMMARY (SCREENSHOT 9)
  // =========================================================================
  if (activeOrder) {
    const isPending = activeOrder.status === 'PENDING_PAYMENT';
    const isVerifying = activeOrder.status === 'PROOF_SUBMITTED';
    const isCompleted = activeOrder.status === 'COMPLETED';
    const latestRejectionMsg = [...activeOrder.chatMessages]
      .reverse()
      .find(
        (m) =>
          m.sender === 'system' &&
          m.text.toLowerCase().includes('payment failed')
      );

    const statusHeadline =
      activeOrder.status === 'CANCELLED'
        ? 'Cancelled'
        : isVerifying
          ? 'Verifying...'
          : isCompleted
            ? 'Completed'
            : activeOrder.status === 'DISPUTED'
              ? 'Order Disputed'
              : 'Pending for Payment';

    // Summary / Verifying / Completed View (Screenshot 9)
    if (!isPending) {
      return (
        <div className="mx-auto max-w-xl px-4 py-6 sm:py-8">
          <div className="flex min-h-[540px] flex-col justify-between rounded-3xl border border-[var(--ct-border-strong)] bg-[var(--ct-surface)] p-5 shadow-2xl sm:p-6">
            <div className="space-y-5">
              {/* Top Header */}
              <div className="flex items-center justify-between border-b border-[var(--ct-border)] pb-3">
                <button
                  type="button"
                  onClick={() => setActiveOrderId(null)}
                  className="rounded-xl p-1 text-[var(--ct-text)] hover:bg-[var(--ct-card)]"
                >
                  <ArrowLeft className="h-5 w-5" />
                </button>
                <Link
                  href="/support?topic=p2p"
                  className="text-xs font-extrabold text-[var(--ct-text)] hover:underline"
                >
                  P2P Help Center
                </Link>
                <button
                  type="button"
                  onClick={() => setActiveOrderId(null)}
                  aria-label="Close summary"
                  className="rounded-xl p-1 text-[var(--ct-text-muted)] hover:bg-[var(--ct-card)]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* 4-Step Verification Progress Bar */}
              <div className="grid grid-cols-4 gap-1.5">
                <div
                  className={`h-1 rounded-full ${isCompleted
                    ? 'bg-[#0ECB81]'
                    : isVerifying
                      ? 'bg-[#F59E0B]'
                      : 'bg-[#F6465D]'
                    }`}
                />
                <div
                  className={`h-1 rounded-full ${isCompleted
                    ? 'bg-[#0ECB81]'
                    : isVerifying
                      ? 'bg-[#F59E0B]'
                      : 'bg-[var(--ct-border)]'
                    }`}
                />
                <div
                  className={`h-1 rounded-full ${isCompleted
                    ? 'bg-[#0ECB81]'
                    : isVerifying
                      ? 'animate-pulse bg-[#F59E0B]'
                      : 'bg-[var(--ct-border)]'
                    }`}
                />
                <div
                  className={`h-1 rounded-full ${isCompleted ? 'bg-[#0ECB81]' : 'bg-[var(--ct-border)]'
                    }`}
                />
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h1 className="flex items-center gap-2 text-2xl font-extrabold text-[var(--ct-text)]">
                    {isVerifying && (
                      <Loader2 className="h-6 w-6 animate-spin text-[#F59E0B]" />
                    )}
                    {isCompleted && (
                      <CheckCircle2 className="h-6 w-6 text-[#0ECB81]" />
                    )}
                    <span>{statusHeadline}</span>
                  </h1>
                  {isVerifying && (
                    <button
                      type="button"
                      onClick={() => reloadP2PData()}
                      className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-3 py-1 text-[11px] font-bold text-[#B45309] dark:text-[#FCD535]"
                    >
                      <RefreshCw className="h-3 w-3" />
                      Check Status
                    </button>
                  )}
                </div>
                <div className="mt-1 text-xs font-semibold text-[var(--ct-text-muted)]">
                  {activeOrder.side === 'BUY' ? 'Buy' : 'Sell'}{' '}
                  {activeOrder.quantityUnits.toLocaleString('en-US')}{' '}
                  {activeOrder.unitLabel} ({activeOrder.assetSymbol})
                </div>

                {(activeOrder.status === 'CANCELLED' ||
                  activeOrder.status === 'DISPUTED' ||
                  isVerifying) && (
                  <div
                    className={`mt-3 rounded-xl border px-3.5 py-3 text-xs leading-relaxed ${isVerifying
                      ? 'border-amber-500/40 bg-amber-500/10 text-[var(--ct-text)]'
                      : 'border-[var(--ct-border)] bg-[var(--ct-card)] text-[var(--ct-text-muted)]'
                      }`}
                  >
                    {activeOrder.status === 'CANCELLED'
                      ? 'You cancelled this order.'
                      : activeOrder.status === 'DISPUTED'
                        ? 'Support ticket raised for NexCoin Compliance review.'
                        : `Verifying... Payment proof (${activeOrder.paymentProofName || 'screenshot'}${activeOrder.utrReference ? ` • UTR ${activeOrder.utrReference}` : ''}) received. Waiting for Admin verification — your payment will complete right after Admin verifies your proof.`}
                  </div>
                )}

                {activeOrder.paymentProofData && (
                  <div className="mt-3 flex items-center gap-3 rounded-xl border border-[var(--ct-border)] bg-[var(--ct-card)] p-2.5">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={activeOrder.paymentProofData}
                      alt="Submitted payment proof"
                      className="h-14 w-14 rounded-lg border border-[var(--ct-border)] object-cover"
                    />
                    <div className="min-w-0 flex-1 text-[11px]">
                      <div className="truncate font-bold text-[var(--ct-text)]">
                        {activeOrder.paymentProofName || 'payment-proof.jpg'}
                      </div>
                      <div className="font-mono text-[10px] text-[var(--ct-text-dim)]">
                        {activeOrder.utrReference
                          ? `UTR: ${activeOrder.utrReference}`
                          : 'Submitted to Admin Desk'}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 border-t border-[var(--ct-border)] pt-4 text-xs font-extrabold text-[var(--ct-text)]">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#FCD535] text-[10px] text-[#181A20]">
                  ₮
                </span>
                <span>
                  {activeOrder.side === 'BUY' ? 'Buy' : 'Sell'}{' '}
                  {activeOrder.assetSymbol}
                </span>
              </div>

              <div className="space-y-3 text-xs">
                <div className="flex justify-between">
                  <span className="text-[var(--ct-text-dim)]">Amount</span>
                  <span className="font-mono font-bold text-[var(--ct-text)]">
                    {formatFiatInr(activeOrder.fiatAmountInr)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--ct-text-dim)]">Price</span>
                  <span className="font-mono font-bold text-[var(--ct-text)]">
                    {formatFiatInr(activeOrder.unitPriceInr)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--ct-text-dim)]">Total Quantity</span>
                  <span className="font-mono font-bold text-[var(--ct-text)]">
                    {activeOrder.quantityUnits} {activeOrder.unitLabel}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--ct-text-dim)]">Transaction Fees</span>
                  <span className="font-mono text-[var(--ct-text-muted)]">₹0.00 (0%)</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[var(--ct-text-dim)]">Order No.</span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(activeOrder.orderNumber).catch(() => { });
                      setCopiedOrderNo(true);
                      setTimeout(() => setCopiedOrderNo(false), 1500);
                    }}
                    className="inline-flex items-center gap-1.5 font-mono font-bold text-[var(--ct-text)]"
                  >
                    <span>{activeOrder.orderNumber}</span>
                    {copiedOrderNo ? (
                      <Check className="h-3.5 w-3.5 text-[var(--ct-bull)]" />
                    ) : (
                      <Copy className="h-3.5 w-3.5 text-[var(--ct-text-dim)]" />
                    )}
                  </button>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--ct-text-dim)]">Order Time</span>
                  <span className="font-mono text-[var(--ct-text-muted)]">
                    {new Date(activeOrder.createdAt).toLocaleString('en-IN')}
                  </span>
                </div>
              </div>

              <div className="border-t border-[var(--ct-border)] pt-3">
                <div className="text-xs font-semibold text-[var(--ct-text-dim)]">
                  Payment Method
                </div>
                <div className="mt-2 flex items-center gap-2 text-xs font-bold text-[var(--ct-text)]">
                  <PaymentPlatformLogo method={activeOrder.paymentMethod} size="sm" />
                  <span>{activeOrder.paymentMethod}</span>
                </div>
              </div>

              {/* Leave A Review & FAQ accordions matching Screenshot 9 */}
              <div className="divide-y divide-[var(--ct-border)] border-t border-[var(--ct-border)]">
                <div className="py-3">
                  <button
                    type="button"
                    onClick={() => setReviewOpen((v) => !v)}
                    className="flex w-full items-center justify-between text-xs font-bold text-[var(--ct-text)]"
                  >
                    <span>
                      Leave A Review {activeOrder.rating ? `(${activeOrder.rating}/5 ★)` : ''}
                    </span>
                    <ChevronRight className="h-4 w-4 text-[var(--ct-text-dim)]" />
                  </button>
                  {reviewOpen && (
                    <div className="mt-3 space-y-2 rounded-2xl bg-[var(--ct-card)] p-3">
                      <div className="flex gap-1.5">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <button
                            key={star}
                            type="button"
                            onClick={() => setRatingVal(star)}
                            className={`rounded-lg p-1.5 ${ratingVal >= star
                              ? 'text-[#F59E0B]'
                              : 'text-[var(--ct-text-dim)]'
                              }`}
                          >
                            <Star className="h-4 w-4 fill-current" />
                          </button>
                        ))}
                      </div>
                      <input
                        type="text"
                        value={reviewNote}
                        onChange={(e) => setReviewNote(e.target.value)}
                        placeholder="Optional feedback for merchant desk..."
                        className="w-full rounded-xl border border-[var(--ct-border)] bg-[var(--ct-surface)] px-3 py-2 text-xs text-[var(--ct-text)] outline-none"
                      />
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() =>
                          runOrderAction({
                            action: 'review',
                            rating: ratingVal,
                            reviewNote,
                          })
                        }
                        className="rounded-xl bg-[#FCD535] px-4 py-1.5 text-xs font-bold text-[#181A20]"
                      >
                        Submit Review
                      </button>
                    </div>
                  )}
                </div>

                <div className="py-3">
                  <button
                    type="button"
                    onClick={() => setFaqOpen((v) => !v)}
                    className="flex w-full items-center justify-between text-xs font-bold text-[var(--ct-text)]"
                  >
                    <span>FAQ</span>
                    <ChevronRight className="h-4 w-4 text-[var(--ct-text-dim)]" />
                  </button>
                  {faqOpen && (
                    <p className="mt-2 text-[11px] leading-relaxed text-[var(--ct-text-muted)]">
                      Escrow orders lock merchant liquidity while your transfer is verified against registered handle {activeOrder.beneficiaryUpi}. Admin verifies payment proof and settles USDT / crypto directly into your account.
                    </p>
                  )}
                </div>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  runOrderAction({ action: 'dispute' });
                  router.push('/support?topic=p2p');
                }}
                className="rounded-full border border-[var(--ct-border-strong)] bg-[var(--ct-surface)] py-3 text-xs font-bold text-[var(--ct-text)] hover:bg-[var(--ct-card)]"
              >
                Order Dispute?
              </button>
              {isVerifying ? (
                <button
                  type="button"
                  onClick={() => setActiveOrderId(null)}
                  className="flex items-center justify-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/15 py-3 text-xs font-extrabold text-[#B45309] dark:text-[#FCD535]"
                >
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Verifying... (Orders)</span>
                </button>
              ) : (
                <Link
                  href="/dashboard"
                  className="flex items-center justify-center rounded-full bg-[#FCD535] py-3 text-xs font-extrabold text-[#181A20] hover:bg-[#F0B90B]"
                >
                  View My Assets
                </Link>
              )}
            </div>
          </div>
        </div>
      );
    }

    // Active Pending for Payment Screen (Screenshot 8)
    return (
      <div className="mx-auto max-w-xl px-4 py-6 sm:py-8">
        <div className="relative overflow-hidden rounded-3xl border border-[var(--ct-border-strong)] bg-[var(--ct-surface)] p-5 shadow-2xl sm:p-6">
          {/* Header */}
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setActiveOrderId(null)}
              className="rounded-xl p-1 text-[var(--ct-text)] hover:bg-[var(--ct-card)]"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <h1 className="text-base font-extrabold text-[var(--ct-text)]">
              Pending for Payment
            </h1>
            <button
              type="button"
              disabled={submitting}
              onClick={() => runOrderAction({ action: 'cancel' })}
              className="text-xs font-bold text-[var(--ct-text-muted)] hover:text-[var(--ct-bear)]"
            >
              Cancel Order
            </button>
          </div>

          {/* 4-Step Progress Bar */}
          <div className="mt-3 grid grid-cols-4 gap-1.5">
            <div className="h-1 rounded-full bg-[#F59E0B]" />
            <div className="h-1 rounded-full bg-[var(--ct-border)]" />
            <div className="h-1 rounded-full bg-[var(--ct-border)]" />
            <div className="h-1 rounded-full bg-[var(--ct-border)]" />
          </div>

          {/* Admin Proof Rejection Alert */}
          {latestRejectionMsg && (
            <div className="mt-4 flex items-center gap-2.5 rounded-2xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-xs font-bold text-[var(--ct-bear)]">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>Payment failed</span>
            </div>
          )}

          {/* Countdown Warning */}
          <div className="mt-4 flex items-start gap-2.5 rounded-2xl bg-[#FCD535]/15 p-3.5 text-xs text-[var(--ct-text)]">
            <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706]" />
            <span>
              The order will be automatically canceled if payment confirmation is not submitted by the deadline.{' '}
              <strong className="font-mono text-[#B45309] dark:text-[#FCD535]">
                {formatCountdown(remainingSec)} remaining
              </strong>
              .
            </span>
          </div>

          {/* Counterparty & Chat Button */}
          <div className="mt-4 flex items-center justify-between rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-card)] p-3.5">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F59E0B] text-xs font-extrabold text-white">
                {activeOrder.merchantName[0]}
              </div>
              <div>
                <div className="text-xs font-extrabold text-[var(--ct-text)]">
                  {activeOrder.merchantName}
                </div>
                <div className="font-mono text-[10px] text-[var(--ct-text-dim)]">
                  Order #{activeOrder.orderNumber}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setChatOpen((v) => !v)}
              className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--ct-border)] bg-[var(--ct-surface)] text-[var(--ct-text)] hover:border-[#FCD535]"
              aria-label="Open order chat"
            >
              <MessageCircle className="h-4 w-4" />
              <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-[#0ECB81]" />
            </button>
          </div>

          {/* Inline Live Order Chat Drawer */}
          {chatOpen && (
            <div className="mt-3 space-y-2.5 rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-card)] p-3.5">
              <div className="max-h-48 space-y-2 overflow-y-auto text-xs">
                {activeOrder.chatMessages.map((m) => (
                  <div
                    key={m.id}
                    className={`rounded-xl px-3 py-2 ${m.sender === 'buyer'
                      ? 'ml-6 bg-[#FCD535]/20 text-[var(--ct-text)]'
                      : m.sender === 'system'
                        ? 'bg-[var(--ct-surface)] text-[11px] text-[var(--ct-text-muted)]'
                        : 'mr-6 border border-emerald-500/30 bg-[var(--ct-surface)] text-[var(--ct-text)]'
                      }`}
                  >
                    <div className="flex items-center justify-between text-[10px] font-bold uppercase text-[var(--ct-text-dim)]">
                      <span>
                        {m.sender === 'buyer'
                          ? 'You'
                          : m.sender === 'merchant'
                            ? activeOrder.merchantName
                            : 'Escrow Desk'}
                      </span>
                      <span className="font-mono font-normal">
                        {new Date(m.timestamp).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <div className="mt-0.5 whitespace-pre-wrap">{m.text}</div>
                  </div>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={chatDraft}
                  onChange={(e) => setChatDraft(e.target.value)}
                  placeholder="Ask merchant or request UPI ID..."
                  className="flex-1 rounded-xl border border-[var(--ct-border)] bg-[var(--ct-surface)] px-3 py-2 text-xs text-[var(--ct-text)] outline-none"
                />
                <button
                  type="button"
                  disabled={!chatDraft.trim() || submitting}
                  onClick={() =>
                    runOrderAction({ action: 'send_message', message: chatDraft })
                  }
                  className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FCD535] text-[#181A20]"
                >
                  <Send className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="mt-3 flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-[var(--ct-bear)]">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Step 1 Card */}
          <div className="mt-5 space-y-3 text-xs">
            <div className="flex items-center gap-2 font-extrabold text-[var(--ct-text)]">
              <span className="flex h-5 w-5 items-center justify-center rounded-md bg-[var(--ct-card)] font-mono text-[11px]">
                1
              </span>
              <span>Transfer via {activeOrder.paymentMethod}</span>
            </div>

            <div className="space-y-2.5 pl-7">
              <div className="flex justify-between">
                <span className="text-[var(--ct-text-dim)]">Fiat Amount</span>
                <span className="font-mono text-base font-extrabold text-[var(--ct-text)]">
                  {formatFiatInr(activeOrder.fiatAmountInr)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--ct-text-dim)]">Beneficiary Desk</span>
                <span className="font-bold text-[var(--ct-text)]">
                  {activeOrder.merchantName}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[var(--ct-text-dim)]">Payment Details</span>
                <button
                  type="button"
                  onClick={() => {
                    setChatOpen(true);
                    runOrderAction({
                      action: 'send_message',
                      message: `Request ${activeOrder.paymentMethod} details`,
                    });
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--ct-card)] px-2.5 py-1.5 font-semibold text-[var(--ct-text)] hover:ring-1 hover:ring-[#FCD535]"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>Request {activeOrder.paymentMethod} details</span>
                </button>
              </div>
              {(() => {
                const merchantRepliesWithDetails = activeOrder.chatMessages.filter(
                  (m) =>
                    m.sender === 'merchant' &&
                    (/[a-zA-Z0-9._-]{2,}@[a-zA-Z0-9.-]{2,}/.test(m.text) ||
                      /\b(?:a\/c|ifsc|account\s*(?:no|number)|bank\s*name)\b/i.test(m.text))
                );
                const latestDetailReply =
                  merchantRepliesWithDetails[merchantRepliesWithDetails.length - 1];
                const extractedUpiMatch = latestDetailReply?.text.match(
                  /([a-zA-Z0-9._-]{2,}@[a-zA-Z0-9.-]{2,})/i
                );
                const activeUpiHandle =
                  extractedUpiMatch?.[1] || activeOrder.beneficiaryUpi;
                const detailsRequested = Boolean(latestDetailReply);
                const buyerWaitingForReply =
                  !detailsRequested &&
                  activeOrder.chatMessages.some((m) => m.sender === 'buyer');
                const merchantUpiUri = `upi://pay?pa=${encodeURIComponent(activeUpiHandle)}&pn=${encodeURIComponent(activeOrder.beneficiaryName || activeOrder.merchantName)}&am=${encodeURIComponent(String(activeOrder.fiatAmountInr))}&cu=INR&tn=${encodeURIComponent(`Order-${activeOrder.orderNumber}`)}`;

                return detailsRequested ? (
                  <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/5 p-3.5 space-y-2.5">

                    {(activeOrder.beneficiaryBankName || activeOrder.beneficiaryAccountNumber) && (
                      <div className="border-t border-[var(--ct-border)] pt-2 font-mono text-[10px] text-[var(--ct-text-muted)]">
                        {activeOrder.beneficiaryBankName} • A/C {activeOrder.beneficiaryAccountNumber} • IFSC {activeOrder.beneficiaryIfsc}
                      </div>
                    )}
                  </div>
                ) : buyerWaitingForReply ? (
                  <div className="flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-[11px] font-semibold text-[#B45309] dark:text-[#FCD535]">
                    <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                    <span>
                      Request sent in chat. Waiting for payment details to be provided in your live chat above...
                    </span>
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-[var(--ct-border-strong)] bg-[var(--ct-card)] p-2.5 text-[11px] text-[var(--ct-text-muted)]">
                    Tap <strong>&quot;Request {activeOrder.paymentMethod} details&quot;</strong> above or write in chat to request verified payment details.
                  </div>
                );
              })()}
              <div className="flex items-center justify-between">
                <span className="text-[var(--ct-text-dim)]">Order No.</span>
                <span className="font-mono font-bold text-[var(--ct-text)]">
                  #{activeOrder.orderNumber}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--ct-text-dim)]">Receiving</span>
                <span className="font-mono font-bold text-[var(--ct-text)]">
                  {activeOrder.quantityUnits} {activeOrder.unitLabel}
                </span>
              </div>
            </div>

            <div className="flex items-start gap-2 rounded-2xl bg-[var(--ct-card)] p-3 text-[11px] leading-relaxed text-[var(--ct-text-muted)]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--ct-bear)]" />
              <span>
                Follow the payment instructions shown above. Always verify the merchant&apos;s registered payment details in chat before confirming transfer.
              </span>
            </div>

            <div className="flex items-center gap-2 pt-1 font-extrabold text-[var(--ct-text)]">
              <span className="flex h-5 w-5 items-center justify-center rounded-md bg-[var(--ct-card)] font-mono text-[11px]">
                2
              </span>
              <span>After payment, tap the button below to upload proof</span>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={submitting}
              onClick={() => runOrderAction({ action: 'cancel' })}
              className="rounded-full border border-[var(--ct-border-strong)] py-3 text-xs font-bold text-[var(--ct-text)]"
            >
              Cancel Order
            </button>
            <button
              type="button"
              onClick={() => setUploadSheetOpen(true)}
              className="rounded-full bg-[#FCD535] py-3 text-xs font-extrabold text-[#181A20] hover:bg-[#F0B90B]"
            >
              I&apos;ve Paid • Upload Proof
            </button>
          </div>

          {/* Upload Payment Proof Bottom Sheet matching Screenshot 8 */}
          {uploadSheetOpen && (
            <div
              className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-xs sm:items-center sm:p-4"
              onClick={() => setUploadSheetOpen(false)}
            >
              <div
                className="w-full max-w-md rounded-t-3xl border border-[var(--ct-border)] bg-[var(--ct-surface)] p-5 pb-8 shadow-2xl sm:rounded-3xl sm:pb-6"
                onClick={(e) => e.stopPropagation()}
              >
                <h3 className="text-lg font-extrabold text-[var(--ct-text)]">
                  Upload Payment Proof
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[var(--ct-text-muted)]">
                  Both a Reference Number / UTR and a payment screenshot image are required to submit for verification.
                </p>

                <input
                  ref={proofInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleProofFileChange}
                  className="hidden"
                />

                <div className="mt-4 space-y-2.5">
                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-[var(--ct-text-muted)]">
                      Reference Number / UTR * (Required)
                    </label>
                    <input
                      type="text"
                      required
                      value={utrInput}
                      onChange={(e) => setUtrInput(e.target.value)}
                      placeholder="Enter 6+ char Reference ID / 12-digit UTR"
                      className="w-full rounded-xl border border-[var(--ct-border-strong)] bg-[var(--ct-card)] px-3.5 py-2.5 font-mono text-xs text-[var(--ct-text)] outline-none focus:border-[#FCD535]"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-[var(--ct-text-muted)]">
                      Payment Screenshot Image * (Required)
                    </label>
                    <button
                      type="button"
                      onClick={() => proofInputRef.current?.click()}
                      className="flex w-full items-center justify-center gap-2 rounded-full bg-[#FCD535] py-3.5 text-xs font-extrabold text-[#181A20] shadow-sm hover:bg-[#F0B90B]"
                    >
                      <Camera className="h-4 w-4" />
                      <span>
                        {proofFileName
                          ? `Selected: ${proofFileName}`
                          : 'Upload Payment Screenshot'}
                      </span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 px-1 text-[11px] font-semibold">
                    <span
                      className={
                        utrInput.trim().length >= 6
                          ? 'text-[var(--ct-bull)]'
                          : 'text-[var(--ct-text-dim)]'
                      }
                    >
                      {utrInput.trim().length >= 6 ? '✓' : '•'} Reference Number
                    </span>
                    <span
                      className={
                        Boolean(proofFileName && proofFileData)
                          ? 'text-[var(--ct-bull)]'
                          : 'text-[var(--ct-text-dim)]'
                      }
                    >
                      {Boolean(proofFileName && proofFileData) ? '✓' : '•'} Screenshot Image
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={
                      submitting ||
                      proofProcessing ||
                      utrInput.trim().length < 6 ||
                      !proofFileName ||
                      !proofFileData
                    }
                    onClick={() =>
                      runOrderAction({
                        action: 'submit_proof',
                        paymentProofName: proofFileName || 'payment-proof.jpg',
                        paymentProofData: proofFileData || undefined,
                        paymentProofSha256: proofFileSha || undefined,
                        utrReference: utrInput.trim(),
                      })
                    }
                    className="flex w-full items-center justify-center gap-2 rounded-full bg-[#0ECB81] py-3 text-xs font-extrabold text-white disabled:opacity-45"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>
                      {proofProcessing
                        ? 'Preparing Screenshot...'
                        : submitting
                          ? 'Submitting Proof...'
                          : 'Confirm & Submit Payment Proof'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setUploadSheetOpen(false)}
                    className="w-full rounded-full bg-[var(--ct-card)] py-3 text-xs font-bold text-[var(--ct-text)]"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // =========================================================================
  // VIEW B: P2P BUY / SELL ORDER ENTRY SHEET (SCREENSHOTS 6 & 7)
  // =========================================================================
  if (selectedOffer) {
    const amountNum = Number(orderAmountInput || 0);
    const fiatInr =
      amountNum > 0
        ? orderTab === 'crypto'
          ? Math.round(amountNum * selectedOffer.priceInr * 100) / 100
          : Math.round(amountNum * 100) / 100
        : 0;
    const estReceive =
      amountNum > 0
        ? orderTab === 'crypto'
          ? Math.round(amountNum * 10000) / 10000
          : Math.round((amountNum / selectedOffer.priceInr) * 10000) / 10000
        : 0;
    const isBuy = selectedOffer.side === 'BUY';

    return (
      <div className="mx-auto max-w-xl px-4 py-6 sm:py-8">
        <div className="flex min-h-[540px] flex-col justify-between rounded-3xl border border-[var(--ct-border-strong)] bg-[var(--ct-surface)] p-5 shadow-2xl sm:p-6">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedOffer(null)}
                  className="rounded-xl p-1 text-[var(--ct-text)] hover:bg-[var(--ct-card)]"
                >
                  <ArrowLeft className="h-5 w-5" />
                </button>
                <div>
                  <h1 className="text-base font-extrabold text-[var(--ct-text)]">
                    {isBuy ? 'Buy' : 'Sell'} {selectedOffer.assetSymbol}
                  </h1>
                  <div className="text-[11px] text-[var(--ct-text-dim)]">
                    Price{' '}
                    <span className="font-mono font-bold text-[#D97706] dark:text-[#FCD535]">
                      {formatFiatInr(selectedOffer.priceInr)}
                    </span>
                  </div>
                </div>
              </div>

              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--ct-card)] px-3 py-1 text-[11px] font-semibold text-[var(--ct-text-muted)]">
                <ShieldCheck className="h-3.5 w-3.5 text-[var(--ct-bull)]" />
                Security Protection
              </span>
            </div>

            {/* With Fiat / With Holdings Tabs */}
            <div className="flex items-center justify-between border-b border-[var(--ct-border)] pb-2 text-xs">
              <div className="flex items-center gap-4">
                <button
                  type="button"
                  onClick={() => {
                    if (orderTab !== 'fiat') {
                      const cur = Number(orderAmountInput || 0);
                      setOrderTab('fiat');
                      if (cur > 0) {
                        setOrderAmountInput(
                          String(Math.round(cur * selectedOffer.priceInr * 100) / 100)
                        );
                      }
                    }
                  }}
                  className={`pb-1.5 font-extrabold ${orderTab === 'fiat'
                    ? 'border-b-2 border-[var(--ct-text)] text-[var(--ct-text)]'
                    : 'text-[var(--ct-text-dim)]'
                    }`}
                >
                  By INR
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (orderTab !== 'crypto') {
                      const cur = Number(orderAmountInput || 0);
                      setOrderTab('crypto');
                      if (cur > 0) {
                        setOrderAmountInput(
                          String(Math.round((cur / selectedOffer.priceInr) * 10000) / 10000)
                        );
                      }
                    }
                  }}
                  className={`pb-1.5 font-extrabold ${orderTab === 'crypto'
                    ? 'border-b-2 border-[var(--ct-text)] text-[var(--ct-text)]'
                    : 'text-[var(--ct-text-dim)]'
                    }`}
                >
                  By {selectedOffer.unitLabel}
                </button>
              </div>
              <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--ct-text-dim)]">
                <Clock className="h-3.5 w-3.5" />
                {selectedOffer.releaseMinutes}m
              </span>
            </div>

            {/* Big Input Box matching Screenshots 6 & 7 */}
            <div className="rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-card)] p-4">
              <div className="flex items-center justify-between gap-2">
                <input
                  type="number"
                  value={orderAmountInput}
                  onChange={(e) => setOrderAmountInput(e.target.value)}
                  placeholder="0"
                  className="min-w-0 flex-1 bg-transparent font-mono text-3xl font-extrabold text-[var(--ct-text)] outline-none"
                />
                <div className="flex items-center gap-2 text-xs font-extrabold">
                  <span className="text-[var(--ct-text)]">
                    {orderTab === 'fiat' ? 'INR' : selectedOffer.unitLabel}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setOrderAmountInput(
                        orderTab === 'fiat'
                          ? String(selectedOffer.maxLimitInr)
                          : String(
                              Math.floor(
                                (selectedOffer.maxLimitInr / selectedOffer.priceInr) * 10000
                              ) / 10000
                            )
                      )
                    }
                    className="text-[#D97706] hover:underline dark:text-[#FCD535]"
                  >
                    Max
                  </button>
                </div>
              </div>
              <div className="mt-2 text-[11px] text-[var(--ct-text-dim)]">
                Limits: {formatFiatInr(selectedOffer.minLimitInr)} -{' '}
                {formatFiatInr(selectedOffer.maxLimitInr)}
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-[var(--ct-border)] pt-2.5 text-xs">
                <span className="text-[var(--ct-text-dim)]">I will receive</span>
                <span className="font-mono font-bold text-[var(--ct-text)]">
                  {estReceive > 0
                    ? `${estReceive} ${selectedOffer.unitLabel}`
                    : `-- ${selectedOffer.unitLabel}`}
                </span>
              </div>
            </div>

            {/* Collapsible Payment Method Selector (Screenshots 6 & 7) */}
            <div className="overflow-hidden rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-surface)]">
              <button
                type="button"
                onClick={() => setPayDropdownOpen((v) => !v)}
                className="flex w-full items-center justify-between px-4 py-3 text-xs font-bold text-[var(--ct-text)]"
              >
                <div className="flex items-center gap-2.5">
                  <PaymentPlatformLogo method={selectedPayMethod} size="md" />
                  <span>{selectedPayMethod}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#181A20] font-mono text-[10px] font-bold text-white">
                    {selectedOffer.paymentMethods.length}
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 text-[var(--ct-text-dim)] transition-transform ${payDropdownOpen ? 'rotate-180' : ''
                      }`}
                  />
                </div>
              </button>

              {payDropdownOpen && (
                <div className="divide-y divide-[var(--ct-border)] border-t border-[var(--ct-border)]">
                  {selectedOffer.paymentMethods.map((method) => {
                    const active = selectedPayMethod === method;
                    return (
                      <button
                        key={method}
                        type="button"
                        onClick={() => {
                          setSelectedPayMethod(method);
                          setPayDropdownOpen(false);
                        }}
                        className={`flex w-full items-center justify-between px-4 py-3 text-xs font-semibold transition ${active
                          ? 'bg-[#FCD535]/15 text-[var(--ct-text)]'
                          : 'text-[var(--ct-text-muted)] hover:bg-[var(--ct-card)]'
                          }`}
                      >
                        <span className="inline-flex items-center gap-2.5">
                          <PaymentPlatformLogo method={method} size="md" />
                          <span>{method}</span>
                        </span>
                        <span
                          className={`flex h-5 w-5 items-center justify-center rounded-full border ${active
                            ? 'border-[#F59E0B] bg-[#F59E0B] text-white'
                            : 'border-[var(--ct-border-strong)]'
                            }`}
                        >
                          {active && <Check className="h-3 w-3" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Merchant Completion Metadata */}
            <div className="flex items-center justify-between px-1 text-xs">
              <div>
                <div className="font-extrabold text-[var(--ct-text)]">
                  {selectedOffer.merchantName}
                </div>
                <div className="text-[11px] text-[var(--ct-text-dim)]">
                  Orders {selectedOffer.ordersCount} • Completion Rate{' '}
                  {selectedOffer.completionRatePct}%
                </div>
              </div>
              <div className="inline-flex items-center gap-1 font-mono text-xs font-bold text-[var(--ct-bull)]">
                <ThumbsUp className="h-3.5 w-3.5" />
                <span>{selectedOffer.completionRatePct}%</span>
              </div>
            </div>

            {errorMsg && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-[var(--ct-bear)]">
                {errorMsg}
              </div>
            )}
          </div>

          {/* Sticky Footer Action */}
          <div className="mt-6 flex items-center justify-between gap-4 border-t border-[var(--ct-border)] pt-4">
            <div>
              <div className="font-mono text-xl font-extrabold text-[var(--ct-text)]">
                {fiatInr > 0 ? formatFiatInr(fiatInr) : '₹0.00'}
              </div>
              <div className="text-[11px] text-[var(--ct-text-dim)]">
                Total Payable
              </div>
            </div>
            <button
              type="button"
              disabled={submitting || fiatInr <= 0}
              onClick={handleCreateOrder}
              className={`min-w-[140px] rounded-full py-3.5 text-sm font-extrabold transition disabled:opacity-45 ${isBuy
                ? 'bg-[#FCD535] text-[#181A20] hover:bg-[#F0B90B]'
                : 'bg-[#F6465D] text-white hover:opacity-95'
                }`}
            >
              {submitting ? 'Creating...' : isBuy ? 'Buy' : 'Sell'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // VIEW A: P2P MARKETPLACE & SUB-TABS (SCREENSHOT 5)
  // =========================================================================
  return (
    <div className="mx-auto max-w-3xl px-4 py-6 sm:py-8">
      <div className="rounded-3xl border border-[var(--ct-border-strong)] bg-[var(--ct-surface)] p-4 shadow-2xl sm:p-6">
        {/* Top Segmented Mode Switcher matching Screenshot 5 */}
        <div className="flex items-center justify-between gap-2 pb-3">
          <Link
            href="/dashboard"
            aria-label="Back to Portfolio"
            className="rounded-xl p-1.5 text-[var(--ct-text)] hover:bg-[var(--ct-card)]"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>

          <div className="flex items-center gap-4 text-sm font-bold">
            {(
              [
                { id: 'express', label: 'Express' },
                { id: 'p2p', label: 'P2P' },
                { id: 'block', label: 'Block Trade' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setDeskMode(m.id)}
                className={
                  deskMode === m.id
                    ? 'text-[var(--ct-text)]'
                    : 'text-[var(--ct-text-dim)] hover:text-[var(--ct-text)]'
                }
              >
                {m.label}
              </button>
            ))}
          </div>

          <span className="rounded-full border border-[var(--ct-border)] bg-[var(--ct-card)] px-2.5 py-1 text-xs font-bold text-[var(--ct-text)]">
            INR ▾
          </span>
        </div>

        {/* Escrow Notice */}
        <div className="flex items-center gap-2 rounded-xl bg-[var(--ct-card)] px-3 py-2 text-[11px] text-[var(--ct-text-muted)]">
          <Megaphone className="h-3.5 w-3.5 shrink-0 text-[#F0B90B]" />
          <span className="truncate">
            Escrow protected. Only transfer INR to verified merchant/treasury UPI handles inside your order.
          </span>
        </div>

        {/* Sub-tab: User's P2P Orders History */}
        {bottomTab === 'orders' ? (
          <div className="mt-5 space-y-3">
            <h2 className="text-sm font-extrabold text-[var(--ct-text)]">
              My P2P Escrow Orders ({orders.length})
            </h2>
            {orders.length === 0 ? (
              <div className="py-12 text-center text-xs text-[var(--ct-text-muted)]">
                No P2P orders placed yet. Switch back to the P2P tab to start an order.
              </div>
            ) : (
              orders.map((ord) => (
                <button
                  key={ord.id}
                  type="button"
                  onClick={() => setActiveOrderId(ord.id)}
                  className="flex w-full items-center justify-between rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-card)] p-4 text-left transition hover:border-[#FCD535]"
                >
                  <div>
                    <div className="text-xs font-extrabold text-[var(--ct-text)]">
                      {ord.side} {ord.assetSymbol} • #{ord.orderNumber}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[var(--ct-text-dim)]">
                      {ord.merchantName} • {ord.paymentMethod}
                    </div>
                  </div>
                  <div className="text-right font-mono">
                    <div className="text-xs font-extrabold text-[var(--ct-text)]">
                      {formatFiatInr(ord.fiatAmountInr)}
                    </div>
                    <div
                      className={`inline-flex items-center gap-1 text-[10px] font-bold uppercase ${ord.status === 'CANCELLED' || ord.status === 'DISPUTED'
                        ? 'text-[var(--ct-bear)]'
                        : ord.status === 'PROOF_SUBMITTED' ||
                          ord.status === 'PENDING_PAYMENT'
                          ? 'text-[#D97706] dark:text-[#FCD535]'
                          : 'text-[var(--ct-bull)]'
                        }`}
                    >
                      {ord.status === 'PROOF_SUBMITTED' && (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      )}
                      <span>
                        {ord.status === 'PROOF_SUBMITTED'
                          ? 'Verifying...'
                          : ord.status === 'PENDING_PAYMENT'
                            ? 'Pending Payment'
                            : ord.status === 'COMPLETED'
                              ? 'Completed'
                              : ord.status.replace('_', ' ')}
                      </span>
                    </div>
                  </div>
                </button>
              ))
            )}
          </div>
        ) : bottomTab === 'ads' ? (
          <div className="py-12 text-center text-xs text-[var(--ct-text-muted)]">
            Merchant Ad posting unlocks for Institutional Treasury desks. Verified users can trade any listed P2P offer immediately.
          </div>
        ) : bottomTab === 'profile' ? (
          <div className="mt-5 space-y-3 rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-card)] p-4 text-xs">
            <div className="font-extrabold text-[var(--ct-text)]">
              P2P Trader Profile ({portfolio?.user?.fullName || 'Guest'})
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--ct-text-dim)]">KYC Status</span>
              <span className="font-bold uppercase text-[var(--ct-bull)]">
                {portfolio?.user?.kycStatus || 'Sign In Required'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--ct-text-dim)]">Total P2P Orders</span>
              <span className="font-mono font-bold text-[var(--ct-text)]">
                {orders.length}
              </span>
            </div>
            <Link
              href="/support?topic=p2p"
              className="inline-flex items-center gap-1.5 font-bold text-[#D97706] hover:underline dark:text-[#FCD535]"
            >
              <HelpCircle className="h-3.5 w-3.5" />
              Open P2P Help &amp; Dispute Support
            </Link>
          </div>
        ) : (
          /* Marketplace Offer List */
          <>
            {/* Buy / Sell Pills */}
            <div className="mt-4 flex items-center justify-between gap-3">
              <div className="inline-flex rounded-full bg-[var(--ct-card)] p-1">
                <button
                  type="button"
                  onClick={() => setSide('BUY')}
                  className={`rounded-full px-5 py-1.5 text-xs font-extrabold transition ${side === 'BUY'
                    ? 'bg-[#0ECB81] text-white shadow-sm'
                    : 'text-[var(--ct-text-muted)]'
                    }`}
                >
                  Buy
                </button>
                <button
                  type="button"
                  onClick={() => setSide('SELL')}
                  className={`rounded-full px-5 py-1.5 text-xs font-extrabold transition ${side === 'SELL'
                    ? 'bg-[#F6465D] text-white shadow-sm'
                    : 'text-[var(--ct-text-muted)]'
                    }`}
                >
                  Sell
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <select
                  value={assetFilter}
                  onChange={(e) => setAssetFilter(e.target.value)}
                  className="rounded-xl border border-[var(--ct-border)] bg-[var(--ct-card)] px-2.5 py-1.5 font-bold text-[var(--ct-text)] outline-none"
                >
                  <option value="ALL">All Assets</option>
                  <option value="USDT">USDT</option>
                  <option value="BTC">BTC</option>
                  <option value="ETH">ETH</option>
                  <option value="SOL">SOL</option>
                  <option value="TON">TON</option>
                </select>
                <input
                  type="number"
                  value={minAmountFilter}
                  onChange={(e) => setMinAmountFilter(e.target.value)}
                  placeholder="Amount INR"
                  className="w-24 rounded-xl border border-[var(--ct-border)] bg-[var(--ct-card)] px-2.5 py-1.5 font-mono text-xs text-[var(--ct-text)] outline-none"
                />
                <select
                  value={methodFilter}
                  onChange={(e) => setMethodFilter(e.target.value)}
                  className="rounded-xl border border-[var(--ct-border)] bg-[var(--ct-card)] px-2.5 py-1.5 font-semibold text-[var(--ct-text)] outline-none"
                >
                  <option value="ALL">All Methods</option>
                  <option value="UPI">UPI</option>
                  <option value="Google Pay">Google Pay</option>
                  <option value="PhonePe">PhonePe</option>
                  <option value="Paytm">Paytm</option>
                  <option value="IMPS">IMPS</option>
                </select>
                <Filter className="hidden h-4 w-4 text-[var(--ct-text-dim)] sm:block" />
              </div>
            </div>

            {deskMode === 'express' && (
              <div className="mt-4 rounded-2xl border border-[#FCD535]/40 bg-[#FCD535]/10 p-3 text-xs text-[var(--ct-text)]">
                Express mode automatically highlights top-rated merchants for fastest settlement.
              </div>
            )}

            {/* Merchant Offer Cards */}
            <div className="mt-4 space-y-3">
              {loading ? (
                <div className="py-10 text-center text-xs text-[var(--ct-text-muted)]">
                  Loading verified P2P desks...
                </div>
              ) : filteredOffers.length === 0 ? (
                <div className="rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-card)] px-4 py-10 text-center text-xs text-[var(--ct-text-muted)]">
                  {offers.length === 0
                    ? 'No active P2P desks listed right now. Verified P2P merchants registered via the Admin Panel appear here automatically.'
                    : 'No offers match these filters. Try clearing Amount or switching payment method.'}
                </div>
              ) : (
                filteredOffers.map((offer) => (
                  <div
                    key={offer.id}
                    className="relative overflow-hidden rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-card)] p-4 transition hover:border-[#FCD535]"
                  >
                    {offer.isTopPick && (
                      <div className="absolute right-0 top-0 rounded-bl-xl bg-[#433018] px-3 py-1 text-[10px] font-bold text-[#FCD535]">
                        Top Picks for Verified Users
                      </div>
                    )}

                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#F59E0B] text-xs font-extrabold text-white">
                          {offer.merchantName[0]}
                        </div>
                        <div>
                          <div className="text-xs font-extrabold text-[var(--ct-text)]">
                            {offer.merchantName}
                          </div>
                          <div className="flex items-center gap-2 text-[11px] text-[var(--ct-text-dim)]">
                            <span>⏱ {offer.releaseMinutes}m</span>
                            {offer.isFastRelease && (
                              <span className="font-semibold text-[#F59E0B]">
                                ⚡ Fast release
                              </span>
                            )}
                            <span>
                              {offer.ordersCount} Orders ({offer.completionRatePct}%)
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 flex items-end justify-between gap-3">
                      <div className="space-y-1">
                        <div className="font-mono text-2xl font-extrabold text-[var(--ct-text)]">
                          {formatFiatInr(offer.priceInr)}
                          <span className="ml-1.5 text-[11px] font-semibold text-[var(--ct-text-dim)]">
                            / {offer.unitLabel}
                          </span>
                        </div>
                        <div className="text-[11px] text-[var(--ct-text-muted)]">
                          Limits{' '}
                          <span className="font-mono font-semibold text-[var(--ct-text)]">
                            {formatFiatInr(offer.minLimitInr)} -{' '}
                            {formatFiatInr(offer.maxLimitInr)}
                          </span>
                        </div>
                        <div className="text-[11px] text-[var(--ct-text-muted)]">
                          Available{' '}
                          <span className="font-mono font-semibold text-[var(--ct-text)]">
                            {offer.availableUnits.toLocaleString('en-US')} {offer.unitLabel}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-2 pt-1.5 text-[10px] font-semibold text-[var(--ct-text-muted)]">
                          {offer.paymentMethods.slice(0, 4).map((pm) => (
                            <span
                              key={pm}
                              className="inline-flex items-center gap-1 rounded-md border border-[var(--ct-border)] bg-[var(--ct-surface)] px-1.5 py-0.5"
                            >
                              <PaymentPlatformLogo method={pm} size="sm" />
                              <span>{pm}</span>
                            </span>
                          ))}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleOpenOffer(offer)}
                        className={`rounded-full px-6 py-2.5 text-xs font-extrabold shadow-sm transition ${offer.side === 'BUY'
                          ? 'bg-[#FCD535] text-[#181A20] hover:bg-[#F0B90B]'
                          : 'bg-[#F6465D] text-white hover:opacity-95'
                          }`}
                      >
                        {offer.side === 'BUY' ? 'Buy' : 'Sell'}
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </>
        )}

        {/* Bottom P2P Navigation Strip matching Screenshot 5 */}
        <div className="mt-6 grid grid-cols-4 border-t border-[var(--ct-border)] pt-3 text-center text-[11px] font-bold">
          {[
            { id: 'p2p', label: 'P2P', icon: LayoutGrid },
            { id: 'orders', label: `Orders (${orders.length})`, icon: FileText },
            { id: 'ads', label: 'Ads', icon: Megaphone },
            { id: 'profile', label: 'Profile', icon: User },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = bottomTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() =>
                  setBottomTab(tab.id as 'p2p' | 'orders' | 'ads' | 'profile')
                }
                className={`flex flex-col items-center gap-1 py-1 ${active ? 'text-[var(--ct-text)]' : 'text-[var(--ct-text-dim)]'
                  }`}
              >
                <Icon className="h-4 w-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default function P2PPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-3xl px-4 py-16 text-center text-xs text-[var(--ct-text-muted)]">
          Loading NexCoin P2P Escrow Desk...
        </div>
      }
    >
      <P2PContent />
    </Suspense>
  );
}
