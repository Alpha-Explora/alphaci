import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import { projectsRepository } from '../../../../../../src/features/projects/data/projects-repository';
import { useProjectAuditViewModel } from '../../../../../../src/features/projects/detail/view-models/use-project-audit-view-model';
import type { ProjectDetailTabsViewModel } from '../../../../../../src/features/projects/detail/view-models/use-project-detail-tabs-view-model';
import { AuditTab } from '../../../../../../src/features/projects/detail/views/audit-tab';
import type { ProvisionedProject } from '../../../../../../src/shared/api/contracts';

jest.mock(
  '../../../../../../src/features/projects/data/projects-repository',
  () => ({
    projectsRepository: { audit: jest.fn(), syncAudit: jest.fn() },
  }),
);

const repo = projectsRepository as jest.Mocked<typeof projectsRepository>;
const PROJECT = { id: 'p1', repoFullName: 'acme/shop' } as ProvisionedProject;
const CURSOR = '2026-10-01T09:00:00.654321+00:00';

function event(overrides: Record<string, unknown> = {}) {
  return {
    id: 'ev-1',
    eventCode: 'pull_request_merged',
    message: 'Merged pull request #12 into dev.',
    actorUserId: 'u-1',
    actorLogin: 'ana',
    metadata: {},
    createdAt: '2026-10-01T10:00:00.000000+00:00',
    scope: 'repository',
    ...overrides,
  };
}

let root: Root | null = null;

afterEach(() => {
  if (root) act(() => root?.unmount());
  root = null;
  document.body.innerHTML = '';
  jest.clearAllMocks();
});

async function poll(check: () => boolean, attempts = 50): Promise<void> {
  for (let i = 0; i < attempts; i += 1) {
    if (check()) return;
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
    });
  }
  throw new Error('condition not met');
}

function Harness() {
  const audit = useProjectAuditViewModel({ projectId: 'p1', enabled: true });
  return (
    <AuditTab
      project={PROJECT}
      vm={{ audit } as unknown as ProjectDetailTabsViewModel}
    />
  );
}

async function render(): Promise<HTMLElement> {
  const container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(<Harness />);
  });
  return container;
}

function button(
  container: HTMLElement,
  label: string,
): HTMLButtonElement | undefined {
  return [...container.querySelectorAll('button')].find(
    (b) => b.textContent === label,
  );
}

describe('Audit tab', () => {
  it('shows each event in words, who did it with their role, and the time with the exact one on hover', async () => {
    repo.audit.mockResolvedValue({
      enabled: true,
      items: [
        event(),
        event({
          id: 'ev-2',
          eventCode: 'qa.requirement.created',
          message: 'Added Feature Checkout.',
          actorUserId: null,
          actorLogin: null,
          scope: 'project',
        }),
      ],
      next: null,
      people: [
        {
          id: 'u-1',
          login: 'ana',
          avatarUrl: 'https://example.com/ana.png',
          role: 'lead',
        },
      ],
    } as never);
    const container = await render();
    await poll(
      () => container.querySelectorAll('tr.audit-trail__row').length === 2,
    );

    expect(repo.audit).toHaveBeenCalledWith('p1', { limit: 50 });
    const rows = [...container.querySelectorAll('tr.audit-trail__row')];
    expect(
      [...container.querySelectorAll('th')].map((head) => head.textContent),
    ).toEqual(['User', 'Action', 'Description', 'Reference', 'Date and time']);
    expect(rows[0].querySelector('.audit-trail__action')?.textContent).toBe(
      'Merged',
    );
    expect(rows[0].querySelector('.audit-trail__who')?.textContent).toBe(
      'anaProduct owner',
    );
    expect(rows[0].querySelector('img')?.getAttribute('src')).toBe(
      'https://example.com/ana.png',
    );
    const time = rows[0].querySelector('time')!;
    expect(time.getAttribute('dateTime')).toBe(
      '2026-10-01T10:00:00.000000+00:00',
    );
    expect(time.getAttribute('title')).toBeTruthy();
    expect(time.textContent).toMatch(/\d{2}/);

    expect(rows[1].textContent).toContain('Requirement added');
    expect(rows[1].querySelector('.audit-trail__who')?.textContent).toBe(
      'AlphaCISystem',
    );
    expect(button(container, 'Load more')).toBeUndefined();
  });

  it('loads older events with the cursor passed back unchanged, appending them', async () => {
    repo.audit
      .mockResolvedValueOnce({
        enabled: true,
        items: [event()],
        next: CURSOR,
      } as never)
      .mockResolvedValueOnce({
        enabled: true,
        items: [
          event({
            id: 'ev-0',
            eventCode: 'project_created',
            message: 'Repository created',
          }),
        ],
        next: null,
      } as never);
    const container = await render();
    await poll(() => button(container, 'Load more') !== undefined);

    await act(async () => {
      button(container, 'Load more')!.click();
    });
    await poll(
      () => container.textContent?.includes('Repository created') ?? false,
    );

    expect(repo.audit).toHaveBeenLastCalledWith('p1', {
      limit: 50,
      before: CURSOR,
    });
    expect(container.querySelectorAll('tr.audit-trail__row')).toHaveLength(2);
    expect(button(container, 'Load more')).toBeUndefined();
  });

  it('keeps the shown rows and says so when an older page fails', async () => {
    repo.audit
      .mockResolvedValueOnce({
        enabled: true,
        items: [event()],
        next: CURSOR,
      } as never)
      .mockRejectedValueOnce(new Error('boom'));
    const container = await render();
    await poll(() => button(container, 'Load more') !== undefined);
    await act(async () => {
      button(container, 'Load more')!.click();
    });
    await poll(
      () =>
        container.textContent?.includes('Unable to load older audit events') ??
        false,
    );
    expect(container.textContent).toContain('Merged');
    expect(button(container, 'Load more')).toBeDefined();
  });

  it('says recording is off when the deployment does not record audit events', async () => {
    repo.audit.mockResolvedValue({ enabled: false, items: [] } as never);
    const container = await render();
    await poll(
      () =>
        container.textContent?.includes(
          'Audit recording is turned off for this deployment.',
        ) ?? false,
    );
  });

  it('says nothing was recorded yet when recording is on', async () => {
    repo.audit.mockResolvedValue({
      enabled: true,
      items: [],
      next: null,
    } as never);
    const container = await render();
    await poll(
      () =>
        container.textContent?.includes('No activity recorded yet.') ?? false,
    );
  });

  it('shows a load error', async () => {
    repo.audit.mockRejectedValue(new Error('boom'));
    const container = await render();
    await poll(
      () =>
        container.textContent?.includes('Unable to load audit events.') ??
        false,
    );
  });
});

