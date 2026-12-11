import type { AppRole } from '@/shared/api/contracts';
import { PRODUCTION_BRANCH } from '@/shared/api/pipeline-branches';

import {
  isPullRequestRole,
  isPullRequestRouteAllowed,
} from './pull-request-compose-rules';

export type MergeTone = 'ok' | 'caution' | 'blocked' | 'pending';

export interface MergeExplanation {
  tone: MergeTone;
  message: string;
}

export function explainMergeState(
  mergeableState: string,
  viewerIsAuthor: boolean,
): MergeExplanation {
  switch (mergeableState) {
    case 'clean':
      return { tone: 'ok', message: 'Ready to merge.' };
    case 'unstable':
      return {
        tone: 'caution',
        message:
          'Some checks failed or are still running. The base branch does not require them, so this can still be merged — look at them first.',
      };
    case 'has_hooks':
      return {
        tone: 'ok',
        message:
          "Ready to merge; GitHub will run the repository's merge hooks.",
      };
    case 'behind':
      return {
        tone: 'blocked',
        message:
          'The base branch has moved on, and this repository requires branches to be up to date before merging. Update the branch first.',
      };
    case 'dirty':
      return {
        tone: 'blocked',
        message:
          'The branch conflicts with its base and has to be updated before it can merge.',
      };
    case 'draft':
      return {
        tone: 'blocked',
        message: 'This is a draft. Mark it ready for review before merging.',
      };
    case 'blocked':
      return {
        tone: 'blocked',
        message: viewerIsAuthor
          ? 'A branch protection rule is not satisfied yet, usually a required review — and GitHub does not let you approve your own pull request, so a teammate has to.'
          : 'A branch protection rule on the base branch is not satisfied yet, usually a required review or check.',
      };
    case 'unknown':
      return {
        tone: 'pending',
        message:
          'GitHub is still working out whether this can merge. Reload in a moment.',
      };
    default:
      return {
        tone: 'pending',
        message: `GitHub reports this as '${mergeableState}'.`,
      };
  }
}

export function mergeButtonLabel(
  method: 'merge' | 'squash' | 'rebase',
): string {
  if (method === 'squash') return 'Squash and merge';
  if (method === 'rebase') return 'Rebase and merge';
  return 'Merge';
}

export type WorkspaceMergeGate =
  | { allowed: true }
  | {
      allowed: false;
      reason: 'qa-role' | 'main-via-qa-studio' | 'route-restricted';
    };

export function workspaceMergeGate(
  role: AppRole | null | undefined,
  base: string,
  head: string,
): WorkspaceMergeGate {
  if (!isPullRequestRole(role)) return { allowed: false, reason: 'qa-role' };
  if (base === PRODUCTION_BRANCH) {
    return { allowed: false, reason: 'main-via-qa-studio' };
  }
  if (!isPullRequestRouteAllowed(role, head, base)) {
    return { allowed: false, reason: 'route-restricted' };
  }
  return { allowed: true };
}

export function canMergeViaWorkspace(
  role: AppRole | null | undefined,
  base: string,
  head: string,
): boolean {
  return workspaceMergeGate(role, base, head).allowed;
}
