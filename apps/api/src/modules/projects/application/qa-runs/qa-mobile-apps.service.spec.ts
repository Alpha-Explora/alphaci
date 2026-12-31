import type { QaRunActorContext } from './qa-runs.contracts';
import { QaMobileAppsService } from './qa-mobile-apps.service';

const RUN_SHA = 'a'.repeat(40);
const OLD_SHA = 'b'.repeat(40);
const APP = {
  projectId: 'app',
  name: 'shop-app',
  repoFullName: 'acme/shop-app',
};
const WEB = {
  projectId: 'web',
  name: 'shop-web',
  repoFullName: 'acme/shop-web',
};
const ACTOR: QaRunActorContext = {
  userId: 'qa-1',
  userLogin: 'qa',
  userName: undefined,
  oauthToken: null,
};

const release = (commitSha: string | null, versionCode: number) => ({
  tagName: `shop-app-uat-v1.0.0-${String(versionCode)}`,
  commitSha,
  publishedAt: `2026-12-0${String(versionCode)}T00:00:00Z`,
  assets: [{ id: versionCode, name: 'app.apk', size: 1024 }],
});

const run = (status: string, conclusion: string | null) => ({
  headBranch: 'uat',
  headSha: RUN_SHA,
  workflowPath: '.github/workflows/alphaci-mobile.yml',
  event: 'push',
  status,
  conclusion,
  createdAt: '2026-12-02T00:00:00Z',
  updatedAt: '2026-12-02T01:00:00Z',
});

function setup(options: { enabled?: boolean; candidates?: unknown[] } = {}) {
  const github = {
    listReleases: jest.fn().mockResolvedValue([release(RUN_SHA, 2)]),
    listWorkflowRuns: jest.fn().mockResolvedValue([]),
  };
  const projects = {
    listMobileCandidates: jest
      .fn()
      .mockResolvedValue(
        options.candidates ?? [
          { id: 'app', template_id: 'expo-service-pipeline' },
        ],
      ),
  };
  const heads = {
    resolveReadToken: jest.fn().mockResolvedValue('token'),
    readHeads: jest
      .fn()
      .mockResolvedValue([{ kind: 'ok', repository: APP, sha: RUN_SHA }]),
  };
  const projectRuns = {
    listCoverageByRunIds: jest
      .fn()
      .mockResolvedValue(
        new Map([['run-1', [{ project_id: 'app', head_sha: RUN_SHA }]]]),
      ),
  };
  const service = new QaMobileAppsService(
    projects as never,
    {
      requireProject: jest.fn().mockResolvedValue({ repositories: [WEB, APP] }),
    } as never,
    projectRuns as never,
    heads as never,
    github,
    {
      deployment: () =>
        new Set(options.enabled === false ? [] : ['projects.mobile-builds']),
    },
  );
  const hold = () =>
    service.approvalHold(
      [WEB, APP],
      [
        { project_id: 'web', head_sha: OLD_SHA },
        { project_id: 'app', head_sha: RUN_SHA },
      ],
      ACTOR,
    );
  return { service, github, projects, heads, projectRuns, hold };
}

describe('QaMobileAppsService', () => {
  it('lists the APK of the commit under test, and only for mobile apps', async () => {
    const { service, github } = setup();

    const { apps, approvalHold } = await service.list('dp-1', ACTOR);

    expect(apps).toMatchObject([
      {
        projectId: 'app',
        state: 'ready',
        commitSha: RUN_SHA,
        build: { assetId: 2 },
      },
    ]);
    expect(approvalHold).toBeNull();
    expect(github.listReleases).toHaveBeenCalledTimes(1);
  });

  it('compares with the commit of the run when one is given', async () => {
    const { service, heads, projectRuns } = setup();

    await service.list('dp-1', ACTOR, 'run-1');

    expect(projectRuns.listCoverageByRunIds).toHaveBeenCalledWith(['run-1']);
    expect(heads.readHeads).not.toHaveBeenCalled();
  });

  it('keeps what GitHub answered for the page, and reads it again to approve', async () => {
    const { service, github, hold } = setup();

    await service.list('dp-1', ACTOR);
    await service.list('dp-1', ACTOR);
    expect(github.listReleases).toHaveBeenCalledTimes(1);
    await hold();
    expect(github.listReleases).toHaveBeenCalledTimes(2);
  });

  it('allows approval when the APK matches', async () => {
    await expect(setup().hold()).resolves.toBeNull();
  });

  it.each([
    ['is still building', run('in_progress', null)],
    ['did not finish', run('completed', 'failure')],
  ])('holds approval while the new build %s', async (text, workflowRun) => {
    const { github, hold } = setup();
    github.listReleases.mockResolvedValue([release(OLD_SHA, 1)]);
    github.listWorkflowRuns.mockResolvedValue([workflowRun]);

    await expect(hold()).resolves.toContain(text);
  });

  it('holds approval when nothing was built from the commit', async () => {
    const { github, hold } = setup();
    github.listReleases.mockResolvedValue([release(OLD_SHA, 1)]);

    await expect(hold()).resolves.toContain('shop-app has no APK');
  });

  it('accepts the last APK when the run had nothing to build', async () => {
    const { github, hold } = setup();
    github.listReleases.mockResolvedValue([release(OLD_SHA, 1)]);
    github.listWorkflowRuns.mockResolvedValue([run('completed', 'success')]);

    await expect(hold()).resolves.toBeNull();
  });

  it('asks to try again when the builds of a mobile app cannot be read', async () => {
    const { github, hold } = setup();
    github.listReleases.mockRejectedValue(new Error('down'));

    await expect(hold()).rejects.toMatchObject({
      response: { code: 'QA_MOBILE_BUILDS_UNREADABLE' },
    });
  });

  it('never holds a repository that is not known to be mobile', async () => {
    const { github, hold } = setup({
      candidates: [{ id: 'web', template_id: null }],
    });
    github.listReleases.mockResolvedValue([]);
    await expect(hold()).resolves.toBeNull();
    github.listReleases.mockRejectedValue(new Error('down'));
    await expect(hold()).resolves.toBeNull();
  });

  it('reads nothing for web projects, or while mobile builds are off', async () => {
    const web = setup({ candidates: [] });
    await expect(web.hold()).resolves.toBeNull();
    expect(web.github.listReleases).not.toHaveBeenCalled();

    const off = setup({ enabled: false });
    await expect(off.hold()).resolves.toBeNull();
    expect(off.projects.listMobileCandidates).not.toHaveBeenCalled();
  });
});
