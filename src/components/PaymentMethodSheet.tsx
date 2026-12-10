'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeftRight,
  ArrowRight,
  ChevronDown,
  CreditCard,
  QrCode,
  X,
} from 'lucide-react';
import { useMarket } from '@/components/MarketProvider';

interface PaymentMethodSheetProps {
  open: boolean;
  onClose: () => void;
}

export function PaymentMethodSheet({ open, onClose }: PaymentMethodSheetProps) {
  const { openCheckout } = useMarket();
  const [currency, setCurrency] = useState<'USDT'>('USDT');

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-t-3xl border border-[var(--ct-border)] bg-[var(--ct-surface)] p-5 pb-8 shadow-2xl sm:rounded-3xl sm:pb-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-[var(--ct-border-strong)] sm:hidden" />

        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-base font-extrabold text-[var(--ct-text)]">
            Select Payment Method
          </h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCurrency('USDT')}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--ct-border)] bg-[var(--ct-card)] px-2.5 py-1 text-xs font-bold text-[var(--ct-text)]"
            >
              <span className="flex h-4 w-4 items-center justify-center rounded-full bg-emerald-600 text-[10px] font-extrabold text-white">
                ₮
              </span>
              <span>{currency}</span>
              <ChevronDown className="h-3 w-3 text-[var(--ct-text-dim)]" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close payment method sheet"
              className="rounded-lg p-1 text-[var(--ct-text-dim)] hover:bg-[var(--ct-card)] hover:text-[var(--ct-text)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="divide-y divide-[var(--ct-border)]">
          <Link
            href="/deposit"
            onClick={onClose}
            className="flex items-center gap-3.5 py-4 transition hover:opacity-85"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--ct-card)] text-[var(--ct-text)]">
              <QrCode className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-bold text-[var(--ct-text)]">
                Deposit Crypto / USDT QR
              </div>
              <div className="mt-0.5 text-xs text-[var(--ct-text-muted)]">
                Transfer USDT or select any crypto asset (BTC, ETH, SOL, TON) from your wallet.
              </div>
            </div>
            <ArrowRight className="h-4 w-4 shrink-0 text-[var(--ct-text-dim)]" />
          </Link>

          <Link
            href="/p2p"
            onClick={onClose}
            className="flex items-center gap-3.5 py-4 transition hover:opacity-85"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--ct-card)] text-[var(--ct-text)]">
              <ArrowLeftRight className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-bold text-[var(--ct-text)]">
                P2P Trading (USDT)
              </div>
              <div className="mt-0.5 text-xs text-[var(--ct-text-muted)]">
                Buy &amp; sell USDT, BTC, SOL with verified merchants • UPI, Google Pay, PhonePe, Bank.
              </div>
            </div>
            <ArrowRight className="h-4 w-4 shrink-0 text-[var(--ct-text-dim)]" />
          </Link>

          <button
            type="button"
            onClick={() => {
              onClose();
              openCheckout({ purpose: 'deposit', amountInr: 200 });
            }}
            className="flex w-full items-center gap-3.5 py-4 text-left transition hover:opacity-85"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--ct-card)] text-[var(--ct-text)]">
              <CreditCard className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-bold text-[var(--ct-text)]">
                Buy with Card, UPI &amp; Bank Transfer
              </div>
              <div className="mt-0.5 text-xs text-[var(--ct-text-muted)]">
                Visa, Mastercard, UPI, Bank Transfer (IMPS/NEFT).
              </div>
            </div>
            <ArrowRight className="h-4 w-4 shrink-0 text-[var(--ct-text-dim)]" />
          </button>
        </div>
      </div>
    </div>
  );
}
