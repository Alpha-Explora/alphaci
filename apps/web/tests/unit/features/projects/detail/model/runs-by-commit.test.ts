import {
  commitHeadline,
  groupRunsByCommit,
} from '@/features/projects/detail/model/runs-by-commit';
import type { RunGroup, StageReport } from '@/shared/api/contracts';

let nextRunId = 1;
function run(headSha: string, createdAt: string) {
  return { id: nextRunId++, headSha, createdAt };
}

function stage(
  name: StageReport['stage'],
  status: StageReport['status'],
  messages: StageReport['friendlyMessages'] = [],
): StageReport {
  return {
    runId: 1,
    stage: name,
    status,
    friendlyMessages: messages,
    githubRunUrl: 'https://github.com/o/r/actions/runs/1',
    updatedAt: '',
    rawLogs: null,
    checks: [],
  };
}

function report(commitSha: string, stages: StageReport[]): RunGroup {
  return {
    runId: 1,
    repoFullName: 'o/r',
    branch: 'dev',
    commitSha,
    startedAt: '2026-09-10T10:00:00Z',
    overallStatus: 'failure',
    stages,
  };
}

describe('groupRunsByCommit', () => {
  it('gathers the chained workflows of one commit into one execution', () => {
    const commits = groupRunsByCommit(
      [
        run('abc', '2026-09-10T10:00:00Z'),
        run('abc', '2026-09-10T10:02:00Z'),
        run('abc', '2026-09-10T10:01:00Z'),
      ],
      [],
      'dev',
    );

    expect(commits).toHaveLength(1);
    expect(commits[0]!.runs).toHaveLength(3);
    expect(commits[0]!.latest.createdAt).toBe('2026-09-10T10:02:00Z');
  });

  it('attaches our report to the commit it graded', () => {
    const commits = groupRunsByCommit(
      [run('abc', '2026-09-10T10:00:00Z')],
      [report('abc', [stage('access', 'success')])],
      'dev',
    );

    expect(commits[0]!.report).not.toBeNull();
    expect(commits[0]!.report!.commitSha).toBe('abc');
  });

  it('leaves the report null when GitHub ran something we never graded', () => {
    const commits = groupRunsByCommit(
      [run('ungraded', '2026-09-10T10:00:00Z')],
      [report('other', [stage('access', 'success')])],
      'dev',
    );

    expect(commits[0]!.report).toBeNull();
  });

  it('keeps the freshest report when a commit was re-run', () => {
    const commits = groupRunsByCommit(
      [run('abc', '2026-09-10T10:00:00Z')],
      [
        report('abc', [stage('quality', 'failure')]),
        report('abc', [stage('quality', 'success')]),
      ],
      'dev',
    );

    expect(commits[0]!.report!.stages[0]!.status).toBe('failure');
  });

  it('orders commits newest first', () => {
    const commits = groupRunsByCommit(
      [
        run('older', '2026-09-10T08:00:00Z'),
        run('newer', '2026-09-10T12:00:00Z'),
      ],
      [],
      'dev',
    );

    expect(commits.map((c) => c.commitSha)).toEqual(['newer', 'older']);
  });
});

