'use client';

import { useCallback, useEffect, useState } from 'react';

import { useCapabilities } from '@/features/capabilities/current';
import { ApiError } from '@/shared/api/request';
import { useLatestRequestSequence } from '@shared/async/latest-request-sequence';
import { adminRepository } from '../../data/admin-repository';
import type {
  AdminStatus,
  GithubOrganizationsResponse,
} from '../../model/admin-types';
import { organizationName } from '../../model/organization-rules';

export interface AdminOrganizationsViewModel {
  status: AdminStatus | 'off';
  organizations: GithubOrganizationsResponse | null;
  busy: string | null;
  error: string | null;
  notice: string | null;
  retry: () => void;
  add: (input: string) => Promise<boolean>;
  check: (id: string) => Promise<void>;
  remove: (id: string) => Promise<void>;
}

function messageOf(cause: unknown, fallback: string): string {
  return cause instanceof ApiError ? cause.message : fallback;
}

export function useAdminOrganizationsViewModel(): AdminOrganizationsViewModel {
  const capabilities = useCapabilities();
  const enabled = capabilities.githubOrganizationsEnabled;
  const [organizations, setOrganizations] =
    useState<GithubOrganizationsResponse | null>(null);
  const [loadStatus, setLoadStatus] = useState<AdminStatus>('loading');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const requests = useLatestRequestSequence();

  useEffect(() => {
    if (!enabled) return;
    const lease = requests.begin();
    adminRepository.githubOrganizations().then(
      (next) => {
        if (!lease.isCurrent()) return;
        setOrganizations(next);
        setLoadStatus('ready');
      },
      () => {
        if (lease.isCurrent()) setLoadStatus('error');
      },
    );
    return () => lease.cancel();
  }, [enabled, nonce, requests]);

  const reload = useCallback(() => setNonce((current) => current + 1), []);

  const run = useCallback(
    async (
      key: string,
      change: () => Promise<string>,
      fallback: string,
    ): Promise<boolean> => {
      setBusy(key);
      setError(null);
      setNotice(null);
      try {
        setNotice(await change());
        return true;
      } catch (cause) {
        setError(messageOf(cause, fallback));
        return false;
      } finally {
        setBusy(null);
        reload();
      }
    },
    [reload],
  );

  const add = useCallback(
    async (input: string) => {
      const login = organizationName(input);
      if (!login) {
        setNotice(null);
        setError('Enter the name as it shows in github.com/name.');
        return false;
      }
      return run(
        'add',
        async () =>
          `${(await adminRepository.addGithubOrganization(login)).login} is on the list.`,
        'Could not add the organization. Try again.',
      );
    },
    [run],
  );

  const check = useCallback(
    async (id: string) => {
      await run(
        id,
        async () =>
          `Checked ${(await adminRepository.checkGithubOrganization(id)).login}.`,
        'Could not check the organization. Try again.',
      );
    },
    [run],
  );

  const remove = useCallback(
    async (id: string) => {
      await run(
        id,
        async () => {
          await adminRepository.removeGithubOrganization(id);
          return 'Removed. Nothing changed on GitHub.';
        },
        'Could not remove the organization. Try again.',
      );
    },
    [run],
  );

  const capabilityStatus = capabilities.loading
    ? 'loading'
    : capabilities.status === 'error'
      ? 'error'
      : 'off';
  return {
    status: enabled ? loadStatus : capabilityStatus,
    organizations,
    busy,
    error,
    notice,
    retry: () => {
      setLoadStatus('loading');
      if (!enabled) void capabilities.loadCapabilities();
      reload();
    },
    add,
    check,
    remove,
  };
}
