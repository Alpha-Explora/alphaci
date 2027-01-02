'use client';

import { useCallback, useEffect, useState } from 'react';

import { useAdminContext } from '@/features/admin/users';
import { useCapabilities } from '@/features/capabilities/current';
import { ApiError } from '@/shared/api/request';
import { useLatestRequestSequence } from '@shared/async/latest-request-sequence';
import {
  instancesRepository,
  type InstanceInput,
} from '../../data/instances-repository';
import type { AdminStatus, Instance } from '../../model/admin-types';
import { problemsFirst } from '../../model/instance-rules';

const REFRESH_MS = 60_000;

export interface AdminInstancesViewModel {
  status: AdminStatus | 'off' | 'closed';
  instances: Instance[];
  readAt: Date;
  busy: string | null;
  error: string | null;
  notice: string | null;
  retry: () => void;
  add: (input: InstanceInput) => Promise<boolean>;
  update: (id: string, input: InstanceInput) => Promise<boolean>;
  check: (id: string) => Promise<void>;
  remove: (id: string) => Promise<void>;
}

export function useAdminInstancesViewModel(): AdminInstancesViewModel {
  const { isSuperAdmin } = useAdminContext();
  const capabilities = useCapabilities();
  const open = capabilities.instanceOverviewEnabled && isSuperAdmin;
  const [loaded, setLoaded] = useState<{
    instances: Instance[];
    readAt: Date;
  } | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const requests = useLatestRequestSequence();

  const reload = useCallback(() => setNonce((current) => current + 1), []);

  useEffect(() => {
    if (!open) return;
    const lease = requests.begin();
    instancesRepository.list().then(
      (next) => {
        if (!lease.isCurrent()) return;
        setLoaded({ instances: problemsFirst(next), readAt: new Date() });
        setFailed(false);
      },
      () => {
        if (lease.isCurrent()) setFailed(true);
      },
    );
    return () => lease.cancel();
  }, [nonce, open, requests]);

  useEffect(() => {
    if (!open) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) reload();
    }, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [open, reload]);

  const run = useCallback(
    async (key: string, change: () => Promise<string>): Promise<boolean> => {
      setBusy(key);
      setError(null);
      setNotice(null);
      try {
        setNotice(await change());
        return true;
      } catch (cause) {
        setError(
          cause instanceof ApiError
            ? cause.message
            : 'Something went wrong. Try again.',
        );
        return false;
      } finally {
        setBusy(null);
        reload();
      }
    },
    [reload],
  );

  const status = (): AdminInstancesViewModel['status'] => {
    if (!isSuperAdmin) return 'closed';
    if (capabilities.loading) return 'loading';
    if (!open) return capabilities.status === 'error' ? 'error' : 'off';
    if (loaded) return 'ready';
    return failed ? 'error' : 'loading';
  };

  return {
    status: status(),
    instances: loaded?.instances ?? [],
    readAt: loaded?.readAt ?? new Date(0),
    busy,
    error:
      error ??
      (failed && loaded ? 'Could not refresh. This may be out of date.' : null),
    notice,
    retry: () => {
      setFailed(false);
      if (!open) void capabilities.loadCapabilities();
      reload();
    },
    add: (input) =>
      run(
        'add',
        async () =>
          `${(await instancesRepository.add(input)).name} is on the list.`,
      ),
    update: (id, input) =>
      run(
        id,
        async () =>
          `${(await instancesRepository.update(id, input)).name} is saved.`,
      ),
    check: async (id) => {
      await run(
        id,
        async () => `Checked ${(await instancesRepository.check(id)).name}.`,
      );
    },
    remove: async (id) => {
      await run(id, async () => {
        await instancesRepository.remove(id);
        return 'Removed from this list. The instance itself is not changed.';
      });
    },
  };
}
