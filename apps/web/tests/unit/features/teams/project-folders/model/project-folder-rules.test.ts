import {
  accessLossFrom,
  createErrorMessage,
  createRepositoryHref,
  deleteConfirmMatches,
  deleteErrorMessage,
  deleteNoticeText,
  deletePartialFailure,
  emptyProjectsCopy,
  emptyRepositoriesCopy,
  findFolder,
  folderBoardHref,
  folderProjectIds,
  isConflict,
  isDeleteConflict,
  loadErrorMessage,
  moveErrorMessage,
  moveTargets,
  MOVE_CONFLICT_MESSAGE,
  DELETE_NAME_MISMATCH_MESSAGE,
  projectDashboardHref,
  projectNameError,
  repoDisplayName,
  repoChipOpens,
  repoRoleLabel,
  studioLinkFor,
  repositoryCountLabel,
  verifyProjectId,
  folderLandingProjectId,
  folderFeatureGate,
  withFeatureCounts,
  FEATURE_NUDGE_MESSAGE,
  FEATURES_REQUIRED_NOTE,
} from '../../../../../../src/features/teams/project-folders/model/project-folder-rules';
import type { ProjectFolder } from '../../../../../../src/features/teams/project-folders/model/project-folder-types';
import {
  apiError,
  foldersSnapshot,
  foldersWire,
  GROUP_ID,
} from '../folder-fixtures';

function pair(): ProjectFolder {
  return foldersSnapshot().folders[0];
}

describe('Features before repositories', () => {
  const developer = {
    appRole: 'member' as const,
    canCreateProject: false,
    canCreateRepository: true,
    canManageRequirements: false,
    qaChecklistsEnabled: true,
  };
  const productOwner = {
    appRole: 'lead' as const,
    canCreateProject: true,
    canCreateRepository: false,
    canManageRequirements: true,
    qaChecklistsEnabled: true,
  };
  const admin = {
    appRole: 'admin' as const,
    canCreateProject: true,
    canCreateRepository: true,
    canManageRequirements: true,
    qaChecklistsEnabled: true,
  };
  const qa = {
    appRole: 'qa' as const,
    canCreateProject: false,
    canCreateRepository: false,
    canManageRequirements: false,
    qaChecklistsEnabled: true,
  };

  it("disables a Developer's Add repository (not hides it) while the Project has no Feature", () => {
    expect(folderFeatureGate({ featureCount: 0 }, developer)).toEqual({
      addRepository: 'blocked',
      importRepositories: false,
      featureNudge: false,
    });
    expect(folderFeatureGate({ featureCount: 1 }, developer)).toEqual({
      addRepository: 'enabled',
      importRepositories: true,
      featureNudge: false,
    });
  });

  it('never blocks with the QA capability off: the server sends 0 Features then and does not enforce the rule', () => {
    expect(
      folderFeatureGate(
        { featureCount: 0 },
        { ...developer, qaChecklistsEnabled: false },
      ).addRepository,
    ).toBe('enabled');
  });

  it('nudges a Product owner and an admin; both may import, and an admin may also create', () => {
    expect(folderFeatureGate({ featureCount: 0 }, productOwner)).toEqual({
      addRepository: 'hidden',
      importRepositories: true,
      featureNudge: true,
    });
    expect(folderFeatureGate({ featureCount: 0 }, admin)).toEqual({
      addRepository: 'enabled',
      importRepositories: true,
      featureNudge: true,
    });
    expect(
      folderFeatureGate({ featureCount: 2 }, productOwner).featureNudge,
    ).toBe(false);
  });

  it('offers QA neither', () => {
    expect(folderFeatureGate({ featureCount: 0 }, qa)).toEqual({
      addRepository: 'hidden',
      importRepositories: false,
      featureNudge: false,
    });
  });

  it("lays locally known counts over the server's, keeping untouched folders as they were", () => {
    const folders = foldersSnapshot().folders;
    const next = withFeatureCounts(folders, { 'dp-2': 3 });
    expect(next.map((folder) => folder.featureCount)).toEqual([1, 3]);
    expect(next[0]).toBe(folders[0]);
  });

  it('words the note and the nudge', () => {
    expect(FEATURES_REQUIRED_NOTE).toBe(
      'Waiting for your Product owner to add the first Feature.',
    );
    expect(FEATURE_NUDGE_MESSAGE).toBe(
      'Add a Feature so Developers can add repositories.',
    );
  });
});

