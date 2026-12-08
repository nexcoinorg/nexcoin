import React from 'react';
import Link from 'next/link';
import { BrandLogo } from '@/components/BrandLogo';
import { BRAND_CONFIG } from '@/config/brand';

export function Footer() {
  return (
    <footer className="mt-16 border-t border-[var(--ct-border)] bg-[var(--ct-surface)]/70">
      <div className="mx-auto max-w-7xl px-4 pb-24 pt-12 lg:pb-12">
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-4">
            <BrandLogo />
            <p className="text-xs leading-relaxed text-[var(--ct-text-muted)]">
              {BRAND_CONFIG.tagline}. Engineered for real-time USDT spot &amp; futures trading and P2P liquidity.
            </p>
            <div className="inline-flex items-center gap-2 rounded-xl border border-[var(--ct-border)] bg-[var(--ct-card)] px-3 py-1.5 text-[11px] text-[var(--ct-text-muted)]">
              <span className="h-2 w-2 rounded-full bg-[var(--ct-bull)]" />
              <span>Real-Time Crypto Feed • Card, UPI &amp; Bank Verified</span>
            </div>
          </div>

          <div>
            <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-[var(--ct-text)]">
              Trading Platform
            </h3>
            <ul className="space-y-2 text-xs text-[var(--ct-text-muted)]">
              <li>
                <Link href="/markets" className="hover:text-[var(--ct-text)]">
                  Live Crypto Screener
                </Link>
              </li>
              <li>
                <Link href="/trade" className="hover:text-[var(--ct-text)]">
                  Web Trading Terminal
                </Link>
              </li>
              <li>
                <Link href="/dashboard" className="hover:text-[var(--ct-text)]">
                  Portfolio & Watchlists
                </Link>
              </li>
              <li>
                <Link href="/#features" className="hover:text-[var(--ct-text)]">
                  Platform Capabilities
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-[var(--ct-text)]">
              Account & Verification
            </h3>
            <ul className="space-y-2 text-xs text-[var(--ct-text-muted)]">
              <li>
                <Link href="/auth/signup" className="hover:text-[var(--ct-text)]">
                  Open Trading Account
                </Link>
              </li>
              <li>
                <Link href="/auth/login" className="hover:text-[var(--ct-text)]">
                  Trader Sign In
                </Link>
              </li>
              <li>
                <Link href="/auth/verify" className="hover:text-[var(--ct-text)]">
                  OTP & PAN/Aadhaar KYC
                </Link>
              </li>
              <li>
                <Link href="/dashboard#admin-ledger" className="hover:text-[var(--ct-text)]">
                  Treasury Settlement Ledger
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-[var(--ct-text)]">
              Risk Disclosure
            </h3>
            <p className="text-xs leading-relaxed text-[var(--ct-text-dim)]">
              {BRAND_CONFIG.complianceNotice}
            </p>
            <p className="mt-2 font-mono text-[11px] text-[var(--ct-text-muted)]">
              Support: {BRAND_CONFIG.supportEmail}
            </p>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-3 border-t border-[var(--ct-border)] pt-6 text-[11px] text-[var(--ct-text-dim)] sm:flex-row sm:items-center">
          <span>
            © 2026 {BRAND_CONFIG.companyName} Financial Technologies. All rights reserved.
          </span>
          <span className="font-mono">
            256-Bit Encrypted • Direct Card, UPI &amp; Bank Settlement
          </span>
        </div>
      </div>
    </footer>
  );
}
