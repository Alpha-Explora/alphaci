import { ForbiddenException, NotFoundException } from '@nestjs/common';

import { CiReportsService } from './ci-reports.service';
import type {
  ProjectEnvironmentLookup,
  ProjectOwnershipLookup,
} from '#kernel/ports/project-ownership.port';
import type { ProjectVisibilityLookup } from '#kernel/ports/project-visibility.port';
import type {
  CiRunReportRow,
  CiRunReportsRepository,
} from '../infrastructure/ci-run-reports.repository';

const makeOwnership = (
  ownerId: string | null = null,
): ProjectOwnershipLookup => ({
  findOwnership: jest.fn().mockResolvedValue(
    ownerId
      ? {
          projectId: 'project-1',
          ownerId,
          workspaceId: null,
          repoFullName: 'acme/orders-api',
          status: 'provisioned',
        }
      : null,
  ),
});

const makeEnvironments = (): ProjectEnvironmentLookup => ({
  findProjectsWithEnvironments: jest.fn().mockResolvedValue(new Set()),
});

const makeRunReportsRepository = () =>
  ({
    upsert: jest.fn(),
    findRecentByProjects: jest.fn(),
    findByProjectBranchSha: jest.fn(),
  }) as unknown as CiRunReportsRepository;

const makeProjectVisibility = (
  listVisibleReportProjects: jest.Mock = jest
    .fn()
    .mockResolvedValue(['project-1']),
): ProjectVisibilityLookup => ({ listVisibleReportProjects });

function row(overrides: Partial<CiRunReportRow>): CiRunReportRow {
  return {
    id: 'id',
    project_id: 'project-1',
    user_id: 'user-1',
    repo_full_name: 'acme/orders-api',
    branch: 'uat',
    commit_sha: 'sha-1',
    run_id: '1',
    stage: 'access',
    status: 'success',
    results: {},
    friendly_messages: [],
    raw_logs: null,
    created_at: '2026-07-01T00:00:00.000Z',
    updated_at: '2026-07-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('CiReportsService.getRuns grouping', () => {
  let runReportsRepository: CiRunReportsRepository;
  let service: CiReportsService;

  beforeEach(() => {
    runReportsRepository = makeRunReportsRepository();
    service = new CiReportsService(
      runReportsRepository,
      makeProjectVisibility(),
      makeOwnership(),
      makeEnvironments(),
    );
  });

  it('merges access/quality/package rows sharing a commit SHA into one run, even though each stage has its own GitHub run_id', async () => {
    (
      runReportsRepository.findRecentByProjects as jest.Mock
    ).mockResolvedValueOnce([
      row({ stage: 'package', run_id: '300', status: 'failure' }),
      row({ stage: 'quality', run_id: '200', status: 'success' }),
      row({ stage: 'access', run_id: '100', status: 'success' }),
    ]);

    const { runs } = await service.getRuns('user-1');

    expect(runs).toHaveLength(1);
    const [run] = runs;
    expect(run!.commitSha).toBe('sha-1');
    expect(run!.runId).toBe(300);
    expect(run!.overallStatus).toBe('failure');

    const byStage = new Map(run!.stages.map((s) => [s.stage, s]));
    expect(byStage.get('access')?.status).toBe('success');
    expect(byStage.get('quality')?.status).toBe('success');
    expect(byStage.get('package')?.status).toBe('failure');
    expect(byStage.get('access')?.githubRunUrl).toContain('/runs/100');
    expect(byStage.get('quality')?.githubRunUrl).toContain('/runs/200');
    expect(byStage.get('package')?.githubRunUrl).toContain('/runs/300');
  });

  it('keeps a just-triggered stage pending while it could still be queueing', async () => {
    (
      runReportsRepository.findRecentByProjects as jest.Mock
    ).mockResolvedValueOnce([
      row({
        stage: 'access',
        run_id: '400',
        commit_sha: 'sha-2',
        status: 'success',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }),
    ]);

    const { runs } = await service.getRuns('user-1');

    expect(runs).toHaveLength(1);
    const [run] = runs;
    expect(run!.commitSha).toBe('sha-2');
    const byStage = new Map(run!.stages.map((s) => [s.stage, s]));
    expect(byStage.get('access')?.status).toBe('success');
    expect(byStage.get('quality')?.status).toBe('pending');
    expect(byStage.get('package')?.status).toBe('pending');
    expect(run!.overallStatus).toBe('partial');
  });

  it('calls a long-silent stage stalled rather than leaving it pending forever', async () => {
    (
      runReportsRepository.findRecentByProjects as jest.Mock
    ).mockResolvedValueOnce([
      row({
        stage: 'access',
        run_id: '400',
        commit_sha: 'sha-2',
        status: 'success',
      }),
    ]);

    const { runs } = await service.getRuns('user-1');

    const byStage = new Map(runs[0]!.stages.map((s) => [s.stage, s]));
    expect(byStage.get('quality')?.status).toBe('stalled');
    expect(byStage.get('quality')?.friendlyMessages[0]?.severity).toBe('error');
    expect(byStage.get('package')?.status).toBe('blocked');
    expect(runs[0]!.overallStatus).toBe('failure');
  });

  it('ignores a stale re-run row for a stage that already has a more recent report', async () => {
    (
      runReportsRepository.findRecentByProjects as jest.Mock
    ).mockResolvedValueOnce([
      row({ stage: 'access', run_id: '150', status: 'success' }),
      row({ stage: 'access', run_id: '100', status: 'failure' }),
    ]);

    const { runs } = await service.getRuns('user-1');

    const byStage = new Map(runs[0]!.stages.map((s) => [s.stage, s]));
    expect(byStage.get('access')?.status).toBe('success');
    expect(byStage.get('access')?.githubRunUrl).toContain('/runs/150');
  });
});

