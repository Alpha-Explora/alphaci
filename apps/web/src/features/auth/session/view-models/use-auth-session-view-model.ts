'use client';

import { useCallback, useEffect, useState } from 'react';

import { useLatestRequestSequence } from '@shared/async/latest-request-sequence';

import {
  authErrorStatus,
  getCurrentSession,
  signOut as requestSignOut,
  updateName as requestUpdateName,
} from '../data/auth-repository';
import type { AuthSession } from '../model/auth-types';

export type AuthSessionStatus =
  'loading' | 'signed-out' | 'signed-in' | 'error';

export interface AuthSessionViewModel {
  status: AuthSessionStatus;
  session: AuthSession | null;
  error: string | null;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
  isSigningOut: boolean;
  updateName: (name: string | null) => Promise<string | null>;
}

function getFriendlyAuthError(error: unknown): string {
  const status = authErrorStatus(error);
  if (status !== null) {
    if (status === 401 || status === 403) {
      return 'Please sign in with GitHub to continue.';
    }

    return `Session check failed with status ${status}.`;
  }

  return 'Unable to verify your session right now.';
}

function nameError(error: unknown): string {
  return authErrorStatus(error) === 400
    ? 'Use at least one letter, without special symbols or hidden characters.'
    : 'Your name could not be saved. Try again in a moment.';
}

export function useAuthSessionViewModel(): AuthSessionViewModel {
  const [status, setStatus] = useState<AuthSessionStatus>('loading');
  const [session, setSession] = useState<AuthSession | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const requests = useLatestRequestSequence();

  const applySession = useCallback((current: AuthSession) => {
    setSession(current);
    setStatus('signed-in');
    setError(null);
  }, []);

  const refresh = useCallback(async () => {
    const lease = requests.begin();

    setStatus('loading');
    setError(null);

    try {
      const current = await getCurrentSession();

      if (!lease.isCurrent()) {
        return;
      }

      applySession(current);
    } catch (cause) {
      if (!lease.isCurrent()) {
        return;
      }

      const status = authErrorStatus(cause);
      if (status === 401 || status === 403) {
        setSession(null);
        setStatus('signed-out');
        return;
      }

      setSession(null);
      setStatus('error');
      setError(getFriendlyAuthError(cause));
    }
  }, [applySession, requests]);

  useEffect(() => {
    const lease = requests.begin();

    async function loadInitialSession() {
      try {
        const current = await getCurrentSession();

        if (!lease.isCurrent()) {
          return;
        }

        applySession(current);
      } catch (cause) {
        if (!lease.isCurrent()) {
          return;
        }

        const status = authErrorStatus(cause);
        if (status === 401 || status === 403) {
          setSession(null);
          setStatus('signed-out');
          return;
        }

        setSession(null);
        setStatus('error');
        setError(getFriendlyAuthError(cause));
      }
    }

    void loadInitialSession();

    return () => lease.cancel();
  }, [applySession, requests]);

  useEffect(() => {
    function handleFocus() {
      if (document.visibilityState === 'hidden') return;

      const lease = requests.begin();

      void getCurrentSession()
        .then((current) => {
          if (!lease.isCurrent()) return;
          applySession(current);
        })
        .catch(() => {});
    }

    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleFocus);
    return () => {
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleFocus);
    };
  }, [applySession, requests]);

  const signOut = useCallback(async () => {
    setIsSigningOut(true);
    try {
      await requestSignOut();
      await refresh();
    } finally {
      setIsSigningOut(false);
    }
  }, [refresh]);

  const updateName = useCallback(
    async (name: string | null) => {
      try {
        const user = await requestUpdateName(name);
        requests.begin();
        setSession((current) => (current ? { ...current, user } : current));
        return null;
      } catch (cause) {
        return nameError(cause);
      }
    },
    [requests],
  );

  return {
    status,
    session,
    error,
    refresh,
    signOut,
    isSigningOut,
    updateName,
  };
}
