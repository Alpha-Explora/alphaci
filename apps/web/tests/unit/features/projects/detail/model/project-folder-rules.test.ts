import {
  defaultRepoForFolder,
  hasRepoSwitch,
  manageProjectHref,
  matchingRepositories,
  repoShortName,
  repoSwitchOptions,
  repoSwitchPresentation,
  SINGLE_REPO_PRESENTATION,
  switchHref,
} from '../../../../../../src/features/projects/detail/model/project-folder-rules';
import type { ProjectDetailTab } from '../../../../../../src/features/projects/detail/model/project-detail-tab-rules';
import type {
  ProjectFolderRepository,
  ProjectFolderSummary,
} from '../../../../../../src/features/projects/detail/model/project-folder-types';

function repo(
  overrides: Partial<ProjectFolderRepository> = {},
): ProjectFolderRepository {
  return {
    projectId: 'proj-fe',
    name: 'shop-frontend',
    repoFullName: 'Org/shop-fe',
    role: 'frontend',
    status: 'provisioned',
    ...overrides,
  };
}

function folder(
  overrides: Partial<ProjectFolderSummary> = {},
): ProjectFolderSummary {
  return {
    deliveryProjectId: 'dp-1',
    groupId: 'ws-1',
    name: 'shop',
    repositories: [
      repo(),
      repo({
        projectId: 'proj-be',
        name: 'shop-backend',
        repoFullName: 'Org/shop-be',
        role: 'backend',
      }),
    ],
    ...overrides,
  };
}

const ALL_TABS: ProjectDetailTab[] = [
  'overview',
  'code',
  'pipeline',
  'hosting',
  'qa',
  'settings',
];

describe('repoShortName', () => {
  it('drops the owner, or falls back to the name', () => {
    expect(repoShortName({ name: 'x', repoFullName: 'Org/shop-fe' })).toBe(
      'shop-fe',
    );
    expect(repoShortName({ name: 'x', repoFullName: null })).toBe('x');
    expect(repoShortName({ name: 'x', repoFullName: 'Org/' })).toBe('Org/');
  });
});

describe('defaultRepoForFolder', () => {
  it('opens on the linked frontend', () => {
    const shop = folder({
      repositories: [
        repo({ projectId: 'proj-be', role: 'backend' }),
        repo({ projectId: 'proj-fe', role: 'frontend' }),
      ],
    });
    expect(defaultRepoForFolder(shop)?.projectId).toBe('proj-fe');
  });

  it('skips an unlinked frontend for the first linked repository', () => {
    const shop = folder({
      repositories: [
        repo({ projectId: null, role: 'frontend' }),
        repo({ projectId: 'proj-svc', role: 'service' }),
        repo({ projectId: 'proj-be', role: 'backend' }),
      ],
    });
    expect(defaultRepoForFolder(shop)?.projectId).toBe('proj-svc');
  });

  it('is null when nothing is linked, or there is no folder', () => {
    expect(
      defaultRepoForFolder(
        folder({ repositories: [repo({ projectId: null })] }),
      ),
    ).toBeNull();
    expect(defaultRepoForFolder(folder({ repositories: [] }))).toBeNull();
    expect(defaultRepoForFolder(null)).toBeNull();
  });
});

describe('hasRepoSwitch', () => {
  it('needs two or more repositories', () => {
    expect(hasRepoSwitch(folder())).toBe(true);
    expect(hasRepoSwitch(folder({ repositories: [repo()] }))).toBe(false);
    expect(hasRepoSwitch(null)).toBe(false);
    expect(hasRepoSwitch(undefined)).toBe(false);
  });
});

describe('repoSwitchOptions', () => {
  const shop = folder({
    repositories: [
      repo(),
      repo({
        projectId: 'proj-be',
        repoFullName: 'Org/shop-be',
        role: 'backend',
      }),
      repo({
        projectId: null,
        name: 'shop-worker',
        repoFullName: null,
        role: null,
      }),
    ],
  });

  it('marks the page on screen and keeps the unlinked without a page', () => {
    expect(repoSwitchOptions(shop, 'proj-be')).toEqual([
      {
        key: 'proj-fe',
        projectId: 'proj-fe',
        roleLabel: 'Frontend',
        label: 'shop-fe',
        current: false,
      },
      {
        key: 'proj-be',
        projectId: 'proj-be',
        roleLabel: 'Backend',
        label: 'shop-be',
        current: true,
      },
      {
        key: 'repo:shop-worker',
        projectId: null,
        roleLabel: null,
        label: 'shop-worker',
        current: false,
      },
    ]);
  });

  it('leaves the role out when every repository has the same one', () => {
    const apps = folder({
      repositories: [
        repo({ role: 'app' }),
        repo({ projectId: 'proj-2', role: 'app' }),
      ],
    });
    expect(
      repoSwitchOptions(apps, 'proj-fe').map(({ roleLabel }) => roleLabel),
    ).toEqual([null, null]);
  });

  it('finds a repository by any part of its name', () => {
    const options = repoSwitchOptions(shop, 'proj-fe');
    const found = (text: string) =>
      matchingRepositories(options, text).map(({ label }) => label);
    expect(found(' WORK ')).toEqual(['shop-worker']);
    expect(found('')).toHaveLength(3);
    expect(found('zzz')).toEqual([]);
  });

  it('never marks an unlinked repository current', () => {
    const shop = folder({
      repositories: [
        repo({ projectId: null }),
        repo({ projectId: null, name: 'b' }),
      ],
    });
    expect(repoSwitchOptions(shop, '').some((option) => option.current)).toBe(
      false,
    );
  });
});

