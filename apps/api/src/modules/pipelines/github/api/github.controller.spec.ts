import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { GithubController } from './github.controller.js';
import { GithubService } from '../infrastructure/github.service.js';
import type { Request } from 'express';

const makeRequest = (githubToken?: string) =>
  ({
    session: {
      user: { id: 'user-1' },
      githubAccessToken: githubToken,
    },
  }) as unknown as Request;

const makeGithubService = () =>
  ({
    getAppInstallUrl: jest
      .fn()
      .mockReturnValue('https://github.com/apps/flowci/installations/new'),
    getAppSlug: jest.fn().mockReturnValue('flowci'),
    linkInstallationForUser: jest.fn().mockResolvedValue({
      reposLinked: 3,
      repositorySelection: 'selected',
    }),
    listLinkedRepos: jest.fn().mockResolvedValue(['tone/orders-api']),
    listInstallationAccounts: jest.fn().mockResolvedValue([
      {
        installationId: 123,
        accountLogin: 'tone',
        accountId: 456,
        repositorySelection: 'selected',
        reposLinked: 3,
      },
    ]),
  }) as unknown as GithubService;

describe('GithubController', () => {
  let controller: GithubController;
  let service: GithubService;

  beforeEach(async () => {
    service = makeGithubService();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [GithubController],
      providers: [{ provide: GithubService, useValue: service }],
    })
      .overrideGuard(
        require('#kernel/auth/session-auth.guard.js').SessionAuthGuard,
      )
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get(GithubController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('returns the GitHub App installation URL', () => {
    expect(controller.getAppInstallUrl()).toEqual({
      installUrl: 'https://github.com/apps/flowci/installations/new',
      appSlug: 'flowci',
    });
  });

  it('links a GitHub App installation to the current user', async () => {
    await expect(
      controller.linkInstallation(makeRequest('gho_token'), {
        installationId: 123,
      }),
    ).resolves.toEqual({
      reposLinked: 3,
      repositorySelection: 'selected',
    });
    expect(service.linkInstallationForUser).toHaveBeenCalledWith(
      'user-1',
      123,
      'gho_token',
    );
  });

  it('lists linked repos for the current GitHub App installation', async () => {
    await expect(controller.listLinkedRepos(makeRequest())).resolves.toEqual({
      repos: ['tone/orders-api'],
    });
    expect(service.listLinkedRepos).toHaveBeenCalledWith('user-1');
  });

  it('normalizes installation accounts for the frontend', async () => {
    await expect(
      controller.listInstallationAccounts(makeRequest()),
    ).resolves.toEqual({
      accounts: [
        {
          installationId: 123,
          accountLogin: 'tone',
          accountId: 456,
          repositorySelection: 'selected',
        },
      ],
    });
    expect(service.listInstallationAccounts).toHaveBeenCalledWith('user-1');
  });

  describe('POST /github/installations', () => {
    it('passes an absent OAuth token through so the service answers 401', async () => {
      await controller.linkInstallation(makeRequest(), { installationId: 1 });
      expect(service.linkInstallationForUser).toHaveBeenCalledWith(
        'user-1',
        1,
        undefined,
      );
    });
  });
});
