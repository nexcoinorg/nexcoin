import React from 'react';
import { BRAND_CONFIG } from '@/config/brand';

export function BrandLogo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <span className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 via-indigo-600 to-emerald-500 shadow-lg shadow-indigo-500/20">
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className="text-white"
        >
          <path
            d="M4 16L9.5 10.5L13.5 14L20 7"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M15.5 7H20V11.5"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <rect x="4" y="18.5" width="16" height="2" rx="1" fill="currentColor" opacity="0.65" />
        </svg>
      </span>
      {!compact && (
        <span className="flex flex-col leading-none">
          <span className="text-base font-bold tracking-tight text-[var(--ct-text)]">
            {BRAND_CONFIG.companyName}
          </span>
          <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-[var(--ct-bull)]">
            Equities • ETFs
          </span>
        </span>
      )}
    </span>
  );
}
