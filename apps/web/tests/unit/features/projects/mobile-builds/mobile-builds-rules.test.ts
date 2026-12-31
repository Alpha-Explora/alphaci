import {
  isMobileTemplate,
  latestRunLabel,
  latestRunTone,
  mobileBuildRows,
  sizeLabel,
  versionLabel,
} from '../../../../../src/features/projects/mobile-builds/model/mobile-builds-rules';
import type {
  MobileBuild,
  MobileBuildRun,
} from '../../../../../src/shared/api/contracts';

const build: MobileBuild = {
  branch: 'uat',
  commitSha: null,
  versionName: '1.0.0',
  versionCode: 201,
  assetId: 42,
  sizeBytes: 73 * 1_048_576,
  publishedAt: '2026-12-01T00:00:00Z',
};

const run = (status: MobileBuildRun['status']): MobileBuildRun => ({
  branch: 'dev',
  status,
  startedAt: '2026-12-01T00:00:00Z',
  finishedAt: null,
});

describe('mobile build rules', () => {
  it.each([
    ['member', ['dev', 'uat', 'main']],
    ['qa', ['uat', 'dev', 'main']],
    ['lead', ['uat', 'dev', 'main']],
    [null, ['uat', 'dev', 'main']],
  ] as const)('orders environments for %s', (role, order) => {
    expect(mobileBuildRows([build], role).map((row) => row.branch)).toEqual(
      order,
    );
  });

  it('keeps every environment and fills in the ones with a build', () => {
    const rows = mobileBuildRows([build], 'qa');
    expect(rows.map((row) => row.build?.assetId ?? null)).toEqual([
      42,
      null,
      null,
    ]);
    expect(rows.map((row) => row.playTrack)).toEqual([
      'Closed testing',
      'Internal testing',
      'Production',
    ]);
  });

  it('labels versions and sizes', () => {
    expect(versionLabel(build)).toBe('1.0.0 (201)');
    expect(sizeLabel(build.sizeBytes)).toBe('73 MB');
    expect(sizeLabel(10)).toBe('1 MB');
  });

  it.each([
    ['running', 'Pipeline running on dev', 'pending'],
    ['passed', 'Latest pipeline passed on dev', 'ok'],
    ['failed', 'Latest pipeline failed on dev', 'danger'],
    ['cancelled', 'Latest pipeline cancelled on dev', 'idle'],
  ] as const)('describes a %s run', (status, label, tone) => {
    expect(latestRunLabel(run(status))).toBe(label);
    expect(latestRunTone(run(status))).toBe(tone);
  });

  it('recognises mobile templates only', () => {
    expect(isMobileTemplate('expo-service-pipeline')).toBe(true);
    expect(isMobileTemplate('node-service-pipeline')).toBe(false);
    expect(isMobileTemplate(undefined)).toBe(false);
  });
});
