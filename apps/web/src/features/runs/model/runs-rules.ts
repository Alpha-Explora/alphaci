import {
  PIPELINE_BRANCHES,
  isPipelineBranch,
  pipelineBranchRank,
} from '@/shared/api/pipeline-branches';
import { ApiError } from '@/shared/api/request';

import type {
  BranchRunGroup,
  ProjectRunGroup,
  RunGroup,
  RunOverallStatus,
  RunsSummary,
} from './runs-types';

export const STATUS_LABELS: Record<RunOverallStatus, string> = {
  success: 'Passed',
  failure: 'Failed',
  running: 'Running',
  cancelled: 'Cancelled',
  partial: 'Partial',
};

export const STATUS_COLORS: Record<RunOverallStatus, string> = {
  success: 'var(--accent-teal)',
  failure: 'var(--danger)',
  running: 'var(--accent-steel)',
  cancelled: 'var(--text-muted)',
  partial: 'var(--accent-amber)',
};

function startedAtMs(run: RunGroup): number {
  return new Date(run.startedAt).getTime();
}

export function groupRunsByProject(runs: RunGroup[]): ProjectRunGroup[] {
  const byRepo = new Map<string, RunGroup[]>();
  for (const run of runs) {
    const bucket = byRepo.get(run.repoFullName);
    if (bucket) {
      bucket.push(run);
    } else {
      byRepo.set(run.repoFullName, [run]);
    }
  }

  return Array.from(byRepo.entries())
    .map(([repoFullName, repoRuns]) => {
      const sorted = [...repoRuns].sort(
        (left, right) => startedAtMs(right) - startedAtMs(left),
      );
      return { repoFullName, runs: sorted, latestRun: sorted[0]! };
    })
    .sort(
      (left, right) =>
        startedAtMs(right.latestRun) - startedAtMs(left.latestRun),
    );
}

export function groupRunsByBranch(runs: RunGroup[]): BranchRunGroup[] {
  const byBranch = new Map<string, RunGroup[]>();
  for (const run of runs) {
    const bucket = byBranch.get(run.branch);
    if (bucket) {
      bucket.push(run);
    } else {
      byBranch.set(run.branch, [run]);
    }
  }

  const groups: BranchRunGroup[] = [...byBranch.entries()].map(
    ([branch, branchRuns]) => {
      const sorted = [...branchRuns].sort(
        (left, right) => startedAtMs(right) - startedAtMs(left),
      );
      return {
        branch,
        runs: sorted,
        latestRun: sorted[0] ?? null,
        isPipelineBranch: isPipelineBranch(branch),
      };
    },
  );

  for (const branch of PIPELINE_BRANCHES) {
    if (!byBranch.has(branch)) {
      groups.push({
        branch,
        runs: [],
        latestRun: null,
        isPipelineBranch: true,
      });
    }
  }

  return groups.sort((left, right) => {
    const leftOrder = pipelineBranchRank(left.branch);
    const rightOrder = pipelineBranchRank(right.branch);
    if (leftOrder !== rightOrder) return leftOrder - rightOrder;

    const leftLatest = left.latestRun;
    const rightLatest = right.latestRun;
    if (!leftLatest || !rightLatest) return 0;
    return startedAtMs(rightLatest) - startedAtMs(leftLatest);
  });
}

export function summarizeRuns(runs: RunGroup[]): RunsSummary {
  const counts = runs.reduce(
    (acc, run) => {
      acc[run.overallStatus] += 1;
      return acc;
    },
    {
      success: 0,
      failure: 0,
      running: 0,
      cancelled: 0,
      partial: 0,
    } satisfies Record<RunOverallStatus, number>,
  );

  const latestRun = runs.reduce<RunGroup | null>((latest, run) => {
    if (!latest) return run;
    return startedAtMs(run) > startedAtMs(latest) ? run : latest;
  }, null);

  return {
    total: runs.length,
    counts,
    latestRun,
    needsAttention: counts.failure + counts.partial + counts.cancelled,
  };
}

const GENERIC_LOAD_ERROR =
  'Could not load pipeline runs. Check your connection and try again.';

export function toUserError(err: unknown): string {
  if (!(err instanceof ApiError)) return GENERIC_LOAD_ERROR;

  switch (err.status) {
    case 401:
      return 'Your session expired. Please sign in again.';
    case 403:
      return "You don't have access to this repository's runs.";
    case 404:
      return "This repository hasn't been set up for CI yet.";
    default:
      return GENERIC_LOAD_ERROR;
  }
}