describe('switchHref', () => {
  it('keeps the tab the viewer is on', () => {
    expect(switchHref('proj-be', '#hosting', ALL_TABS)).toBe(
      '/projects/proj-be#hosting',
    );
    expect(switchHref('proj-be', 'settings', ALL_TABS)).toBe(
      '/projects/proj-be#settings',
    );
  });

  it('falls back to Overview for a hidden, unknown or empty tab', () => {
    expect(switchHref('proj-be', '#qa', ['overview', 'code'])).toBe(
      '/projects/proj-be#overview',
    );
    expect(switchHref('proj-be', '#nope', ALL_TABS)).toBe(
      '/projects/proj-be#overview',
    );
    expect(switchHref('proj-be', '', ALL_TABS)).toBe(
      '/projects/proj-be#overview',
    );
    expect(switchHref('proj-be', null, ALL_TABS)).toBe(
      '/projects/proj-be#overview',
    );
  });

  it('encodes the project id', () => {
    expect(switchHref('a/b c', '#code', ALL_TABS)).toBe(
      '/projects/a%2Fb%20c#code',
    );
  });
});

describe('manageProjectHref', () => {
  it('links the Projects page opened on the Project, with its team', () => {
    expect(manageProjectHref(folder())).toBe(
      '/workflows?group=ws-1&project=dp-1',
    );
  });

  it('encodes the ids', () => {
    expect(
      manageProjectHref(folder({ groupId: 'ws 1', deliveryProjectId: 'dp&2' })),
    ).toBe('/workflows?group=ws+1&project=dp%262');
  });

  it('is null without both the team and the Project', () => {
    expect(manageProjectHref(folder({ groupId: null }))).toBeNull();
    expect(manageProjectHref(folder({ deliveryProjectId: null }))).toBeNull();
    expect(manageProjectHref(null)).toBeNull();
  });
});

describe('repoSwitchPresentation', () => {
  it('titles the page with a multi-repository Project', () => {
    const shown = repoSwitchPresentation(folder(), 'proj-fe');
    expect(shown.projectName).toBe('shop');
    expect(shown.options.map((option) => option.current)).toEqual([
      true,
      false,
    ]);
  });

  const crowded = folder({
    repositories: [
      repo({ projectId: 'a-fe', repoFullName: 'Org/asfasga-fe' }),
      repo({ projectId: 'b-fe', repoFullName: 'Org/afghwrwga-fe' }),
      repo({
        projectId: 'a-be',
        repoFullName: 'Org/asfasga-be',
        role: 'backend',
      }),
      repo({
        projectId: 'b-be',
        repoFullName: 'Org/afghwrwga-be',
        role: 'backend',
      }),
      repo({ projectId: 'app-1', repoFullName: 'Org/asgh-e', role: 'app' }),
      repo({ projectId: 'app-2', repoFullName: 'Org/eatta', role: 'app' }),
    ],
  });

  const crowdedSwitch = [
    ['Frontend', 'asfasga-fe'],
    ['Backend', 'asfasga-be'],
    ['Frontend', 'afghwrwga-fe'],
    ['Backend', 'afghwrwga-be'],
    ['App', 'asgh-e'],
    ['App', 'eatta'],
  ];
  const describeSwitch = (
    options: ReturnType<typeof repoSwitchPresentation>['options'],
  ) => options.map((option) => [option.roleLabel, option.label]);

  it('offers every repository with each pair grouped, from either half', () => {
    for (const current of ['b-fe', 'b-be']) {
      const shown = repoSwitchPresentation(crowded, current);
      expect(shown.projectName).toBe('shop');
      expect(describeSwitch(shown.options)).toEqual(crowdedSwitch);
      expect(
        shown.options
          .filter((option) => option.current)
          .map((option) => option.projectId),
      ).toEqual([current]);
    }
  });

  it('offers every repository from one outside any pair, even when roles repeat', () => {
    const shown = repoSwitchPresentation(crowded, 'app-1');
    expect(shown.projectName).toBe('shop');
    expect(describeSwitch(shown.options)).toEqual(crowdedSwitch);
    expect(
      shown.options
        .filter((option) => option.current)
        .map((option) => option.projectId),
    ).toEqual(['app-1']);
  });

  it('offers a Project of hand-filed repositories whose roles all differ', () => {
    const filed = folder({
      repositories: [
        repo({ repoFullName: 'Org/shop-web' }),
        repo({
          projectId: 'proj-be',
          repoFullName: 'Org/shop-api',
          role: 'backend',
        }),
        repo({
          projectId: 'proj-app',
          repoFullName: 'Org/shop-mobile',
          role: 'app',
        }),
      ],
    });
    expect(
      repoSwitchPresentation(filed, 'proj-be').options.map(
        (option) => option.label,
      ),
    ).toEqual(['shop-web', 'shop-api', 'shop-mobile']);
  });

  it('leaves the page as it was for one repository, no folder, or a nameless Project', () => {
    expect(
      repoSwitchPresentation(folder({ repositories: [repo()] }), 'proj-fe'),
    ).toBe(SINGLE_REPO_PRESENTATION);
    expect(repoSwitchPresentation(null, 'proj-fe')).toBe(
      SINGLE_REPO_PRESENTATION,
    );
    expect(repoSwitchPresentation(undefined, 'proj-fe')).toBe(
      SINGLE_REPO_PRESENTATION,
    );
    expect(repoSwitchPresentation(folder({ name: '' }), 'proj-fe')).toBe(
      SINGLE_REPO_PRESENTATION,
    );
  });
});
