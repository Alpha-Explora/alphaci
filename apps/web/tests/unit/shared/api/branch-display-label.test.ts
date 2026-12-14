import {
  branchDisplayLabel,
  isPullRequestRef,
} from '@/shared/api/pipeline-branches';

describe('branchDisplayLabel', () => {
  it("names a pull request's merge ref as the pull request", () => {
    expect(branchDisplayLabel('4/merge')).toBe('PR #4');
    expect(branchDisplayLabel('127/merge')).toBe('PR #127');
  });

  it('leaves a real branch exactly as reported', () => {
    for (const branch of ['dev', 'uat', 'main', 'release/2026-09', '4-merge']) {
      expect(branchDisplayLabel(branch)).toBe(branch);
    }
  });

  it('does not treat a branch that merely looks similar as a pull request', () => {
    expect(branchDisplayLabel('feature/4/merge')).toBe('feature/4/merge');
    expect(branchDisplayLabel('merge')).toBe('merge');
    expect(branchDisplayLabel('v4/merge-queue')).toBe('v4/merge-queue');
  });

  it('reports which refs are pull requests', () => {
    expect(isPullRequestRef('4/merge')).toBe(true);
    expect(isPullRequestRef('dev')).toBe(false);
    expect(isPullRequestRef('feature/4/merge')).toBe(false);
  });
});
