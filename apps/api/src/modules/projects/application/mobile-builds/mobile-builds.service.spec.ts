import { NotFoundException } from '@nestjs/common';

import {
  MOBILE_SETUP_BRANCH,
  MOBILE_WORKFLOW_PATH,
} from '../../domain/mobile-builds.rules';
import { MobileBuildsService } from './mobile-builds.service';

const CALLER = { userId: 'user-1', oauthToken: 'oauth' };
const EXPO = JSON.stringify({ dependencies: { expo: '58' } });
const RELEASE = {
  tagName: 'shop-uat-v1.0.0-201',
  commitSha: 'a'.repeat(40),
  publishedAt: '2026-12-01T00:00:00Z',
  assets: [{ id: 42, name: 'shop.apk', size: 2048 }],
};

function setup(files: Record<string, string | null> = {}) {
  const contents: Record<string, string | null> = {
    'package.json': EXPO,
    ...files,
  };
  const repository = {
    findByIdAndUser: jest.fn().mockResolvedValue({
      id: 'project-1',
      repo_full_name: 'acme/shop',
      service_name: 'shop',
      status: 'connected',
    }),
    findAppRole: jest.fn().mockResolvedValue('member'),
    markMobilePipeline: jest.fn().mockResolvedValue(undefined),
  };
  const github = {
    getRepo: jest.fn().mockResolvedValue({ defaultBranch: 'main' }),
    getFileContent: jest.fn(
      (_t: string, _o: string, _r: string, path: string) =>
        Promise.resolve(contents[path] ?? null),
    ),
    listReleases: jest.fn().mockResolvedValue([]),
    listBranches: jest
      .fn()
      .mockResolvedValue([{ name: 'main' }, { name: 'dev' }]),
    listRepoPaths: jest.fn(() =>
      Promise.resolve({
        read: true,
        paths: Object.keys(contents),
        truncated: false,
      }),
    ),
    readRepoFiles: jest.fn(
      (_t: string, _repo: string, _ref: string, paths: string[]) =>
        Promise.resolve({
          read: true,
          files: Object.fromEntries(
            paths.map((path) => [
              path,
              { exists: path in contents, content: contents[path] ?? null },
            ]),
          ),
        }),
    ),
    getLatestRelease: jest.fn().mockResolvedValue(null),
    listWorkflowRuns: jest.fn().mockResolvedValue([]),
    findOpenPullRequest: jest.fn().mockResolvedValue(null),
    releaseAssetUrl: jest.fn().mockResolvedValue('https://files.example/apk'),
    branchExists: jest.fn((_t: string, _o: string, _r: string, name: string) =>
      Promise.resolve(name === 'dev'),
    ),
    createBranch: jest.fn().mockResolvedValue(undefined),
    setActionsSecretStrict: jest.fn().mockResolvedValue(undefined),
    setActionsVariableStrict: jest.fn().mockResolvedValue(undefined),
    commitFilesToNewBranch: jest
      .fn()
      .mockResolvedValue({ committed: true, commitSha: 'abc' }),
    createPullRequest: jest.fn().mockResolvedValue({ number: 12 }),
  };
  const tokens = { installationFirst: jest.fn().mockResolvedValue('tok') };
  const provisioning = {
    buildWorkflowYaml: jest.fn().mockResolvedValue({
      generatedYaml:
        'vars.MOBILE_APP_PATH uses: x/mobile-release-publish.yml@internal-v1',
    }),
  };
  const ci = {
    issueProjectToken: jest.fn().mockResolvedValue({ token: 'ci-token' }),
  };
  const advisories = { blockingPackages: jest.fn().mockResolvedValue([]) };
  const service = new MobileBuildsService(
    repository as never,
    tokens as never,
    provisioning as never,
    github as never,
    ci,
    advisories,
  );
  return { service, repository, github, tokens, provisioning, advisories };
}

const code = (value: string) => ({
  response: expect.objectContaining({ code: value }) as unknown,
});