describe('commitHeadline', () => {
  const ghRun = (conclusion: string | null, status = 'completed') => ({
    id: nextRunId++,
    headSha: 'abc',
    createdAt: '2026-09-10T10:00:00Z',
    status,
    conclusion,
  });

  it('takes the headline from the report, not the newest run', () => {
    const [commit] = groupRunsByCommit(
      [ghRun('success')],
      [
        {
          ...report('abc', [stage('quality', 'failure')]),
          overallStatus: 'failure',
        },
      ],
      'dev',
    );

    const headline = commitHeadline(commit!);
    expect(headline.label).toBe('failure');
    expect(headline.tone).toBe('failure');
    expect(headline.fromReport).toBe(true);
  });

  it('falls back to the run when nothing graded the commit', () => {
    const [commit] = groupRunsByCommit([ghRun('success')], [], 'dev');

    const headline = commitHeadline(commit!);
    expect(headline.label).toBe('success');
    expect(headline.fromReport).toBe(false);
  });

  it('reads an unfinished run as running', () => {
    const [commit] = groupRunsByCommit([ghRun(null, 'in_progress')], [], 'dev');

    expect(commitHeadline(commit!).tone).toBe('running');
  });

  it('reads a run GitHub refused to start as a failure', () => {
    const [commit] = groupRunsByCommit([ghRun('startup_failure')], [], 'dev');

    expect(commitHeadline(commit!)).toEqual({
      label: 'startup_failure',
      tone: 'failure',
      fromReport: false,
    });
  });

  it('does not paint a partial pipeline green', () => {
    const [commit] = groupRunsByCommit(
      [ghRun('success')],
      [{ ...report('abc', []), overallStatus: 'partial' }],
      'dev',
    );

    expect(commitHeadline(commit!).tone).toBe('neutral');
  });
});

describe('groupRunsByCommit — the report must match the branch, not just the sha', () => {
  const devReport = {
    runId: 1,
    repoFullName: 'o/r',
    branch: 'dev',
    commitSha: 'a98cf82',
    startedAt: '2026-09-09T08:00:00Z',
    overallStatus: 'failure' as const,
    stages: [
      stage('access', 'success'),
      stage('quality', 'failure'),
      stage('package', 'blocked'),
    ],
  };

  const mainReport = {
    ...devReport,
    branch: 'main',
    overallStatus: 'failure' as const,
    stages: [
      stage('access', 'success'),
      stage('quality', 'failure'),
      stage('package', 'success'),
    ],
  };

  const ghRun = {
    id: 1,
    headSha: 'a98cf82',
    createdAt: '2026-09-09T08:00:00Z',
  };

  it("does not read another branch's report for the same commit", () => {
    const commits = groupRunsByCommit([ghRun], [mainReport, devReport], 'dev');

    expect(commits[0]!.report!.branch).toBe('dev');
    const pkg = commits[0]!.report!.stages.find((s) => s.stage === 'package');
    expect(pkg!.status).toBe('blocked');
  });

  it('gives each branch its own report for the same commit', () => {
    const onMain = groupRunsByCommit([ghRun], [mainReport, devReport], 'main');

    expect(onMain[0]!.report!.branch).toBe('main');
    const pkg = onMain[0]!.report!.stages.find((s) => s.stage === 'package');
    expect(pkg!.status).toBe('success');
  });

  it('leaves the report null when this branch never graded the commit', () => {
    const onUat = groupRunsByCommit([ghRun], [mainReport, devReport], 'uat');

    expect(onUat[0]!.report).toBeNull();
  });
});

describe('a commit with no report', () => {
  const outcome = (
    id: number,
    workflowPath: string,
    conclusion: string | null,
    minute: number,
  ) => ({
    id,
    headSha: 'sha',
    createdAt: `2026-12-01T00:0${String(minute)}:00Z`,
    status: conclusion ? 'completed' : 'in_progress',
    conclusion,
    workflowPath,
  });
  const headline = (...runs: ReturnType<typeof outcome>[]) =>
    commitHeadline(groupRunsByCommit(runs, [], 'dev')[0]!).tone;

  it('fails when any workflow failed, whichever ran last', () => {
    expect(
      headline(
        outcome(1, 'access.yml', 'failure', 1),
        outcome(2, 'guard.yml', 'success', 2),
      ),
    ).toBe('failure');
    expect(
      headline(
        outcome(1, 'access.yml', 'success', 1),
        outcome(2, 'guard.yml', null, 2),
      ),
    ).toBe('running');
  });

  it('counts only the newest run of each workflow', () => {
    expect(
      headline(
        outcome(1, 'access.yml', 'failure', 1),
        outcome(2, 'access.yml', 'success', 2),
      ),
    ).toBe('success');
  });
});
