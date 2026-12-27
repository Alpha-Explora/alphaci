import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import { PullRequestsTab } from '../../../../../../src/features/projects/detail/views/workspace/pull-requests-tab';
import { CreatePullRequestView } from '../../../../../../src/features/projects/detail/views/workspace/create-pull-request-view';
import type { AppRole } from '../../../../../../src/shared/api/contracts';
import {
  getProjectBranches,
  getProjectPullRequests,
  getProjectPullRequestFiles,
  getProjectPullRequestDetail,
  mergeProjectPullRequest,
  reviewProjectPullRequest,
} from '../../../../../../src/features/projects/detail/data/project-workspace-api';

jest.mock(
  '../../../../../../src/features/projects/detail/data/project-workspace-api',
  () => ({
    getProjectBranches: jest.fn(),
    compareProjectBranches: jest.fn(),
    createProjectPullRequest: jest.fn(),
    getProjectPullRequests: jest.fn(),
    getProjectPullRequestFiles: jest.fn(),
    getProjectPullRequestDetail: jest.fn(),
    mergeProjectPullRequest: jest.fn(),
    reviewProjectPullRequest: jest.fn(),
    getProjectJobLog: jest.fn(),
  }),
);

const mockedBranches = getProjectBranches as jest.MockedFunction<
  typeof getProjectBranches
>;
const mockedList = getProjectPullRequests as jest.MockedFunction<
  typeof getProjectPullRequests
>;
const mockedFiles = getProjectPullRequestFiles as jest.MockedFunction<
  typeof getProjectPullRequestFiles
>;
const mockedDetail = getProjectPullRequestDetail as jest.MockedFunction<
  typeof getProjectPullRequestDetail
>;
const mockedMerge = mergeProjectPullRequest as jest.MockedFunction<
  typeof mergeProjectPullRequest
>;

const pr = {
  number: 1,
  title: 'Update ALPHACI workflow configuration',
  state: 'open' as const,
  draft: false,
  merged: false,
  htmlUrl: 'https://github.com/o/r/pull/1',
  headRef: 'alphaci/workflow-update-20260910140909',
  baseRef: 'dev',
  author: 'LloydLim1',
  authorAvatarUrl: null,
  createdAt: '2026-09-10T14:09:00Z',
  updatedAt: '2026-09-10T14:09:00Z',
  additions: 4,
  deletions: 4,
  changedFiles: 4,
};

