import {
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';

import { DatabaseService } from '#kernel/db/database.service';
import {
  PROJECT_VISIBILITY_LOOKUP,
  type ProjectVisibilityLookup,
} from '#kernel/ports/project-visibility.port';
import { CiRunReportsRepository } from '../infrastructure/ci-run-reports.repository';
import { buildCiRunReport, type CiRunReport } from './ci-run-report';
import {
  cleanMessages,
  reclassifyStoredFailure,
  skippedMessage,
  stripAnsiDeep,
  translateResults,
} from './translate-results';
import type {
  RunGroup,
  RunsResponse,
  StageCheck,
  StageReport,
  StageResults,
} from './ci-run.types';
import {
  resolveOverallStatus,
  resolveStages,
  STAGE_ORDER,
  type StageId,
} from './resolve-stage-status';
import type { CiReportBodyDto } from '../api/dto/ci-report-body.dto';
import type { CiRunStatus } from '../infrastructure/ci-run-reports.repository';
import type { FriendlyMessage } from './translate-results';

export type {
  RunGroup,
  RunsResponse,
  StageCheck,
  StageReport,
  StageResults,
} from './ci-run.types';

interface OwnershipRow {
  user_id: string;
}

const ALL_STAGES = STAGE_ORDER;

function readChecks(results: Record<string, unknown>): StageCheck[] {
  const raw = results['checks'];
  if (!Array.isArray(raw)) {
    return [];
  }

  return raw.flatMap((entry): StageCheck[] => {
    if (typeof entry !== 'object' || entry === null) {
      return [];
    }

    const { name, conclusion, startedAt, completedAt } = entry as Record<
      string,
      unknown
    >;

    if (typeof name !== 'string' || typeof conclusion !== 'string') {
      return [];
    }

    return [
      {
        name,
        conclusion,
        ...(typeof startedAt === 'string' && { startedAt }),
        ...(typeof completedAt === 'string' && { completedAt }),
      },
    ];
  });
}

const RESULT_KEYS = [
  'tests',
  'coverage',
  'lint',
  'security',
  'findings',
  'sonar',
] as const;

const RESULT_LIST_CAP = 50;

function capLists(value: unknown): unknown {
  if (typeof value === 'string') {
    return stripAnsiDeep(value);
  }
  if (Array.isArray(value)) {
    return value.slice(0, RESULT_LIST_CAP).map(capLists);
  }
  if (typeof value === 'object' && value !== null) {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [key, capLists(entry)]),
    );
  }
  return value;
}

function readResults(results: unknown): StageResults | undefined {
  if (typeof results !== 'object' || results === null) {
    return undefined;
  }

  const stored = results as Record<string, unknown>;
  const picked: Record<string, unknown> = {};
  for (const key of RESULT_KEYS) {
    const value = stored[key];
    if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
      picked[key] = capLists(value);
    }
  }

  return Object.keys(picked).length > 0 ? picked : undefined;
}

function readSkipReason(results: unknown): string | undefined {
  if (typeof results !== 'object' || results === null) {
    return undefined;
  }
  const skipped = (results as Record<string, unknown>)['skipped'];
  if (typeof skipped !== 'object' || skipped === null) {
    return undefined;
  }
  const reason = (skipped as Record<string, unknown>)['reason'];
  return typeof reason === 'string' && reason.trim() !== ''
    ? stripAnsiDeep(reason)
    : undefined;
}

const MERGE_REF = /^\d+\/merge$/;

function optionalResults(results: unknown): { results?: StageResults } {
  const read = readResults(results);
  return read ? { results: read } : {};
}

