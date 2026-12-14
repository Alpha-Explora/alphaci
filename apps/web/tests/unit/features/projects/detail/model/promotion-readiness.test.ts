import { promotionReadiness } from '@/features/projects/detail/model/promotion-readiness';
import type { StageCheck } from '@/shared/api/contracts';

const check = (name: string, conclusion: string): StageCheck => ({
  name,
  conclusion,
});

const PACKAGE_CHECKS = [
  check('validate-access', 'success'),
  check('build', 'success'),
  check('resolve-targets', 'success'),
  check('production-gate / Production Readiness', 'success'),
  check('promote-to-uat', 'skipped'),
  check('promote-to-main', 'skipped'),
  check('deploy-vercel-frontend-dev', 'skipped'),
  check('deploy-vercel-frontend-uat', 'skipped'),
  check('deploy-vercel-frontend-main', 'failure'),
];

describe('promotionReadiness', () => {
  it('says a promotion pull request was opened', () => {
    const result = promotionReadiness('dev', [
      check('build', 'success'),
      check('deploy-vercel-frontend-dev', 'success'),
      check('promote-to-uat', 'success'),
    ]);

    expect(result).toEqual({ state: 'opened', target: 'uat', blockedBy: [] });
  });

  it('names the failure that stopped the promotion', () => {
    const result = promotionReadiness('dev', [
      check('build', 'success'),
      check('deploy-vercel-frontend-dev', 'failure'),
      check('promote-to-uat', 'skipped'),
    ]);

    expect(result.state).toBe('blocked');
    expect(result.target).toBe('uat');
    expect(result.blockedBy).toEqual(['deploy-vercel-frontend-dev']);
  });

  it("does not blame another branch's job", () => {
    const result = promotionReadiness('dev', PACKAGE_CHECKS);

    expect(result.blockedBy).not.toContain('deploy-vercel-frontend-main');
    expect(result.blockedBy).not.toContain('deploy-vercel-frontend-uat');
  });

  it('blames a main deploy only when main is the branch that ran', () => {
    const result = promotionReadiness('uat', [
      check('build', 'success'),
      check('deploy-vercel-frontend-uat', 'failure'),
      check('promote-to-main', 'skipped'),
    ]);

    expect(result.state).toBe('blocked');
    expect(result.target).toBe('main');
    expect(result.blockedBy).toEqual(['deploy-vercel-frontend-uat']);
  });

  it('says the promotion did not run rather than guessing why', () => {
    const result = promotionReadiness('dev', [
      check('build', 'success'),
      check('promote-to-uat', 'skipped'),
    ]);

    expect(result.state).toBe('did-not-run');
    expect(result.blockedBy).toEqual([]);
  });

  it('is not applicable to a branch that promotes nowhere', () => {
    expect(promotionReadiness('main', PACKAGE_CHECKS).state).toBe(
      'not-applicable',
    );
  });

  it('is not applicable when the stage reported no checks', () => {
    expect(promotionReadiness('dev', undefined).state).toBe('not-applicable');
    expect(promotionReadiness('dev', []).state).toBe('not-applicable');
  });

  it('is not applicable when the stage carries no promotion job at all', () => {
    expect(promotionReadiness('dev', [check('build', 'success')]).state).toBe(
      'not-applicable',
    );
  });
});

describe('promotionReadiness — a promotion still running at report time', () => {
  const inFlight = [
    check('build', 'success'),
    check('deploy-render-api-dev', 'success'),
    check('promote-to-uat', 'in_progress'),
  ];

  it('says it was in progress, not that it did not happen', () => {
    expect(promotionReadiness('dev', inFlight)).toEqual({
      state: 'in-progress',
      target: 'uat',
      blockedBy: [],
    });
  });

  it('stays in progress while GitHub is still running the package run', () => {
    expect(
      promotionReadiness('dev', inFlight, {
        status: 'in_progress',
        conclusion: null,
      }).state,
    ).toBe('in-progress');
  });

  it('reads opened once GitHub finished the package run green', () => {
    expect(
      promotionReadiness('dev', inFlight, {
        status: 'completed',
        conclusion: 'success',
      }).state,
    ).toBe('opened');
  });

  it('reads failed when GitHub finished the package run as failed', () => {
    expect(
      promotionReadiness('dev', inFlight, {
        status: 'completed',
        conclusion: 'failure',
      }).state,
    ).toBe('failed');
  });

  it('does not let the live run override a finished promotion job', () => {
    expect(
      promotionReadiness('dev', [check('promote-to-uat', 'success')], {
        status: 'completed',
        conclusion: 'failure',
      }).state,
    ).toBe('opened');
  });
});
