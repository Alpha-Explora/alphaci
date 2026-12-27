import type { DatabaseService } from '#kernel/db/database.service';
import type {
  LinkedRepositoriesPort,
  LinkedRepository,
} from '#kernel/ports/linked-repositories.port';
import type { ProjectGithubTokenResolver } from '../github-activity/project-github-token.resolver';
import type { RepositoryRenamer } from './repository-renamer';
import { RepositorySyncService } from './repository-sync.service';

const repository = (
  over: Partial<LinkedRepository> = {},
): LinkedRepository => ({
  repositoryId: 'r-1',
  projectId: 'p-1',
  groupId: 'g-1',
  createdBy: 'u-1',
  name: 'api',
  repoFullName: 'acme/api',
  githubRepoId: '1',
  archived: false,
  ...over,
});

const onGithub = (id: number, name: string, archived = false) => ({
  id,
  fullName: name.includes('/') ? name : `acme/${name}`,
  archived,
});

function setup(options: {
  linked?: LinkedRepository[];
  github?: ReturnType<typeof onGithub>[];
  redirects?: Record<string, number>;
}) {
  const rows = options.linked ?? [repository()];
  const states = options.github ?? [];
  const find = (match: (row: LinkedRepository) => boolean) =>
    Promise.resolve(rows.find(match) ?? null);
  const linked = {
    listAll: jest.fn(() => Promise.resolve([...rows])),
    findById: jest.fn((id: string) => find((row) => row.repositoryId === id)),
    findByProject: jest.fn((id: string) => find((row) => row.projectId === id)),
    findByFullName: jest.fn((name: string) =>
      find((row) => row.repoFullName.toLowerCase() === name.toLowerCase()),
    ),
    saveGithubId: jest.fn().mockResolvedValue(undefined),
    setArchived: jest.fn().mockResolvedValue(undefined),
  };
  const github = {
    getEnforcedOrg: () => 'acme',
    getOrganizationProvisioningContextByLogin: jest
      .fn()
      .mockResolvedValue({ accessToken: 't', ownerLogin: 'acme' }),
    listInstallationRepositories: jest
      .fn()
      .mockResolvedValue({ repositories: states, truncated: false }),
    getRepositoryState: jest.fn(
      (_token: string, ref: { id: string } | { fullName: string }) => {
        const id =
          'id' in ref ? Number(ref.id) : options.redirects?.[ref.fullName];
        return Promise.resolve(
          states.find(
            (state) =>
              state.id === id ||
              ('fullName' in ref && state.fullName === ref.fullName),
          ) ?? null,
        );
      },
    ),
  };
  const updateRepository = jest.fn(
    (
      _token: string,
      fullName: string,
      change: { name?: string; archived?: boolean },
    ) =>
      Promise.resolve(
        onGithub(1, change.name ?? fullName, change.archived ?? false),
      ),
  );
  const rename = jest.fn(({ from, to }: { from: string; to: string }) => {
    for (const row of rows)
      if (row.repoFullName === from) row.repoFullName = to;
    return Promise.resolve();
  });
  const audit = { recordBestEffort: jest.fn().mockResolvedValue(undefined) };
  const service = new RepositorySyncService(
    linked as unknown as LinkedRepositoriesPort,
    { ...github, updateRepository } as never,
    {
      installationToken: jest.fn().mockResolvedValue('t'),
    } as unknown as ProjectGithubTokenResolver,
    { rename } as unknown as RepositoryRenamer,
    { isEnabled: () => true } as unknown as DatabaseService,
    audit as never,
  );
  return { service, linked, github, rename, audit, updateRepository };
}

