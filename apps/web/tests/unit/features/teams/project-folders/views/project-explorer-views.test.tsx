import type { AppRole } from '../../../../../../src/shared/api/contracts';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import { projectFoldersRepository } from '../../../../../../src/features/teams/project-folders/data/project-folders-repository';
import { ProjectExplorerHost } from '../../../../../../src/features/teams/project-folders/views/project-explorer';
import { ProjectsLayoutSwitch } from '../../../../../../src/features/teams/project-folders/views/projects-layout-switch';
import {
  apiError,
  foldersSnapshot,
  foldersWire,
  GROUP_ID,
} from '../folder-fixtures';

jest.mock(
  '../../../../../../src/features/teams/project-folders/data/project-folders-repository',
  () => ({
    projectFoldersRepository: {
      list: jest.fn(),
      create: jest.fn(),
      moveRepository: jest.fn(),
      archive: jest.fn(),
      requirementCounts: jest.fn(),
      deleteProject: jest.fn(),
    },
  }),
);

jest.mock('../../../../../../src/features/checklists/board', () => ({
  ProjectStories: ({
    boardHref,
    deliveryProjectId,
    appRole,
    newFeatureRequest,
    onFeatureCount,
  }: {
    boardHref: string | null;
    deliveryProjectId: string;
    appRole: string | null;
    newFeatureRequest?: number;
    onFeatureCount?: (count: number) => void;
  }) => (
    <div
      data-testid="qa-workspace"
      data-board={boardHref ?? ''}
      data-project={deliveryProjectId}
      data-role={appRole ?? ''}
      data-request={String(newFeatureRequest ?? 0)}
    >
      <button
        type="button"
        data-testid="feature-written"
        onClick={() => onFeatureCount?.(1)}
      />
    </div>
  ),
}));

const mockSession = { appRole: 'lead' as string };

function servedRole(): AppRole | null {
  return (mockSession.appRole ?? null) as AppRole | null;
}

jest.mock('../../../../../../src/features/groups/project-members', () => ({
  ProjectMembersSection: ({
    deliveryProjectId,
    layout,
  }: {
    deliveryProjectId: string;
    layout?: string;
  }) => (
    <section
      id="members"
      data-testid="project-members"
      data-project={deliveryProjectId}
      data-layout={layout ?? ''}
    />
  ),
}));
jest.mock('../../../../../../src/features/auth/session', () => ({
  useAuthSession: () => ({ session: { appRole: mockSession.appRole } }),
}));

const repo = projectFoldersRepository as jest.Mocked<
  typeof projectFoldersRepository
>;

let root: Root | null = null;

afterEach(() => {
  if (root) act(() => root?.unmount());
  root = null;
  document.body.innerHTML = '';
  jest.clearAllMocks();
  mockSession.appRole = 'lead';
  window.localStorage.clear();
});

async function settle() {
  await act(async () => {
    for (let i = 0; i < 4; i += 1) await Promise.resolve();
  });
}

async function waitFor(check: () => void, timeoutMs = 2000) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    try {
      check();
      return;
    } catch (error) {
      if (Date.now() > deadline) throw error;
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 16));
      });
    }
  }
}

let lastCount: number | null | undefined;
let lastCreate: (() => void) | null | undefined;

async function renderExplorer(
  qaChecklistsEnabled = true,
  initialFolderId: string | null = null,
  openNewProjectOnArrival = false,
): Promise<HTMLElement> {
  const container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(
      <ProjectExplorerHost
        groupId={GROUP_ID}
        groupName="Checkout squad"
        qaChecklistsEnabled={qaChecklistsEnabled}
        initialFolderId={initialFolderId}
        openNewProjectOnArrival={openNewProjectOnArrival}
      >
        {(explorer) => {
          lastCount = explorer.count;
          lastCreate = explorer.createProject;
          return (
            <>
              <ProjectsLayoutSwitch />
              {explorer.panel}
            </>
          );
        }}
      </ProjectExplorerHost>,
    );
  });
  await settle();
  return container;
}