describe('MobileBuildsService.list', () => {
  it('lists what each app must change, and other mobile workflows', async () => {
    const { service } = setup({
      'app.config.ts': "package: 'com.x'",
      '.github/workflows/old.yml': 'on: [push]\nrun: npx expo export',
    });

    const { apps, otherWorkflows } = await service.list('project-1', CALLER);

    expect(apps).toHaveLength(1);
    expect(apps[0]?.problems[0]).toContain('ALPHACI_APPLICATION_ID');
    expect(otherWorkflows).toEqual(['.github/workflows/old.yml']);
  });

  it('asks GitHub nothing about a project with a web or API pipeline', async () => {
    const { service, repository, github } = setup();
    repository.findByIdAndUser.mockResolvedValue({
      id: 'project-1',
      repo_full_name: 'acme/shop',
      service_name: 'shop',
      status: 'provisioned',
      template_id: 'fe-nextjs',
    });

    await expect(service.list('project-1', CALLER)).resolves.toMatchObject({
      framework: null,
    });
    expect(github.listRepoPaths).not.toHaveBeenCalled();
    expect(github.listReleases).not.toHaveBeenCalled();
  });

  it('stays on the open pull request while its own checks run', async () => {
    const { service, github } = setup();
    github.findOpenPullRequest.mockResolvedValue({ number: 5 });
    github.listWorkflowRuns.mockResolvedValue([
      {
        workflowPath: MOBILE_WORKFLOW_PATH,
        headBranch: MOBILE_SETUP_BRANCH,
        event: 'pull_request',
      },
    ]);

    await expect(service.list('project-1', CALLER)).resolves.toMatchObject({
      setup: 'pull_request_open',
    });
  });

  it('is 404 for a project the caller cannot see, before any GitHub call', async () => {
    const { service, repository, github } = setup();
    repository.findByIdAndUser.mockResolvedValue(null);

    await expect(service.list('project-1', CALLER)).rejects.toThrow(
      NotFoundException,
    );
    expect(github.getRepo).not.toHaveBeenCalled();
  });

  it('asks for GitHub access when no token is available', async () => {
    const { service, tokens } = setup();
    tokens.installationFirst.mockResolvedValue(null);

    await expect(service.list('project-1', CALLER)).rejects.toMatchObject(
      code('GITHUB_ACCESS_REQUIRED'),
    );
  });

  it('stops at package.json for a repository that is not a mobile app', async () => {
    const { service, github } = setup({ 'package.json': '{}' });

    await expect(service.list('project-1', CALLER)).resolves.toMatchObject({
      framework: null,
      builds: [],
    });
    expect(github.listReleases).not.toHaveBeenCalled();
  });

  it.each([
    ['member', true],
    ['admin', true],
    ['qa', false],
    ['lead', false],
  ])('lets %s set up builds: %s', async (role, canSetUp) => {
    const { service, repository } = setup();
    repository.findAppRole.mockResolvedValue(role);

    await expect(service.list('project-1', CALLER)).resolves.toMatchObject({
      framework: 'expo',
      setup: 'missing',
      canSetUp,
    });
  });

  it('shows the setup pull request, then ready once the workflow is on dev', async () => {
    const waiting = setup();
    waiting.github.findOpenPullRequest.mockResolvedValue({ number: 5 });
    await expect(
      waiting.service.list('project-1', CALLER),
    ).resolves.toMatchObject({
      setup: 'pull_request_open',
      setupPullRequestNumber: 5,
    });

    const merged = setup({ [MOBILE_WORKFLOW_PATH]: 'name: x' });
    await expect(
      merged.service.list('project-1', CALLER),
    ).resolves.toMatchObject({ setup: 'ready', setupPullRequestNumber: null });
  });

  it('includes the latest release when it is older than the first page', async () => {
    const { service, github } = setup();
    github.getLatestRelease.mockResolvedValue({
      ...RELEASE,
      tagName: 'shop-main-v1.0.0-100',
    });

    const { builds, setup: state } = await service.list('project-1', CALLER);

    expect(state).toBe('ready');
    expect(builds.map((build) => build.branch)).toEqual(['main']);
  });

  it('reads GitHub once for repeated views, and checks access every time', async () => {
    const { service, repository, github } = setup();

    await service.list('project-1', CALLER);
    await service.list('project-1', { ...CALLER, userId: 'user-2' });

    expect(github.getRepo).toHaveBeenCalledTimes(1);
    expect(repository.findByIdAndUser).toHaveBeenCalledTimes(2);
  });
});

