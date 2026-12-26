import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import {
  getImportableRepositories,
  importRepositories,
} from '../../../../../src/features/workflows/import/data/repository-import-api';
import { RepositoryImportPage } from '../../../../../src/features/workflows/import';
import type { ImportableRepository } from '../../../../../src/shared/api/contracts';

const mockPush = jest.fn();
const mockRole = { current: 'admin' };

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
  useSearchParams: () => new URLSearchParams(),
}));
jest.mock(
  '../../../../../src/features/workflows/import/data/repository-import-api',
  () => ({
    getImportableRepositories: jest.fn(),
    importRepositories: jest.fn(),
  }),
);
jest.mock('@/features/capabilities/current', () => ({
  useCapabilities: () => ({ qaChecklistsEnabled: true }),
}));
jest.mock('@/features/teams/shell', () => ({
  TeamPageShell: ({
    children,
  }: {
    children: (context: unknown) => React.ReactNode;
  }) =>
    children({
      team: { id: 'team-1', name: 'Internal' },
      session: { appRole: mockRole.current },
    }),
}));
jest.mock('@/features/teams/project-folders/data', () => ({
  projectFoldersRepository: {
    list: () =>
      Promise.resolve({
        folders: [
          { deliveryProjectId: 'dp-9', name: 'Checkout', featureCount: 0 },
        ],
      }),
  },
}));

const list = getImportableRepositories as jest.MockedFunction<
  typeof getImportableRepositories
>;
const add = importRepositories as jest.MockedFunction<
  typeof importRepositories
>;

function repository(
  name: string,
  overrides: Partial<ImportableRepository> = {},
): ImportableRepository {
  return {
    repoFullName: `Alpha-Explora/${name}`,
    name,
    private: true,
    language: 'TypeScript',
    pushedAt: '2026-07-06T00:00:00Z',
    empty: false,
    tracked: false,
    ...overrides,
  };
}

describe('RepositoryImportPage', () => {
  let host: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    jest.clearAllMocks();
    mockRole.current = 'admin';
    list.mockResolvedValue({
      owner: 'Alpha-Explora',
      truncated: false,
      items: [
        repository('pakiapps-be'),
        repository('pakiapps-fe'),
        repository('internal-backend-test', { tracked: true }),
      ],
    });
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
  });

  async function render() {
    await act(async () => root.render(<RepositoryImportPage />));
  }

  function boxes() {
    return [
      ...host.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'),
    ];
  }

  function submit() {
    return host.querySelector<HTMLButtonElement>('button[type="submit"]');
  }

  it('adds the ticked repositories to a new project named after them', async () => {
    add.mockResolvedValue({
      deliveryProjectId: 'dp-1',
      items: [
        {
          repoFullName: 'Alpha-Explora/pakiapps-be',
          projectId: 'a',
          error: null,
        },
        {
          repoFullName: 'Alpha-Explora/pakiapps-fe',
          projectId: 'b',
          error: null,
        },
      ],
    });
    await render();
    expect(submit()?.disabled).toBe(true);
    expect(boxes()[2]?.disabled).toBe(true);

    act(() => boxes()[0]?.click());
    act(() => boxes()[1]?.click());

    expect(
      host.querySelector<HTMLInputElement>('[aria-label="Project name"]')
        ?.value,
    ).toBe('Pakiapps');
    expect(submit()?.textContent).toBe('Add 2 repositories');
    await act(async () => submit()?.click());

    expect(add).toHaveBeenCalledWith({
      repoFullNames: ['Alpha-Explora/pakiapps-be', 'Alpha-Explora/pakiapps-fe'],
      workspaceId: 'team-1',
      projectName: 'Pakiapps',
    });
    expect(mockPush).toHaveBeenCalledWith(
      '/workflows?group=team-1&project=dp-1',
    );
  });

  it('stays on the page and says which repositories were not added', async () => {
    add.mockResolvedValue({
      deliveryProjectId: 'dp-1',
      items: [
        {
          repoFullName: 'Alpha-Explora/pakiapps-be',
          projectId: null,
          error: 'This repository is already in AlphaCI.',
        },
      ],
    });
    await render();
    act(() => boxes()[0]?.click());
    await act(async () => submit()?.click());

    expect(mockPush).not.toHaveBeenCalled();
    expect(host.querySelector('[role="alert"]')?.textContent).toContain(
      'already in AlphaCI',
    );
  });

  it('asks a Developer for a project, and holds back one with no Features', async () => {
    mockRole.current = 'member';
    await render();
    act(() => boxes()[0]?.click());

    const options = [...host.querySelectorAll('option')];
    expect(options.map((option) => option.value)).toEqual(['', 'dp-9']);
    expect(options[1]?.disabled).toBe(true);
    expect(submit()?.disabled).toBe(true);
  });

  it('lets a Product owner start a project or pick one with no Features', async () => {
    mockRole.current = 'lead';
    await render();

    const options = [...host.querySelectorAll('option')];
    expect(options.map((option) => option.value)).toEqual(['new', 'dp-9']);
    expect(options[1]?.disabled).toBe(false);
  });

  it('asks GitHub for nothing when the role cannot add repositories', async () => {
    mockRole.current = 'qa';
    await render();

    expect(list).not.toHaveBeenCalled();
    expect(submit()).toBeNull();
  });
});
