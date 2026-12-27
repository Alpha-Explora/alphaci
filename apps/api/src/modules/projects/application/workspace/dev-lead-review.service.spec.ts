import type { PlatformAppRole } from '#kernel/ports/platform-admin.port';
import type { GitHubPullRequestReview } from '@alphaci/api-contracts';
import { DevLeadReviewService } from './dev-lead-review.service';

const DEV_LEAD = {
  userId: 'lead-dev',
  login: 'Dana',
  name: 'Dana Dev',
  deliveryProjectId: 'dp-1',
  projectName: 'Payments',
  groupId: 'group-1',
};

function review(
  overrides: Partial<GitHubPullRequestReview> = {},
): GitHubPullRequestReview {
  return {
    author: 'dana',
    state: 'approved',
    commitSha: 'head-1',
    body: null,
    submittedAt: '2026-12-28T00:00:00Z',
    ...overrides,
  };
}

function setup({
  devLead = DEV_LEAD,
  reviews = [],
  role = 'member',
}: {
  devLead?: typeof DEV_LEAD | null;
  reviews?: GitHubPullRequestReview[];
  role?: PlatformAppRole;
} = {}) {
  const devLeads = {
    findForRepository: jest.fn().mockResolvedValue(devLead),
    listRepositoriesLedBy: jest.fn(),
  };
  const github = {
    listPullRequestReviews: jest.fn().mockResolvedValue(reviews),
    submitPullRequestReview: jest
      .fn()
      .mockResolvedValue({ submitted: true, message: 'Approved.' }),
  };
  const projects = {
    findAppRole: jest.fn().mockResolvedValue(role),
    findUserIdByLogin: jest.fn().mockResolvedValue('author-1'),
  };
  const notifications = { record: jest.fn() };
  const service = new DevLeadReviewService(
    devLeads,
    github,
    projects as never,
    notifications,
  );
  return { service, devLeads, github, notifications };
}

function subject(userId: string, pullRequest: Record<string, unknown> = {}) {
  return {
    projectId: 'p-1',
    userId,
    token: 'gho_user',
    repoFullName: 'Alpha-Explora/orders-api',
    pullRequest: {
      number: 7,
      title: 'Add refunds',
      state: 'open',
      draft: false,
      headRef: 'feature/refunds',
      baseRef: 'dev',
      author: 'sam',
      headSha: 'head-1',
      ...pullRequest,
    } as never,
  };
}

const code = (value: string) => ({ response: { code: value } });

describe('DevLeadReviewService.clearForMerge', () => {
  it('changes nothing in a Project without a dev lead', async () => {
    const { service, github } = setup({ devLead: null });
    await expect(
      service.clearForMerge(subject('dev-2'), undefined),
    ).resolves.toBeNull();
    expect(github.listPullRequestReviews).not.toHaveBeenCalled();
  });

  it.each(['dev', 'uat'])(
    'holds a merge into %s until approval',
    async (baseRef) => {
      const { service } = setup();
      await expect(
        service.clearForMerge(subject('dev-2', { baseRef }), undefined),
      ).rejects.toMatchObject(code('DEV_LEAD_APPROVAL_REQUIRED'));
    },
  );

  it('leaves other branches alone', async () => {
    const { service, devLeads } = setup();
    await expect(
      service.clearForMerge(
        subject('dev-2', { baseRef: 'feature/base' }),
        undefined,
      ),
    ).resolves.toBeNull();
    expect(devLeads.findForRepository).not.toHaveBeenCalled();
  });

  it('lets anyone who may merge do it once the dev lead approved this commit', async () => {
    const { service } = setup({ reviews: [review()] });
    await expect(
      service.clearForMerge(subject('dev-2'), undefined),
    ).resolves.toEqual({ overrideReason: null });
  });

  it.each([
    ['an approval of an older commit', [review({ commitSha: 'head-0' })]],
    ['an approval by someone else', [review({ author: 'sam' })]],
    ['a dismissed approval', [review({ state: 'dismissed' })]],
    [
      'an approval taken back later',
      [review(), review({ state: 'changes_requested' })],
    ],
  ])('does not accept %s', async (_label, reviews) => {
    const { service } = setup({ reviews });
    await expect(
      service.clearForMerge(subject('dev-2'), undefined),
    ).rejects.toMatchObject(code('DEV_LEAD_APPROVAL_REQUIRED'));
  });

  it('keeps an approval when the dev lead only comments afterwards', async () => {
    const { service } = setup({
      reviews: [review(), review({ state: 'commented' })],
    });
    await expect(
      service.clearForMerge(subject('dev-2'), undefined),
    ).resolves.toEqual({ overrideReason: null });
  });

  it('lets the dev lead merge directly, their own pull request too', async () => {
    const { service } = setup();
    await expect(
      service.clearForMerge(subject('lead-dev', { author: 'dana' }), undefined),
    ).resolves.toEqual({ overrideReason: null });
  });

  it('lets only an admin merge without approval, and only with a reason', async () => {
    const reason = 'Production is down right now';
    const admin = setup({ role: 'admin' });
    await expect(
      admin.service.clearForMerge(subject('admin-1'), reason),
    ).resolves.toEqual({ overrideReason: reason });
    await expect(
      admin.service.clearForMerge(subject('admin-1'), 'short'),
    ).rejects.toMatchObject(code('OVERRIDE_REASON_REQUIRED'));
    await expect(
      admin.service.clearForMerge(subject('admin-1'), undefined),
    ).rejects.toMatchObject(code('DEV_LEAD_APPROVAL_REQUIRED'));

    const owner = setup({ role: 'lead' });
    await expect(
      owner.service.clearForMerge(subject('po-1'), reason),
    ).rejects.toMatchObject(code('DEV_LEAD_APPROVAL_REQUIRED'));
  });
});

