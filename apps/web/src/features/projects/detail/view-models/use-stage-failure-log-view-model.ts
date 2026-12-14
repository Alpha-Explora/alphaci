'use client';

import { useCallback, useEffect, useState } from 'react';

import {
  getProjectRunFailureLog,
  type RunFailureLogResponse,
} from '../data/project-workspace-api';

export type { RunFailureLogResponse };
import type { ProjectStatus } from '../../model/projects-types';

export interface StageFailureLogViewModel {
  status: ProjectStatus;
  log: RunFailureLogResponse | null;
  error: string | null;
  reload: () => void;
}

export function useStageFailureLogViewModel(options: {
  projectId: string;
  runId: number;
  enabled: boolean;
}): StageFailureLogViewModel {
  const { projectId, runId, enabled } = options;

  const [status, setStatus] = useState<ProjectStatus>(
    enabled ? 'loading' : 'ready',
  );
  const [log, setLog] = useState<RunFailureLogResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    return getProjectRunFailureLog(projectId, runId)
      .then((result) => {
        setLog(result);
        setError(null);
        setStatus('ready');
      })
      .catch(() => {
        setError('The error output could not be read from GitHub.');
        setStatus('error');
      });
  }, [projectId, runId]);

  useEffect(() => {
    if (!enabled) return;
    void load();
  }, [enabled, load]);

  const reload = useCallback(() => {
    setStatus('loading');
    void load();
  }, [load]);

  return { status, log, error, reload };
}
