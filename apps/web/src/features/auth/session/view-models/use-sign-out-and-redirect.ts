'use client';

import { useCallback } from 'react';
import { useRouter } from 'next/navigation';

import { useAuthSessionViewModel } from './use-auth-session-view-model';

export function useSignOutAndRedirect() {
  const router = useRouter();
  const { signOut, isSigningOut } = useAuthSessionViewModel();

  const signOutAndRedirect = useCallback(async () => {
    await signOut();
    router.push('/');
  }, [signOut, router]);

  return { signOutAndRedirect, isSigningOut };
}
