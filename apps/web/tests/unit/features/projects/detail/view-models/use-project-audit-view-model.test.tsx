import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import { projectsRepository } from '../../../../../../src/features/projects/data/projects-repository';
import {
  useProjectAuditViewModel,
  type ProjectAuditViewModel,
} from '../../../../../../src/features/projects/detail/view-models/use-project-audit-view-model';
import { ApiError } from '../../../../../../src/shared/api/request';
import { downloadBlob } from '../../../../../../src/shared/browser/download-blob';

jest.mock('../../../../../../src/shared/browser/download-blob', () => ({
  downloadBlob: jest.fn(),
}));

jest.mock(
  '../../../../../../src/features/projects/data/projects-repository',
  () => ({
    projectsRepository: { audit: jest.fn(), syncAudit: jest.fn() },
  }),
);

const download = jest.mocked(downloadBlob);
const repo = projectsRepository as jest.Mocked<typeof projectsRepository>;

function event(id: string, overrides: Record<string, unknown> = {}) {
  return {
    id,
    eventCode: 'pull_request_merged',
    message: 'Merged.',
    actorUserId: null,
    actorLogin: 'ana',
    metadata: {},
    createdAt: '2026-10-02T10:00:00Z',
    scope: 'repository',
    ...overrides,
  };
}

const PUSH = event('gh-1', {
  eventCode: 'github.push',
  scope: 'github',
  actorLogin: null,
  metadata: { branch: 'dev', size: 2, githubLogin: 'ana-gh', commits: [] },
});

let root: Root | null = null;
let latest: ProjectAuditViewModel | null = null;

function Harness({
  onRender,
}: Readonly<{ onRender: (vm: ProjectAuditViewModel) => void }>) {
  onRender(useProjectAuditViewModel({ projectId: 'p1', enabled: true }));
  return null;
}

function vm(): ProjectAuditViewModel {
  if (!latest) throw new Error('not rendered');
  return latest;
}

async function render() {
  const container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(<Harness onRender={(value) => (latest = value)} />);
  });
}

async function poll(check: () => boolean, attempts = 50): Promise<void> {
  for (let i = 0; i < attempts; i += 1) {
    if (check()) return;
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
    });
  }
  throw new Error('condition not met');
}

afterEach(() => {
  if (root) act(() => root?.unmount());
  root = null;
  latest = null;
  jest.clearAllMocks();
  jest.useRealTimers();
});

describe('useProjectAuditViewModel: GitHub activity', () => {
  it('exposes the sync state, the people and the repositories', async () => {
    repo.audit.mockResolvedValue({
      enabled: true,
      items: [PUSH, event('a-1')],
      next: null,
      githubSync: { status: 'ok', syncedAt: '2026-10-02T11:58:00Z' },
      people: [{ id: 'u-1', login: 'ana' }],
      repositories: [{ id: 'p1', name: 'shop-web' }],
    } as never);
    await render();
    await poll(() => vm().status === 'ready');

    expect(vm().githubSync).toEqual({
      status: 'ok',
      syncedAt: '2026-10-02T11:58:00Z',
    });
    expect(vm().people).toEqual([{ id: 'u-1', login: 'ana' }]);
    expect(vm().repositories).toEqual([{ id: 'p1', name: 'shop-web' }]);
    expect(vm().rows.map((row) => row.id)).toEqual(['gh-1', 'a-1']);
    expect(vm().rows[0]).toMatchObject({
      action: 'Pushed',
      title: '2 commits to dev',
      actorLogin: 'ana-gh',
      scope: 'github',
    });
  });

  it('offers no sync when the server reports no GitHub sync', async () => {
    repo.audit.mockResolvedValue({
      enabled: true,
      items: [event('a-1')],
      next: null,
    } as never);
    await render();
    await poll(() => vm().status === 'ready');
    expect(vm().githubSync).toBeNull();
  });

  it('syncs, then replaces the shown pages with a fresh first page', async () => {
    repo.audit
      .mockResolvedValueOnce({
        enabled: true,
        items: [event('a-1')],
        next: 'cursor',
        githubSync: { status: 'failed', syncedAt: null },
      } as never)
      .mockResolvedValueOnce({
        enabled: true,
        items: [PUSH, event('a-1')],
        next: null,
        githubSync: { status: 'ok', syncedAt: '2026-10-02T12:00:00Z' },
      } as never);
    repo.syncAudit.mockResolvedValue({ synced: 1 });
    await render();
    await poll(() => vm().status === 'ready');
    expect(vm().githubSync?.status).toBe('failed');

    await act(async () => {
      await vm().syncNow();
    });
    expect(repo.syncAudit).toHaveBeenCalledWith('p1');
    expect(repo.audit).toHaveBeenLastCalledWith('p1', { limit: 50 });
    expect(vm().rows.map((row) => row.id)).toEqual(['gh-1', 'a-1']);
    expect(vm().githubSync?.status).toBe('ok');
    expect(vm().hasMore).toBe(false);
    expect(vm().syncing).toBe(false);
    expect(vm().syncError).toBeNull();
  });

  it('keeps the rows and says so when the sync fails, with a sign-in link for a stale session', async () => {
    repo.audit.mockResolvedValue({
      enabled: true,
      items: [event('a-1')],
      next: null,
      githubSync: { status: 'ok', syncedAt: null },
    } as never);
    repo.syncAudit
      .mockRejectedValueOnce(new ApiError('x', 502))
      .mockRejectedValueOnce(new ApiError('x', 401));
    await render();
    await poll(() => vm().status === 'ready');

    await act(async () => {
      await vm().syncNow();
    });
    expect(vm().syncError).toBe(
      "Couldn't sync with GitHub. Try again in a moment.",
    );
    expect(vm().syncSignInHref).toBeNull();
    expect(vm().rows).toHaveLength(1);

    await act(async () => {
      await vm().syncNow();
    });
    expect(vm().syncError).toBe(
      "GitHub needs you to sign in again before ALPHACI can sync this repository's GitHub activity.",
    );
    expect(vm().syncSignInHref).toBe('/login?next=/projects/p1');
    expect(repo.audit).toHaveBeenCalledTimes(1);
  });
});

