'use client';

import { useEffect, useState } from 'react';

import { adminRepository } from '../../data/admin-repository';
import type { AdminStatus, AdminUsersPage } from '../../model/admin-types';
import { useLatestRequestSequence } from '@shared/async/latest-request-sequence';

export interface AdminUsersViewModel {
  page: AdminUsersPage | null;
  status: AdminStatus;
  error: string | null;
  search: string;
  setSearch: (search: string) => void;
  submitSearch: () => void;
  retry: () => void;
}

export function useAdminUsersViewModel(): AdminUsersViewModel {
  const [page, setPage] = useState<AdminUsersPage | null>(null);
  const [status, setStatus] = useState<AdminStatus>('loading');
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [applied, setApplied] = useState('');

  const [nonce, setNonce] = useState(0);
  const requests = useLatestRequestSequence();

  useEffect(() => {
    const lease = requests.begin();

    adminRepository
      .users(applied)
      .then((next) => {
        if (!lease.isCurrent()) return;
        setPage(next);
        setError(null);
        setStatus('ready');
      })
      .catch(() => {
        if (!lease.isCurrent()) return;
        setError('Could not load users.');
        setStatus('error');
      });

    return () => lease.cancel();
  }, [applied, nonce, requests]);

  return {
    page,
    status,
    error,
    search,
    setSearch,
    submitSearch: () => {
      setStatus('loading');
      setApplied(search.trim());
    },
    retry: () => {
      setStatus('loading');
      setNonce((n) => n + 1);
    },
  };
}
