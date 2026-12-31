import {
  appsInOrder,
  mobileAppStatus,
  studioContent,
  waitsForBuild,
} from '../../../../../src/features/checklists/model/qa-mobile-app-rules';
import {
  defaultVerdict,
  signoffEligibility,
  signoffError,
} from '../../../../../src/features/checklists/model/qa-run-rules';
import type { QaMobileApp } from '../../../../../src/shared/api/contracts';

const BUILD = {
  branch: 'uat',
  commitSha: 'new',
  versionName: '1.0.0',
  versionCode: 1,
  assetId: 1,
  sizeBytes: 1,
  publishedAt: '2026-12-01T00:00:00Z',
} as const;
const OLDER = { ...BUILD, commitSha: 'old' };

const app = (overrides: Partial<QaMobileApp> = {}): QaMobileApp => ({
  projectId: 'app',
  repoFullName: 'acme/shop-app',
  commitSha: 'new',
  state: 'ready',
  build: BUILD,
  ...overrides,
});

describe('mobileAppStatus', () => {
  it('says which build is under test', () => {
    expect(mobileAppStatus(app())).toMatchObject({ tone: 'ok', note: null });
    expect(mobileAppStatus(app({ build: OLDER })).note).toContain(
      'has not changed',
    );
  });

  it.each([
    ['building', OLDER, 'A newer build is running'],
    ['building', null, 'The build is running'],
    ['failed', OLDER, 'The newest build did not finish'],
    ['missing', null, 'No APK of this version'],
  ] as const)('%s with %j', (state, build, label) => {
    const status = mobileAppStatus(app({ state, build }));
    expect(status.label).toBe(label);
    expect(status.tone).not.toBe('ok');
    expect(status.downloadLabel).toBe('Download older APK');
  });
});

describe('studioContent', () => {
  it('shows the app only when there is one, and the website first', () => {
    const pick = (hasPage: boolean, hasApps: boolean) =>
      studioContent({ hasPage, hasApps, chosen: null });
    expect(pick(true, false)).toBe('page');
    expect(pick(false, false)).toBe('page');
    expect(pick(false, true)).toBe('apps');
    expect(pick(true, true)).toBe('page');
    expect(
      studioContent({ hasPage: true, hasApps: true, chosen: 'apps' }),
    ).toBe('apps');
  });
});

it('puts the open repository first and waits for unfinished builds', () => {
  const other = app({ projectId: 'other', state: 'building' });
  expect(appsInOrder([other, app()], 'app')[0]?.projectId).toBe('app');
  expect(waitsForBuild([app()])).toBe(false);
  expect(waitsForBuild([app(), other])).toBe(true);
});

describe('an approval that waits for an APK', () => {
  const run = { items: [{ status: 'passed' }] } as Parameters<
    typeof signoffEligibility
  >[0];

  it('refuses only Approved, and says why', () => {
    const entries = signoffEligibility(run, 'Still building.');
    expect(entries.find((entry) => entry.verdict === 'APPROVED')).toEqual({
      verdict: 'APPROVED',
      allowed: false,
      reason: 'Still building.',
    });
    expect(entries.find((entry) => entry.verdict === 'REJECTED')?.allowed).toBe(
      true,
    );
    expect(defaultVerdict(run, 'Still building.')).not.toBe('APPROVED');
    expect(signoffError(run, 'APPROVED', '', 'Still building.')).toBe(
      'Still building.',
    );
    expect(defaultVerdict(run)).toBe('APPROVED');
  });
});
