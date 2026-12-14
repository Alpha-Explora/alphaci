'use client';

import { useCallback, useEffect, useState } from 'react';

import { projectsRepository } from '../../data/projects-repository';
import { workspacePermissionErrorMessage } from '../../detail/model/workspace-permission-errors';
import type { CustomDomain, ProjectStatus } from '../../model/projects-types';
import { useLatestRequestSequence } from '@shared/async/latest-request-sequence';

export interface ProjectDomainsViewModel {
  domains: CustomDomain[];
  status: ProjectStatus;
  error: string | null;
  busyDomainId: string | null;
  isAdding: boolean;
  addDomain: (
    deploymentTargetId: string,
    hostname: string,
    gitBranch: string,
  ) => Promise<boolean>;
  verifyDomain: (domainId: string) => Promise<void>;
  removeDomain: (domainId: string) => Promise<void>;
  reload: () => void;
}

export function useProjectDomainsViewModel(options: {
  projectId: string;
  enabled: boolean;
}): ProjectDomainsViewModel {
  const { projectId, enabled } = options;

  const [domains, setDomains] = useState<CustomDomain[]>([]);
  const [status, setStatus] = useState<ProjectStatus>('loading');
  const [error, setError] = useState<string | null>(null);
  const [busyDomainId, setBusyDomainId] = useState<string | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [nonce, setNonce] = useState(0);

  const requests = useLatestRequestSequence();

  useEffect(() => {
    if (!enabled || !projectId) return;

    const lease = requests.begin();

    projectsRepository
      .domains(projectId)
      .then((response) => {
        if (!lease.isCurrent()) return;
        setDomains(response);
        setError(null);
        setStatus('ready');
      })
      .catch(() => {
        if (!lease.isCurrent()) return;
        setError('Could not load domains. Please retry.');
        setStatus('error');
      });

    return () => lease.cancel();
  }, [projectId, enabled, nonce, requests]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);

  async function addDomain(
    deploymentTargetId: string,
    hostname: string,
    gitBranch: string,
  ): Promise<boolean> {
    setIsAdding(true);
    setError(null);
    try {
      const branch = gitBranch.trim();
      await projectsRepository.addDomain(projectId, {
        deploymentTargetId,
        hostname: hostname.trim(),
        ...(branch ? { gitBranch: branch } : {}),
      });
      reload();
      return true;
    } catch (cause) {
      setError(messageFor(cause, 'Could not add that domain.'));
      return false;
    } finally {
      setIsAdding(false);
    }
  }

  async function verifyDomain(domainId: string): Promise<void> {
    setBusyDomainId(domainId);
    setError(null);
    try {
      const updated = await projectsRepository.verifyDomain(
        projectId,
        domainId,
      );
      setDomains((current) =>
        current.map((domain) => (domain.id === domainId ? updated : domain)),
      );
    } catch (cause) {
      setError(messageFor(cause, 'Could not check that domain.'));
    } finally {
      setBusyDomainId(null);
    }
  }

  async function removeDomain(domainId: string): Promise<void> {
    setBusyDomainId(domainId);
    setError(null);
    try {
      const result = await projectsRepository.removeDomain(projectId, domainId);
      setDomains((current) =>
        current.filter((domain) => domain.id !== domainId),
      );
      if (result.providerError) {
        setError(
          `${result.hostname} was detached here, but the provider could not be updated: ${result.providerError}`,
        );
      }
    } catch (cause) {
      setError(messageFor(cause, 'Could not remove that domain.'));
    } finally {
      setBusyDomainId(null);
    }
  }

  return {
    domains,
    status,
    error,
    busyDomainId,
    isAdding,
    addDomain,
    verifyDomain,
    removeDomain,
    reload,
  };
}

function messageFor(cause: unknown, fallback: string): string {
  const mapped = workspacePermissionErrorMessage(cause, '');
  if (mapped) return mapped;
  const message = (cause as { message?: unknown })?.message;
  return typeof message === 'string' && message.trim() ? message : fallback;
}
