import React, { Suspense } from 'react';
import { AuthOnboardingView } from '@/components/AuthOnboardingView';

export default function VerifyPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl px-4 py-16 text-center text-sm text-[var(--ct-text-muted)]">
          Loading verification portal...
        </div>
      }
    >
      <AuthOnboardingView initialView="verify" />
    </Suspense>
  );
}
