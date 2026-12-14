'use client';
import { useEffect, useState } from 'react';

import type { LegacyOnpremHost } from '@/shared/api/contracts';
import { useLatestRequestSequence } from '@shared/async/latest-request-sequence';
import { listLegacyHosts } from '../data/hosts-api';

export type LegacyHostsState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; hosts: LegacyOnpremHost[] };

export function useLegacyHostsViewModel(workspaceId: string): LegacyHostsState {
  const [state, setState] = useState<LegacyHostsState>({ status: 'loading' });
  const reads = useLatestRequestSequence();
  useEffect(() => {
    const abort = new AbortController();
    const lease = reads.begin();
    listLegacyHosts(workspaceId, abort.signal)
      .then((hosts) => {
        if (lease.isCurrent()) setState({ status: 'ready', hosts });
      })
      .catch((cause: unknown) => {
        if (!lease.isCurrent() || abort.signal.aborted) return;
        setState({
          status: 'error',
          message:
            cause instanceof Error
              ? cause.message
              : 'Unable to load legacy hosts.',
        });
      });
    return () => {
      lease.cancel();
      abort.abort();
    };
  }, [workspaceId, reads]);
  return state;
}
