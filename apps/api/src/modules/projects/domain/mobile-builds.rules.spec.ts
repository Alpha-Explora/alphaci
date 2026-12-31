import {
  detectMobileFramework,
  hasMobileRun,
  isMobileTemplate,
  latestMobileRun,
  MOBILE_WORKFLOW_PATH,
  newestBuilds,
  qaApprovalHold,
  qaBuildOf,
  setupPullRequestBody,
  type MobileRelease,
  type MobileWorkflowRun,
} from './mobile-builds.rules';

const release = (
  tagName: string,
  publishedAt: string | null = '2026-12-01T00:00:00Z',
  assets: MobileRelease['assets'] = [{ id: 7, name: 'app.apk', size: 1024 }],
  commitSha: string | null = null,
): MobileRelease => ({ tagName, commitSha, publishedAt, assets });

const run = (
  overrides: Partial<MobileWorkflowRun> = {},
): MobileWorkflowRun => ({
  headBranch: 'dev',
  headSha: 'c0ffee',
  workflowPath: MOBILE_WORKFLOW_PATH,
  event: 'push',
  status: 'completed',
  conclusion: 'success',
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-01T00:30:00Z',
  ...overrides,
});

describe('qaBuildOf', () => {
  const uat = (commitSha: string | null, code: number) =>
    release(
      `shop-uat-v1.0.0-${String(code)}`,
      `2026-12-0${String(code)}T00:00:00Z`,
      undefined,
      commitSha,
    );
  const uatRun = (overrides: Partial<MobileWorkflowRun> = {}) =>
    run({ headBranch: 'uat', headSha: 'new', ...overrides });

  it('picks the APK of the commit, even when a newer one exists', () => {
    expect(qaBuildOf([uat('old', 1), uat('new', 2)], [], 'old')).toMatchObject({
      state: 'ready',
      build: { versionCode: 1 },
    });
  });

  it.each([
    ['building', uatRun({ status: 'queued', conclusion: null })],
    ['failed', uatRun({ conclusion: 'failure' })],
    ['failed', uatRun({ conclusion: 'cancelled' })],
    ['ready', uatRun()],
    ['missing', uatRun({ headBranch: 'dev' })],
    ['missing', uatRun({ event: 'pull_request' })],
  ])('is %s with the last APK for %j', (state, workflowRun) => {
    expect(qaBuildOf([uat('old', 1)], [workflowRun], 'new')).toMatchObject({
      state,
      build: { versionCode: 1 },
    });
  });

  it('is missing without any APK, or without a uat commit', () => {
    expect(qaBuildOf([], [uatRun()], 'new')).toEqual({
      state: 'missing',
      build: null,
    });
    expect(qaBuildOf([uat(null, 1)], [], null).state).toBe('missing');
  });
});

describe('qaApprovalHold', () => {
  it('names the first app that is not ready', () => {
    const app = (name: string, state: 'ready' | 'building') => ({
      repoFullName: `acme/${name}`,
      state,
    });
    expect(qaApprovalHold([app('a', 'ready')])).toBeNull();
    expect(qaApprovalHold([])).toBeNull();
    expect(qaApprovalHold([app('a', 'ready'), app('b', 'building')])).toBe(
      'The APK of b is still building. Approve once it is ready.',
    );
  });
});

describe('detectMobileFramework', () => {
  it.each([
    [{ expo: '58', 'react-native': '1' }, 'expo'],
    [{ 'react-native': '1' }, 'react-native'],
    [{ react: '19' }, null],
    [{ next: '16', 'react-native': '1' }, null],
  ])('%j -> %s', (dependencies, expected) => {
    expect(detectMobileFramework(JSON.stringify({ dependencies }))).toBe(
      expected,
    );
  });

  it.each([null, '', '{', '{"dependencies":[]}', '{}'])(
    'finds nothing in %j',
    (raw) => {
      expect(detectMobileFramework(raw)).toBeNull();
    },
  );
});

describe('newestBuilds', () => {
  it('keeps the newest APK of each branch', () => {
    const builds = newestBuilds([
      release('shop-dev-v1.0.0-1', '2026-12-01T00:00:00Z'),
      release('shop-dev-v1.1.0-2', '2026-12-03T00:00:00Z'),
      release('shop-main-v1.0.0-3', '2026-12-02T00:00:00Z'),
    ]);

    expect(
      builds.map(({ branch, versionName, versionCode }) => [
        branch,
        versionName,
        versionCode,
      ]),
    ).toEqual([
      ['dev', '1.1.0', 2],
      ['main', '1.0.0', 3],
    ]);
  });

  it('skips drafts, other tags and releases without an APK', () => {
    expect(
      newestBuilds([
        release('shop-dev-v1.0.0-1', null),
        release('v1.0.0'),
        release('shop-test-v1.0.0-1'),
        release('shop-uat-v1.0.0-1', '2026-12-01T00:00:00Z', [
          { id: 1, name: 'notes.txt', size: 1 },
        ]),
      ]),
    ).toEqual([]);
  });
});

describe('latestMobileRun', () => {
  it.each([
    [{ status: 'in_progress', conclusion: null }, 'running', null],
    [{}, 'passed', '2026-12-01T00:30:00Z'],
    [{ conclusion: 'cancelled' }, 'cancelled', '2026-12-01T00:30:00Z'],
    [{ conclusion: 'timed_out' }, 'failed', '2026-12-01T00:30:00Z'],
  ])('%j -> %s', (overrides, status, finishedAt) => {
    expect(latestMobileRun([run(overrides)])).toMatchObject({
      status,
      finishedAt,
    });
  });

  it('ignores pull request runs and other branches', () => {
    expect(
      latestMobileRun([
        run({ event: 'pull_request' }),
        run({ headBranch: 'feature/x' }),
      ]),
    ).toBeNull();
  });

  it('prefers the mobile workflow over a newer run of another one', () => {
    expect(
      latestMobileRun([
        run({ workflowPath: '.github/workflows/lint.yml', headBranch: 'main' }),
        run({ headBranch: 'uat' }),
      ])?.branch,
    ).toBe('uat');
  });
});

describe('mobile templates', () => {
  it('counts a mobile run only once the workflow is on a build branch', () => {
    expect(hasMobileRun([run({ event: 'pull_request' })])).toBe(false);
    expect(hasMobileRun([run({ headBranch: 'alphaci/mobile-builds' })])).toBe(
      false,
    );
    expect(hasMobileRun([run()])).toBe(true);
  });

  it('knows its own templates only', () => {
    expect(isMobileTemplate('expo-service-pipeline')).toBe(true);
    expect(isMobileTemplate('react-native-service-pipeline')).toBe(true);
    expect(isMobileTemplate('node-service-pipeline')).toBe(false);
    expect(isMobileTemplate(null)).toBe(false);
  });

  it('names every setting in the pull request', () => {
    const body = setupPullRequestBody(
      {
        path: 'damayan',
        framework: 'expo',
        problems: ['Commit a lockfile.'],
        settings: ['EXPO_PUBLIC_MAP_KEY'],
        securityChecked: true,
      },
      ['.github/workflows/old.yml'],
    );
    for (const name of [
      'damayan',
      '- [ ] Commit a lockfile.',
      'EXPO_PUBLIC_MAP_KEY',
      'MOBILE_ENV_UAT',
      '.github/workflows/old.yml',
      'ANDROID_APPLICATION_ID',
      'MOBILE_API_URL_UAT',
      'ANDROID_KEYSTORE_BASE64',
      'ANDROID_RELEASE_ENABLED',
    ]) {
      expect(body).toContain(name);
    }
  });
});