describe('MobileBuildsService package check', () => {
  const LOCKFILE = JSON.stringify({
    packages: {
      '': { dependencies: { expo: '58' } },
      'node_modules/expo': {
        version: '58.0.0',
        resolved: 'https://registry.npmjs.org/expo.tgz',
        optionalDependencies: { 'only-linux': '1' },
      },
    },
  });

  it('reports a broken lockfile and packages the security check fails on', async () => {
    const { service, advisories } = setup({ 'package-lock.json': LOCKFILE });
    advisories.blockingPackages.mockResolvedValue(['tar', 'image-size']);

    const [app] = (await service.list('project-1', CALLER)).apps;

    expect(advisories.blockingPackages).toHaveBeenCalledWith({
      expo: ['58.0.0'],
    });
    expect(app?.problems.join('\n')).toContain('only-linux');
    expect(app?.problems.join('\n')).toContain('tar, image-size');
    expect(app?.securityChecked).toBe(true);
  });

  it('says when npm could not be asked, and adds no problem for it', async () => {
    const { service, advisories } = setup({ 'package-lock.json': LOCKFILE });
    advisories.blockingPackages.mockResolvedValue(null);

    const [app] = (await service.list('project-1', CALLER)).apps;

    expect(app?.securityChecked).toBe(false);
    expect(app?.problems.join()).not.toContain('security');
  });
});

describe('MobileBuildsService source branch', () => {
  function branches(trees: Record<string, string[]>) {
    const fixture = setup({ 'src/pakipark/package.json': EXPO });
    fixture.github.branchExists.mockResolvedValue(false);
    fixture.github.listBranches.mockResolvedValue(
      [...Object.keys(trees), MOBILE_SETUP_BRANCH].map((name) => ({ name })),
    );
    fixture.github.listRepoPaths.mockImplementation(((
      _token: string,
      _repo: string,
      ref: string,
    ) =>
      Promise.resolve({
        read: true,
        paths: trees[ref] ?? [],
        truncated: false,
      })) as never);
    return fixture;
  }

  it('starts at the default branch and offers the others', async () => {
    const { service } = branches({
      feature: [],
      main: ['package.json'],
      test: ['package.json', 'src/pakipark/package.json'],
    });

    const first = await service.list('project-1', CALLER);
    expect(first).toMatchObject({
      sourceBranch: 'main',
      branches: ['main', 'feature', 'test'],
    });
    expect(first.apps.map((app) => app.path)).toEqual(['.']);

    const chosen = await service.list('project-1', CALLER, 'test');
    expect(chosen.sourceBranch).toBe('test');
    expect(chosen.apps.map((app) => app.path)).toEqual(['.', 'src/pakipark']);
  });

  it('looks on likely branches when the default one has no app', async () => {
    const { service } = branches({
      main: ['README.md'],
      zzz: [],
      develop: ['package.json'],
    });
    await expect(service.list('project-1', CALLER)).resolves.toMatchObject({
      framework: 'expo',
      sourceBranch: 'develop',
    });
  });

  it('keeps the choice open on a branch without an app, and refuses to set it up', async () => {
    const { service, github } = branches({
      main: ['package.json'],
      docs: ['README.md'],
    });
    await expect(
      service.list('project-1', CALLER, 'docs'),
    ).resolves.toMatchObject({
      framework: null,
      sourceBranch: 'docs',
      branches: ['main', 'docs'],
    });
    await expect(
      service.setUp('project-1', CALLER, { sourceBranch: 'docs' }),
    ).rejects.toMatchObject(code('NOT_A_MOBILE_APP'));
    await expect(
      service.list('project-1', CALLER, 'gone'),
    ).rejects.toMatchObject(code('BRANCH_NOT_FOUND'));
    expect(github.createBranch).not.toHaveBeenCalled();
  });

  it('creates dev and uat from the chosen branch', async () => {
    const { service, github } = branches({
      main: ['package.json'],
      test: ['src/pakipark/package.json'],
    });

    await service.setUp('project-1', CALLER, {
      appPath: 'src/pakipark',
      sourceBranch: 'test',
    });

    expect(github.createBranch.mock.calls).toEqual([
      ['tok', 'acme', 'shop', 'dev', 'test'],
      ['tok', 'acme', 'shop', 'uat', 'test'],
    ]);
  });

  it('offers no choice once dev exists', async () => {
    const { service, github } = setup();
    await expect(service.list('project-1', CALLER)).resolves.toMatchObject({
      sourceBranch: 'dev',
      branches: [],
    });
    expect(github.listBranches).not.toHaveBeenCalled();
  });
});

