import type { ConfigService } from '@nestjs/config';

import type {
  GithubOrganizationInstallation,
  GithubOrganizationPort,
} from '#kernel/ports/github.port';
import type {
  GithubOrganizationsRepository,
  StoredGithubOrganization,
} from '../infrastructure/github-organizations.repository';
import { GithubOrganizationsService } from './github-organizations.service';

const MAIN: StoredGithubOrganization = {
  id: 'main',
  githubId: '1',
  login: 'Alpha-Explora',
  isMain: true,
  access: 'ready',
  checkedAt: null,
  addedAt: '2027-01-04T00:00:00.000Z',
};
const CLIENT: StoredGithubOrganization = {
  ...MAIN,
  id: 'client',
  githubId: '2',
  login: 'Client-A',
  isMain: false,
};
const INSTALLATION: GithubOrganizationInstallation = {
  installationId: 20,
  organizationId: 2,
  login: 'Client-A',
  allRepositories: true,
  suspended: false,
};

function build(
  stored: StoredGithubOrganization[] = [MAIN],
  installation: GithubOrganizationInstallation | null = INSTALLATION,
) {
  const repository = {
    list: jest.fn().mockResolvedValue(stored),
    find: jest.fn((id: string) =>
      Promise.resolve(stored.find((item) => item.id === id) ?? null),
    ),
    add: jest.fn().mockResolvedValue(CLIENT),
    saveAccess: jest.fn().mockResolvedValue(CLIENT),
    setMain: jest.fn().mockResolvedValue(undefined),
    remove: jest.fn().mockResolvedValue(true),
  };
  const readOrganizationInstallation = jest
    .fn()
    .mockResolvedValue(installation);
  const recordAlwaysOn = jest.fn().mockResolvedValue(undefined);
  const service = new GithubOrganizationsService(
    repository as unknown as GithubOrganizationsRepository,
    {
      getEnforcedOrg: () => 'alpha-explora',
      readOrganizationInstallation,
    } as unknown as GithubOrganizationPort,
    { recordAlwaysOn },
    {
      getOrThrow: () => ({ github: { appSlug: 'alphaci' } }),
    } as unknown as ConfigService,
  );
  return { service, repository, readOrganizationInstallation, recordAlwaysOn };
}

describe('GithubOrganizationsService', () => {
  it('lists without asking GitHub, and keeps the GitHub id to itself', async () => {
    const { service, repository, readOrganizationInstallation } = build();

    const { items, installUrl } = await service.list();

    expect(items).toHaveLength(1);
    expect(items[0]).not.toHaveProperty('githubId');
    expect(installUrl).toBe(
      'https://github.com/apps/alphaci/installations/new',
    );
    expect(repository.setMain).not.toHaveBeenCalled();
    expect(readOrganizationInstallation).not.toHaveBeenCalled();
  });

  it('saves the main organization from the server settings, even when GitHub is down', async () => {
    const { service, repository, readOrganizationInstallation } = build([]);
    readOrganizationInstallation.mockRejectedValue(new Error('offline'));

    await service.list();

    expect(repository.setMain).toHaveBeenCalledWith({
      githubId: null,
      login: 'alpha-explora',
      installationId: null,
      access: 'unchecked',
    });
  });

  it('adds an organization GitHub confirms, and records who did it', async () => {
    const { service, repository, recordAlwaysOn } = build();

    await expect(service.add('admin-1', 'client-a')).resolves.toMatchObject({
      login: 'Client-A',
    });

    expect(repository.add).toHaveBeenCalledWith(
      { githubId: 2, login: 'Client-A', installationId: 20, access: 'ready' },
      'admin-1',
    );
    expect(recordAlwaysOn).toHaveBeenCalledWith(
      expect.objectContaining({
        actorUserId: 'admin-1',
        eventCode: 'admin.github_organization.added',
      }),
    );
  });

  it.each([
    [{ allRepositories: false }, 'selected_repositories'],
    [{ suspended: true }, 'suspended'],
  ])('saves limited access %j as %s', async (change, access) => {
    const { service, repository } = build([MAIN], {
      ...INSTALLATION,
      ...change,
    });

    await service.add('admin-1', 'client-a');

    expect(repository.add).toHaveBeenCalledWith(
      expect.objectContaining({ access }),
      'admin-1',
    );
  });

  it('refuses an organization without the GitHub App', async () => {
    const { service, repository } = build([MAIN], null);

    await expect(service.add('admin-1', 'client-a')).rejects.toMatchObject({
      response: { code: 'GITHUB_APP_NOT_INSTALLED' },
    });
    expect(repository.add).not.toHaveBeenCalled();
  });

  it('refuses an organization twice, also under a new name', async () => {
    const { service, repository } = build([MAIN, CLIENT]);
    const twice = { response: { code: 'GITHUB_ORGANIZATION_ALREADY_ADDED' } };

    await expect(service.add('admin-1', 'CLIENT-A')).rejects.toMatchObject(
      twice,
    );
    repository.add.mockResolvedValue(null);
    await expect(service.add('admin-1', 'client-new')).rejects.toMatchObject(
      twice,
    );
  });

  it('marks an organization that lost the GitHub App, and keeps it', async () => {
    const { service, repository } = build([MAIN, CLIENT], null);

    await service.check('client');

    expect(repository.saveAccess).toHaveBeenCalledWith('client', {
      githubId: null,
      login: 'Client-A',
      installationId: null,
      access: 'not_installed',
    });
    expect(repository.remove).not.toHaveBeenCalled();
  });

  it('does not trust another organization that took the same name', async () => {
    const { service, repository } = build([MAIN, CLIENT], {
      ...INSTALLATION,
      organizationId: 99,
    });

    await expect(service.check('client')).rejects.toMatchObject({
      response: { code: 'GITHUB_ORGANIZATION_REPLACED' },
    });
    expect(repository.saveAccess).toHaveBeenCalledWith(
      'client',
      expect.objectContaining({ access: 'not_installed' }),
    );
  });

  it('leaves the saved access alone when GitHub does not answer', async () => {
    const { service, repository, readOrganizationInstallation } = build([
      MAIN,
      CLIENT,
    ]);
    readOrganizationInstallation.mockRejectedValue(new Error('offline'));

    await expect(service.check('client')).rejects.toThrow('offline');
    expect(repository.saveAccess).not.toHaveBeenCalled();
  });

  it('removes an added organization and never the main one', async () => {
    const { service, repository } = build([MAIN, CLIENT]);

    await service.remove('admin-1', 'client');
    expect(repository.remove).toHaveBeenCalledWith('client');
    await expect(service.remove('admin-1', 'main')).rejects.toMatchObject({
      response: { code: 'GITHUB_ORGANIZATION_IS_MAIN' },
    });
    await expect(service.remove('admin-1', 'gone')).rejects.toMatchObject({
      response: { code: 'GITHUB_ORGANIZATION_NOT_FOUND' },
    });
    expect(repository.remove).toHaveBeenCalledTimes(1);
  });
});