describe('CiReportsService.getRuns per-tool checks', () => {
  let runReportsRepository: CiRunReportsRepository;
  let service: CiReportsService;

  beforeEach(() => {
    runReportsRepository = makeRunReportsRepository();
    service = new CiReportsService(
      runReportsRepository,
      makeProjectVisibility(),
      makeOwnership(),
      makeEnvironments(),
    );
  });

  const stageOf = async (results: Record<string, unknown>) => {
    (
      runReportsRepository.findRecentByProjects as jest.Mock
    ).mockResolvedValueOnce([
      row({ stage: 'quality', run_id: '200', status: 'success', results }),
    ]);

    const { runs } = await service.getRuns('user-1');
    return runs[0]!.stages.find((stage) => stage.stage === 'quality')!;
  };

  it('returns every tool the stage reported', async () => {
    const stage = await stageOf({
      checks: [
        { name: 'dotnet-tests', conclusion: 'success' },
        { name: 'lint', conclusion: 'success' },
        { name: 'sonar', conclusion: 'failure' },
      ],
    });

    expect(stage.checks.map((check) => check.name)).toEqual([
      'dotnet-tests',
      'lint',
      'sonar',
    ]);
    expect(stage.checks.find((c) => c.name === 'sonar')?.conclusion).toBe(
      'failure',
    );
  });

  it('reports a failed tool inside a stage that passed', async () => {
    const stage = await stageOf({
      checks: [
        { name: 'lint', conclusion: 'success' },
        { name: 'secrets', conclusion: 'failure' },
      ],
    });

    expect(stage.status).toBe('success');
    expect(stage.checks.find((c) => c.name === 'secrets')?.conclusion).toBe(
      'failure',
    );
  });

  it('carries the timings when the pipeline sent them, and omits them when it did not', async () => {
    const stage = await stageOf({
      checks: [
        {
          name: 'lint',
          conclusion: 'success',
          startedAt: '2026-09-11T00:00:00Z',
          completedAt: '2026-09-11T00:01:00Z',
        },
        { name: 'sbom', conclusion: 'success' },
      ],
    });

    expect(stage.checks[0]).toEqual({
      name: 'lint',
      conclusion: 'success',
      startedAt: '2026-09-11T00:00:00Z',
      completedAt: '2026-09-11T00:01:00Z',
    });
    expect(stage.checks[1]).toEqual({ name: 'sbom', conclusion: 'success' });
  });

  it('is empty for a pipeline generated before per-tool reporting', async () => {
    const stage = await stageOf({ coverage: { pct: 100, threshold: 80 } });

    expect(stage.checks).toEqual([]);
  });

  it('drops entries it cannot trust rather than rendering them', async () => {
    const stage = await stageOf({
      checks: [
        { name: 'lint', conclusion: 'success' },
        { name: 'missing-conclusion' },
        { conclusion: 'success' },
        'not-an-object',
        null,
        { name: 42, conclusion: 'success' },
      ],
    });

    expect(stage.checks).toEqual([{ name: 'lint', conclusion: 'success' }]);
  });

  it('survives checks arriving as something other than an array', async () => {
    expect((await stageOf({ checks: 'lint,sonar' })).checks).toEqual([]);
    expect((await stageOf({ checks: null })).checks).toEqual([]);
  });
});

