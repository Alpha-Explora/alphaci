import type { StageCheck } from '@/shared/api/contracts';

import { checkTone } from '@/features/runs';

import { isFailedConclusion } from './github-conclusion';

const PROMOTES_INTO: Readonly<Record<string, string>> = {
  dev: 'uat',
  uat: 'main',
};

export type PromotionState =
  | 'opened'
  | 'in-progress'
  | 'failed'
  | 'blocked'
  | 'did-not-run'
  | 'not-applicable';

export interface PromotionReadiness {
  state: PromotionState;
  target: string | null;
  blockedBy: string[];
}

const NOT_APPLICABLE: PromotionReadiness = {
  state: 'not-applicable',
  target: null,
  blockedBy: [],
};

function belongsToAnotherBranch(name: string, branch: string): boolean {
  const other = Object.keys(PROMOTES_INTO)
    .concat(Object.values(PROMOTES_INTO))
    .filter((candidate) => candidate !== branch);

  return other.some(
    (candidate) =>
      name.endsWith(`-${candidate}`) || name.includes(`-${candidate}/`),
  );
}

export interface PackageRunState {
  status: string;
  conclusion: string | null;
}

function inFlightPromotion(
  target: string,
  packageRun: PackageRunState | null,
): PromotionReadiness {
  if (packageRun?.status === 'completed') {
    if (packageRun.conclusion === 'success') {
      return { state: 'opened', target, blockedBy: [] };
    }
    if (isFailedConclusion(packageRun.conclusion)) {
      return { state: 'failed', target, blockedBy: [] };
    }
  }
  return { state: 'in-progress', target, blockedBy: [] };
}

function blockingChecks(
  checks: readonly StageCheck[],
  branch: string,
): string[] {
  return checks
    .filter((check) => checkTone(check.conclusion) === 'failed')
    .filter((check) => !belongsToAnotherBranch(check.name, branch))
    .map((check) => check.name);
}

export function promotionReadiness(
  branch: string,
  checks: readonly StageCheck[] | undefined,
  packageRun: PackageRunState | null = null,
): PromotionReadiness {
  const target = PROMOTES_INTO[branch];
  const promotionJob = target
    ? checks?.find((check) => check.name.startsWith(`promote-to-${target}`))
    : undefined;
  if (!target || !promotionJob) {
    return NOT_APPLICABLE;
  }

  if (promotionJob.conclusion === 'success') {
    return { state: 'opened', target, blockedBy: [] };
  }

  if (checkTone(promotionJob.conclusion) === 'running') {
    return inFlightPromotion(target, packageRun);
  }

  const blockedBy = blockingChecks(checks ?? [], branch);
  return blockedBy.length > 0
    ? { state: 'blocked', target, blockedBy }
    : { state: 'did-not-run', target, blockedBy: [] };
}
