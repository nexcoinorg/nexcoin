'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  CheckCircle2,
  Coins,
  Layers,
  Lock,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { useMarket } from '@/components/MarketProvider';
import { formatCompactVolume, formatInr } from '@/lib/format';
import type { EarnPoolConfig, EarnSubscriptionRecord } from '@/types/trading';

export default function EarnPage() {
  const { portfolio, refreshPortfolio, openCheckout } = useMarket();
  const [pools, setPools] = useState<EarnPoolConfig[]>([]);
  const [subs, setSubs] = useState<EarnSubscriptionRecord[]>([]);
  const [amounts, setAmounts] = useState<Record<string, number>>({});
  const [busyPool, setBusyPool] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/earn', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data) {
          setPools(data.pools || []);
          setSubs(data.subscriptions || []);
        }
      })
      .catch(() => {
        // Ignore transient network errors
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSubscribe = async (pool: EarnPoolConfig) => {
    setBusyPool(pool.id);
    setStatusMsg(null);
    const amountInr = amounts[pool.id] ?? pool.minStakeInr;
    try {
      const res = await fetch('/api/earn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'subscribe',
          poolId: pool.id,
          amountInr,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusMsg({
          type: 'error',
          text: data.error || 'Could not subscribe to pool.',
        });
        return;
      }
      setSubs(data.subscriptions || []);
      await refreshPortfolio();
      setStatusMsg({
        type: 'success',
        text: `Allocated ${formatInr(amountInr)} to ${pool.name}!`,
      });
    } finally {
      setBusyPool(null);
    }
  };

  const handleRedeem = async (subId: string) => {
    setBusyPool(subId);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/earn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'redeem',
          subscriptionId: subId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusMsg({
          type: 'error',
          text: data.error || 'Could not redeem position.',
        });
        return;
      }
      setSubs(data.subscriptions || []);
      await refreshPortfolio();
      setStatusMsg({
        type: 'success',
        text: 'Principal redeemed directly back to your Trading Wallet.',
      });
    } finally {
      setBusyPool(null);
    }
  };

  const availableInr = portfolio?.wallet?.availableBalanceInr || 0;
  const activeStaked = subs
    .filter((s) => s.status === 'ACTIVE')
    .reduce((acc, s) => acc + s.amountInr, 0);

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:py-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--ct-text-muted)] hover:text-[var(--ct-text)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Portfolio Hub
          </Link>
          <h1 className="mt-2 flex items-center gap-2 text-2xl font-extrabold text-[var(--ct-text)] sm:text-3xl">
            <Sparkles className="h-6 w-6 text-[#F0B90B]" />
            NexCoin Launchpool &amp; Crypto Earn
          </h1>
          <p className="mt-1 text-xs text-[var(--ct-text-muted)]">
            Stake USDT and top crypto assets into Launchpool vaults to farm daily USDT rewards.
          </p>
        </div>

        <div className="flex items-center gap-3 rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-surface)] px-4 py-3 text-xs">
          <div>
            <div className="text-[var(--ct-text-dim)]">Available Wallet</div>
            <div className="font-mono text-sm font-extrabold text-[var(--ct-text)]">
              {formatInr(availableInr)}
            </div>
          </div>
          <div className="h-7 w-px bg-[var(--ct-border)]" />
          <div>
            <div className="text-[var(--ct-text-dim)]">Active Staked</div>
            <div className="font-mono text-sm font-extrabold text-[var(--ct-bull)]">
              {formatInr(activeStaked)}
            </div>
          </div>
          <button
            type="button"
            onClick={() => openCheckout({ purpose: 'deposit', amountInr: 100 })}
            className="ml-1 inline-flex items-center gap-1 rounded-xl bg-[#FCD535] px-3 py-2 font-bold text-[#181A20]"
          >
            <Wallet className="h-3.5 w-3.5" />
            Deposit USDT
          </button>
        </div>
      </div>

      {statusMsg && (
        <div
          className={`flex items-center gap-2 rounded-2xl border p-3.5 text-xs font-semibold ${
            statusMsg.type === 'success'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-[var(--ct-bull)]'
              : 'border-rose-500/30 bg-rose-500/10 text-[var(--ct-bear)]'
          }`}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{statusMsg.text}</span>
        </div>
      )}

      {/* Yield Pools Grid */}
      <div className="grid gap-5 md:grid-cols-3">
        {pools.map((pool) => {
          const val = amounts[pool.id] ?? pool.minStakeInr;
          const dailyEst = Math.round(((val * (pool.apyPct / 100)) / 365) * 100) / 100;
          return (
            <div
              key={pool.id}
              className="flex flex-col justify-between rounded-3xl border border-[var(--ct-border-strong)] bg-[var(--ct-surface)] p-5 shadow-xl"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[10px] font-bold text-[var(--ct-bull)]">
                    <Layers className="h-3 w-3" />
                    {pool.badge}
                  </span>
                  <span className="font-mono text-[11px] font-bold text-[var(--ct-text-dim)]">
                    {pool.assetSymbol}
                  </span>
                </div>

                <h2 className="mt-3 text-base font-extrabold text-[var(--ct-text)]">
                  {pool.name}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[var(--ct-text-muted)]">
                  {pool.description}
                </p>

                <div className="mt-4 flex items-baseline justify-between rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-card)] p-3.5">
                  <div>
                    <div className="text-[10px] font-bold uppercase text-[var(--ct-text-dim)]">
                      Target APY
                    </div>
                    <div className="font-mono text-2xl font-extrabold text-[var(--ct-bull)]">
                      {pool.apyPct.toFixed(2)}%
                    </div>
                  </div>
                  <div className="text-right text-xs">
                    <div className="text-[var(--ct-text-dim)]">Total TVL</div>
                    <div className="font-mono font-bold text-[var(--ct-text)]">
                      ${formatCompactVolume(pool.totalPoolInr)} USDT
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-4 space-y-2.5">
                <div className="flex items-center justify-between text-[11px] text-[var(--ct-text-dim)]">
                  <span>Stake USDT (Min {pool.minStakeInr} USDT)</span>
                  <span className="font-mono text-[var(--ct-bull)]">
                    ~{dailyEst} USDT/day
                  </span>
                </div>
                <input
                  type="number"
                  min={pool.minStakeInr}
                  value={val}
                  onChange={(e) =>
                    setAmounts((prev) => ({
                      ...prev,
                      [pool.id]: Math.max(0, Number(e.target.value)),
                    }))
                  }
                  className="w-full rounded-xl border border-[var(--ct-border-strong)] bg-[var(--ct-card)] px-3 py-2 font-mono text-xs font-bold text-[var(--ct-text)] outline-none focus:border-[#FCD535]"
                />
                {portfolio?.authenticated ? (
                  <button
                    type="button"
                    disabled={busyPool === pool.id}
                    onClick={() => handleSubscribe(pool)}
                    className="w-full rounded-xl bg-[#FCD535] py-2.5 text-xs font-extrabold text-[#181A20] hover:bg-[#F0B90B] disabled:opacity-50"
                  >
                    {busyPool === pool.id ? 'Allocating...' : 'Stake in Launchpool'}
                  </button>
                ) : (
                  <Link
                    href="/auth/login"
                    className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#FCD535] py-2.5 text-xs font-extrabold text-[#181A20]"
                  >
                    <Lock className="h-3.5 w-3.5" />
                    Sign In to Stake
                  </Link>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* User Active & Redeemed Launchpool Positions */}
      <div className="rounded-3xl border border-[var(--ct-border)] bg-[var(--ct-surface)] p-5">
        <div className="mb-4 flex items-center gap-2 text-sm font-extrabold text-[var(--ct-text)]">
          <Coins className="h-4 w-4 text-[#F0B90B]" />
          <span>My Launchpool Positions ({subs.length})</span>
        </div>

        {subs.length === 0 ? (
          <div className="py-8 text-center text-xs text-[var(--ct-text-muted)]">
            No active Earn positions yet. Deposit USDT or stake above to begin farming daily yield.
          </div>
        ) : (
          <div className="space-y-2.5">
            {subs.map((s) => (
              <div
                key={s.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--ct-border)] bg-[var(--ct-card)] p-3.5 text-xs"
              >
                <div>
                  <div className="font-bold text-[var(--ct-text)]">
                    {s.poolName}
                  </div>
                  <div className="font-mono text-[11px] text-[var(--ct-text-dim)]">
                    {s.apyPct}% APY • Est. {s.estimatedDailyRewardInr} USDT/day
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="text-right font-mono">
                    <div className="font-extrabold text-[var(--ct-text)]">
                      {formatInr(s.amountInr)}
                    </div>
                    <div
                      className={`text-[10px] font-bold uppercase ${
                        s.status === 'ACTIVE'
                          ? 'text-[var(--ct-bull)]'
                          : 'text-[var(--ct-text-dim)]'
                      }`}
                    >
                      {s.status}
                    </div>
                  </div>
                  {s.status === 'ACTIVE' && (
                    <button
                      type="button"
                      disabled={busyPool === s.id}
                      onClick={() => handleRedeem(s.id)}
                      className="rounded-xl border border-[var(--ct-border-strong)] bg-[var(--ct-surface)] px-3 py-1.5 font-bold text-[var(--ct-text)] hover:border-[#FCD535]"
                    >
                      {busyPool === s.id ? 'Redeeming...' : 'Redeem'}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