describe('RepositorySyncService', () => {
  it('follows a rename by the permanent GitHub id and records it', async () => {
    const { service, rename, audit } = setup({
      github: [onGithub(1, 'payments-api')],
    });
    await service.refreshAll();
    expect(rename).toHaveBeenCalledWith({
      from: 'acme/api',
      to: 'acme/payments-api',
    });
    expect(audit.recordBestEffort).toHaveBeenCalledWith(
      expect.objectContaining({
        eventCode: 'hierarchy.repository.renamed',
        projectId: 'p-1',
        actorUserId: null,
      }),
    );
  });

  it('is not fooled by a new repository that took the old name', async () => {
    const { service, rename } = setup({
      github: [onGithub(9, 'api'), onGithub(1, 'api-old')],
    });
    await service.refreshAll();
    expect(rename).toHaveBeenCalledWith({
      from: 'acme/api',
      to: 'acme/api-old',
    });
  });

  it('learns the id of a repository renamed before AlphaCI knew it', async () => {
    const { service, linked, rename } = setup({
      linked: [repository({ githubRepoId: null })],
      github: [onGithub(1, 'payments-api')],
      redirects: { 'acme/api': 1 },
    });
    await service.refreshAll();
    expect(linked.saveGithubId).toHaveBeenCalledWith('r-1', '1');
    expect(rename).toHaveBeenCalledTimes(1);
  });

  it('frees a name first when two repositories were renamed in a chain', async () => {
    const { service, rename } = setup({
      linked: [
        repository({
          repositoryId: 'r-2',
          projectId: 'p-2',
          repoFullName: 'acme/api-v2',
          githubRepoId: '2',
        }),
        repository(),
      ],
      github: [onGithub(1, 'api-old'), onGithub(2, 'api')],
    });
    await service.refreshAll();
    expect(rename.mock.calls.map(([change]) => change)).toEqual([
      { from: 'acme/api', to: 'acme/api-old' },
      { from: 'acme/api-v2', to: 'acme/api' },
    ]);
  });

  it('leaves two repositories that swapped names for a person to sort out', async () => {
    const { service, rename } = setup({
      linked: [
        repository(),
        repository({
          repositoryId: 'r-2',
          projectId: 'p-2',
          repoFullName: 'acme/web',
          githubRepoId: '2',
        }),
      ],
      github: [onGithub(1, 'web'), onGithub(2, 'api')],
    });
    await service.refreshAll();
    expect(rename).not.toHaveBeenCalled();
  });

  it('keeps the name of a repository that left the organization', async () => {
    const { service, rename } = setup({
      github: [onGithub(1, 'elsewhere/api')],
    });
    await service.refreshAll();
    expect(rename).not.toHaveBeenCalled();
  });

  it.each([
    [true, 'hierarchy.repository.archived'],
    [false, 'hierarchy.repository.restored'],
  ])('follows archived=%s from GitHub', async (archived, eventCode) => {
    const { service, linked, audit } = setup({
      linked: [repository({ archived: !archived })],
      github: [onGithub(1, 'api', archived)],
    });
    await service.refreshProject('p-1');
    expect(linked.setArchived).toHaveBeenCalledWith('r-1', archived);
    expect(audit.recordBestEffort).toHaveBeenCalledWith(
      expect.objectContaining({ eventCode }),
    );
  });

  it('changes nothing when GitHub agrees, and asks once a minute at most', async () => {
    const { service, github, rename, audit } = setup({
      github: [onGithub(1, 'api')],
    });
    await service.refreshProject('p-1');
    await service.refreshProject('p-1');
    expect(github.getRepositoryState).toHaveBeenCalledTimes(1);
    expect(rename).not.toHaveBeenCalled();
    expect(audit.recordBestEffort).not.toHaveBeenCalled();
  });

  it('confirms a pipeline that reports the new name, and refuses any other', async () => {
    const { service } = setup({ github: [onGithub(1, 'payments-api')] });
    await service.refreshProject('missing');
    await expect(service.confirmName('p-1', 'acme/payments-api')).resolves.toBe(
      true,
    );
    await expect(service.confirmName('p-1', 'acme/other')).resolves.toBe(false);
  });

  it('keeps working when GitHub does not answer', async () => {
    const { service, github } = setup({});
    github.getRepositoryState.mockRejectedValue(new Error('down'));
    await expect(service.refreshProject('p-1')).resolves.toMatchObject({
      repoFullName: 'acme/api',
    });
    await expect(service.confirmName('p-1', 'acme/new')).resolves.toBe(false);
  });

  it('renames on GitHub first, then here, in the name of the person who asked', async () => {
    const { service, rename, audit, updateRepository } = setup({});
    await service.renameRepository('r-1', 'payments', 'lead-1');
    expect(updateRepository).toHaveBeenCalledWith('t', 'acme/api', {
      name: 'payments',
    });
    expect(rename).toHaveBeenCalledWith({
      from: 'acme/api',
      to: 'acme/payments',
    });
    expect(audit.recordBestEffort).toHaveBeenCalledWith(
      expect.objectContaining({ actorUserId: 'lead-1' }),
    );
  });

  it('changes nothing here when GitHub refuses', async () => {
    const { service, rename, linked, updateRepository } = setup({});
    updateRepository.mockRejectedValue(new Error('refused'));
    await expect(
      service.renameRepository('r-1', 'payments', 'lead-1'),
    ).rejects.toThrow('refused');
    await expect(service.setArchived('r-1', true, 'lead-1')).rejects.toThrow(
      'refused',
    );
    expect(rename).not.toHaveBeenCalled();
    expect(linked.setArchived).not.toHaveBeenCalled();
  });

  it('refuses a name another repository holds, and an archived repository', async () => {
    const taken = setup({
      linked: [
        repository(),
        repository({
          repositoryId: 'r-2',
          repoFullName: 'acme/web',
          githubRepoId: null,
        }),
      ],
    });
    await expect(
      taken.service.renameRepository('r-1', 'web', 'lead-1'),
    ).rejects.toMatchObject({ response: { code: 'REPOSITORY_NAME_TAKEN' } });
    const archived = setup({ linked: [repository({ archived: true })] });
    await expect(
      archived.service.renameRepository('r-1', 'web', 'lead-1'),
    ).rejects.toMatchObject({ response: { code: 'REPOSITORY_ARCHIVED' } });
    expect(taken.updateRepository).not.toHaveBeenCalled();
    expect(archived.updateRepository).not.toHaveBeenCalled();
  });

  it('does not undo its own rename when the GitHub list is still old', async () => {
    const { service, rename } = setup({ github: [onGithub(1, 'api')] });
    await service.renameRepository('r-1', 'payments', 'lead-1');
    await service.refreshAll();
    expect(rename).toHaveBeenCalledTimes(1);
  });
});