describe('CiReportsService.getRuns, one commit promoted across branches', () => {
  let service: CiReportsService;
  let runReportsRepository: CiRunReportsRepository;

  beforeEach(() => {
    runReportsRepository = makeRunReportsRepository();
    service = new CiReportsService(
      runReportsRepository,
      makeProjectVisibility(),
      makeOwnership(),
      makeEnvironments(),
    );
  });

  it('keeps one run per branch instead of collapsing them', async () => {
    (
      runReportsRepository.findRecentByProjects as jest.Mock
    ).mockResolvedValueOnce([
      row({
        branch: 'main',
        stage: 'quality',
        run_id: '600',
        status: 'success',
      }),
      row({
        branch: 'main',
        stage: 'access',
        run_id: '500',
        status: 'success',
      }),
      row({
        branch: 'uat',
        stage: 'quality',
        run_id: '400',
        status: 'failure',
      }),
      row({
        branch: 'uat',
        stage: 'access',
        run_id: '300',
        status: 'success',
      }),
      row({
        branch: 'dev',
        stage: 'quality',
        run_id: '200',
        status: 'success',
      }),
      row({
        branch: 'dev',
        stage: 'access',
        run_id: '100',
        status: 'success',
      }),
    ]);

    const { runs } = await service.getRuns('user-1');

    expect(runs).toHaveLength(3);
    expect(runs.map((run) => run.branch).sort()).toEqual([
      'dev',
      'main',
      'uat',
    ]);
    expect(new Set(runs.map((run) => run.commitSha))).toEqual(
      new Set(['sha-1']),
    );
  });

  it('does not let one branch result mask another', async () => {
    (
      runReportsRepository.findRecentByProjects as jest.Mock
    ).mockResolvedValueOnce([
      row({
        branch: 'main',
        stage: 'quality',
        run_id: '600',
        status: 'success',
      }),
      row({
        branch: 'uat',
        stage: 'quality',
        run_id: '400',
        status: 'failure',
      }),
      row({
        branch: 'dev',
        stage: 'quality',
        run_id: '200',
        status: 'success',
      }),
      row({ branch: 'main', stage: 'access', run_id: '550' }),
      row({ branch: 'uat', stage: 'access', run_id: '350' }),
      row({ branch: 'dev', stage: 'access', run_id: '150' }),
    ]);

    const { runs } = await service.getRuns('user-1');

    const qualityOf = (branch: string) =>
      runs
        .find((run) => run.branch === branch)
        ?.stages.find((stage) => stage.stage === 'quality')?.status;

    expect(qualityOf('uat')).toBe('failure');
    expect(qualityOf('dev')).toBe('success');
    expect(qualityOf('main')).toBe('success');
  });
});

describe('CiReportsService.getRuns, repository-scoped visibility', () => {
  let runReportsRepository: CiRunReportsRepository;
  let projectVisibility: ProjectVisibilityLookup;
  let service: CiReportsService;

  beforeEach(() => {
    runReportsRepository = makeRunReportsRepository();
    projectVisibility = makeProjectVisibility();
    service = new CiReportsService(
      runReportsRepository,
      projectVisibility,
      makeOwnership(),
      makeEnvironments(),
    );
  });

  it('returns the repo-scoped runs for a workspace member the visibility port says can see it', async () => {
    (
      runReportsRepository.findRecentByProjects as jest.Mock
    ).mockResolvedValueOnce([
      row({ stage: 'access', run_id: '1', status: 'success' }),
    ]);

    const { runs } = await service.getRuns('member-1', 'acme/orders-api');

    expect(projectVisibility.listVisibleReportProjects).toHaveBeenCalledWith(
      'member-1',
      undefined,
      'acme/orders-api',
    );
    expect(runs).toHaveLength(1);
  });

  it('403s when the visibility port says the caller cannot see the repo', async () => {
    (
      projectVisibility.listVisibleReportProjects as jest.Mock
    ).mockResolvedValueOnce([]);

    await expect(
      service.getRuns('stranger-1', 'acme/orders-api'),
    ).rejects.toThrow(ForbiddenException);
    expect(
      runReportsRepository.findRecentByProjects as jest.Mock,
    ).not.toHaveBeenCalled();
  });
});