function button(
  container: HTMLElement,
  name: string,
): HTMLButtonElement | undefined {
  return [...container.querySelectorAll('button')].find((el) =>
    el.textContent?.includes(name),
  );
}

function manage(
  container: HTMLElement,
  folderName: string,
): HTMLButtonElement | null {
  return container.querySelector<HTMLButtonElement>(
    `button.pf-card__manage[aria-label="Manage ${folderName}"]`,
  );
}

function link(
  container: HTMLElement,
  name: string,
): HTMLAnchorElement | undefined {
  return [...container.querySelectorAll('a')].find((el) =>
    el.textContent?.includes(name),
  );
}

function addToCard(
  container: HTMLElement,
  folderName: string,
): HTMLAnchorElement | null {
  return container.querySelector<HTMLAnchorElement>(
    `a.pf-card__add[aria-label="Add repository to ${folderName}"]`,
  );
}

function featureSnapshot(
  overrides: Parameters<typeof foldersWire>[0] = {},
  counts: number[] = [1, 0],
) {
  const wire = foldersWire(overrides, servedRole());
  wire.folders.forEach((folder, index) => {
    folder.featureCount = counts[index];
  });
  return wire;
}

describe('Features before repositories', () => {
  const NOTE = 'Waiting for your Product owner to add the first Feature.';

  it('hides Add repository on the card until a Feature exists and explains why in the detail', async () => {
    mockSession.appRole = 'member';
    repo.list.mockResolvedValue(featureSnapshot({ canManage: false }));
    repo.requirementCounts.mockResolvedValue({});
    const container = await renderExplorer();

    expect(addToCard(container, 'testfinals')?.getAttribute('href')).toBe(
      '/workflows?tab=setup&group=ws-1&project=dp-1',
    );
    expect(
      container.querySelector('[aria-label="Add repository to wallet"]'),
    ).toBeNull();
    expect(container.textContent).not.toContain(NOTE);
    expect(container.textContent).not.toContain('Add a Feature so Developers');

    await act(async () => manage(container, 'wallet')!.click());
    const action = container.querySelector('.pf-detail__actions button')!;
    expect(action.getAttribute('aria-disabled')).toBe('true');
    expect(
      document.getElementById(action.getAttribute('aria-describedby')!)
        ?.textContent,
    ).toBe(NOTE);
    expect(container.querySelector('.pf-detail__actions a')).toBeNull();
    expect(container.querySelector('.pf-empty-folder')?.textContent).toContain(
      NOTE,
    );
    expect(container.querySelector('.pf-empty-folder a')).toBeNull();
  });

  it("unblocks a Developer once the Project's first Feature exists", async () => {
    mockSession.appRole = 'member';
    repo.list.mockResolvedValue(featureSnapshot({ canManage: false }));
    repo.requirementCounts.mockResolvedValue({});
    let container = await renderExplorer();
    expect(addToCard(container, 'wallet')).toBeNull();
    act(() => root?.unmount());
    root = null;
    document.body.innerHTML = '';

    repo.list.mockResolvedValue(featureSnapshot({ canManage: false }, [1, 1]));
    container = await renderExplorer();
    expect(addToCard(container, 'wallet')?.getAttribute('href')).toBe(
      '/workflows?tab=setup&group=ws-1&project=dp-2',
    );
    expect(container.textContent).not.toContain(NOTE);
  });

  it('never blocks on a missing count: the server decides', async () => {
    mockSession.appRole = 'member';
    repo.list.mockResolvedValue(
      foldersSnapshot({ canManage: false }, servedRole()),
    );
    const container = await renderExplorer(false);
    expect(addToCard(container, 'wallet')).not.toBeNull();
    expect(container.querySelector('.pf-add--blocked')).toBeNull();
  });

  it('nudges a Product owner to add the first Feature, opening New Feature for that Project', async () => {
    repo.list.mockResolvedValue(featureSnapshot());
    repo.requirementCounts.mockResolvedValue({});
    const container = await renderExplorer();
    const cards = container.querySelectorAll('li.pf-card');
    expect(cards[0].textContent).not.toContain(
      'Add a Feature so Developers can add repositories.',
    );
    expect(cards[1].textContent).toContain(
      'Add a Feature so Developers can add repositories.',
    );
    expect(container.querySelector('.pf-card__add')).toBeNull();

    const nudge = container.querySelector<HTMLButtonElement>(
      'button[aria-label="Add a Feature to wallet"]',
    )!;
    await act(async () => nudge.click());
    const workspace = container.querySelector('[data-testid="qa-workspace"]')!;
    expect(workspace.getAttribute('data-project')).toBe('dp-2');
    expect(workspace.getAttribute('data-request')).toBe('1');
    expect(container.querySelector('.pf-nudge')).toBeNull();
    expect(container.textContent).not.toContain('Add a Feature so Developers');

    await act(async () =>
      container
        .querySelector<HTMLButtonElement>('[data-testid="feature-written"]')!
        .click(),
    );
    expect(container.querySelector('.pf-nudge')).toBeNull();
    await act(async () => button(container, 'All Projects')!.click());
    expect(container.textContent).not.toContain('Add a Feature so Developers');
  });

  it('opens a Project normally without asking for a Feature', async () => {
    repo.list.mockResolvedValue(featureSnapshot());
    repo.requirementCounts.mockResolvedValue({});
    const container = await renderExplorer();
    await act(async () => manage(container, 'wallet')!.click());
    expect(
      container
        .querySelector('[data-testid="qa-workspace"]')
        ?.getAttribute('data-request'),
    ).toBe('0');
  });

  it('gives an admin both the nudge and a working Add repository', async () => {
    mockSession.appRole = 'admin';
    repo.list.mockResolvedValue(featureSnapshot());
    repo.requirementCounts.mockResolvedValue({});
    const container = await renderExplorer();
    expect(addToCard(container, 'wallet')?.getAttribute('href')).toBe(
      '/workflows?tab=setup&group=ws-1&project=dp-2',
    );
    expect(
      container.querySelector('button[aria-label="Add a Feature to wallet"]'),
    ).not.toBeNull();
  });
});

