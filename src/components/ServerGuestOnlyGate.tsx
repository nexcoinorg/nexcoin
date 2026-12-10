import React from 'react';
import { redirect } from 'next/navigation';
import { getActiveUserIdFromSession } from '@/lib/session';
import { getPortfolioSnapshot } from '@/lib/store';

export async function ServerGuestOnlyGate({
  children,
}: {
  children: React.ReactNode;
}) {
  const userId = await getActiveUserIdFromSession();
  if (userId) {
    const snap = await getPortfolioSnapshot(userId);
    if (snap.authenticated && snap.user) {
      redirect(snap.user.kycStatus === 'verified' ? '/dashboard' : '/auth/verify');
    }
  }
  return <>{children}</>;
}
