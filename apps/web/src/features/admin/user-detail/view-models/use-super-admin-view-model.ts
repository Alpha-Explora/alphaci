'use client';

import { useCallback, useEffect, useState } from 'react';

import { useLatestRequestSequence } from '@shared/async/latest-request-sequence';
import { adminRepository } from '../../data/admin-repository';
import { describeRoleError } from '../../model/admin-rules';

export interface SuperAdminViewModel {
  isOn: boolean | null;
  failed: boolean;
  busy: boolean;
  message: string | null;
  change: (on: boolean) => Promise<void>;
  retry: () => void;
}

export function useSuperAdminViewModel(userId: string): SuperAdminViewModel {
  const [ids, setIds] = useState<readonly string[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const requests = useLatestRequestSequence();

  useEffect(() => {
    const lease = requests.begin();
    adminRepository.superAdminIds().then(
      (next) => {
        if (!lease.isCurrent()) return;
        setIds(next);
        setFailed(false);
      },
      () => {
        if (lease.isCurrent()) setFailed(true);
      },
    );
    return () => lease.cancel();
  }, [nonce, requests]);

  const reload = useCallback(() => setNonce((current) => current + 1), []);

  const change = useCallback(
    async (on: boolean) => {
      setBusy(true);
      setMessage(null);
      try {
        await adminRepository.setSuperAdmin(userId, on);
        setMessage(on ? 'Is now a super admin.' : 'No longer a super admin.');
      } catch (cause) {
        setMessage(`Nothing changed: ${describeRoleError(cause)}`);
      } finally {
        setBusy(false);
        reload();
      }
    },
    [reload, userId],
  );

  return {
    isOn: ids ? ids.includes(userId) : null,
    failed,
    busy,
    message,
    change,
    retry: reload,
  };
}
