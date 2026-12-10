import React from 'react';
import type { P2PPaymentMethod } from '@/types/trading';

interface PaymentPlatformLogoProps {
  method: P2PPaymentMethod | string;
  size?: 'sm' | 'md';
}

export function PaymentPlatformLogo({
  method,
  size = 'md',
}: PaymentPlatformLogoProps) {
  const boxCls =
    size === 'sm'
      ? 'h-5 w-5 rounded-md'
      : 'h-7 w-7 rounded-lg';

  switch (method) {
    case 'UPI':
      return (
        <span
          className={`inline-flex shrink-0 items-center justify-center border border-emerald-500/30 bg-white shadow-xs ${boxCls}`}
          aria-hidden="true"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none">
            <path d="M9.5 4.5L15 12L9.5 19.5V4.5Z" fill="#097939" />
            <path d="M13 4.5L18.5 12L13 19.5V15.4L15.6 12L13 8.6V4.5Z" fill="#F37021" />
            <path d="M5.5 7H8.2V17H5.5V7Z" fill="#097939" opacity="0.22" />
          </svg>
        </span>
      );

    case 'PhonePe':
      return (
        <span
          className={`inline-flex shrink-0 items-center justify-center bg-[#5F259F] text-white shadow-xs ${boxCls}`}
          aria-hidden="true"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none">
            <path
              d="M7 7.5H17M12.5 7.5V16.5M9.2 10.5C9.2 12.6 10.4 13.8 12.5 13.8C14.1 13.8 15.2 13 15.5 11.4"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M12.5 7.5L15.5 5"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
        </span>
      );

    case 'Paytm':
      return (
        <span
          className={`inline-flex shrink-0 items-center justify-center border border-[#00BAF2]/40 bg-white shadow-xs ${boxCls}`}
          aria-hidden="true"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none">
            <rect x="3" y="6" width="18" height="7" rx="3.5" fill="#002970" />
            <rect x="3" y="14.5" width="18" height="3.5" rx="1.75" fill="#00BAF2" />
            <path
              d="M7.5 11V8H9.6C10.5 8 11 8.4 11 9.1C11 9.8 10.5 10.2 9.6 10.2H7.5"
              stroke="#FFFFFF"
              strokeWidth="1.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M13.5 8L15 11L16.5 8"
              stroke="#00BAF2"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
      );

    case 'Google Pay':
      return (
        <span
          className={`inline-flex shrink-0 items-center justify-center border border-slate-200 bg-white shadow-xs ${boxCls}`}
          aria-hidden="true"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none">
            <path
              d="M20.2 12.2C20.2 11.6 20.1 11 20 10.5H12V13.8H16.6C16.4 14.9 15.8 15.8 14.9 16.4V18.5H17.7C19.3 17 20.2 14.8 20.2 12.2Z"
              fill="#4285F4"
            />
            <path
              d="M12 20.5C14.3 20.5 16.2 19.7 17.7 18.5L14.9 16.4C14.1 16.9 13.1 17.2 12 17.2C9.8 17.2 7.9 15.7 7.2 13.7H4.3V15.9C5.8 18.7 8.7 20.5 12 20.5Z"
              fill="#34A853"
            />
            <path
              d="M7.2 13.7C7 13.2 6.9 12.6 6.9 12C6.9 11.4 7 10.8 7.2 10.3V8.1H4.3C3.7 9.3 3.4 10.6 3.4 12C3.4 13.4 3.7 14.7 4.3 15.9L7.2 13.7Z"
              fill="#FBBC05"
            />
            <path
              d="M12 6.8C13.3 6.8 14.4 7.2 15.3 8.1L17.8 5.6C16.2 4.2 14.3 3.5 12 3.5C8.7 3.5 5.8 5.3 4.3 8.1L7.2 10.3C7.9 8.3 9.8 6.8 12 6.8Z"
              fill="#EA4335"
            />
          </svg>
        </span>
      );

    case 'IMPS':
      return (
        <span
          className={`inline-flex shrink-0 items-center justify-center bg-gradient-to-br from-amber-500 to-orange-600 text-white shadow-xs ${boxCls}`}
          aria-hidden="true"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none">
            <path
              d="M13 3L5.5 13H11.5L10.5 21L18.5 11H12.5L13 3Z"
              fill="currentColor"
            />
          </svg>
        </span>
      );

    default:
      return (
        <span
          className={`inline-flex shrink-0 items-center justify-center bg-indigo-600 text-white shadow-xs ${boxCls}`}
          aria-hidden="true"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none">
            <path
              d="M3.5 9.5L12 4.5L20.5 9.5H3.5Z"
              fill="currentColor"
            />
            <path
              d="M5.5 11.5V17.5M10 11.5V17.5M14 11.5V17.5M18.5 11.5V17.5M3.5 19.5H20.5"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
            />
          </svg>
        </span>
      );
  }
}
