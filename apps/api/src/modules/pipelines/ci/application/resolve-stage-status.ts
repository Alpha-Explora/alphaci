import type { FriendlyMessage } from './translate-results';

import { stageRunsOnBranch } from '#kernel/config/pipeline-branches';
import type { StageStatus } from '@alphaci/api-contracts';
import { STAGE_ORDER, type StageId } from './stages';

export { STAGE_ORDER, type StageId };

export type { StageStatus };

export const STALLED_AFTER_MS = 15 * 60 * 1000;

export interface ReportedStage {
  status: StageStatus;
  updatedAt: string;
}

export interface ResolvedStage {
  status: StageStatus;
  friendlyMessages: FriendlyMessage[];
}

function isTerminalFailure(status: StageStatus): boolean {
  return (
    status === 'failure' ||
    status === 'cancelled' ||
    status === 'blocked' ||
    status === 'stalled'
  );
}

const BLOCKED_MESSAGE = (blockedBy: StageId): FriendlyMessage => ({
  severity: 'info',
  title: 'Not run',
  detail: `The ${blockedBy} stage did not pass, so this stage was never triggered.`,
  hint: `Fix the ${blockedBy} stage and the rest of the pipeline will run.`,
});

const STALLED_MESSAGE: FriendlyMessage = {
  severity: 'error',
  title: 'Stage reported nothing',
  detail:
    'The stage before this one succeeded, but no report arrived from this stage. Either it never ran, or it ran and its report was recorded somewhere this view is not looking.',
  hint: 'Check the run on GitHub first: if jobs ran, the stage executed and the report went astray — most often to another branch, when the workflow on the default branch is older than the one that was pushed. If no jobs ran, the workflow was rejected at startup, usually a referenced workflow that cannot be resolved or a secret the called workflow does not declare.',
};

export function resolveStages(
  reported: Partial<Record<StageId, ReportedStage>>,
  now: Date = new Date(),
  branch?: string,
): Record<StageId, ResolvedStage> {
  const resolved = {} as Record<StageId, ResolvedStage>;
  let blockedBy: StageId | undefined;
  let previous: { stage: StageId; state: ReportedStage } | undefined;

  for (const stage of STAGE_ORDER) {
    const report = reported[stage];

    if (report) {
      resolved[stage] = { status: report.status, friendlyMessages: [] };
      if (isTerminalFailure(report.status) && blockedBy === undefined) {
        blockedBy = stage;
      }
      previous = { stage, state: report };
      continue;
    }

    if (branch !== undefined && !stageRunsOnBranch(stage, branch)) {
      resolved[stage] = { status: 'not_applicable', friendlyMessages: [] };
      continue;
    }

    if (blockedBy !== undefined) {
      resolved[stage] = {
        status: 'blocked',
        friendlyMessages: [BLOCKED_MESSAGE(blockedBy)],
      };
      continue;
    }

    if (!previous || previous.state.status !== 'success') {
      resolved[stage] = { status: 'pending', friendlyMessages: [] };
      continue;
    }

    const since = Date.parse(previous.state.updatedAt);
    const waited = Number.isNaN(since) ? 0 : now.getTime() - since;

    if (waited > STALLED_AFTER_MS) {
      resolved[stage] = {
        status: 'stalled',
        friendlyMessages: [STALLED_MESSAGE],
      };
      blockedBy = stage;
      continue;
    }

    resolved[stage] = { status: 'pending', friendlyMessages: [] };
  }

  return resolved;
}

export function resolveOverallStatus(
  stages: readonly ResolvedStage[],
): 'success' | 'failure' | 'running' | 'cancelled' | 'partial' {
  const statuses = stages
    .map((stage) => stage.status)
    .filter((status) => status !== 'not_applicable');

  if (statuses.some((s) => s === 'failure' || s === 'stalled'))
    return 'failure';
  if (statuses.some((s) => s === 'cancelled')) return 'cancelled';
  if (statuses.some((s) => s === 'running')) return 'running';
  if (statuses.every((s) => s === 'success')) return 'success';
  return 'partial';
}
