'use client';

import { useCallback, useEffect, useState } from 'react';

import { useLatestRequestSequence } from '@shared/async/latest-request-sequence';
import { adminRepository } from '../../data/admin-repository';
import type { AdminStatus, NotificationSwitch } from '../../model/admin-types';

export interface AdminSystemViewModel {
  notifications: NotificationSwitch | null;
  status: AdminStatus;
  saving: boolean;
  error: string | null;
  retry: () => void;
  setNotifications: (enabled: boolean) => Promise<void>;
}

export function useAdminSystemViewModel(): AdminSystemViewModel {
  const [notifications, setSwitch] = useState<NotificationSwitch | null>(null);
  const [status, setStatus] = useState<AdminStatus>('loading');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const requests = useLatestRequestSequence();

  useEffect(() => {
    const lease = requests.begin();
    adminRepository.notificationSwitch().then(
      (next) => {
        if (!lease.isCurrent()) return;
        setSwitch(next);
        setStatus('ready');
      },
      () => {
        if (lease.isCurrent()) setStatus('error');
      },
    );
    return () => lease.cancel();
  }, [nonce, requests]);

  const setNotifications = useCallback(async (enabled: boolean) => {
    setSaving(true);
    setError(null);
    try {
      setSwitch(await adminRepository.setNotifications(enabled));
    } catch {
      setError('Could not change notifications. Try again.');
    } finally {
      setSaving(false);
    }
  }, []);

  return {
    notifications,
    status,
    saving,
    error,
    retry: () => {
      setStatus('loading');
      setNonce((current) => current + 1);
    },
    setNotifications,
  };
}
