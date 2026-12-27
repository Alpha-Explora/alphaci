import { DevLeadReviewQueueService } from './dev-lead-review-queue.service';

const pull = (number: number, overrides: Record<string, unknown> = {}) => ({
  number,
  title: `Change ${String(number)}`,
  headRef: `feature/${String(number)}`,
  baseRef: 'dev',
  author: 'sam',
  draft: false,
  updatedAt: `2026-12-2${String(number)}T00:00:00Z`,
  ...overrides,
});

function setup(repositories = ['Alpha-Explora/api']) {
  const devLeads = {
    findForRepository: jest.fn(),
    listRepositoriesLedBy: jest.fn().mockResolvedValue(
      repositories.map((repoFullName) => ({
        projectId: repoFullName,
        name: repoFullName.split('/')[1],
        repoFullName,
        projectName: 'Payments',
      })),
    ),
  };
  const github = {
    listPullRequests: jest.fn().mockResolvedValue([]),
    getPullRequest: jest.fn().mockResolvedValue({ headSha: 'head-1' }),
    listPullRequestReviews: jest.fn().mockResolvedValue([]),
  };
  const service = new DevLeadReviewQueueService(
    devLeads,
    github,
    { findUserLogin: jest.fn().mockResolvedValue('dana') } as never,
    { installationFirst: jest.fn().mockResolvedValue('ghs') } as never,
  );
  return { service, github };
}

describe('DevLeadReviewQueueService', () => {
  it('lists what waits, oldest first', async () => {
    const { service, github } = setup();
    github.listPullRequests.mockResolvedValue([
      pull(3),
      pull(1),
      pull(4, { draft: true }),
      pull(5, { baseRef: 'main' }),
      pull(6, { author: 'Dana' }),
      pull(7),
    ]);
    github.listPullRequestReviews.mockImplementation(
      (_token: string, _repo: string, number: number) =>
        Promise.resolve(
          number === 7
            ? [{ author: 'dana', state: 'approved', commitSha: 'head-1' }]
            : [],
        ),
    );
    const { items, incomplete } = await service.waitingFor('u-1', null, null);
    expect(items.map((item) => item.number)).toEqual([1, 3]);
    expect(incomplete).toBe(false);
  });

  it('asks again when commits arrived after the approval', async () => {
    const { service, github } = setup();
    github.listPullRequests.mockResolvedValue([pull(1)]);
    github.listPullRequestReviews.mockResolvedValue([
      { author: 'dana', state: 'approved', commitSha: 'head-0' },
    ]);
    const { items } = await service.waitingFor('u-1', null, null);
    expect(items).toEqual([expect.objectContaining({ state: 'outdated' })]);
  });

  it('says so when one repository could not be read, and still lists the rest', async () => {
    const { service, github } = setup([
      'Alpha-Explora/api',
      'Alpha-Explora/web',
    ]);
    github.listPullRequests
      .mockRejectedValueOnce(new Error('GitHub is down'))
      .mockResolvedValueOnce([pull(1)]);
    const { items, incomplete } = await service.waitingFor('u-1', null, null);
    expect(items).toHaveLength(1);
    expect(incomplete).toBe(true);
  });

  it('asks GitHub nothing for someone who leads no Project', async () => {
    const { service, github } = setup([]);
    await expect(service.waitingFor('u-1', null, null)).resolves.toEqual({
      items: [],
      incomplete: false,
    });
    expect(github.listPullRequests).not.toHaveBeenCalled();
  });
});
