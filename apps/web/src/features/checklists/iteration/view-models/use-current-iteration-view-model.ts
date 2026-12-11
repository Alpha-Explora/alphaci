'use client';

import { useEffect, useState } from 'react';

import { iterationsRepository } from '../../data/iterations-repository';
import type { CurrentIteration } from '../../model/iteration-types';
import { useIterationEpoch } from './iteration-epoch';
import { useLatestRequestSequence } from '@shared/async/latest-request-sequence';

export type CurrentIterationStatus =
  'idle' | 'loading' | 'ready' | 'unavailable';

export interface CurrentIterationViewModel {
  status: CurrentIterationStatus;
  current: CurrentIteration | null;
  reload: () => void;
}

interface Loaded {
  key: string;
  current: CurrentIteration | null;
}

function statusOf(
  active: boolean,
  loaded: Loaded | null,
): CurrentIterationStatus {
  if (!active) return 'idle';
  if (!loaded) return 'loading';
  return loaded.current ? 'ready' : 'unavailable';
}

function useWatchedReload(watch: string | null, reload: () => void) {
  const [seen, setSeen] = useState(watch);
  if (watch !== seen) {
    setSeen(watch);
    if (seen !== null && watch !== null) reload();
  }
}

export function useCurrentIterationViewModel(options: {
  deliveryProjectId: string | null;
  enabled: boolean;
  watch?: string | null;
}): CurrentIterationViewModel {
  const { deliveryProjectId, enabled, watch } = options;
  const [nonce, setNonce] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const requests = useLatestRequestSequence();
  const key = deliveryProjectId ?? '';
  const active = enabled && Boolean(deliveryProjectId);
  const reload = () => setNonce((value) => value + 1);
  useWatchedReload(watch ?? null, reload);
  const epoch = useIterationEpoch(active ? key : null);

  useEffect(() => {
    if (!active) return;
    const lease = requests.begin();
    Promise.resolve()
      .then(() => iterationsRepository.current(key))
      .then((current) => {
        if (lease.isCurrent()) setLoaded({ key, current: current ?? null });
      })
      .catch(() => {
        if (!lease.isCurrent()) return;
        setLoaded((previous) =>
          previous?.key === key && previous.current
            ? previous
            : { key, current: null },
        );
      });
    return () => lease.cancel();
  }, [active, key, nonce, epoch, requests]);

  const current = loaded?.key === key ? loaded : null;
  return {
    status: statusOf(active, current),
    current: active ? (current?.current ?? null) : null,
    reload,
  };
}
