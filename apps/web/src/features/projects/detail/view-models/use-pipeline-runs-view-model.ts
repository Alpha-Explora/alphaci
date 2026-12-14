'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from 'react';

import {
  getProjectWorkflowRuns,
  type WorkflowRunSummary,
} from '../data/project-workspace-api';
import type { ProjectStatus } from '../../model/projects-types';
import { getRuns } from '@/features/runs/data';
import type { RunGroup } from '@/shared/api/contracts';
import { WORKING_BRANCH } from '@/shared/api/pipeline-branches';
import {
  groupRunsByPipelineBranch,
  type BranchRunSection,
} from '../model/runs-by-branch';

export type { WorkflowRunSummary };

export const ALL_BRANCHES = 'all';

const STORAGE_PREFIX = 'alphaci.runs.branch.';

function readStoredBranch(projectId: string): string {
  try {
    return (
      window.localStorage.getItem(STORAGE_PREFIX + projectId) ?? WORKING_BRANCH
    );
  } catch {
    return WORKING_BRANCH;
  }
}

function storeBranch(projectId: string, branch: string): void {
  try {
    window.localStorage.setItem(STORAGE_PREFIX + projectId, branch);
  } catch {}
  for (const listener of branchListeners) listener();
}

const branchListeners = new Set<() => void>();

function subscribeToStoredBranch(onChange: () => void): () => void {
  branchListeners.add(onChange);
  return () => {
    branchListeners.delete(onChange);
  };
}

export const RUNS_POLL_MS = 15_000;

export interface PipelineRunsViewModel {
  status: ProjectStatus;
  error: string | null;
  sections: BranchRunSection<WorkflowRunSummary>[];
  visibleSections: BranchRunSection<WorkflowRunSummary>[];
  selectedBranch: string;
  selectBranch: (branch: string) => void;
  isEmpty: boolean;
  reportsUnavailable: boolean;
  repoFullName: string | null;
  reload: () => void;
}

export function usePipelineRunsViewModel(options: {
  projectId: string;
}): PipelineRunsViewModel {
  const { projectId } = options;

  const storedBranch = useSyncExternalStore(
    subscribeToStoredBranch,
    () => readStoredBranch(projectId),
    () => WORKING_BRANCH,
  );
  const [runs, setRuns] = useState<WorkflowRunSummary[]>([]);
  const [reports, setReports] = useState<RunGroup[]>([]);
  const [reportsUnavailable, setReportsUnavailable] = useState(false);
  const [repoFullName, setRepoFullName] = useState<string | null>(null);
  const [status, setStatus] = useState<ProjectStatus>('loading');
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    return getProjectWorkflowRuns(projectId)
      .then(async (data) => {
        setRuns(data.runs);
        setRepoFullName(data.repoFullName);
        setError(null);
        setStatus('ready');

        try {
          const graded = await getRuns(data.repoFullName);
          setReports(graded.runs);
          setReportsUnavailable(false);
        } catch {
          setReportsUnavailable(true);
        }
      })
      .catch(() => {
        setError('The run list could not be read from GitHub.');
        setStatus('error');
      });
  }, [projectId]);

  useEffect(() => {
    void load();
    const handle = window.setInterval(() => void load(), RUNS_POLL_MS);
    return () => window.clearInterval(handle);
  }, [load]);

  const reload = useCallback(() => {
    setStatus('loading');
    void load();
  }, [load]);

  const sections = useMemo(
    () => groupRunsByPipelineBranch(runs, reports),
    [runs, reports],
  );

  const effectiveBranch = sections.some(
    (section) => section.branch === storedBranch,
  )
    ? storedBranch
    : ALL_BRANCHES;

  const visibleSections = useMemo(
    () =>
      effectiveBranch === ALL_BRANCHES
        ? sections
        : sections.filter((section) => section.branch === effectiveBranch),
    [sections, effectiveBranch],
  );

  const selectBranch = useCallback(
    (branch: string) => {
      storeBranch(projectId, branch);
    },
    [projectId],
  );

  return {
    status,
    error,
    sections,
    visibleSections,
    selectedBranch: effectiveBranch,
    selectBranch,
    isEmpty: runs.length === 0,
    reportsUnavailable,
    repoFullName,
    reload,
  };
}