describe('Audit tab: GitHub activity', () => {
  const push = event({
    id: 'gh-push',
    eventCode: 'github.push',
    message: 'ana-gh pushed to dev',
    actorLogin: null,
    scope: 'github',
    metadata: {
      branch: 'dev',
      size: 3,
      forced: false,
      githubLogin: 'ana-gh',
      commits: [
        {
          sha: 'a'.repeat(40),
          message: 'Add checkout\n\nbody',
          authorName: 'Ana',
        },
        { sha: 'b'.repeat(40), message: 'Fix total', authorName: 'Ana' },
      ],
    },
  });
  const merged = event({
    id: 'gh-pr',
    eventCode: 'github.pull_request.merged',
    actorLogin: 'bo',
    scope: 'github',
    metadata: {
      number: 12,
      title: 'Checkout',
      base: 'uat',
      head: 'dev',
      state: 'merged',
    },
  });

  function rowEls(container: HTMLElement) {
    return [
      ...container.querySelectorAll<HTMLTableRowElement>('tr.audit-trail__row'),
    ];
  }

  it('words GitHub events and names the GitHub login', async () => {
    repo.audit.mockResolvedValue({
      enabled: true,
      items: [push, merged, event()],
      next: null,
    } as never);
    const container = await render();
    await poll(() => rowEls(container).length === 3);

    const [pushRow, prRow, appRow] = rowEls(container);
    expect(pushRow.querySelector('.audit-trail__action')?.textContent).toBe(
      'Pushed',
    );
    expect(pushRow.querySelector('.audit-trail__title')?.textContent).toBe(
      '3 commits to dev',
    );
    expect(pushRow.querySelector('.audit-trail__who')?.textContent).toBe(
      'ana-ghGitHub',
    );
    expect(prRow.querySelector('.audit-trail__description')?.textContent).toBe(
      'Checkoutinto uat',
    );
    expect(prRow.querySelector('.audit-trail__reference')?.textContent).toBe(
      '#12',
    );
    expect(prRow.querySelector('.audit-trail__actor')?.textContent).toBe('bo');
    expect(appRow.querySelector('.audit-trail__reference')?.textContent).toBe(
      '',
    );
  });

  it('expands a push to its commits, with the unlisted ones counted', async () => {
    repo.audit.mockResolvedValue({
      enabled: true,
      items: [push],
      next: null,
    } as never);
    const container = await render();
    await poll(() => rowEls(container).length === 1);

    const toggle = container.querySelector<HTMLButtonElement>(
      '.audit-trail__push-toggle',
    )!;
    expect(toggle.textContent).toBe('Show commits');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(container.querySelector('.audit-trail__commits')).toBeNull();

    await act(async () => toggle.click());
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    const commits = [...container.querySelectorAll('.audit-trail__commit')].map(
      (li) => li.textContent,
    );
    expect(commits).toEqual([
      'aaaaaaaAdd checkout',
      'bbbbbbbFix total',
      'and 1 more not listed',
    ]);
    expect(container.querySelector('.audit-trail__commits')?.id).toBe(
      toggle.getAttribute('aria-controls'),
    );

    await act(async () => toggle.click());
    expect(container.querySelector('.audit-trail__commits')).toBeNull();
  });

  it('filters through the menu, and says when nothing matches', async () => {
    repo.audit
      .mockResolvedValueOnce({
        enabled: true,
        items: [event({ repository: 'shop-api' })],
        next: null,
        people: [{ id: 'u-1', login: 'ana' }],
        repositories: [
          { id: 'p1', name: 'shop-web' },
          { id: 'p2', name: 'shop-api' },
        ],
      } as never)
      .mockResolvedValue({ enabled: true, items: [], next: null } as never);
    const container = await render();
    await poll(() => rowEls(container).length === 1);
    expect(
      rowEls(container)[0].querySelector('.audit-trail__reference')
        ?.textContent,
    ).toBe('shop-api');

    await act(async () => button(container, 'Filter')!.click());
    const fields = [...container.querySelectorAll('.tool-menu__field')];
    expect(
      fields.map((field) => field.querySelector('span')?.textContent),
    ).toEqual(['Type', 'Person', 'When', 'Repository']);
    const person = fields[1].querySelector('select')!;
    await act(async () => {
      person.value = 'u-1';
      person.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await poll(
      () =>
        container.textContent?.includes('Nothing matches these filters.') ??
        false,
    );
    expect(repo.audit).toHaveBeenLastCalledWith('p1', {
      limit: 50,
      actorId: 'u-1',
    });
    await act(async () => button(container, 'Clear filters')!.click());
    await poll(() => repo.audit.mock.calls.length === 3);
    expect(repo.audit).toHaveBeenLastCalledWith('p1', { limit: 50 });
  });

  it('has no sync line when the server reports no GitHub sync', async () => {
    repo.audit.mockResolvedValue({
      enabled: true,
      items: [event()],
      next: null,
    } as never);
    const container = await render();
    await poll(() => rowEls(container).length === 1);
    expect(container.querySelector('.audit-trail__sync')).toBeNull();
  });

  it('shows the sync line and syncs now, then re-reads the first page', async () => {
    repo.audit
      .mockResolvedValueOnce({
        enabled: true,
        items: [event()],
        next: null,
        githubSync: { status: 'failed', syncedAt: null },
      } as never)
      .mockResolvedValueOnce({
        enabled: true,
        items: [push, event()],
        next: null,
        githubSync: { status: 'ok', syncedAt: new Date().toISOString() },
      } as never);
    repo.syncAudit.mockResolvedValue({});
    const container = await render();
    await poll(() => container.querySelector('.audit-trail__sync') !== null);

    const line = container.querySelector('.audit-trail__sync')!;
    expect(line.getAttribute('data-tone')).toBe('warning');
    expect(line.textContent).toContain(
      "Couldn't reach GitHub just now — showing what was saved",
    );

    await act(async () => button(container, 'Sync now')!.click());
    await poll(() => rowEls(container).length === 2);
    expect(repo.syncAudit).toHaveBeenCalledWith('p1');
    expect(repo.audit).toHaveBeenLastCalledWith('p1', { limit: 50 });
    const fresh = container.querySelector('.audit-trail__sync')!;
    expect(fresh.getAttribute('data-tone')).toBe('ok');
    expect(fresh.textContent).toContain('GitHub activity synced just now');
  });

  it('says the first import is still running, not that GitHub failed', async () => {
    repo.audit.mockResolvedValue({
      enabled: true,
      items: [event()],
      next: null,
      githubSync: { status: 'stale', syncedAt: null },
    } as never);
    const container = await render();
    await poll(() => container.querySelector('.audit-trail__sync') !== null);
    const line = container.querySelector('.audit-trail__sync')!;
    expect(line.getAttribute('data-tone')).toBe('pending');
    expect(line.textContent).toContain(
      'Reading GitHub activity… showing what was saved for now',
    );
    expect(line.textContent).not.toContain("Couldn't reach GitHub");
  });

  it('says a failed sync, and keeps the rows', async () => {
    repo.audit.mockResolvedValue({
      enabled: true,
      items: [event()],
      next: null,
      githubSync: { status: 'ok', syncedAt: null },
    } as never);
    repo.syncAudit.mockRejectedValue(new Error('boom'));
    const container = await render();
    await poll(() => button(container, 'Sync now') !== undefined);
    await act(async () => button(container, 'Sync now')!.click());
    await poll(
      () =>
        container.textContent?.includes(
          "Couldn't sync with GitHub. Try again in a moment.",
        ) ?? false,
    );
    expect(rowEls(container)).toHaveLength(1);
  });
});