describe('roles and labels', () => {
  it('labels every role', () => {
    expect(
      (['frontend', 'backend', 'service', 'app'] as const).map(repoRoleLabel),
    ).toEqual(['Frontend', 'Backend', 'Service', 'App']);
  });

  it('pluralises counts and shortens repository names', () => {
    expect(repositoryCountLabel(1)).toBe('1 repository');
    expect(repositoryCountLabel(0)).toBe('0 repositories');
    expect(
      repoDisplayName({ name: 'x', repoFullName: 'Org/testfinals-fe' }),
    ).toBe('testfinals-fe');
    expect(repoDisplayName({ name: 'local', repoFullName: null })).toBe(
      'local',
    );
  });
});

describe('folder repositories', () => {
  it('collects linked project ids once, skipping unlinked repositories', () => {
    const folder = pair();
    folder.repositories.push({
      ...folder.repositories[0],
      repositoryId: 'dup',
    });
    folder.repositories.push({
      repositoryId: 'r-x',
      name: 'x',
      repoFullName: null,
      status: 'active',
      project: null,
    });
    expect(folderProjectIds(folder)).toEqual(['proj-fe', 'proj-be']);
  });
});

describe('repoChipOpens', () => {
  it('opens only the frontend for the QA Team and Product owners', () => {
    for (const role of ['qa', 'lead'] as const) {
      expect(repoChipOpens(role, 'frontend')).toBe(true);
      expect(repoChipOpens(role, 'backend')).toBe(false);
      expect(repoChipOpens(role, 'service')).toBe(false);
      expect(repoChipOpens(role, null)).toBe(false);
    }
  });

  it('opens every repository for Developers, admins and an unknown role', () => {
    for (const role of ['member', 'admin', null, undefined] as const) {
      expect(repoChipOpens(role, 'backend')).toBe(true);
      expect(repoChipOpens(role, null)).toBe(true);
    }
  });
});

describe('studioLinkFor', () => {
  it("opens each role's own studio on the repository", () => {
    expect(studioLinkFor('qa', 'proj-fe')).toEqual({
      label: 'Verify in QA Studio',
      href: '/projects/proj-fe#qa',
    });
    expect(studioLinkFor('admin', 'proj-fe')).toEqual({
      label: 'Verify in QA Studio',
      href: '/projects/proj-fe#qa',
    });
    expect(studioLinkFor('lead', 'proj-fe')).toEqual({
      label: 'Open PO Studio',
      href: '/projects/proj-fe#po',
    });
    expect(studioLinkFor('member', 'proj-fe')).toBeNull();
  });
});

describe('folderLandingProjectId', () => {
  it('opens the Project on its frontend', () => {
    expect(folderLandingProjectId(pair())).toBe('proj-fe');
    const reversed = {
      ...pair(),
      repositories: [...pair().repositories].reverse(),
    };
    expect(folderLandingProjectId(reversed)).toBe('proj-fe');
  });

  it('falls back to the first linked repository', () => {
    const [frontend, backend] = pair().repositories;
    expect(
      folderLandingProjectId({
        ...pair(),
        repositories: [{ ...frontend, project: null }, backend],
      }),
    ).toBe('proj-be');
  });

  it('is null when nothing in the Project is linked', () => {
    const [frontend] = pair().repositories;
    expect(
      folderLandingProjectId({
        ...pair(),
        repositories: [{ ...frontend, project: null }],
      }),
    ).toBeNull();
    expect(folderLandingProjectId({ ...pair(), repositories: [] })).toBeNull();
  });
});

describe('verify, move and links', () => {
  it('verifies the frontend repository, else an app, else nothing', () => {
    expect(verifyProjectId(pair())).toBe('proj-fe');
    const appOnly = foldersSnapshot({
      folders: [
        {
          ...foldersWire().folders[0],
          repositories: [
            { ...foldersWire().folders[0].repositories[1] },
            {
              repositoryId: 'r-app',
              name: 'site',
              repoFullName: null,
              status: 'active',
              project: {
                id: 'proj-app',
                role: 'app',
                status: 'provisioned',
                repoShape: null,
              },
            },
          ],
        },
      ],
    }).folders[0];
    expect(verifyProjectId(appOnly)).toBe('proj-app');
    const backendOnly = { ...pair(), repositories: [pair().repositories[1]] };
    expect(verifyProjectId(backendOnly)).toBeNull();
  });

  it('offers every other Project as a move target', () => {
    const { folders } = foldersSnapshot();
    expect(
      moveTargets(folders, 'dp-1').map((f) => f.deliveryProjectId),
    ).toEqual(['dp-2']);
    expect(findFolder(folders, 'dp-2')?.name).toBe('wallet');
    expect(findFolder(folders, null)).toBeNull();
    expect(findFolder(folders, 'missing')).toBeNull();
  });

  it('links the dashboard and the pre-scoped wizard', () => {
    expect(projectDashboardHref('p 1')).toBe('/projects/p%201');
    expect(createRepositoryHref('ws-1', 'dp-1')).toBe(
      '/workflows?tab=setup&group=ws-1&project=dp-1',
    );
    expect(createRepositoryHref('ws-1')).toBe(
      '/workflows?tab=setup&group=ws-1',
    );
  });
});