describe('MobileBuildsService.downloadLink', () => {
  it('returns the temporary link of a listed build', async () => {
    const { service, github } = setup();
    github.listReleases.mockResolvedValue([RELEASE]);

    await expect(
      service.downloadLink('project-1', 42, CALLER),
    ).resolves.toEqual({ url: 'https://files.example/apk' });
    expect(github.releaseAssetUrl).toHaveBeenCalledWith('tok', 'acme/shop', 42);
  });

  it('returns an earlier build, which a QA run may still test', async () => {
    const { service, github } = setup();
    github.listReleases.mockResolvedValue([
      { ...RELEASE, publishedAt: '2026-12-05T00:00:00Z' },
      {
        ...RELEASE,
        tagName: 'shop-uat-v1.0.0-101',
        assets: [{ id: 41, name: 'shop.apk', size: 2048 }],
      },
    ]);

    await expect(
      service.downloadLink('project-1', 41, CALLER),
    ).resolves.toEqual({ url: 'https://files.example/apk' });
  });

  it('refuses a file that is not one of the listed builds', async () => {
    const { service, github } = setup();
    github.listReleases.mockResolvedValue([RELEASE]);

    await expect(
      service.downloadLink('project-1', 99, CALLER),
    ).rejects.toMatchObject(code('MOBILE_BUILD_NOT_FOUND'));
    expect(github.releaseAssetUrl).not.toHaveBeenCalled();
  });
});

