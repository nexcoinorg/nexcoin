import React, { Suspense } from 'react';
import { TradingTerminalView } from '@/components/TradingTerminalView';

export default function TradePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-16 text-center text-sm text-[var(--ct-text-muted)]">
          Loading trading terminal...
        </div>
      }
    >
      <TradingTerminalView />
    </Suspense>
  );
}
