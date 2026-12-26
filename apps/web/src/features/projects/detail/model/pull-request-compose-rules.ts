import {
  isAllowedPullRequestRoute,
  isPullRequestRole,
} from '@alphaci/persona-rules';
import type {
  BranchComparisonResponse,
  ComparisonCommit,
} from '../data/project-workspace-api';
import type { AppRole } from '@/shared/api/contracts';
import {
  PRODUCTION_BRANCH,
  QA_BRANCH,
  WORKING_BRANCH,
  isPipelineBranch,
} from '@/shared/api/pipeline-branches';

export type ComposeAction =
  { kind: 'swap' } | { kind: 'open-existing'; number: number };

export interface ComposeReadiness {
  canCreate: boolean;
  tone: 'ready' | 'warning' | 'blocked';
  message: string;
  action?: ComposeAction;
}

export function describeComparison(
  compare: BranchComparisonResponse,
): ComposeReadiness {
  const { base, head, comparison, existingPullRequest } = compare;

  if (existingPullRequest) {
    return {
      canCreate: false,
      tone: 'blocked',
      message: `${head} → ${base} is already open as #${String(existingPullRequest.number)}: ${existingPullRequest.title}`,
      action: { kind: 'open-existing', number: existingPullRequest.number },
    };
  }

  if (comparison.aheadBy === 0) {
    if (comparison.behindBy === 0) {
      return {
        canCreate: false,
        tone: 'blocked',
        message: `${head} and ${base} point at the same commit, so there is nothing to merge.`,
      };
    }
    return {
      canCreate: false,
      tone: 'blocked',
      message: `${head} has no commits that ${base} lacks; ${base} is ${commits(comparison.behindBy)} ahead of it. The branches may be the wrong way round.`,
      action: { kind: 'swap' },
    };
  }

  if (comparison.behindBy > 0) {
    return {
      canCreate: true,
      tone: 'warning',
      message: `${head} is ${commits(comparison.behindBy)} behind ${base}. It may conflict, and its checks will run against an older ${base}. Consider updating it first.`,
    };
  }

  return { canCreate: true, tone: 'ready', message: '' };
}

function commits(count: number): string {
  return `${String(count)} commit${count === 1 ? '' : 's'}`;
}

export function selectableBaseBranches(
  branches: string[],
  role?: AppRole | null,
): string[] {
  const selectable = branches.filter((branch) => branch !== PRODUCTION_BRANCH);
  if (role === 'member') {
    return selectable.filter(
      (branch) => branch === WORKING_BRANCH || branch === QA_BRANCH,
    );
  }
  return selectable;
}

export function selectableHeadBranches(
  branches: readonly string[],
  role: AppRole | null | undefined,
  base: string,
): string[] {
  if (role !== 'member') return branches.filter((name) => name !== base);
  if (base === WORKING_BRANCH) {
    return branches.filter((name) => !isPipelineBranch(name));
  }
  if (base === QA_BRANCH)
    return branches.filter((name) => name === WORKING_BRANCH);
  return [];
}

export function pickableHeadBranches(
  branches: readonly string[],
  role: AppRole | null | undefined,
  base: string,
): string[] {
  const names = selectableHeadBranches(branches, role, base);
  return [
    ...names.filter((name) => !isPipelineBranch(name)),
    ...names.filter(isPipelineBranch),
  ];
}

export function filterBranchNames(
  names: readonly string[],
  query: string,
): string[] {
  const wanted = query.trim().toLowerCase();
  return names.filter((name) => name.toLowerCase().includes(wanted));
}

export function defaultComposeBase(
  branches: string[],
  role?: AppRole | null,
): string {
  const selectable = selectableBaseBranches(branches, role);
  if (selectable.includes(WORKING_BRANCH)) return WORKING_BRANCH;
  if (selectable.includes(QA_BRANCH)) return QA_BRANCH;
  return selectable[0] ?? '';
}

export { isPullRequestRole };

export const isPullRequestRouteAllowed = isAllowedPullRequestRoute;

export function canCreatePullRequest(
  role: AppRole | null | undefined,
  base: string,
  head: string,
): boolean {
  return isPullRequestRouteAllowed(role, head, base);
}

export function suggestTitle(
  head: string,
  commits: ComparisonCommit[],
): string {
  const [only] = commits;
  if (commits.length === 1 && only?.headline) return only.headline;

  const lastSegment = head.split('/').pop() ?? head;
  const words = lastSegment.replace(/[-_]+/g, ' ').trim();
  if (!words) return head;
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export type PullRequestPresetId = 'feature-to-dev' | 'dev-to-uat' | 'custom';

export const PULL_REQUEST_PRESET_IDS: readonly PullRequestPresetId[] = [
  'feature-to-dev',
  'dev-to-uat',
  'custom',
];

export const DEVELOPER_ROUTE_MESSAGE =
  'Developers open pull requests from a feature branch into dev, and from dev into uat.';

const PRESET_LABELS: Record<PullRequestPresetId, string> = {
  'feature-to-dev': 'Feature to dev',
  'dev-to-uat': 'dev to uat',
  custom: 'Custom',
};

export interface PresetContext {
  branches: readonly string[];
  role: AppRole | null | undefined;
  login?: string | null;
}

export interface PullRequestPreset {
  id: PullRequestPresetId;
  label: string;
  available: boolean;
  reason: string | null;
}

export function presetFor(
  id: PullRequestPresetId,
  context: PresetContext,
): PullRequestPreset {
  const has = (name: string) => context.branches.includes(name);
  const label = PRESET_LABELS[id];
  let reason: string | null = null;

  if (!isPullRequestRole(context.role)) {
    reason = 'Your role does not open pull requests.';
  } else if (id === 'custom' && context.role === 'member') {
    reason = DEVELOPER_ROUTE_MESSAGE;
  } else if (id === 'feature-to-dev' && !has(WORKING_BRANCH)) {
    reason = `There is no ${WORKING_BRANCH} branch to merge into.`;
  } else if (id === 'dev-to-uat') {
    if (!has(WORKING_BRANCH))
      reason = `There is no ${WORKING_BRANCH} branch to merge from.`;
    else if (!has(QA_BRANCH))
      reason = `There is no ${QA_BRANCH} branch to merge into.`;
  }

  return { id, label, available: reason === null, reason };
}

export function defaultPresetId(context: PresetContext): PullRequestPresetId {
  return (
    PULL_REQUEST_PRESET_IDS.find((id) => presetFor(id, context).available) ??
    'custom'
  );
}

export function ownBranches(context: PresetContext): string[] {
  const login = context.login?.trim().toLowerCase() ?? '';
  const serverScoped = context.role === 'member';
  return context.branches.filter((name) => {
    if (isPipelineBranch(name)) return false;
    if (serverScoped) return true;
    return login !== '' && name.toLowerCase().startsWith(`feature/${login}-`);
  });
}

export function mostRecentOwnBranch(context: PresetContext): string {
  return ownBranches(context).at(-1) ?? '';
}

export function applyPreset(
  id: PullRequestPresetId,
  context: PresetContext,
): { base: string; head: string } | null {
  if (!presetFor(id, context).available) return null;
  if (id === 'feature-to-dev') {
    return { base: WORKING_BRANCH, head: mostRecentOwnBranch(context) };
  }
  if (id === 'dev-to-uat') return { base: QA_BRANCH, head: WORKING_BRANCH };
  return null;
}
