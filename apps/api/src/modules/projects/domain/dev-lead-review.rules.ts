import type {
  GitHubPullRequestReview,
  ProjectPullRequestReviewState,
} from '@alphaci/api-contracts';

import { QA_BRANCH, WORKING_BRANCH } from '#kernel/config/pipeline-branches';

const REVIEWED_BRANCHES: readonly string[] = [WORKING_BRANCH, QA_BRANCH];

export function waitsForDevLead(baseRef: string): boolean {
  return REVIEWED_BRANCHES.includes(baseRef);
}

export function sameLogin(
  left: string | null | undefined,
  right: string | null | undefined,
): boolean {
  return Boolean(left && right) && left?.toLowerCase() === right?.toLowerCase();
}

export function latestVerdict(
  reviews: readonly GitHubPullRequestReview[],
  login: string | null,
): GitHubPullRequestReview | null {
  return (
    reviews.findLast(
      (review) =>
        sameLogin(review.author, login) &&
        review.state !== 'commented' &&
        review.state !== 'pending',
    ) ?? null
  );
}

export function reviewState(
  verdict: GitHubPullRequestReview | null,
  headSha: string,
): ProjectPullRequestReviewState {
  switch (verdict?.state) {
    case 'approved':
      return verdict.commitSha === headSha ? 'approved' : 'outdated';
    case 'changes_requested':
      return 'changes_requested';
    default:
      return 'waiting';
  }
}
