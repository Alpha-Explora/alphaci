import type { GithubHttp } from './github-http';
import { GithubPullRequestsClient } from './github-pull-requests.client';

function setup(response: { status: number; body?: unknown } = { status: 200 }) {
  const http = {
    workspaceGet: jest.fn(),
    workspaceHeaders: jest.fn(() => ({ Authorization: 'Bearer gho' })),
    fetchWithRetry: jest.fn(() =>
      Promise.resolve(
        new Response(JSON.stringify(response.body ?? {}), {
          status: response.status,
        }),
      ),
    ),
  };
  const client = new GithubPullRequestsClient(
    http as unknown as GithubHttp,
    { warn: jest.fn() } as never,
  );
  return { client, http };
}

const row = (state: string, commit: string) => ({
  user: { login: 'dana' },
  state,
  commit_id: commit,
  body: '',
  submitted_at: '2026-12-28T00:00:00Z',
});

describe('pull request reviews on GitHub', () => {
  it('reads every page, in the order GitHub gives', async () => {
    const { client, http } = setup();
    http.workspaceGet
      .mockResolvedValueOnce(
        Array.from({ length: 100 }, () => row('COMMENTED', 'a')),
      )
      .mockResolvedValueOnce([row('APPROVED', 'b')]);
    const reviews = await client.listPullRequestReviews('gho', 'o/r', 7);
    expect(reviews).toHaveLength(101);
    expect(reviews.at(-1)).toEqual({
      author: 'dana',
      state: 'approved',
      commitSha: 'b',
      body: null,
      submittedAt: '2026-12-28T00:00:00Z',
    });
  });

  it('lists the changed files past the first hundred', async () => {
    const { client, http } = setup();
    const file = { filename: 'a.ts', status: 'modified' };
    http.workspaceGet
      .mockResolvedValueOnce(Array.from({ length: 100 }, () => file))
      .mockResolvedValueOnce([file, file, file]);
    await expect(
      client.getPullRequestFiles('gho', 'o/r', 7),
    ).resolves.toHaveLength(103);
    expect(http.workspaceGet).toHaveBeenLastCalledWith(
      'https://api.github.com/repos/o/r/pulls/7/files?per_page=100&page=2',
      'gho',
      'pull request file list',
    );
  });

  it.each([
    [true, 'APPROVE'],
    [false, 'REQUEST_CHANGES'],
  ])('pins the review to the commit (approve %s)', async (approve, event) => {
    const { client, http } = setup();
    await expect(
      client.submitPullRequestReview('gho', 'o/r', 7, {
        approve,
        commitSha: 'head-1',
        note: 'Add a test',
      }),
    ).resolves.toMatchObject({ submitted: true });
    const [url, init] = http.fetchWithRetry.mock.calls[0] as unknown as [
      string,
      { body: string },
    ];
    expect(url).toBe('https://api.github.com/repos/o/r/pulls/7/reviews');
    expect(JSON.parse(init.body)).toEqual({
      event,
      commit_id: 'head-1',
      body: 'Add a test',
    });
  });

  it.each([401, 403, 404, 422])(
    'explains a refusal instead of failing (%s)',
    async (status) => {
      const { client } = setup({ status, body: { message: 'no' } });
      const result = await client.submitPullRequestReview('gho', 'o/r', 7, {
        approve: true,
        commitSha: 'head-1',
        note: '',
      });
      expect(result.submitted).toBe(false);
      expect(result.message).not.toBe('');
    },
  );

  it('reports an outage as one', async () => {
    const { client } = setup({ status: 500 });
    await expect(
      client.submitPullRequestReview('gho', 'o/r', 7, {
        approve: true,
        commitSha: 'head-1',
        note: '',
      }),
    ).rejects.toMatchObject({ response: { code: 'GITHUB_REVIEW_FAILED' } });
  });
});