describe('CiReportsService.getRuns, visibility + workspace scoping', () => {
  let runReportsRepository: CiRunReportsRepository;
  let projectVisibility: ProjectVisibilityLookup;
  let service: CiReportsService;

  beforeEach(() => {
    runReportsRepository = makeRunReportsRepository();
    projectVisibility = makeProjectVisibility();
    service = new CiReportsService(
      runReportsRepository,
      projectVisibility,
      makeOwnership(),
      makeEnvironments(),
    );
  });

  it('reads the runs of the repos the caller can see (a team member who owns nothing)', async () => {
    (
      projectVisibility.listVisibleReportProjects as jest.Mock
    ).mockResolvedValueOnce(['project-1', 'project-2']);
    (
      runReportsRepository.findRecentByProjects as jest.Mock
    ).mockResolvedValueOnce([row({ run_id: '7' })]);

    const { runs } = await service.getRuns('member-1', undefined, 50, 10);

    expect(projectVisibility.listVisibleReportProjects).toHaveBeenCalledWith(
      'member-1',
      undefined,
      undefined,
    );
    expect(runReportsRepository.findRecentByProjects).toHaveBeenCalledWith(
      ['project-1', 'project-2'],
      50,
      10,
    );
    expect(runs).toHaveLength(1);
  });

  it('passes workspaceId through to narrow to one team', async () => {
    (
      runReportsRepository.findRecentByProjects as jest.Mock
    ).mockResolvedValueOnce([]);

    await service.getRuns('owner-1', undefined, undefined, undefined, 'ws-1');

    expect(projectVisibility.listVisibleReportProjects).toHaveBeenCalledWith(
      'owner-1',
      'ws-1',
      undefined,
    );
  });

  it('returns nothing for a non-member (no visible repos)', async () => {
    (
      projectVisibility.listVisibleReportProjects as jest.Mock
    ).mockResolvedValueOnce([]);
    (
      runReportsRepository.findRecentByProjects as jest.Mock
    ).mockResolvedValueOnce([]);

    const { runs } = await service.getRuns('stranger-1');

    expect(runs).toEqual([]);
    expect(runReportsRepository.findRecentByProjects).toHaveBeenCalledWith(
      [],
      undefined,
      undefined,
    );
  });
});