describe('PullRequestsTab review panel', () => {
  let root: Root | null = null;
  let host: HTMLDivElement;

  async function render(
    appRole: AppRole = 'member',
    onOpenPoStudio?: () => void,
  ) {
    await act(async () => {
      root = createRoot(host);
      root.render(
        <PullRequestsTab
          projectId="p1"
          appRole={appRole}
          onOpenPoStudio={onOpenPoStudio}
        />,
      );
    });
    const toggle = host.querySelector<HTMLButtonElement>('.pull-row');
    await act(async () => toggle?.click());
  }

  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);

    mockedBranches.mockResolvedValue({
      defaultBranch: 'main',
      canCreateBranch: true,
      branches: [
        { name: 'main', protected: true, commitSha: 'a' },
        { name: 'dev', protected: false, commitSha: 'd' },
        { name: 'feature', protected: false, commitSha: 'b' },
      ],
    });
    mockedList.mockResolvedValue({
      repoFullName: 'o/r',
      pullsUrl: 'https://github.com/o/r/pulls',
      pullRequests: [pr],
    });
    mockedFiles.mockResolvedValue([]);
    mockedDetail.mockResolvedValue({
      repoFullName: 'o/r',
      pullRequest: {
        ...pr,
        mergeable: true,
        mergeableState: 'blocked',
        headSha: 'b7460f77',
        body: null,
      },
      checks: [
        {
          name: 'ALPHACI Env Guard / env-guard',
          status: 'completed',
          conclusion: 'success',
          detailsUrl: 'https://github.com/o/r/runs/1',
          startedAt: null,
          completedAt: null,
          id: null,
          workflowName: null,
          event: null,
          jobId: null,
          title: null,
          summary: null,
          description: null,
          kind: 'check-run',
        },
        {
          name: 'SonarCloud Code Analysis',
          status: 'completed',
          conclusion: 'success',
          detailsUrl: null,
          startedAt: null,
          completedAt: null,
          id: null,
          workflowName: null,
          event: null,
          jobId: null,
          title: null,
          summary: null,
          description: null,
          kind: 'check-run',
        },
      ],
      viewerIsAuthor: true,
      checksUnavailable: false,
      review: null,
      conflicts: null,
    });
    mockedMerge.mockResolvedValue({
      merged: false,
      message:
        'At least 1 approving review is required by reviewers with write access.',
      sha: null,
    });
  });

  afterEach(() => {
    act(() => root?.unmount());
    host.remove();
    jest.clearAllMocks();
  });

  it('goes back to the list and filters it by state', async () => {
    await render();

    await act(async () =>
      host.querySelector<HTMLButtonElement>('.pull-back')?.click(),
    );
    const states = [
      ...host.querySelectorAll<HTMLButtonElement>(
        '[aria-label="Pull request state"] button',
      ),
    ];
    expect(states.map((item) => item.textContent)).toEqual([
      'Open',
      'Closed',
      'All',
    ]);
    expect(states[0]).toHaveAttribute('aria-pressed', 'true');
    await act(async () => states[1].click());

    expect(mockedList).toHaveBeenLastCalledWith('p1', 'closed');
  });

  it('shows the checks in the system instead of linking out for them', async () => {
    await render();

    expect(host.querySelector('.ws-checks__summary')?.textContent).toBe(
      '2 checks · 2 passed',
    );
    expect(host.textContent).not.toContain('SonarCloud Code Analysis');
    const toggle = [...host.querySelectorAll('button')].find(
      (button) => button.textContent === 'Show all 2 checks',
    );
    await act(async () => toggle?.click());

    expect(host.textContent).toContain('ALPHACI Env Guard / env-guard');
    expect(host.textContent).toContain('SonarCloud Code Analysis');
    expect(host.querySelector('.ws-checkgroup__title')?.textContent).toContain(
      'Other checks',
    );
    expect(host.querySelector('.ws-check details')).toBeNull();
  });

  it("no longer offers 'Review and merge on GitHub' as the way forward", async () => {
    await render();

    expect(host.textContent).not.toContain('Review and merge on GitHub');
    expect(host.textContent).not.toContain('Open on GitHub');
    expect(host.querySelector('a[href*="github.com"]')).toBeNull();
    expect(host.textContent).not.toContain('details ↗');
  });

  it('opens one pull request at a time, with the decision beside its checks and files', async () => {
    await render();

    const merge = host.querySelector<HTMLElement>(
      'section[aria-label="Merge"]',
    );
    expect(merge?.querySelector('[role="status"]')).not.toBeNull();
    expect(
      [...(merge?.querySelectorAll('button') ?? [])].some(
        (button) => button.textContent === 'Merge',
      ),
    ).toBe(true);
    expect(host.querySelector('.pull-row')).toBeNull();
    expect(host.querySelector('.pull-top .ws-checks')).not.toBeNull();
  });

  it('still shows the changed files when the pull request itself cannot be read', async () => {
    mockedDetail.mockRejectedValue(new Error('GitHub is down'));
    mockedFiles.mockResolvedValue([
      {
        filename: 'src/cart.ts',
        status: 'modified',
        additions: 1,
        deletions: 0,
        changes: 1,
        patch: null,
      },
    ]);
    await render();
    expect(host.textContent).toContain('This pull request could not be read.');
    expect(host.textContent).toContain('src/cart.ts');
  });

  it('says when the checks could not be read, and keeps the rest', async () => {
    const detail = await mockedDetail('p1', 1);
    mockedDetail.mockResolvedValue({
      ...detail,
      checks: [],
      checksUnavailable: true,
    });
    await render();
    expect(host.textContent).toContain('The checks could not be read.');
    expect(host.querySelector('section[aria-label="Merge"]')).not.toBeNull();
  });

  it('explains a blocked pull request rather than only reporting it', async () => {
    await render();

    expect(host.textContent).toContain('branch protection rule');
  });

  it('says a viewer cannot approve their own pull request', async () => {
    await render();

    expect(host.textContent).toContain('does not let you approve your own');
  });

  it("repeats GitHub's refusal verbatim after a failed merge", async () => {
    await render();

    const merge = [...host.querySelectorAll('button')].find(
      (button) => button.textContent === 'Merge',
    );
    expect(merge).toBeDefined();

    await act(async () => merge?.click());

    expect(host.textContent).toContain(
      'At least 1 approving review is required',
    );
  });

  it('does not offer merge on a pull request already merged', async () => {
    mockedDetail.mockResolvedValue({
      repoFullName: 'o/r',
      pullRequest: {
        ...pr,
        merged: true,
        mergeable: null,
        mergeableState: 'clean',
        headSha: 'b7460f77',
        body: null,
      },
      checks: [],
      viewerIsAuthor: false,
      checksUnavailable: false,
      review: null,
      conflicts: null,
    });

    await render();

    const merge = [...host.querySelectorAll('button')].find(
      (button) => button.textContent === 'Merge',
    );
    expect(merge).toBeUndefined();
    expect(host.textContent).toContain('is merged');
  });
});

