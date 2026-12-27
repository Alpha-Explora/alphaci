import type { DeliveryProjectOverviewFacts } from '#kernel/ports/delivery-project-overview.port';
import { storyStage } from '../../domain/project-board.rules';
import { bucketMyQaItem } from '../../domain/qa-my-items.rules';
import type {
  QaProjectRunHeadline,
  QaRunItemFact,
} from '../../infrastructure/qa-project-runs.repository';
import { parseDeliveryEntries } from '../../domain/project-delivery.rules';
import type { ProjectIterationRow } from '../../infrastructure/project-iterations.repository';
import { QA_OPEN_DEFECT_STATUSES } from '../qa-runs/qa-runs.contracts';
import type {
  OverviewDefectCounts,
  OverviewIteration,
  OverviewLatestRun,
  OverviewProjectCounts,
  OverviewPromotion,
  QaProgress,
  RequirementsOverviewGroup,
} from './qa-requirements.contracts';

export interface OverviewRequirementItem {
  id: string;
  progress: QaProgress;
}

export interface ProjectOverviewInput {
  run: QaProjectRunHeadline | undefined;
  runItems: readonly QaRunItemFact[];
  items: readonly OverviewRequirementItem[];
  facts: DeliveryProjectOverviewFacts | undefined;
  iteration: ProjectIterationRow | undefined;
}

export function summarizeLatestRun(
  run: QaProjectRunHeadline | undefined,
): OverviewLatestRun | null {
  if (!run) {
    return null;
  }
  const signedOff = run.status === 'signed_off';
  return {
    id: run.runId,
    status: run.status,
    createdAt: run.createdAt,
    verdict: signedOff ? run.verdict : null,
    signedOffAt: signedOff ? run.signedAt : null,
    signedOffBy: signedOff ? run.signedByLogin || null : null,
  };
}

export function countOpenDefects(
  runItems: readonly QaRunItemFact[],
): OverviewDefectCounts {
  const counts: OverviewDefectCounts = {
    blocker: 0,
    major: 0,
    minor: 0,
    unrated: 0,
  };
  for (const item of runItems) {
    if (QA_OPEN_DEFECT_STATUSES.includes(item.status)) {
      counts[item.defectSeverity ?? 'unrated'] += 1;
    }
  }
  return counts;
}

function statusByStory(
  runItems: readonly QaRunItemFact[],
): Map<string, QaRunItemFact['status']> {
  const statuses = new Map<string, QaRunItemFact['status']>();
  for (const { sourceItemId, status } of runItems) {
    if (sourceItemId) statuses.set(sourceItemId, status);
  }
  return statuses;
}

export function countBoardStages(
  items: readonly OverviewRequirementItem[],
  runItems: readonly QaRunItemFact[],
): OverviewProjectCounts['board'] {
  const statuses = statusByStory(runItems);
  const counts = { todo: 0, in_progress: 0, in_qa: 0, done: 0 };
  for (const { id, progress } of items) {
    const verification = statuses.get(id) ?? null;
    counts[storyStage({ progress, verification, accepted: false })] += 1;
  }
  return counts;
}

export function countReadyForQa(
  items: readonly OverviewRequirementItem[],
  runItems: readonly QaRunItemFact[],
): number {
  const statusBySource = statusByStory(runItems);
  let ready = 0;
  for (const item of items) {
    if (
      bucketMyQaItem(item.progress, statusBySource.get(item.id) ?? null) ===
      'readyForQa'
    ) {
      ready += 1;
    }
  }
  return ready;
}

export function summarizePromotion(
  run: QaProjectRunHeadline | undefined,
  facts: DeliveryProjectOverviewFacts | undefined,
  iteration: ProjectIterationRow | undefined,
): OverviewPromotion | null {
  if (run?.status !== 'signed_off') {
    return null;
  }
  const repositories = facts?.repositories ?? [];
  const known = new Set(repositories.map((repository) => repository.projectId));
  const entries = parseDeliveryEntries(iteration?.delivery_json).filter(
    (entry) => iteration?.status === 'delivered' || known.has(entry.projectId),
  );
  let lastMergedAt: string | null = null;
  for (const entry of entries) {
    if (entry.at && (lastMergedAt === null || entry.at > lastMergedAt)) {
      lastMergedAt = entry.at;
    }
  }
  return {
    mergedRepositories: entries.length,
    totalRepositories: Math.max(repositories.length, entries.length),
    lastMergedAt,
  };
}

export function summarizeIteration(
  iteration: ProjectIterationRow | undefined,
): OverviewIteration | null {
  return iteration
    ? {
        number: iteration.number,
        status: iteration.status,
        deliveredAt: iteration.delivered_at
          ? new Date(iteration.delivered_at).toISOString()
          : null,
      }
    : null;
}

export function buildProjectOverview(
  input: ProjectOverviewInput,
): Pick<
  RequirementsOverviewGroup,
  'latestRun' | 'counts' | 'promotion' | 'iteration' | 'viewerMembership'
> {
  const counts: OverviewProjectCounts = {
    board: countBoardStages(input.items, input.runItems),
    readyForQa: countReadyForQa(input.items, input.runItems),
    openDefects: countOpenDefects(input.runItems),
    members: {
      developer: input.facts?.developers ?? 0,
      qa: input.facts?.qa ?? 0,
    },
  };
  return {
    latestRun: summarizeLatestRun(input.run),
    counts,
    promotion: summarizePromotion(input.run, input.facts, input.iteration),
    iteration: summarizeIteration(input.iteration),
    viewerMembership: input.facts?.viewerKind ?? null,
  };
}