describe('DevLeadReviewService.submit', () => {
  const approve = { decision: 'approve' as const, headSha: 'head-1' };

  it('approves on GitHub as the dev lead and tells the author', async () => {
    const { service, github, notifications } = setup();
    await expect(
      service.submit(subject('lead-dev'), approve),
    ).resolves.toMatchObject({ state: 'approved', canMerge: true });
    expect(github.submitPullRequestReview).toHaveBeenCalledWith(
      'gho_user',
      'Alpha-Explora/orders-api',
      7,
      { approve: true, commitSha: 'head-1', note: '' },
    );
    expect(notifications.record).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'author-1',
        eventCode: 'pull_request.approved',
      }),
    );
  });

  it('sends a pull request back with a note', async () => {
    const { service, notifications } = setup();
    await service.submit(subject('lead-dev'), {
      decision: 'request_changes',
      headSha: 'head-1',
      note: ' Add a test ',
    });
    expect(notifications.record).toHaveBeenCalledWith(
      expect.objectContaining({
        eventCode: 'pull_request.changes_requested',
        body: 'Add a test',
      }),
    );
  });

  it.each([
    ['another person', 'dev-2', {}, approve, 'DEV_LEAD_ONLY'],
    [
      'their own work',
      'lead-dev',
      { author: 'dana' },
      approve,
      'OWN_PULL_REQUEST',
    ],
    [
      'commits they have not seen',
      'lead-dev',
      { headSha: 'head-2' },
      approve,
      'PULL_REQUEST_MOVED',
    ],
    [
      'changes without a note',
      'lead-dev',
      {},
      { decision: 'request_changes' as const, headSha: 'head-1' },
      'REVIEW_NOTE_REQUIRED',
    ],
  ])('refuses %s', async (_label, userId, pullRequest, input, expected) => {
    const { service, github } = setup();
    await expect(
      service.submit(subject(userId, pullRequest), input),
    ).rejects.toMatchObject(code(expected));
    expect(github.submitPullRequestReview).not.toHaveBeenCalled();
  });

  it('passes on what GitHub refused', async () => {
    const { service, github, notifications } = setup();
    github.submitPullRequestReview.mockResolvedValue({
      submitted: false,
      message: 'no access',
    });
    await expect(
      service.submit(subject('lead-dev'), approve),
    ).rejects.toMatchObject(code('REVIEW_REFUSED_BY_GITHUB'));
    expect(notifications.record).not.toHaveBeenCalled();
  });
});

describe('DevLeadReviewService.requestReview', () => {
  it('tells the dev lead about a new pull request', async () => {
    const { service, notifications } = setup();
    await service.requestReview(subject('dev-2'));
    expect(notifications.record).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'lead-dev',
        title: 'Review requested: #7 Add refunds',
      }),
    );
  });

  it('stays quiet for a draft and for the dev lead themselves', async () => {
    const { service, notifications } = setup();
    await service.requestReview(subject('dev-2', { draft: true }));
    await service.requestReview(subject('lead-dev'));
    expect(notifications.record).not.toHaveBeenCalled();
  });
});
