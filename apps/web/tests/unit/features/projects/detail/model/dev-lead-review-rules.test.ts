import type { PullRequestReview } from '../../../../../../src/shared/api/contracts';
import { explainReview } from '../../../../../../src/features/projects/detail/model/dev-lead-review-rules';

function review(overrides: Partial<PullRequestReview> = {}): PullRequestReview {
  return {
    devLead: { login: 'dana', name: 'Dana Dev' },
    state: 'waiting',
    note: null,
    viewerIsDevLead: false,
    canReview: false,
    canMerge: false,
    canOverride: false,
    ...overrides,
  };
}

describe('explainReview', () => {
  it.each([
    [review(), 'sam', 'Waiting for Dana Dev, the dev lead.'],
    [review(), 'Dana', 'Dana Dev, the dev lead, opened this and merges it.'],
    [
      review({ viewerIsDevLead: true, canReview: true }),
      'sam',
      'Waiting for your review.',
    ],
    [
      review({ viewerIsDevLead: true }),
      'dana',
      'This is your own pull request. You can merge it yourself.',
    ],
    [review({ state: 'approved' }), 'sam', 'Dana Dev approved this.'],
    [
      review({ state: 'approved', viewerIsDevLead: true }),
      'sam',
      'You approved this.',
    ],
    [
      review({ state: 'changes_requested' }),
      'sam',
      'Dana Dev asked for changes.',
    ],
    [
      review({ state: 'outdated' }),
      null,
      'New commits arrived after Dana Dev approved. It needs another look.',
    ],
  ])('says who has to act (%#)', (input, author, message) => {
    expect(explainReview(input, { author }).message).toBe(message);
  });
});
