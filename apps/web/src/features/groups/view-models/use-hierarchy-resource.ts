'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import { ApiError } from '@/shared/api/request';
import { useLatestRequestSequence } from '@shared/async/latest-request-sequence';

export type ResourceState =
  'loading' | 'ready' | 'empty' | 'forbidden' | 'notfound' | 'error';

export interface UseApiResourceResult<T> {
  data: T | null;
  state: ResourceState;
  error: string | null;
  reload: () => void;
  setData: (updater: (current: T | null) => T | null) => void;
}

interface Outcome {
  key: string;
  state: Exclude<ResourceState, 'loading'>;
  error: string | null;
}

function failureOutcome(key: string, cause: unknown): Outcome {
  if (cause instanceof ApiError) {
    if (cause.status === 404) return { key, state: 'notfound', error: null };
    if (cause.status === 403) return { key, state: 'forbidden', error: null };
    return { key, state: 'error', error: cause.message };
  }
  return {
    key,
    state: 'error',
    error: 'Something went wrong loading this view.',
  };
}

function shownOutcome(
  enabled: boolean,
  outcome: Outcome | null,
  key: string,
): Outcome | null {
  if (!enabled) return outcome;
  return outcome?.key === key ? outcome : null;
}

export function useApiResource<T>(
  fetcher: () => Promise<T>,
  deps: ReadonlyArray<unknown>,
  options?: { emptyWhen?: (data: T) => boolean; enabled?: boolean },
): UseApiResourceResult<T> {
  const [data, setDataState] = useState<T | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [nonce, setNonce] = useState(0);
  const requests = useLatestRequestSequence();
  const enabled = options?.enabled ?? true;
  const key = JSON.stringify([...deps, nonce]);

  const latest = useRef({ fetcher, emptyWhen: options?.emptyWhen });
  useEffect(() => {
    latest.current = { fetcher, emptyWhen: options?.emptyWhen };
  });

  useEffect(() => {
    if (!enabled) return;
    const lease = requests.begin();
    void latest.current
      .fetcher()
      .then((result) => {
        if (!lease.isCurrent()) return;
        setDataState(result);
        const empty = latest.current.emptyWhen?.(result) ?? false;
        setOutcome({ key, state: empty ? 'empty' : 'ready', error: null });
      })
      .catch((cause: unknown) => {
        if (lease.isCurrent()) setOutcome(failureOutcome(key, cause));
      });
  }, [enabled, key, requests]);

  const reload = useCallback(() => {
    if (enabled) setNonce((value) => value + 1);
  }, [enabled]);

  const setData = useCallback((updater: (current: T | null) => T | null) => {
    setDataState((current) => updater(current));
  }, []);

  const shown = shownOutcome(enabled, outcome, key);
  return {
    data,
    state: shown ? shown.state : 'loading',
    error: shown ? shown.error : null,
    reload,
    setData,
  };
}

export function timeAgo(iso: string): string {
  const ms = Date.now() - new Date(iso).getTime();
  const minutes = Math.floor(ms / 60000);
  if (Number.isNaN(minutes)) return '';
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}