describe('accessLossFrom', () => {
  const answer = {
    code: 'MOVE_REVOKES_ACCESS',
    message: 'Moving "api" to "wallet" removes GitHub Write from 2 people.',
    people: [
      { userId: 'u1', login: 'ada', name: 'Ada Lovelace' },
      { userId: 'u2', login: 'bob', name: null },
      { userId: 'u3', login: null, name: null },
    ],
  };

  it('reads who loses access, preferring a name over a login and skipping the unnamed', () => {
    expect(accessLossFrom(apiError(409, answer))).toEqual({
      message: answer.message,
      people: ['Ada Lovelace', 'bob'],
    });
  });

  it('is not a concurrent-move conflict: that 409 carries no code', () => {
    expect(accessLossFrom(apiError(409))).toBeNull();
    expect(
      accessLossFrom(apiError(409, { code: 'SOMETHING_ELSE' })),
    ).toBeNull();
  });

  it('is null for any other status, even with the code', () => {
    expect(accessLossFrom(apiError(400, answer))).toBeNull();
    expect(accessLossFrom(new Error('offline'))).toBeNull();
  });

  it('still asks, with a plain message, when the answer names nobody', () => {
    expect(
      accessLossFrom(apiError(409, { code: 'MOVE_REVOKES_ACCESS' })),
    ).toEqual({
      message:
        'This move removes GitHub Write from people who are not in the other Project.',
      people: [],
    });
  });
});

describe('validation and errors', () => {
  it('requires a 1-200 character Project name', () => {
    expect(projectNameError('  ')).toMatch(/name/);
    expect(projectNameError('x'.repeat(201))).toMatch(/200/);
    expect(projectNameError(' checkout ')).toBeNull();
  });

  it('maps load failures, with a non-member 404 as not available', () => {
    expect(loadErrorMessage(apiError(404))).toBe(
      "This team's Projects are not available.",
    );
    expect(loadErrorMessage(apiError(401))).toMatch(/sign in/);
    expect(loadErrorMessage(apiError(500))).toMatch(/could not be loaded/);
    expect(loadErrorMessage(new Error('offline'))).toMatch(
      /could not be loaded/,
    );
  });

  it('maps move failures, including the concurrent-move 409', () => {
    expect(moveErrorMessage(apiError(409))).toBe(MOVE_CONFLICT_MESSAGE);
    expect(MOVE_CONFLICT_MESSAGE).toBe(
      'This repository was moved by someone else. Refresh and try again.',
    );
    expect(moveErrorMessage(apiError(404))).toMatch(/no longer exists/);
    expect(moveErrorMessage(apiError(400))).toMatch(/Archived/);
    expect(moveErrorMessage(apiError(503))).toMatch(/could not be moved/);
    expect(isConflict(apiError(409))).toBe(true);
    expect(isConflict(apiError(400))).toBe(false);
  });

  it('maps create failures', () => {
    expect(createErrorMessage(apiError(403))).toBe(
      'Product owners create Projects.',
    );
    expect(
      createErrorMessage(apiError(403, { code: 'PROJECT_CREATE_FORBIDDEN' })),
    ).toBe('Product owners create Projects.');
    expect(createErrorMessage(apiError(409))).toMatch(/already exists/);
    expect(createErrorMessage(null)).toMatch(/could not be created/);
  });
});

describe('role copy', () => {
  it('asks a Product owner or admin to create the first Project', () => {
    expect(
      emptyProjectsCopy({ canCreateProject: true, canCreateRepository: true }),
    ).toBe('Create the first Project for this team.');
    expect(
      emptyProjectsCopy({ canCreateProject: true, canCreateRepository: false }),
    ).toBe('Create the first Project for this team.');
  });

  it('tells a Developer who creates Projects, and QA Team nothing', () => {
    expect(
      emptyProjectsCopy({ canCreateProject: false, canCreateRepository: true }),
    ).toBe("Your Product owner hasn't created a Project yet.");
    expect(
      emptyProjectsCopy({
        canCreateProject: false,
        canCreateRepository: false,
      }),
    ).toBeNull();
  });

  it('says who fills an empty Project', () => {
    expect(
      emptyRepositoriesCopy({
        canCreateRepository: true,
        canCreateProject: false,
      }),
    ).toMatch(/Add the first one/);
    expect(
      emptyRepositoriesCopy({
        canCreateRepository: false,
        canCreateProject: true,
      }),
    ).toMatch(/Import an existing one/);
    expect(
      emptyRepositoriesCopy({
        canCreateRepository: false,
        canCreateProject: false,
      }),
    ).toBe('No repositories in this Project yet. Developers add them.');
  });
});