describe('useProjectAuditViewModel: filters and export', () => {
  const page = (ids: string[], next: string | null = null) =>
    ({
      enabled: true,
      items: ids.map((id) => event(id)),
      next,
      repositories: [
        { id: 'p1', name: 'shop-web' },
        { id: 'p2', name: 'shop-api' },
      ],
    }) as never;

  it('asks the server, and keeps the filters on older pages', async () => {
    repo.audit
      .mockResolvedValueOnce(page(['a-1']))
      .mockResolvedValueOnce(page(['b-2'], 'cursor'))
      .mockResolvedValueOnce(page(['b-1']));
    await render();
    await poll(() => vm().status === 'ready');
    await act(async () => vm().setFilters({ category: 'qa', actorId: 'u-1' }));
    await poll(() => vm().rows[0]?.id === 'b-2');
    expect(vm().narrowed).toBe(true);
    expect(vm().refreshing).toBe(false);
    await act(async () => vm().loadMore());
    expect(repo.audit).toHaveBeenLastCalledWith('p1', {
      limit: 50,
      category: 'qa',
      actorId: 'u-1',
      before: 'cursor',
    });
    expect(vm().rows.map((row) => row.id)).toEqual(['b-2', 'b-1']);
  });

  it('waits for typing to stop, and shows the last search only', async () => {
    jest.useFakeTimers();
    repo.audit.mockResolvedValue(page(['a-1']));
    await render();
    await act(async () => vm().setFilters({ search: 'ca' }));
    await act(async () => vm().setFilters({ search: 'card ' }));
    await act(async () => {
      await jest.advanceTimersByTimeAsync(299);
    });
    expect(repo.audit).toHaveBeenCalledTimes(1);
    await act(async () => {
      await jest.advanceTimersByTimeAsync(1);
    });
    expect(repo.audit).toHaveBeenCalledTimes(2);
    expect(repo.audit).toHaveBeenLastCalledWith('p1', {
      limit: 50,
      search: 'card',
    });
  });

  it('keeps the rows and says so when a filter fails', async () => {
    repo.audit
      .mockResolvedValueOnce(page(['a-1']))
      .mockRejectedValueOnce(new Error('x'));
    await render();
    await poll(() => vm().status === 'ready');
    await act(async () => vm().setFilters({ category: 'code' }));
    await poll(() => vm().filterError !== null);
    expect(vm().rows).toHaveLength(1);
  });

  it('syncs every repository of the Project', async () => {
    repo.audit.mockResolvedValue(page(['a-1']));
    repo.syncAudit.mockResolvedValue({});
    await render();
    await poll(() => vm().status === 'ready');
    await act(async () => vm().syncNow());
    expect(repo.syncAudit.mock.calls).toEqual([['p1'], ['p2']]);
  });

  it('exports every page the filters match', async () => {
    repo.audit
      .mockResolvedValueOnce(page(['a-2'], 'c-1'))
      .mockResolvedValueOnce(page(['a-2'], 'c-1'))
      .mockResolvedValueOnce(page(['a-1']));
    await render();
    await poll(() => vm().status === 'ready');
    await act(async () => vm().exportCsv('acme/shop'));
    expect(download).toHaveBeenCalledWith(
      expect.stringMatching(/^acme-shop-audit-\d{4}-\d{2}-\d{2}\.csv$/),
      expect.any(Blob),
    );
    expect(repo.audit).toHaveBeenLastCalledWith('p1', {
      limit: 100,
      before: 'c-1',
    });
    expect(vm().exportNote).toBeNull();

    repo.audit.mockRejectedValueOnce(new Error('x'));
    await act(async () => vm().exportCsv('acme/shop'));
    expect(vm().exportNote).toContain('could not be made');
  });
});

