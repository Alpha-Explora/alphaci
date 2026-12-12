'use client';

import { useEffect, useState } from 'react';

import type { AppRole, DeploymentTarget } from '@/shared/api/contracts';
import type { ProjectStatus } from '../../model/projects-types';
import {
  getDeploymentProviders,
  getProjectEnvironments,
  getProjectReleases,
  promoteRelease,
} from '../data/environments-api';
import { apiErrorReason } from '../model/api-error-reason';
import {
  buildEnvironmentRows,
  onpremHostsEnabled,
  type DeploymentProviderSummary,
  type EnvironmentRow,
  type ProjectEnvironment,
  type ProjectRelease,
  canPromoteEnvironment,
} from '../model/environment-operations';
import { useLatestRequestSequence } from '@shared/async/latest-request-sequence';

export interface EnvironmentMessage {
  environmentId: string;
  tone: 'error' | 'info';
  text: string;
}

export interface EnvironmentOperationsViewModel {
  status: ProjectStatus;
  loadError: string | null;
  releasesNote: string | null;
  rows: EnvironmentRow[];
  hostsEnabled: boolean;
  canManageHosts: boolean;
  canPromote: (production: boolean) => boolean;
  busyEnvironmentId: string | null;
  confirmingEnvironmentId: string | null;
  message: EnvironmentMessage | null;
  promote: (row: EnvironmentRow) => Promise<void>;
  cancelPromotion: () => void;
}

interface Loaded {
  environments: ProjectEnvironment[];
  releases: ProjectRelease[];
  releasesNote: string | null;
  providers: DeploymentProviderSummary[];
}

async function loadOperations(projectId: string): Promise<Loaded> {
  const [environments, releases, providers] = await Promise.all([
    getProjectEnvironments(projectId),
    getProjectReleases(projectId).then(
      (items) => ({ items, note: null as string | null }),
      (error: unknown) => ({
        items: [] as ProjectRelease[],
        note: apiErrorReason(error, 'Release history is unavailable.'),
      }),
    ),
    getDeploymentProviders().catch(() => [] as DeploymentProviderSummary[]),
  ]);
  return {
    environments,
    releases: releases.items,
    releasesNote: releases.note,
    providers,
  };
}

export function useEnvironmentOperationsViewModel(options: {
  projectId: string;
  targets: readonly DeploymentTarget[];
  appRole?: AppRole | null;
}): EnvironmentOperationsViewModel {
  const { projectId, targets, appRole } = options;
  const [status, setStatus] = useState<ProjectStatus>('loading');
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloads, setReloads] = useState(0);
  const [busyEnvironmentId, setBusyEnvironmentId] = useState<string | null>(
    null,
  );
  const [confirmingEnvironmentId, setConfirmingEnvironmentId] = useState<
    string | null
  >(null);
  const [message, setMessage] = useState<EnvironmentMessage | null>(null);
  const requests = useLatestRequestSequence();

  useEffect(() => {
    const lease = requests.begin();
    loadOperations(projectId)
      .then((result) => {
        if (!lease.isCurrent()) return;
        setLoaded(result);
        setLoadError(null);
        setStatus('ready');
      })
      .catch((error: unknown) => {
        if (!lease.isCurrent()) return;
        setLoadError(apiErrorReason(error, 'Unable to load environments.'));
        setStatus('error');
      });
  }, [projectId, reloads, requests]);

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === 'visible') setReloads((n) => n + 1);
    };
    const timer = window.setInterval(refresh, 15_000);
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, []);

  const rows = loaded
    ? buildEnvironmentRows({
        environments: loaded.environments,
        releases: loaded.releases,
        targets,
        providers: loaded.providers,
      })
    : [];

  async function promote(row: EnvironmentRow) {
    if (row.promotion.kind !== 'available') return;
    const environmentId = row.environment.id;
    if (
      row.environment.role === 'production' &&
      confirmingEnvironmentId !== environmentId
    ) {
      setConfirmingEnvironmentId(environmentId);
      return;
    }
    setConfirmingEnvironmentId(null);
    setBusyEnvironmentId(environmentId);
    setMessage(null);
    try {
      await promoteRelease(
        projectId,
        environmentId,
        row.promotion.release.releaseId,
      );
      setMessage({
        environmentId,
        tone: 'info',
        text: row.hostDelivered
          ? 'Promotion started. The on-prem host will pick it up on its next poll.'
          : 'Promotion started.',
      });
      setReloads((count) => count + 1);
    } catch (error) {
      setMessage({
        environmentId,
        tone: 'error',
        text: apiErrorReason(error, 'The promotion was refused.'),
      });
    } finally {
      setBusyEnvironmentId(null);
    }
  }

  return {
    status,
    loadError,
    releasesNote: loaded?.releasesNote ?? null,
    rows,
    hostsEnabled: loaded ? onpremHostsEnabled(loaded.providers) : false,
    canManageHosts: appRole === 'member' || appRole === 'admin',
    canPromote: (production) => canPromoteEnvironment(appRole, production),
    busyEnvironmentId,
    confirmingEnvironmentId,
    message,
    promote: async (row) => {
      if (
        !canPromoteEnvironment(appRole, row.environment.role === 'production')
      )
        return;
      await promote(row);
    },
    cancelPromotion: () => setConfirmingEnvironmentId(null),
  };
}