describe('delete Project', () => {
  it('requires an exact name match to submit', () => {
    expect(deleteConfirmMatches('testfinals', 'testfinals')).toBe(true);
    expect(deleteConfirmMatches('Testfinals', 'testfinals')).toBe(false);
    expect(deleteConfirmMatches('testfinals ', 'testfinals')).toBe(false);
    expect(deleteConfirmMatches('', 'testfinals')).toBe(false);
  });

  it("builds the explorer's status notice", () => {
    expect(
      deleteNoticeText({
        deliveryProjectId: 'dp-1',
        name: 'testfinals',
        deletedRepositories: [
          {
            repositoryId: 'r-1',
            name: 'x',
            projectId: null,
            githubRepoDeleted: false,
          },
        ],
      }),
    ).toBe('Deleted testfinals and 1 repository.');
    expect(
      deleteNoticeText({
        deliveryProjectId: 'dp-1',
        name: 'wallet',
        deletedRepositories: [],
      }),
    ).toBe('Deleted wallet and 0 repositories.');
  });

  it('maps every non-409 delete failure, including the named 400 mismatch code', () => {
    expect(
      deleteErrorMessage(
        apiError(400, { code: 'DELIVERY_PROJECT_NAME_MISMATCH' }),
      ),
    ).toBe(DELETE_NAME_MISMATCH_MESSAGE);
    expect(
      deleteErrorMessage(apiError(400, { code: 'SOMETHING_ELSE' })),
    ).toMatch(/could not be deleted/);
    expect(deleteErrorMessage(apiError(403))).toMatch(/Product owner or admin/);
    expect(deleteErrorMessage(apiError(404))).toMatch(/no longer exists/);
    expect(deleteErrorMessage(apiError(429))).toMatch(/Too many requests/);
    expect(deleteErrorMessage(new Error('offline'))).toMatch(
      /could not be deleted/,
    );
    expect(isDeleteConflict(apiError(409))).toBe(true);
    expect(isDeleteConflict(apiError(400))).toBe(false);
  });

  it('reads the 409 partial-failure body, keeping what was actually deleted', () => {
    const failure = deletePartialFailure(
      apiError(409, {
        code: 'PROVIDER_DELETE_FAILED',
        message: 'testfinals-be could not be removed from Render. Try again.',
        deletedRepositories: [
          {
            repositoryId: 'repo-fe',
            name: 'testfinals-fe',
            projectId: 'proj-fe',
            githubRepoDeleted: true,
          },
        ],
        failedRepository: { repositoryId: 'repo-be', name: 'testfinals-be' },
      }),
    );
    expect(failure).toEqual({
      code: 'PROVIDER_DELETE_FAILED',
      message: 'testfinals-be could not be removed from Render. Try again.',
      deletedRepositories: [
        {
          repositoryId: 'repo-fe',
          name: 'testfinals-fe',
          projectId: 'proj-fe',
          githubRepoDeleted: true,
        },
      ],
      failedRepository: { repositoryId: 'repo-be', name: 'testfinals-be' },
    });
  });

  it('falls back to a generic message and empty lists when the 409 body is malformed', () => {
    expect(deletePartialFailure(apiError(409))).toEqual({
      code: '',
      message: 'Some repositories could not be deleted. Try again in a moment.',
      deletedRepositories: [],
      failedRepository: null,
    });
    expect(
      deletePartialFailure(
        apiError(409, { failedRepository: { name: 'no id' } }),
      ).failedRepository,
    ).toBeNull();
  });
});

describe('folderBoardHref', () => {
  it('opens the Board on the page the Project lands on, once it has one', () => {
    const [, empty] = foldersSnapshot().folders;
    const [filed] = foldersSnapshot().folders;
    expect(folderBoardHref(filed)).toBe('/projects/proj-fe#board');
    expect(folderBoardHref({ ...empty, repositories: [] })).toBeNull();
  });
});