@Injectable()
export class CiReportsService {
  private readonly logger = new Logger(CiReportsService.name);

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly ciRunReportsRepository: CiRunReportsRepository,
    @Inject(PROJECT_VISIBILITY_LOOKUP)
    private readonly projectVisibility: ProjectVisibilityLookup,
  ) {}

  async ingestReport(
    body: CiReportBodyDto,
    projectId: string,
  ): Promise<{ received: true }> {
    try {
      const userId = await this.resolveUserId(projectId);
      const status = this.conclusionToStatus(body.conclusion);
      const friendlyMessages = translateResults(
        body.stage,
        body.conclusion,
        body.results,
        body.rawLogs,
        body.annotations ?? [],
      );

      await this.ciRunReportsRepository.upsert({
        userId,
        projectId,
        repoFullName: body.repoFullName,
        branch: body.branch,
        commitSha: body.commitSha,
        runId: body.runId,
        stage: body.stage,
        status,
        results: stripAnsiDeep({
          ...(body.results.tests !== undefined && {
            tests: body.results.tests,
          }),
          ...(body.results.skipped !== undefined && {
            skipped: body.results.skipped,
          }),
          ...(body.results.coverage !== undefined && {
            coverage: body.results.coverage,
          }),
          ...(body.results.lint !== undefined && { lint: body.results.lint }),
          ...(body.results.security !== undefined && {
            security: body.results.security,
          }),
          ...(body.results.findings !== undefined && {
            findings: body.results.findings,
          }),
          ...(body.results.sonar !== undefined && {
            sonar: body.results.sonar,
          }),
          ...(body.checks !== undefined &&
            body.checks.length > 0 && { checks: body.checks }),
        }),
        friendlyMessages,
        ...(body.rawLogs !== undefined && { rawLogs: body.rawLogs }),
      });
    } catch (err) {
      if (
        err instanceof NotFoundException ||
        err instanceof ForbiddenException
      ) {
        throw err;
      }

      this.logger.error(
        `Failed to ingest CI report for ${body.repoFullName}/${String(body.runId)}/${body.stage}: ${String(err)}`,
        err instanceof Error ? err.stack : undefined,
      );
      throw err;
    }

    return { received: true };
  }

  async getRuns(
    userId: string,
    repoFullName?: string,
    limit?: number,
    offset?: number,
    workspaceId?: string,
  ): Promise<RunsResponse> {
    const projects = await this.visibleProjects(
      userId,
      workspaceId,
      repoFullName,
    );
    const rows = await this.ciRunReportsRepository.findRecentByProjects(
      projects,
      limit,
      offset,
    );
    return {
      runs: this.groupIntoRuns(rows, await this.environmentProjects(rows)),
    };
  }

  async getRunReport(
    userId: string,
    repoFullName: string,
    branch: string,
    commitSha: string,
  ): Promise<CiRunReport> {
    const projects = await this.visibleProjects(
      userId,
      undefined,
      repoFullName,
    );
    const rows = await this.ciRunReportsRepository.findByProjectBranchSha(
      projects,
      branch,
      commitSha,
    );
    const run = this.groupIntoRuns(
      rows,
      await this.environmentProjects(rows),
    )[0];
    if (!run) {
      throw new NotFoundException(
        `No CI results were reported for ${repoFullName} on ${branch} at ${commitSha.slice(0, 7)}.`,
      );
    }
    return buildCiRunReport({ generatedAt: new Date().toISOString(), run });
  }

  private async environmentProjects(
    rows: ReadonlyArray<{ project_id: string }>,
  ): Promise<ReadonlySet<string>> {
    const projects = [...new Set(rows.map((row) => row.project_id))];
    if (projects.length === 0) return new Set();
    const result = await this.databaseService.query<{
      project_id: string;
    }>(
      `
        SELECT DISTINCT project_id
        FROM projects.project_environments
        WHERE project_id = ANY($1::uuid[]);
      `,
      [projects],
    );
    return new Set(result.rows.map((row) => row.project_id));
  }

  private async resolveUserId(projectId: string): Promise<string> {
    const result = await this.databaseService.query<OwnershipRow>(
      `
        SELECT user_id
        FROM projects.provisioned_projects
        WHERE id = $1
          AND status = 'provisioned'
        LIMIT 1;
      `,
      [projectId],
    );

    const row = result.rows[0];
    if (!row) {
      throw new NotFoundException(
        `No provisioned project found for this CI report.`,
      );
    }

    return row.user_id;
  }

  private async visibleProjects(
    userId: string,
    workspaceId?: string,
    repoFullName?: string,
  ): Promise<string[]> {
    const visible = await this.projectVisibility.listVisibleReportProjects(
      userId,
      workspaceId,
      repoFullName,
    );

    if (repoFullName && visible.length === 0) {
      throw new ForbiddenException(
        `You do not have access to reports for repository '${repoFullName}'.`,
      );
    }
    return visible;
  }

  private conclusionToStatus(
    conclusion: 'success' | 'failure' | 'cancelled',
  ): CiRunStatus {
    switch (conclusion) {
      case 'success':
        return 'success';
      case 'failure':
        return 'failure';
      case 'cancelled':
        return 'cancelled';
    }
  }

  private explainedMessages(row: {
    stage: StageId;
    status: CiRunStatus;
    friendly_messages: FriendlyMessage[];
    results: unknown;
    raw_logs: string | null;
  }): FriendlyMessage[] {
    const skipReason =
      row.status === 'success' ? readSkipReason(row.results) : undefined;
    if (skipReason !== undefined) {
      return cleanMessages([skippedMessage(skipReason)]);
    }

    const stored = row.friendly_messages ?? [];
    if (row.status !== 'failure') {
      return cleanMessages(stored);
    }

    if (stored.length > 0) {
      return cleanMessages(
        reclassifyStoredFailure(row.stage, stored, row.raw_logs),
      );
    }

    return translateResults(
      row.stage,
      'failure',
      row.results ?? {},
      row.raw_logs ?? undefined,
    );
  }

  private groupIntoRuns(
    rows: Awaited<ReturnType<CiRunReportsRepository['findRecentByProjects']>>,
    environmentProjects: ReadonlySet<string>,
  ): RunGroup[] {
    const groupOrder: string[] = [];
    const groupMap = new Map<
      string,
      {
        projectId: string;
        repoFullName: string;
        branch: string;
        commitSha: string;
        startedAt: string;
        stages: Map<string, StageReport>;
        stageRunIds: Map<string, number>;
      }
    >();

    for (const row of rows) {
      const runId = Number(row.run_id);
      if (MERGE_REF.test(row.branch)) {
        continue;
      }
      const groupKey = `${row.project_id}::${row.repo_full_name.toLowerCase()}::${row.branch}::${row.commit_sha}`;

      if (!groupMap.has(groupKey)) {
        groupOrder.push(groupKey);
        groupMap.set(groupKey, {
          projectId: row.project_id,
          repoFullName: row.repo_full_name,
          branch: row.branch,
          commitSha: row.commit_sha,
          startedAt: row.created_at,
          stages: new Map(),
          stageRunIds: new Map(),
        });
      }

      const group = groupMap.get(groupKey);
      if (group && !group.stages.has(row.stage)) {
        const skipped =
          row.status === 'success' && readSkipReason(row.results) !== undefined;
        group.stageRunIds.set(row.stage, runId);
        if (row.created_at < group.startedAt) {
          group.startedAt = row.created_at;
        }
        group.stages.set(row.stage, {
          stage: row.stage,
          status: skipped ? 'not_applicable' : row.status,
          runId,
          friendlyMessages: this.explainedMessages(row),
          githubRunUrl: `https://github.com/${row.repo_full_name}/actions/runs/${String(runId)}`,
          updatedAt: row.updated_at,
          rawLogs: row.raw_logs,
          checks: readChecks(row.results),
          ...optionalResults(row.results),
        });
      }
    }

    return groupOrder.map((groupKey) => {
      const group = groupMap.get(groupKey);
      if (!group) {
        return {
          runId: 0,
          repoFullName: '',
          branch: '',
          commitSha: '',
          startedAt: '',
          overallStatus: 'partial' as const,
          stages: [],
        };
      }

      const primaryRunId =
        group.stageRunIds.get('package') ??
        group.stageRunIds.get('quality') ??
        group.stageRunIds.get('access') ??
        0;

      const resolved = resolveStages(
        Object.fromEntries(
          [...group.stages.entries()].map(([stageName, report]) => [
            stageName,
            { status: report.status, updatedAt: report.updatedAt },
          ]),
        ),
        new Date(),
        group.branch,
      );

      const expectedStages = environmentProjects.has(group.projectId)
        ? ALL_STAGES.filter((stageName) => stageName !== 'verify')
        : ALL_STAGES;

      const stages: StageReport[] = expectedStages.map((stageName) => {
        const report = group.stages.get(stageName);
        if (report) {
          return report;
        }

        const inferred = resolved[stageName];
        return {
          stage: stageName,
          status: inferred.status,
          runId: primaryRunId,
          friendlyMessages: inferred.friendlyMessages,
          githubRunUrl: `https://github.com/${group.repoFullName}/actions/runs/${String(primaryRunId)}`,
          updatedAt: '',
          rawLogs: null,
          checks: [],
        };
      });

      return {
        runId: primaryRunId,
        repoFullName: group.repoFullName,
        branch: group.branch,
        commitSha: group.commitSha,
        startedAt: group.startedAt,
        overallStatus: resolveOverallStatus(stages),
        stages,
      };
    });
  }
}