describe('PullRequestsTab, Phase 1 security gates', () => {
  let root: Root | null = null;
  let host: HTMLDivElement;

  async function render(
    appRole: AppRole = 'member',
    onOpenPoStudio?: () => void,
  ) {
    await act(async () => {
      root = createRoot(host);
      root.render(
        <PullRequestsTab
          projectId="p1"
          appRole={appRole}
          onOpenPoStudio={onOpenPoStudio}
        />,
      );
    });
    const toggle = host.querySelector<HTMLButtonElement>('.pull-row');
    await act(async () => toggle?.click());
  }

  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);

    mockedBranches.mockResolvedValue({
      defaultBranch: 'main',
      canCreateBranch: true,
      branches: [
        { name: 'main', protected: true, commitSha: 'a' },
        { name: 'dev', protected: false, commitSha: 'd' },
        { name: 'feature', protected: false, commitSha: 'b' },
      ],
    });
    mockedList.mockResolvedValue({
      repoFullName: 'o/r',
      pullsUrl: 'https://github.com/o/r/pulls',
      pullRequests: [pr],
    });
    mockedFiles.mockResolvedValue([]);
  });

  afterEach(() => {
    act(() => root?.unmount());
    host.remove();
    jest.clearAllMocks();
  });

  function detailWithBase(baseRef: string, headRef: string = pr.headRef) {
    return {
      repoFullName: 'o/r',
      pullRequest: {
        ...pr,
        baseRef,
        headRef,
        mergeable: true,
        mergeableState: 'clean',
        headSha: 'b7460f77',
        body: null,
      },
      checks: [],
      viewerIsAuthor: false,
      checksUnavailable: false,
      review: null,
      conflicts: null,
    };
  }

  it('does not offer Merge into main, and explains why, for a Team Lead', async () => {
    mockedDetail.mockResolvedValue(detailWithBase('main'));

    await render('lead');

    const merge = [...host.querySelectorAll('button')].find(
      (button) => button.textContent === 'Merge',
    );
    expect(merge).toBeUndefined();
    expect(host.textContent).toContain(
      'Merges into main use the production readiness controls on Overview or in your Studio.',
    );
  });

  it('lets a Team Lead follow the main-merge notice into PO Studio', async () => {
    mockedDetail.mockResolvedValue(detailWithBase('main'));
    const onOpenPoStudio = jest.fn();

    await render('lead', onOpenPoStudio);

    const link = [...host.querySelectorAll('button')].find(
      (button) => button.textContent === 'Go to PO Studio',
    );
    expect(link).toBeDefined();
    await act(async () => link?.click());
    expect(onOpenPoStudio).toHaveBeenCalled();
  });

  it('gives a Developer the same main-merge notice, pointing at Overview instead of PO Studio', async () => {
    mockedDetail.mockResolvedValue(detailWithBase('main'));
    const onOpenPoStudio = jest.fn();

    await render('member', onOpenPoStudio);

    expect(host.textContent).toContain(
      'Merges into main use the production readiness controls',
    );
    const link = [...host.querySelectorAll('button')].find(
      (button) => button.textContent === 'Go to PO Studio',
    );
    expect(link).toBeUndefined();
    expect(
      [...host.querySelectorAll('button')].some(
        (button) => button.textContent === 'Go to Overview',
      ),
    ).toBe(true);
  });

  it('hides Merge for a Developer on feature -> uat, with the route note', async () => {
    mockedDetail.mockResolvedValue(detailWithBase('uat', 'feature/x'));

    await render('member');

    const merge = [...host.querySelectorAll('button')].find(
      (button) => button.textContent === 'Merge',
    );
    expect(merge).toBeUndefined();
    expect(host.textContent).toContain(
      'Ask a Product owner to merge this one.',
    );
  });

  it('still offers Merge to a Developer on dev -> uat', async () => {
    mockedDetail.mockResolvedValue(detailWithBase('uat', 'dev'));

    await render('member');

    const merge = [...host.querySelectorAll('button')].find(
      (button) => button.textContent === 'Merge',
    );
    expect(merge).toBeDefined();
  });

  it('still offers Merge to a Team Lead on feature -> uat', async () => {
    mockedDetail.mockResolvedValue(detailWithBase('uat', 'feature/x'));

    await render('lead');

    const merge = [...host.querySelectorAll('button')].find(
      (button) => button.textContent === 'Merge',
    );
    expect(merge).toBeDefined();
  });

  it('hides the merge action entirely for QA, on any base', async () => {
    mockedDetail.mockResolvedValue(detailWithBase('dev'));

    await render('qa');

    expect(host.textContent).not.toContain('Merges into main');
    const merge = [...host.querySelectorAll('button')].find(
      (button) => button.textContent === 'Merge',
    );
    expect(merge).toBeUndefined();
  });

  it('still offers the ordinary Merge button for a non-main base', async () => {
    mockedDetail.mockResolvedValue(detailWithBase('dev'));

    await render('lead');

    const merge = [...host.querySelectorAll('button')].find(
      (button) => button.textContent === 'Merge',
    );
    expect(merge).toBeDefined();
  });

  it("hides the 'New pull request' entry point for QA", async () => {
    await render('qa');

    expect(host.textContent).not.toContain('New pull request');
  });

  it("offers 'New pull request' to a Developer, and never lists main as a base", async () => {
    await render('member');
    await act(async () =>
      host.querySelector<HTMLButtonElement>('.pull-back')?.click(),
    );

    const button = [...host.querySelectorAll('button')].find(
      (candidate) => candidate.textContent === 'New pull request',
    );
    expect(button).toBeDefined();
    await act(async () => button?.click());

    expect(host.querySelector('select')).toBeNull();
    expect(host.querySelector('.ws-compose__locked')?.textContent).toBe('dev');
    expect(host.textContent).toContain('Feature to dev');
    expect(host.textContent).not.toContain('Custom');
  });
});

describe('CreatePullRequestView, reached directly by QA', () => {
  beforeEach(() => {
    mockedBranches.mockResolvedValue({
      defaultBranch: 'main',
      canCreateBranch: true,
      branches: [{ name: 'main', protected: true, commitSha: 'a' }],
    });
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('shows a short notice instead of the compose form', async () => {
    let root: Root | null = null;
    const host = document.createElement('div');
    document.body.appendChild(host);

    await act(async () => {
      root = createRoot(host);
      root.render(
        <CreatePullRequestView
          projectId="p1"
          appRole="qa"
          onCancel={jest.fn()}
          onCreated={jest.fn()}
          onViewExisting={jest.fn()}
        />,
      );
    });

    expect(host.textContent).toContain('QA does not open pull requests.');
    expect(host.querySelector('.ws-compose__branches')).toBeNull();

    act(() => root?.unmount());
    host.remove();
  });
});