describe('ProjectExplorer', () => {
  it('lists Project cards with repository and requirement counts, then the unfiled group', async () => {
    repo.list.mockResolvedValue(foldersSnapshot({}, servedRole()));
    repo.requirementCounts.mockResolvedValue({ 'dp-1': 1 });
    const container = await renderExplorer();
    expect(lastCount).toBe(2);
    const cards = container.querySelectorAll('li.pf-card');
    expect(cards).toHaveLength(2);
    expect(cards[0].textContent).toContain('testfinals');
    expect(cards[0].textContent).toContain('2 repositories');
    expect(cards[0].textContent).toContain('1 requirement');
    expect(cards[0].querySelector('.pf-chip, .pf-chips')).toBeNull();
    expect(cards[0].textContent).not.toMatch(/Frontend|Backend/);
    expect(cards[1].textContent).toContain('0 repositories');
    expect(cards[1].textContent).toContain('No requirements');
    expect(container.querySelector('.pf-unfiled')?.textContent).toContain(
      'blaine',
    );
    expect(container.querySelector('.group-section-head')).toBeNull();
    expect(button(container, 'New Project')).toBeUndefined();
    expect(link(container, 'Create repository')).toBeUndefined();
    expect(lastCreate).toEqual(expect.any(Function));
    expect(container.querySelector('a.pf-card__add')).toBeNull();
    expect(link(container, 'Add repository')).toBeUndefined();
  });

  it('shows Projects as cards at first, with their repositories, and remembers the list', async () => {
    repo.list.mockResolvedValue(foldersSnapshot({}, servedRole()));
    repo.requirementCounts.mockResolvedValue({});
    const container = await renderExplorer();
    const tiles = container.querySelectorAll('li.pf-tile');
    expect(tiles).toHaveLength(2);
    expect(tiles[0].querySelectorAll('.pf-tile__repos li')).toHaveLength(2);
    expect(tiles[1].querySelector('.pf-tile__repos')).toBeNull();

    const pressed = () =>
      container
        .querySelector('.pf-layout-switch [aria-pressed="true"]')
        ?.getAttribute('aria-label');
    expect(pressed()).toBe('Show as cards');
    act(() =>
      container
        .querySelector<HTMLButtonElement>('[aria-label="Show as a list"]')!
        .click(),
    );
    expect(pressed()).toBe('Show as a list');
    expect(container.querySelector('li.pf-tile')).toBeNull();
    expect(container.querySelectorAll('li.pf-card')).toHaveLength(2);
    expect(window.localStorage.getItem('alphaci.projects.layout')).toBe('list');
  });

  it("opens the Empty project dialog from the heading's action", async () => {
    repo.list.mockResolvedValue(foldersSnapshot({}, servedRole()));
    repo.requirementCounts.mockResolvedValue({});
    const container = await renderExplorer();
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    await act(async () => lastCreate!());
    expect(container.querySelector('[role="dialog"]')?.textContent).toContain(
      'New Project',
    );
  });

  it('hides lead actions, requirement counts and QA from a Developer without the capability', async () => {
    mockSession.appRole = 'member';
    repo.list.mockResolvedValue(
      foldersSnapshot({ canManage: false }, servedRole()),
    );
    const container = await renderExplorer(false);
    expect(lastCreate).toBeNull();
    expect(button(container, 'New Project')).toBeUndefined();
    expect(container.textContent).not.toContain('requirement');
    expect(repo.requirementCounts).not.toHaveBeenCalled();

    await act(async () => manage(container, 'testfinals')!.click());
    expect(container.textContent).not.toContain('Verify in QA Studio');
    expect(button(container, 'Move')).toBeUndefined();
    expect(container.querySelector('[data-testid="qa-workspace"]')).toBeNull();
    expect(container.textContent).not.toContain('Danger zone');
  });

  it('gives a Developer Add repository on each card and in the detail, filed in that Project', async () => {
    mockSession.appRole = 'member';
    repo.list.mockResolvedValue(
      foldersSnapshot({ canManage: false }, servedRole()),
    );
    const container = await renderExplorer(false);

    const add = addToCard(container, 'testfinals')!;
    expect(add.getAttribute('href')).toBe(
      '/workflows?tab=setup&group=ws-1&project=dp-1',
    );
    expect(add.textContent).toBe('Add repository');
    expect(add.closest('a.pf-card__open')).toBeNull();
    expect(add.closest('li')).toBe(
      manage(container, 'testfinals')!.closest('li'),
    );
    expect(addToCard(container, 'wallet')?.getAttribute('href')).toBe(
      '/workflows?tab=setup&group=ws-1&project=dp-2',
    );

    await act(async () => manage(container, 'testfinals')!.click());
    expect(
      container.querySelector('.pf-detail__actions a.primary-button')
        ?.textContent,
    ).toBe('Add repository');
    expect(link(container, 'Import existing')?.getAttribute('href')).toBe(
      '/workflows/import?group=ws-1&project=dp-1',
    );
    expect(
      container
        .querySelector<HTMLAnchorElement>(
          '.pf-detail__actions a.primary-button',
        )
        ?.getAttribute('href'),
    ).toBe('/workflows?tab=setup&group=ws-1&project=dp-1');

    await act(async () => button(container, 'All Projects')!.click());
    await act(async () => manage(container, 'wallet')!.click());
    expect(container.querySelector('.pf-empty-folder')?.textContent).toContain(
      'Add the first one',
    );
    expect(link(container, 'Add repository')?.getAttribute('href')).toBe(
      '/workflows?tab=setup&group=ws-1&project=dp-2',
    );
  });

  it('gives a Product owner Import existing in the detail, without Add repository', async () => {
    mockSession.appRole = 'lead';
    repo.list.mockResolvedValue(foldersSnapshot({}, servedRole()));
    repo.requirementCounts.mockResolvedValue({});
    const container = await renderExplorer();

    await act(async () => manage(container, 'wallet')!.click());
    expect(link(container, 'Import existing')?.getAttribute('href')).toBe(
      '/workflows/import?group=ws-1&project=dp-2',
    );
    expect(link(container, 'Add repository')).toBeUndefined();
    expect(container.querySelector('.pf-empty-folder')?.textContent).toContain(
      'Import an existing one',
    );
  });

  it("follows the server's canCreateRepository over the app role", async () => {
    mockSession.appRole = 'member';
    repo.list.mockResolvedValue(
      foldersSnapshot(
        { canManage: false, canCreateRepository: false },
        servedRole(),
      ),
    );
    const container = await renderExplorer(false);
    expect(container.querySelector('a.pf-card__add')).toBeNull();
  });

  it('gives an admin both: Create project, and Add repository on each Project', async () => {
    mockSession.appRole = 'admin';
    repo.list.mockResolvedValue(foldersSnapshot({}, servedRole()));
    repo.requirementCounts.mockResolvedValue({});
    const container = await renderExplorer();
    expect(lastCreate).toEqual(expect.any(Function));
    expect(addToCard(container, 'testfinals')).not.toBeNull();
  });

  it('gives QA Team neither Create project nor Add repository', async () => {
    mockSession.appRole = 'qa';
    repo.list.mockResolvedValue(
      foldersSnapshot({ canManage: false }, servedRole()),
    );
    repo.requirementCounts.mockResolvedValue({});
    const container = await renderExplorer();
    expect(lastCreate).toBeNull();
    expect(container.querySelector('a.pf-card__add')).toBeNull();
    await act(async () => manage(container, 'wallet')!.click());
    expect(link(container, 'Add repository')).toBeUndefined();
    expect(container.querySelector('.pf-empty-folder')?.textContent).toContain(
      'Developers add them.',
    );
  });

  it.each([
    ['lead', 'Create the first Project for this team.', true],
    ['member', "Your Product owner hasn't created a Project yet.", false],
    ['qa', null, false],
  ] as const)(
    'words the empty list for %s',
    async (role, line, offersCreate) => {
      mockSession.appRole = role;
      repo.list.mockResolvedValue(
        foldersSnapshot(
          {
            folders: [],
            unfiled: [],
            canManage: role === 'lead',
          },
          servedRole(),
        ),
      );
      repo.requirementCounts.mockResolvedValue({});
      const container = await renderExplorer();
      const text =
        container.querySelector('.hier-state-text')?.textContent ?? '';
      expect(text).toContain(
        'A Project groups the repositories that ship together',
      );
      if (line) expect(text).toContain(line);
      else expect(text).not.toMatch(/Create the first|Product owner/);
      expect(button(container, 'Create the first Project') !== undefined).toBe(
        offersCreate,
      );
    },
  );

  it('opens the New Project dialog on arrival for a Product owner, never for a Developer', async () => {
    repo.list.mockResolvedValue(foldersSnapshot({}, servedRole()));
    repo.requirementCounts.mockResolvedValue({});
    let container = await renderExplorer(true, null, true);
    expect(container.querySelector('[role="dialog"]')?.textContent).toContain(
      'New Project',
    );
    act(() => root?.unmount());
    root = null;
    document.body.innerHTML = '';

    mockSession.appRole = 'member';
    repo.list.mockResolvedValue(foldersSnapshot({}, servedRole()));
    container = await renderExplorer(true, null, true);
    expect(container.querySelector('[role="dialog"]')).toBeNull();
  });

  it('shows loading, then the error state with a retry', async () => {
    repo.list
      .mockRejectedValueOnce(apiError(404))
      .mockResolvedValueOnce(foldersSnapshot({}, servedRole()));
    repo.requirementCounts.mockResolvedValue({});
    const container = await renderExplorer();
    expect(container.textContent).toContain('Projects did not load');
    expect(container.textContent).toContain(
      "This team's Projects are not available.",
    );
    await act(async () => button(container, 'Try again')!.click());
    await settle();
    expect(container.querySelectorAll('li.pf-card')).toHaveLength(2);
  });

  it('shows an empty state that lets a lead create the first Project', async () => {
    repo.list.mockResolvedValue(
      foldersSnapshot({ folders: [], unfiled: [] }, servedRole()),
    );
    repo.requirementCounts.mockResolvedValue({});
    const container = await renderExplorer();
    expect(container.textContent).toContain('No Projects yet');
    await act(async () =>
      button(container, 'Create the first Project')!.click(),
    );
    expect(container.querySelector('[role="dialog"]')?.textContent).toContain(
      'New Project',
    );
  });

  it('opens a Project: PO Studio, create-in-Project, move, and its requirements and QA', async () => {
    repo.list.mockResolvedValue(foldersSnapshot({}, servedRole()));
    repo.requirementCounts.mockResolvedValue({ 'dp-1': 2 });
    const container = await renderExplorer();
    await act(async () => manage(container, 'testfinals')!.click());

    expect(container.querySelector('.pf-detail__title')?.textContent).toBe(
      'testfinals',
    );
    expect(link(container, 'Open PO Studio')?.getAttribute('href')).toBe(
      '/projects/proj-fe#po',
    );
    expect(container.textContent).not.toContain('Verify in QA Studio');
    expect(link(container, 'Add repository')).toBeUndefined();
    const workspace = container.querySelector('[data-testid="qa-workspace"]');
    expect(workspace?.getAttribute('data-project')).toBe('dp-1');
    expect(workspace?.getAttribute('data-role')).toBe('lead');
    expect(workspace?.getAttribute('data-board')).toBe(
      '/projects/proj-fe#board',
    );
    expect(container.textContent).toContain('Features and stories');
    expect(container.querySelector('.pf-attach')).toBeNull();

    const moves = [...container.querySelectorAll('button')].filter(
      (el) => el.textContent === 'Move',
    );
    expect(moves).toHaveLength(2);
    await act(async () => moves[0].click());
    const dialog = container.querySelector('[role="dialog"]')!;
    expect(dialog.textContent).toContain('Move testfinals-frontend');
    expect(dialog.textContent).toContain('wallet');
    expect(dialog.textContent).not.toContain('testfinals0');

    await act(async () => button(container, 'All Projects')!.click());
    expect(container.querySelectorAll('li.pf-card')).toHaveLength(2);
  });

  it.each([
    ['lead', true],
    ['admin', true],
    ['member', false],
    ['qa', false],
  ])("offers %s the Project's Members: %s", async (role, offered) => {
    mockSession.appRole = role;
    repo.list.mockResolvedValue(foldersSnapshot({}, servedRole()));
    repo.requirementCounts.mockResolvedValue({});
    const container = await renderExplorer();
    await act(async () => manage(container, 'testfinals')!.click());

    expect(link(container, 'Members')).toBeUndefined();
    const members = button(container, 'Members');
    if (offered) {
      const section = container.querySelector(
        '[data-testid="project-members"]',
      )!;
      expect(section.getAttribute('data-project')).toBe('dp-1');
      expect(section.getAttribute('data-layout')).toBe('section');
      expect(members?.getAttribute('aria-controls')).toBe('members');
      const scrollIntoView = jest.fn();
      (section as HTMLElement).scrollIntoView = scrollIntoView;
      await act(async () => members!.click());
      expect(scrollIntoView).toHaveBeenCalledTimes(1);
    } else {
      expect(members).toBeUndefined();
    }
  });

  it('lets the QA Team and Product owners open only the frontend repository', async () => {
    for (const role of ['lead', 'qa']) {
      mockSession.appRole = role;
      repo.list.mockResolvedValue(foldersSnapshot({}, servedRole()));
      repo.requirementCounts.mockResolvedValue({});
      const container = await renderExplorer();
      await act(async () => manage(container, 'testfinals')!.click());
      const chips = [...container.querySelectorAll('.pf-repo .pf-chip')];
      expect(
        chips.map((chip) => [chip.tagName, chip.getAttribute('href')]),
      ).toEqual([
        ['A', '/projects/proj-fe'],
        ['SPAN', null],
      ]);
    }
  });

  it('lets a Developer open every repository of a Project', async () => {
    mockSession.appRole = 'member';
    repo.list.mockResolvedValue(foldersSnapshot({}, servedRole()));
    repo.requirementCounts.mockResolvedValue({});
    const container = await renderExplorer();
    await act(async () => manage(container, 'testfinals')!.click());
    const hrefs = [...container.querySelectorAll('.pf-repo a.pf-chip')].map(
      (chip) => chip.getAttribute('href'),
    );
    expect(hrefs).toEqual(['/projects/proj-fe', '/projects/proj-be']);
    expect(container.querySelector('[data-testid="qa-workspace"]')).toBeNull();
    expect(container.textContent).not.toContain('Requirements and QA');
  });

  it('keeps the requirements for a Project member with no repository yet', async () => {
    mockSession.appRole = 'member';
    repo.list.mockResolvedValue(foldersSnapshot({}, servedRole()));
    repo.requirementCounts.mockResolvedValue({ 'dp-2': 0 });
    const container = await renderExplorer();
    await act(async () => button(container, 'wallet')!.click());
    expect(
      container
        .querySelector('[data-testid="qa-workspace"]')
        ?.getAttribute('data-project'),
    ).toBe('dp-2');
  });

  it('keeps QA off the Project page for a Developer outside the Project', async () => {
    mockSession.appRole = 'member';
    repo.list.mockResolvedValue(foldersSnapshot({}, servedRole()));
    repo.requirementCounts.mockResolvedValue({});
    const container = await renderExplorer();
    await act(async () => button(container, 'wallet')!.click());
    expect(container.querySelector('[data-testid="qa-workspace"]')).toBeNull();
  });

  it('offers create-in-Project on an empty Project', async () => {
    repo.list.mockResolvedValue(foldersSnapshot({}, servedRole()));
    repo.requirementCounts.mockResolvedValue({});
    const container = await renderExplorer();
    await act(async () => button(container, 'wallet')!.click());
    expect(container.querySelector('.pf-empty-folder')?.textContent).toContain(
      'No repositories in this Project yet.',
    );
    expect(
      container
        .querySelector('[data-testid="qa-workspace"]')
        ?.getAttribute('data-project'),
    ).toBe('dp-2');
    expect(button(container, 'Move')).toBeUndefined();
  });

  it('deletes a Project from the danger zone and returns to the list with a notice', async () => {
    repo.list.mockResolvedValue(foldersSnapshot({}, servedRole()));
    repo.requirementCounts.mockResolvedValue({});
    repo.deleteProject.mockResolvedValue({
      deliveryProjectId: 'dp-1',
      name: 'testfinals',
      deletedRepositories: [
        {
          repositoryId: 'repo-fe',
          name: 'testfinals-fe',
          projectId: 'proj-fe',
          githubRepoDeleted: false,
        },
        {
          repositoryId: 'repo-be',
          name: 'testfinals-be',
          projectId: 'proj-be',
          githubRepoDeleted: false,
        },
      ],
    });
    const container = await renderExplorer();
    await act(async () => manage(container, 'testfinals')!.click());

    await act(async () => button(container, 'Delete Project')!.click());
    const dialog = container.querySelector('[role="dialog"]')!;
    expect(dialog.textContent).toContain('Delete testfinals?');
    expect(dialog.textContent).toContain('Also delete the GitHub repositories');

    const submit = [...dialog.querySelectorAll('button')].find(
      (el) => el.textContent === 'Delete Project',
    )!;
    expect(submit.hasAttribute('disabled')).toBe(true);

    const input = dialog.querySelector<HTMLInputElement>('.hier-input')!;
    const setter = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!;
    await act(async () => {
      setter.call(input, 'testfinals');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(submit.hasAttribute('disabled')).toBe(false);

    await act(async () => submit.click());
    await settle();

    expect(repo.deleteProject).toHaveBeenCalledWith('dp-1', {
      confirmName: 'testfinals',
      deleteGithubRepos: false,
      deleteProviderResources: false,
      deleteSonarProjects: false,
    });
    await waitFor(() =>
      expect(container.querySelector('[role="dialog"]')).toBeNull(),
    );
    expect(container.querySelectorAll('li.pf-card')).toHaveLength(2);
    expect(container.textContent).toContain(
      'Deleted testfinals and 2 repositories.',
    );
  });

  it("opens a Project on its frontend's page, with Manage beside the card for the detail", async () => {
    repo.list.mockResolvedValue(foldersSnapshot({}, servedRole()));
    repo.requirementCounts.mockResolvedValue({});
    const container = await renderExplorer();
    const [testfinals, wallet] = [...container.querySelectorAll('li.pf-card')];

    const open = testfinals.querySelector<HTMLAnchorElement>('a.pf-card__open');
    expect(open?.getAttribute('href')).toBe('/projects/proj-fe');
    expect(open?.textContent).toContain('testfinals');

    const manageButton = manage(container, 'testfinals')!;
    expect(manageButton.textContent).toBe('Manage');
    expect(manageButton.closest('a')).toBeNull();
    expect(manageButton.closest('li')).toBe(open?.parentElement);

    expect(wallet.querySelector('a.pf-card__open')).toBeNull();
    expect(wallet.querySelector('button.pf-card__open')).not.toBeNull();
    expect(manage(container, 'wallet')).not.toBeNull();

    await act(async () => manageButton.click());
    expect(container.querySelector('.pf-detail__title')?.textContent).toBe(
      'testfinals',
    );
  });

  it('opens on the first linked repository when the frontend is not linked', async () => {
    const wire = foldersWire({}, servedRole());
    const [frontend, backend] = wire.folders[0].repositories;
    wire.folders[0].repositories = [{ ...frontend, project: null }, backend];
    repo.list.mockResolvedValue(wire);
    repo.requirementCounts.mockResolvedValue({});
    const container = await renderExplorer();
    expect(
      container.querySelector('a.pf-card__open')?.getAttribute('href'),
    ).toBe('/projects/proj-be');
  });

  it("opens the deep-linked Project's detail on arrival", async () => {
    repo.list.mockResolvedValue(foldersSnapshot({}, servedRole()));
    repo.requirementCounts.mockResolvedValue({});
    const container = await renderExplorer(true, 'dp-1');
    expect(container.querySelector('.pf-detail__title')?.textContent).toBe(
      'testfinals',
    );
    await act(async () => button(container, 'All Projects')!.click());
    expect(container.querySelectorAll('li.pf-card')).toHaveLength(2);
  });

  it('shows the list when the deep-linked Project is not in this team', async () => {
    repo.list.mockResolvedValue(foldersSnapshot({}, servedRole()));
    repo.requirementCounts.mockResolvedValue({});
    const container = await renderExplorer(true, 'dp-elsewhere');
    expect(container.querySelector('.pf-detail__title')).toBeNull();
    expect(container.querySelectorAll('li.pf-card')).toHaveLength(2);
  });
});
