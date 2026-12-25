import type { RunGroup, RunOverallStatus } from '@/shared/api/contracts';

import { isFailedConclusion } from './github-conclusion';

import {
  indexReportedIdentities,
  reportedCommitSha,
  type ReportedIdentity,
} from './reported-run-identity';

export interface CommitRun {
  id: number;
  headSha: string;
  createdAt: string;
}

export interface CommitRunGroup<T extends CommitRun> {
  commitSha: string;
  runs: T[];
  latest: T;
  report: RunGroup | null;
}

function createdAtMs(run: CommitRun): number {
  const parsed = Date.parse(run.createdAt);
  return Number.isNaN(parsed) ? 0 : parsed;
}

export function groupRunsByCommit<T extends CommitRun>(
  runs: readonly T[],
  reports: readonly RunGroup[],
  branch: string,
  identities: ReadonlyMap<number, ReportedIdentity> = indexReportedIdentities(
    reports,
  ),
): CommitRunGroup<T>[] {
  const reportBySha = new Map<string, RunGroup>();
  for (const report of reports) {
    if (report.branch !== branch) continue;
    if (!reportBySha.has(report.commitSha)) {
      reportBySha.set(report.commitSha, report);
    }
  }

  const byCommit = new Map<string, T[]>();
  for (const run of runs) {
    const commitSha = reportedCommitSha(run, identities);
    const bucket = byCommit.get(commitSha);
    if (bucket) {
      bucket.push(run);
    } else {
      byCommit.set(commitSha, [run]);
    }
  }

  return [...byCommit.entries()]
    .map(([commitSha, commitRuns]) => {
      const sorted = [...commitRuns].sort(
        (left, right) => createdAtMs(right) - createdAtMs(left),
      );
      return {
        commitSha,
        runs: sorted,
        latest: sorted[0]!,
        report: reportBySha.get(commitSha) ?? null,
      };
    })
    .sort(
      (left, right) => createdAtMs(right.latest) - createdAtMs(left.latest),
    );
}

export interface CommitHeadline {
  label: string;
  tone: 'success' | 'failure' | 'running' | 'neutral' | 'warning';
  fromReport: boolean;
}

const OVERALL_TONE: Record<RunOverallStatus, CommitHeadline['tone']> = {
  success: 'success',
  failure: 'failure',
  running: 'running',
  cancelled: 'neutral',
  partial: 'neutral',
};

function concludedAsFailed(run: {
  status: string;
  conclusion: string | null;
}): boolean {
  return run.status === 'completed' && isFailedConclusion(run.conclusion);
}

export function commitHeadline<T extends CommitRun & RunOutcome>(
  commit: CommitRunGroup<T>,
): CommitHeadline {
  return commit.report
    ? reportHeadline(commit.report, commit.runs)
    : runsHeadline(commit.runs);
}

interface RunOutcome {
  status: string;
  conclusion: string | null;
  name?: string;
  workflowPath?: string | null;
}

const HEADLINE_ORDER: readonly CommitHeadline['tone'][] = [
  'failure',
  'running',
  'success',
  'neutral',
];

function runsHeadline(runs: readonly RunOutcome[]): CommitHeadline {
  const newest = new Map<string, CommitHeadline>();
  for (const run of runs) {
    const workflow = run.workflowPath ?? run.name ?? '';
    if (!newest.has(workflow)) newest.set(workflow, runHeadline(run));
  }
  const [first, ...rest] = [...newest.values()];
  return rest.reduce(
    (worst, next) =>
      HEADLINE_ORDER.indexOf(next.tone) < HEADLINE_ORDER.indexOf(worst.tone)
        ? next
        : worst,
    first!,
  );
}

function reportHeadline(
  report: RunGroup,
  runs: readonly (CommitRun & { status: string; conclusion: string | null })[],
): CommitHeadline {
  const lateFailure =
    report.overallStatus === 'success' &&
    report.stages.some(
      (stage) =>
        stage.status === 'success' &&
        runs.some((run) => run.id === stage.runId && concludedAsFailed(run)),
    );
  if (lateFailure) {
    return { label: 'attention', tone: 'warning', fromReport: true };
  }
  return {
    label: report.overallStatus,
    tone: OVERALL_TONE[report.overallStatus],
    fromReport: true,
  };
}

function runHeadline(run: {
  status: string;
  conclusion: string | null;
}): CommitHeadline {
  const { status, conclusion } = run;
  const label = status === 'completed' ? (conclusion ?? 'completed') : status;
  let tone: CommitHeadline['tone'] = 'neutral';
  if (status !== 'completed') {
    tone = status === 'queued' || status === 'waiting' ? 'neutral' : 'running';
  } else if (conclusion === 'success') {
    tone = 'success';
  } else if (concludedAsFailed(run)) {
    tone = 'failure';
  }
  return { label, tone, fromReport: false };
}
