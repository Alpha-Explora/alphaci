'use client';

import { useCallback, useEffect, useState } from 'react';

import {
  getProjectJobLog,
  getProjectRunJobs,
  type JobLogResponse,
  type RunJob,
} from '../data/project-workspace-api';
import type { ProjectStatus } from '../../model/projects-types';
import { RUNS_POLL_MS } from './use-pipeline-runs-view-model';

export type { JobLogResponse, RunJob };

export interface RunJobsViewModel {
  open: boolean;
  toggle: () => void;
  status: ProjectStatus;
  jobs: RunJob[] | null;
  error: string | null;
  retry: () => void;
}

export function useRunJobsViewModel(options: {
  projectId: string;
  runId: number;
  isRunning: boolean;
}): RunJobsViewModel {
  const { projectId, runId, isRunning } = options;
  const [open, setOpen] = useState(false);
  const [jobs, setJobs] = useState<RunJob[] | null>(null);
  const [status, setStatus] = useState<ProjectStatus>('ready');
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    (showSpinner: boolean) => {
      if (showSpinner) setStatus('loading');
      return getProjectRunJobs(projectId, runId)
        .then((result) => {
          setJobs(result);
          setError(null);
          setStatus('ready');
        })
        .catch(() => {
          setError('The jobs for this run could not be read.');
          setStatus('error');
        });
    },
    [projectId, runId],
  );

  useEffect(() => {
    if (!open || !isRunning) return;
    const handle = window.setInterval(() => void load(false), RUNS_POLL_MS);
    return () => window.clearInterval(handle);
  }, [open, isRunning, load]);

  const toggle = useCallback(() => {
    const next = !open;
    setOpen(next);
    if (next && jobs === null && status !== 'loading') void load(true);
  }, [open, jobs, status, load]);

  const retry = useCallback(() => void load(true), [load]);

  return { open, toggle, status, jobs, error, retry };
}

export interface JobLogViewModel {
  open: boolean;
  toggle: () => void;
  status: ProjectStatus;
  log: JobLogResponse | null;
  error: string | null;
  retry: () => void;
}

export function useJobLogViewModel(options: {
  projectId: string;
  jobId: number;
  ready?: boolean;
}): JobLogViewModel {
  const { projectId, jobId, ready = true } = options;
  const [open, setOpen] = useState(false);
  const [log, setLog] = useState<JobLogResponse | null>(null);
  const [status, setStatus] = useState<ProjectStatus>('ready');
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setStatus('loading');
    return getProjectJobLog(projectId, jobId)
      .then((result) => {
        setLog(result);
        setError(null);
        setStatus('ready');
      })
      .catch(() => {
        setError('The log for this job could not be read.');
        setStatus('error');
      });
  }, [projectId, jobId]);

  const toggle = useCallback(() => {
    const next = !open;
    setOpen(next);
    if (next && ready && log === null && status !== 'loading') void load();
  }, [open, ready, log, status, load]);

  const retry = useCallback(() => void load(), [load]);

  return { open, toggle, status, log, error, retry };
}