describe('MobileBuildsService.setUp', () => {
  it('builds the chosen app of a repository with several', async () => {
    const several = {
      'package.json': null,
      'damayan/package.json': EXPO,
      'hope-card/package.json': EXPO,
    };
    const { service, github } = setup(several);

    await expect(service.setUp('project-1', CALLER)).rejects.toMatchObject(
      code('MOBILE_APP_NOT_FOUND'),
    );
    await expect(
      service.setUp('project-1', CALLER, { appPath: 'other' }),
    ).rejects.toMatchObject(code('MOBILE_APP_NOT_FOUND'));
    expect(github.setActionsSecretStrict).not.toHaveBeenCalled();

    await service.setUp('project-1', CALLER, { appPath: 'hope-card' });
    expect(github.setActionsVariableStrict).toHaveBeenCalledWith(
      'tok',
      'acme',
      'shop',
      'MOBILE_APP_PATH',
      'hope-card',
    );
  });

  it('creates its branch, and builds on one left from a closed pull request', async () => {
    const first = setup();
    await first.service.setUp('project-1', CALLER);
    expect(first.github.commitFilesToNewBranch).toHaveBeenCalledWith(
      'tok',
      'acme/shop',
      expect.objectContaining({ fromBranch: 'dev', replaceExisting: false }),
    );

    const again = setup();
    again.repository.findByIdAndUser.mockResolvedValue({
      id: 'project-1',
      repo_full_name: 'acme/shop',
      service_name: 'shop',
      status: 'provisioned',
      template_id: 'expo-service-pipeline',
    });
    again.github.branchExists.mockResolvedValue(true);
    await again.service.setUp('project-1', CALLER);
    expect(again.github.commitFilesToNewBranch).toHaveBeenCalledWith(
      'tok',
      'acme/shop',
      expect.objectContaining({
        fromBranch: MOBILE_SETUP_BRANCH,
        replaceExisting: true,
      }),
    );
  });

  it('adds the workflow through a pull request into dev', async () => {
    const { service, repository, github } = setup();

    await expect(service.setUp('project-1', CALLER)).resolves.toEqual({
      pullRequestNumber: 12,
    });

    expect(github.createBranch).toHaveBeenCalledTimes(1);
    expect(github.createBranch).toHaveBeenCalledWith(
      'tok',
      'acme',
      'shop',
      'uat',
      'main',
    );
    expect(
      github.setActionsSecretStrict.mock.calls.map((call) => call[3] as string),
    ).toEqual([
      'CI_TOKEN',
      'ALPHACI_TOKEN',
      'ALPHACI_REPORT_URL',
      'ALPHACI_API_URL',
    ]);
    expect(github.commitFilesToNewBranch).toHaveBeenCalledWith(
      'tok',
      'acme/shop',
      expect.objectContaining({
        fromBranch: 'dev',
        newBranch: MOBILE_SETUP_BRANCH,
      }),
    );
    expect(repository.markMobilePipeline).toHaveBeenCalledWith('project-1', {
      templateId: 'expo-service-pipeline',
      projectTypeId: 'expo',
      workflowPath: MOBILE_WORKFLOW_PATH,
      commitSha: 'abc',
    });
    expect(github.createPullRequest).toHaveBeenCalledWith(
      'tok',
      'acme',
      'shop',
      expect.objectContaining({ head: MOBILE_SETUP_BRANCH, base: 'dev' }),
    );
  });

  it('returns the open setup pull request instead of making another', async () => {
    const { service, github } = setup();
    github.findOpenPullRequest.mockResolvedValue({ number: 5 });

    await expect(service.setUp('project-1', CALLER)).resolves.toEqual({
      pullRequestNumber: 5,
    });
    expect(github.commitFilesToNewBranch).not.toHaveBeenCalled();
  });

  type Fixture = ReturnType<typeof setup>;
  it.each<[string, (fixture: Fixture) => void]>([
    [
      'MOBILE_SETUP_ROLE_FORBIDDEN',
      ({ repository }) => repository.findAppRole.mockResolvedValue('qa'),
    ],
    [
      'NOT_A_MOBILE_APP',
      ({ github }) =>
        github.listRepoPaths.mockResolvedValue({
          read: true,
          paths: [],
          truncated: false,
        }),
    ],
    [
      'MOBILE_BUILDS_ALREADY_SET_UP',
      ({ github }) => github.listReleases.mockResolvedValue([RELEASE]),
    ],
    [
      'PIPELINE_ALREADY_SET_UP',
      ({ repository }) =>
        repository.findByIdAndUser.mockResolvedValue({
          id: 'project-1',
          repo_full_name: 'acme/shop',
          service_name: 'shop',
          status: 'provisioned',
        }),
    ],
    [
      'MOBILE_TEMPLATES_MISSING',
      ({ provisioning }) =>
        provisioning.buildWorkflowYaml.mockResolvedValue({
          generatedYaml: 'uses: x/node.yml@v1',
        }),
    ],
  ])('refuses with %s and changes nothing', async (expected, arrange) => {
    const fixture = setup();
    arrange(fixture);

    await expect(
      fixture.service.setUp('project-1', CALLER),
    ).rejects.toMatchObject(code(expected));

    expect(fixture.github.createBranch).not.toHaveBeenCalled();
    expect(fixture.github.setActionsSecretStrict).not.toHaveBeenCalled();
    expect(fixture.github.commitFilesToNewBranch).not.toHaveBeenCalled();
    expect(fixture.repository.markMobilePipeline).not.toHaveBeenCalled();
  });

  it('leaves the project unmarked when GitHub refuses the commit', async () => {
    const { service, repository, github } = setup();
    github.commitFilesToNewBranch.mockResolvedValue({
      committed: false,
      message: 'protected',
    });

    await expect(service.setUp('project-1', CALLER)).rejects.toThrow(
      'GitHub refused the workflow commit: protected',
    );
    expect(repository.markMobilePipeline).not.toHaveBeenCalled();
  });
});
