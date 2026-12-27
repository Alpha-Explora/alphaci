import type {
  PullRequestDetail,
  PullRequestReview,
} from '@/shared/api/contracts';

import type { MergeExplanation } from './pull-request-merge-rules';

export function devLeadName(review: PullRequestReview): string {
  return review.devLead.name || review.devLead.login || 'The dev lead';
}

export function waitsForViewer(review: PullRequestReview): boolean {
  return review.canReview && review.state !== 'approved';
}

function openedByDevLead(
  review: PullRequestReview,
  pullRequest: Pick<PullRequestDetail, 'author'>,
): boolean {
  return (
    pullRequest.author !== null &&
    pullRequest.author.toLowerCase() === review.devLead.login?.toLowerCase()
  );
}

function waitingMessage(
  review: PullRequestReview,
  pullRequest: Pick<PullRequestDetail, 'author'>,
): string {
  if (review.canReview) return 'Waiting for your review.';
  if (review.viewerIsDevLead)
    return 'This is your own pull request. You can merge it yourself.';
  return openedByDevLead(review, pullRequest)
    ? `${devLeadName(review)}, the dev lead, opened this and merges it.`
    : `Waiting for ${devLeadName(review)}, the dev lead.`;
}

export function explainReview(
  review: PullRequestReview,
  pullRequest: Pick<PullRequestDetail, 'author'>,
): MergeExplanation {
  const name = review.viewerIsDevLead ? 'You' : devLeadName(review);
  switch (review.state) {
    case 'approved':
      return { tone: 'ok', message: `${name} approved this.` };
    case 'changes_requested':
      return { tone: 'blocked', message: `${name} asked for changes.` };
    case 'outdated':
      return {
        tone: 'caution',
        message: `New commits arrived after ${name === 'You' ? 'you' : name} approved. It needs another look.`,
      };
    case 'waiting':
      return {
        tone: review.canReview ? 'caution' : 'pending',
        message: waitingMessage(review, pullRequest),
      };
  }
}
