'use client';

import { useCallback, useEffect, useState } from 'react';

import type {
  ProjectDriftRepairAction,
  ProjectDriftRepairResponse,
  ProjectDriftResponse,
} from '@/shared/api/contracts';
import { projectsRepository } from '../../data/projects-repository';
import { apiErrorReason } from '../model/api-error-reason';
import { useLatestRequestSequence } from '@shared/async/latest-request-sequence';

export type ProjectDriftStatus = 'loading' | 'idle' | 'checking';

export interface ProjectDriftViewModel {
  response: ProjectDriftResponse | null;
  error: string | null;
  status: ProjectDriftStatus;
  check: () => Promise<void>;
  repair: (
    findingId: string,
    action: ProjectDriftRepairAction,
  ) => Promise<ProjectDriftRepairResponse>;
}

interface DriftState {
  projectId: string;
  response: ProjectDriftResponse | null;
  error: string | null;
  status: Exclude<ProjectDriftStatus, 'loading'>;
}

export function useProjectDriftViewModel(
  projectId: string,
): ProjectDriftViewModel {
  const [state, setState] = useState<DriftState | null>(null);
  const requests = useLatestRequestSequence();
  const current = state?.projectId === projectId ? state : null;

  useEffect(() => {
    const lease = requests.begin();
    projectsRepository.drift(projectId).then(
      (next) => {
        if (!lease.isCurrent()) return;
        setState({ projectId, response: next, error: null, status: 'idle' });
      },
      (caught: unknown) => {
        if (!lease.isCurrent()) return;
        const error = apiErrorReason(caught, 'Unable to load health findings.');
        setState({ projectId, response: null, error, status: 'idle' });
      },
    );
  }, [projectId, requests]);

  const check = useCallback(async () => {
    const lease = requests.begin();
    const shown = (previous: DriftState | null) =>
      previous?.projectId === projectId ? previous.response : null;
    setState((previous) => ({
      projectId,
      response: shown(previous),
      error: null,
      status: 'checking',
    }));
    try {
      const next = await projectsRepository.runDrift(projectId);
      if (!lease.isCurrent()) return;
      setState({ projectId, response: next, error: null, status: 'idle' });
    } catch (caught) {
      if (!lease.isCurrent()) return;
      const error = apiErrorReason(caught, 'Unable to run the health checks.');
      setState((previous) => ({
        projectId,
        response: shown(previous),
        error,
        status: 'idle',
      }));
    }
  }, [projectId, requests]);

  const repair = useCallback(
    async (findingId: string, action: ProjectDriftRepairAction) => {
      const outcome = await projectsRepository.repairDrift(
        projectId,
        findingId,
        action,
      );
      await check();
      return outcome;
    },
    [projectId, check],
  );

  return {
    response: current?.response ?? null,
    error: current?.error ?? null,
    status: current?.status ?? 'loading',
    check,
    repair,
  };
}
