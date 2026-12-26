import { BadGatewayException, ConflictException } from '@nestjs/common';

import { RepositoryImportService } from './repository-import.service';

const caller = { userId: 'user-1', login: 'lloyd' };

function repository(name: string, overrides: Record<string, unknown> = {}) {
  return {
    fullName: `Alpha-Explora/${name}`,
    name,
    private: true,
    archived: false,
    empty: false,
    language: 'TypeScript',
    defaultBranch: 'main',
    htmlUrl: `https://github.com/Alpha-Explora/${name}`,
    pushedAt: '2026-07-06T00:00:00Z',
    ...overrides,
  };
}

describe('RepositoryImportService', () => {
  const github = {
    getEnforcedOrg: jest.fn(),
    getOrganizationProvisioningContextByLogin: jest.fn(),
    getInstallationAccessTokenForUser: jest.fn(),
    listInstallationRepositories: jest.fn(),
    canUserReadRepo: jest.fn(),
  };
  const projectsRepository = {
    findAppRole: jest.fn(),
    findTrackedRepoFullNames: jest.fn(),
  };
  const provisioning = { connectRepositories: jest.fn() };
  const service = new RepositoryImportService(
    github as never,
    projectsRepository as never,
    provisioning as never,
  );

  beforeEach(() => {
    jest.resetAllMocks();
    github.getEnforcedOrg.mockReturnValue('Alpha-Explora');
    github.getOrganizationProvisioningContextByLogin.mockResolvedValue({
      accessToken: 'app-token',
      ownerLogin: 'Alpha-Explora',
    });
    github.listInstallationRepositories.mockResolvedValue({
      truncated: false,
      repositories: [
        repository('pakiapps-be'),
        repository('payroll'),
        repository('site', { private: false }),
        repository('old', { archived: true }),
      ],
    });
    github.canUserReadRepo.mockImplementation((_token: string, name: string) =>
      Promise.resolve(!name.endsWith('payroll')),
    );
    projectsRepository.findAppRole.mockResolvedValue('admin');
    projectsRepository.findTrackedRepoFullNames.mockResolvedValue(new Set());
    provisioning.connectRepositories.mockResolvedValue({
      deliveryProjectId: 'dp-1',
      items: [
        {
          repoFullName: 'Alpha-Explora/pakiapps-be',
          projectId: 'p-1',
          error: null,
        },
      ],
    });
  });

  it("lists the organization's repositories the caller can open, without archived ones", async () => {
    projectsRepository.findTrackedRepoFullNames.mockResolvedValue(
      new Set(['alpha-explora/site']),
    );

    const response = await service.listRepositories(caller);

    expect(response.owner).toBe('Alpha-Explora');
    expect(response.items.map((item) => [item.name, item.tracked])).toEqual([
      ['pakiapps-be', false],
      ['site', true],
    ]);
    expect(github.canUserReadRepo).toHaveBeenCalledTimes(2);
  });

  it('fails when GitHub cannot confirm access, and never lists the repository', async () => {
    github.canUserReadRepo.mockRejectedValue(new BadGatewayException('down'));

    await expect(service.listRepositories(caller)).rejects.toThrow('down');
  });

  it.each(['lead', 'member'])('lists repositories for a %s', async (role) => {
    projectsRepository.findAppRole.mockResolvedValue(role);

    const response = await service.listRepositories(caller);

    expect(response.items).toHaveLength(2);
  });

  it('refuses a role that cannot add repositories before asking GitHub', async () => {
    projectsRepository.findAppRole.mockResolvedValue('qa');

    await expect(service.listRepositories(caller)).rejects.toMatchObject({
      response: { code: 'REPOSITORY_IMPORT_FORBIDDEN' },
    });
    expect(github.listInstallationRepositories).not.toHaveBeenCalled();
  });

  it('uses the linked installation without an enforced organization, and asks for one when there is none', async () => {
    github.getEnforcedOrg.mockReturnValue('');
    github.getInstallationAccessTokenForUser
      .mockResolvedValueOnce('user-installation')
      .mockResolvedValueOnce(null);

    await service.listRepositories(caller);
    expect(github.listInstallationRepositories).toHaveBeenCalledWith(
      'user-installation',
    );
    await expect(service.listRepositories(caller)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('adds what it can and says why the others were not added', async () => {
    projectsRepository.findTrackedRepoFullNames.mockResolvedValue(
      new Set(['alpha-explora/site']),
    );

    const response = await service.importRepositories(caller, {
      repoFullNames: [
        'Alpha-Explora/pakiapps-be',
        'Alpha-Explora/payroll',
        'Alpha-Explora/site',
      ],
      projectName: 'PakiApps',
    });

    expect(provisioning.connectRepositories).toHaveBeenCalledWith(
      'user-1',
      expect.objectContaining({
        projectName: 'PakiApps',
        repositories: [
          expect.objectContaining({ fullName: 'Alpha-Explora/pakiapps-be' }),
        ],
      }),
    );
    expect(response.deliveryProjectId).toBe('dp-1');
    expect(response.items.map((item) => item.error)).toEqual([
      null,
      'Your GitHub account cannot open this repository.',
      'This repository is already in AlphaCI.',
    ]);
  });

  it('creates nothing when every repository was refused', async () => {
    const response = await service.importRepositories(caller, {
      repoFullNames: ['Alpha-Explora/payroll'],
      projectName: 'Payroll',
    });

    expect(provisioning.connectRepositories).not.toHaveBeenCalled();
    expect(response.deliveryProjectId).toBeNull();
  });
});