describe('useProjectAuditViewModel: stale first import', () => {
  const stale = { status: 'stale', syncedAt: null };
  const page = (githubSync: unknown, next: string | null = null) =>
    ({ enabled: true, items: [event('a-1')], next, githubSync }) as never;

  async function advance(ms: number) {
    await act(async () => {
      await jest.advanceTimersByTimeAsync(ms);
    });
  }

  it('re-reads the first page after 5s, then stops once GitHub is ok', async () => {
    jest.useFakeTimers();
    repo.audit
      .mockResolvedValueOnce(page(stale))
      .mockResolvedValueOnce(page({ status: 'ok', syncedAt: null }));
    await render();
    expect(vm().githubSync?.status).toBe('stale');
    await advance(4900);
    expect(repo.audit).toHaveBeenCalledTimes(1);
    await advance(200);
    expect(repo.audit).toHaveBeenCalledTimes(2);
    expect(repo.audit).toHaveBeenLastCalledWith('p1', { limit: 50 });
    expect(vm().githubSync?.status).toBe('ok');
    await advance(30000);
    expect(repo.audit).toHaveBeenCalledTimes(2);
  });

  it('re-reads at most twice while it stays stale', async () => {
    jest.useFakeTimers();
    repo.audit.mockResolvedValue(page(stale));
    await render();
    await advance(5000);
    await advance(5000);
    expect(repo.audit).toHaveBeenCalledTimes(3);
    await advance(60000);
    expect(repo.audit).toHaveBeenCalledTimes(3);
  });

  it('stops on failed', async () => {
    jest.useFakeTimers();
    repo.audit
      .mockResolvedValueOnce(page(stale))
      .mockResolvedValueOnce(page({ status: 'failed', syncedAt: null }));
    await render();
    await advance(5000);
    await advance(60000);
    expect(repo.audit).toHaveBeenCalledTimes(2);
    expect(vm().githubSync?.status).toBe('failed');
  });

  it('does not poll when the first read is already ok', async () => {
    jest.useFakeTimers();
    repo.audit.mockResolvedValue(page({ status: 'ok', syncedAt: null }));
    await render();
    await advance(60000);
    expect(repo.audit).toHaveBeenCalledTimes(1);
  });

  it('is cancelled by unmount', async () => {
    jest.useFakeTimers();
    repo.audit.mockResolvedValue(page(stale));
    await render();
    act(() => root?.unmount());
    root = null;
    await advance(60000);
    expect(repo.audit).toHaveBeenCalledTimes(1);
  });

  it('leaves the rows alone once older pages were loaded', async () => {
    jest.useFakeTimers();
    repo.audit
      .mockResolvedValueOnce(page(stale, 'cursor'))
      .mockResolvedValueOnce({
        enabled: true,
        items: [event('a-0')],
        next: null,
      } as never);
    await render();
    await act(async () => {
      await vm().loadMore();
    });
    expect(vm().rows).toHaveLength(2);
    await advance(60000);
    expect(repo.audit).toHaveBeenCalledTimes(2);
    expect(vm().rows).toHaveLength(2);
  });
});
