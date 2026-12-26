import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import { ProjectDetailTabs } from '../../../../../../src/features/projects/detail/views/project-detail-tabs';
import type { ProjectFolderViewModel } from '../../../../../../src/features/projects/detail/view-models/use-project-folder-view-model';
import type {
  AppRole,
  ProvisionedProject,
} from '../../../../../../src/shared/api/contracts';

const push = jest.fn();
let mockTab = 'overview';
jest.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));

jest.mock(
  '../../../../../../src/features/projects/detail/view-models/use-project-detail-tabs-view-model',
  () => ({
    useProjectDetailTabsViewModel: () => ({
      tab: mockTab,
      setTab: jest.fn(),
      visibleTabs: ['overview', 'hosting', 'settings'],
      status: 'ready',
      error: null,
    }),
  }),
);

jest.mock(
  '../../../../../../src/features/projects/detail/views/hosting-tab',
  () => ({
    HostingTab: () => <p>hosting panel</p>,
  }),
);

jest.mock(
  '../../../../../../src/features/projects/detail/views/overview-tab',
  () => ({
    OverviewTab: () => <p>overview panel</p>,
  }),
);

jest.mock(
  '../../../../../../src/features/projects/detail/views/board-tab-panel',
  () => ({
    BoardTabPanel: () => <p>board panel</p>,
  }),
);

const PROJECT = {
  id: 'proj-fe',
  repoFullName: 'Org/shop-fe',
  serviceName: 'shop-frontend',
  status: 'provisioned',
  workflowFiles: [],
} as unknown as ProvisionedProject;

const FOLDER: ProjectFolderViewModel = {
  status: 'ready',
  projectName: 'shop',
  project: {
    deliveryProjectId: 'dp-1',
    name: 'shop',
    href: '/workflows?group=ws-1&project=dp-1',
    repositories: [],
  },
  options: [
    {
      key: 'proj-fe',
      projectId: 'proj-fe',
      roleLabel: 'Frontend',
      label: 'shop-fe',
      current: true,
    },
    {
      key: 'proj-be',
      projectId: 'proj-be',
      roleLabel: 'Backend',
      label: 'shop-be',
      current: false,
    },
  ],
};

let root: Root | null = null;

function render(
  folder?: ProjectFolderViewModel,
  appRole?: AppRole,
): HTMLElement {
  const container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() =>
    root!.render(
      <ProjectDetailTabs project={PROJECT} folder={folder} appRole={appRole} />,
    ),
  );
  return container;
}

function unmount() {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = '';
}

afterEach(() => {
  if (root) act(() => root?.unmount());
  root = null;
  document.body.innerHTML = '';
  mockTab = 'overview';
  jest.clearAllMocks();
});

describe('ProjectDetailTabs header', () => {
  it('titles a multi-repository Project and switches on the current tab', () => {
    const container = render(FOLDER);
    expect(container.querySelector('h1')?.textContent).toBe('shop');
    expect(container.querySelector('.repo-picker')).not.toBeNull();

    expect(container.textContent).not.toContain('Manage project');

    act(() =>
      container
        .querySelector<HTMLButtonElement>('.repo-picker__trigger')
        ?.click(),
    );
    expect(
      [...container.querySelectorAll('.repo-picker a')].map((link) =>
        link.getAttribute('href'),
      ),
    ).toEqual(['/projects/proj-fe#overview', '/projects/proj-be#overview']);
  });

  it('has no Manage project link for any role', () => {
    for (const appRole of [
      undefined,
      'member',
      'admin',
      'lead',
      'qa',
    ] as const) {
      const container = render(FOLDER, appRole);
      expect(container.textContent).not.toContain('Manage project');
      expect(
        [...container.querySelectorAll('a')].some((el) =>
          el.getAttribute('href')?.startsWith('/workflows'),
        ),
      ).toBe(false);
      unmount();
    }
  });

  it('titles the page with the repository without a multi-repository Project', () => {
    for (const folder of [
      undefined,
      {
        status: 'unavailable',
        projectName: null,
        options: [],
      } as unknown as ProjectFolderViewModel,
    ]) {
      const container = render(folder);
      expect(container.querySelector('h1')?.textContent).toBe('Org/shop-fe');
      expect(container.querySelector('.repo-picker')).toBeNull();
      expect(container.textContent).not.toContain('Manage project');
      act(() => root?.unmount());
      root = null;
    }
  });
});

describe('ProjectDetailTabs header, product view', () => {
  it("puts the sections in a Project's title row and drops the switch", () => {
    for (const appRole of ['lead', 'qa'] as const) {
      const container = render(FOLDER, appRole);
      const header = container.querySelector('.project-detail-header--tabs');
      expect(
        header?.querySelector(
          '[data-tour="project-detail-tabs"] [role="tablist"]',
        ),
      ).not.toBeNull();
      expect(
        container.querySelector('.project-sections > .project-tabs'),
      ).toBeNull();
      expect(container.querySelector('.repo-picker')).toBeNull();
      expect(container.querySelector('h1')?.textContent).toBe('shop');
      expect(container.textContent).not.toContain('Manage project');
      unmount();
    }
  });

  it('puts the sections of a single repository there too', () => {
    expect(
      render(undefined, 'lead').querySelector(
        '.project-detail-header--tabs [role="tablist"]',
      ),
    ).not.toBeNull();
  });

  it('gives Developers and admins the picker, with every tab on its own row', () => {
    for (const appRole of ['member', 'admin'] as const) {
      const container = render(FOLDER, appRole);
      expect(
        container.querySelector('.project-detail-header--tabs'),
      ).toBeNull();
      expect(
        container.querySelector(
          '.project-sections[data-tour="project-detail-tabs"] > .project-tabs',
        ),
      ).not.toBeNull();
      expect(container.querySelector('.repo-picker')).not.toBeNull();
      expect(
        container.querySelector('.project-sections .repo-picker'),
      ).toBeNull();
      unmount();
    }
  });

  it('leaves the picker out on a tab about the whole Project', () => {
    mockTab = 'hosting';
    expect(
      render(FOLDER, 'admin').querySelector('.repo-picker'),
    ).not.toBeNull();
    unmount();
    mockTab = 'board';
    expect(render(FOLDER, 'admin').querySelector('.repo-picker')).toBeNull();
  });
});

describe('ProjectDetailTabs title', () => {
  it('is for screen readers only, with no status or version beside it', () => {
    for (const tab of ['overview', 'hosting']) {
      mockTab = tab;
      for (const folder of [FOLDER, undefined]) {
        const container = render(folder, 'admin');
        const titles = container.querySelectorAll('h1');
        expect(titles).toHaveLength(1);
        expect(
          titles[0]?.classList.contains('project-detail-header__sr-title'),
        ).toBe(true);
        expect(container.querySelector('.project-status-badge')).toBeNull();
        expect(container.querySelector('.iteration-status')).toBeNull();
        unmount();
      }
    }
  });
});