describe('CiReportsService.getRuns structured results', () => {
  let runReportsRepository: CiRunReportsRepository;
  let service: CiReportsService;

  beforeEach(() => {
    runReportsRepository = makeRunReportsRepository();
    service = new CiReportsService(
      runReportsRepository,
      makeProjectVisibility(),
      makeOwnership(),
      makeEnvironments(),
    );
  });

  const stageOf = async (
    stored: Partial<CiRunReportRow>,
    stage = 'quality',
  ) => {
    (
      runReportsRepository.findRecentByProjects as jest.Mock
    ).mockResolvedValueOnce([
      row({ stage: stage as CiRunReportRow['stage'], ...stored }),
    ]);
    const { runs } = await service.getRuns('user-1');
    return runs[0]!.stages.find((s) => s.stage === stage)!;
  };

  it('returns the stored figures so a passing stage can show its numbers', async () => {
    const stage = await stageOf({
      results: {
        tests: { total: 412, passed: 412, failed: 0 },
        coverage: { pct: 87.5, threshold: 80 },
        lint: { errors: 0, warnings: 3 },
        security: { high: 0, critical: 0 },
        findings: { secrets: 0, sbomComponents: 118 },
        sonar: { gate: 'OK', measures: { bugs: '0' } },
        checks: [{ name: 'lint', conclusion: 'success' }],
      },
    });

    expect(stage.results).toEqual({
      tests: { total: 412, passed: 412, failed: 0 },
      coverage: { pct: 87.5, threshold: 80 },
      lint: { errors: 0, warnings: 3 },
      security: { high: 0, critical: 0 },
      findings: { secrets: 0, sbomComponents: 118 },
      sonar: { gate: 'OK', measures: { bugs: '0' } },
    });
    expect(stage.results).not.toHaveProperty('checks');
    expect(stage.checks).toHaveLength(1);
  });

  it('returns test failures with their messages', async () => {
    const stage = await stageOf({
      status: 'failure',
      results: {
        tests: {
          total: 3,
          passed: 2,
          failed: 1,
          failures: [{ name: 'adds', message: 'expected 2 got 3' }],
        },
      },
    });
    expect(stage.results?.tests?.failures).toEqual([
      { name: 'adds', message: 'expected 2 got 3' },
    ]);
  });

  it('leaves results out for a stage that stored none', async () => {
    const stage = await stageOf({ results: {} });
    expect(stage).not.toHaveProperty('results');
  });

  it('leaves results out for a stage that never reported', async () => {
    const stage = await stageOf(
      { results: { tests: { total: 1, passed: 1, failed: 0 } } },
      'quality',
    ).then(async () => {
      (
        runReportsRepository.findRecentByProjects as jest.Mock
      ).mockResolvedValueOnce([row({ stage: 'access' })]);
      const { runs } = await service.getRuns('user-1');
      return runs[0]!.stages.find((s) => s.stage === 'quality')!;
    });
    expect(stage).not.toHaveProperty('results');
  });

  it('drops keys that are not objects and caps oversized lists', async () => {
    const stage = await stageOf({
      results: {
        tests: 'not an object',
        coverage: [1, 2],
        security: {
          high: 1,
          critical: 0,
          items: Array.from({ length: 200 }, (_, i) => ({ id: String(i) })),
        },
      },
    });

    expect(stage.results).not.toHaveProperty('tests');
    expect(stage.results).not.toHaveProperty('coverage');
    expect(stage.results?.security?.items).toHaveLength(50);
  });
});

describe('CiReportsService.getRunReport', () => {
  const SHA = 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678';
  let runReportsRepository: CiRunReportsRepository;
  let listVisibleReportProjects: jest.Mock;
  let service: CiReportsService;

  beforeEach(() => {
    runReportsRepository = makeRunReportsRepository();
    listVisibleReportProjects = jest.fn().mockResolvedValue(['project-1']);
    service = new CiReportsService(
      runReportsRepository,
      makeProjectVisibility(listVisibleReportProjects),
      makeOwnership(),
      makeEnvironments(),
    );
  });

  it('builds the report of one repository, branch and commit, failures first', async () => {
    (
      runReportsRepository.findByProjectBranchSha as jest.Mock
    ).mockResolvedValueOnce([
      row({
        stage: 'quality',
        run_id: '200',
        status: 'failure',
        commit_sha: SHA,
        friendly_messages: [
          { severity: 'error', title: 'Tests failed', detail: 'd', hint: 'h' },
        ],
      }),
      row({ stage: 'access', run_id: '100', commit_sha: SHA }),
    ]);

    const report = await service.getRunReport(
      'user-1',
      'acme/orders-api',
      'uat',
      SHA,
    );

    expect(runReportsRepository.findByProjectBranchSha).toHaveBeenCalledWith(
      ['project-1'],
      'uat',
      SHA,
    );
    expect(report.schemaVersion).toBe('ci-run-report/v1');
    expect(report.commitSha).toBe(SHA);
    expect(report.failures.map((failure) => failure.title)).toEqual([
      'Tests failed',
    ]);
    expect(report.stages.map((stage) => stage.stage)).toEqual([
      'access',
      'quality',
      'package',
      'verify',
    ]);
  });

  it('refuses a caller who cannot see the repository, before reading anything', async () => {
    listVisibleReportProjects.mockResolvedValueOnce([]);

    await expect(
      service.getRunReport('user-1', 'acme/orders-api', 'uat', SHA),
    ).rejects.toThrow(ForbiddenException);
    expect(runReportsRepository.findByProjectBranchSha).not.toHaveBeenCalled();
  });

  it('answers 404 when nothing was reported for that commit on that branch', async () => {
    (
      runReportsRepository.findByProjectBranchSha as jest.Mock
    ).mockResolvedValueOnce([]);

    await expect(
      service.getRunReport('user-1', 'acme/orders-api', 'main', SHA),
    ).rejects.toThrow(NotFoundException);
  });
});
