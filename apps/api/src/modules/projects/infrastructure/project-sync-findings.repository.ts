import { Injectable } from '@nestjs/common';

import { DatabaseService } from '#kernel/db/database.service';
import type {
  DeploymentDriftFindingsStore,
  DeploymentProjectReference,
  ProjectDriftFinding,
  ProjectDriftFindingInput,
  ProjectDriftSeverity,
  ProjectDriftSource,
  ProjectDriftStatus,
} from '#kernel/ports/deployment-runtime.port';
import { JsonObjectSchema, jsonColumn } from '#kernel/text/json';

interface ProjectSyncFindingRow {
  id: string;
  project_id: string;
  target_id: string | null;
  source: ProjectDriftSource;
  severity: ProjectDriftSeverity;
  code: string;
  message: string;
  details_json: Record<string, unknown> | string;
  status: ProjectDriftStatus;
  detected_at: string;
  resolved_at: string | null;
}

interface CheckableProjectRow {
  id: string;
  user_id: string;
  repo_full_name: string;
  repo_url: string | null;
  workflow_path: string | null;
  project_options: Record<string, unknown> | null;
}

@Injectable()
export class ProjectSyncFindingsRepository implements DeploymentDriftFindingsStore {
  constructor(private readonly databaseService: DatabaseService) {}

  async findActiveByProject(projectId: string): Promise<ProjectDriftFinding[]> {
    const result = await this.databaseService.query<ProjectSyncFindingRow>(
      `
        SELECT *
        FROM projects.project_sync_findings
        WHERE project_id = $1
          AND status = 'active'
        ORDER BY detected_at DESC, code ASC;
      `,
      [projectId],
    );

    return result.rows.map((row) => this.toFinding(row));
  }

  async listActiveErrorCodes(
    projectIds: readonly string[],
  ): Promise<ReadonlyMap<string, string[]>> {
    if (projectIds.length === 0) return new Map();
    const result = await this.databaseService.query<{
      project_id: string;
      codes: string[];
    }>(
      `
        SELECT project_id, array_agg(DISTINCT code ORDER BY code) AS codes
        FROM projects.project_sync_findings
        WHERE project_id = ANY($1::uuid[])
          AND status = 'active'
          AND severity = 'error'
        GROUP BY project_id;
      `,
      [projectIds],
    );
    return new Map(result.rows.map((row) => [row.project_id, row.codes]));
  }

  async listCheckableProjects(): Promise<DeploymentProjectReference[]> {
    const result = await this.databaseService.query<CheckableProjectRow>(
      `
        SELECT id, user_id, repo_full_name, github_repository_url AS repo_url,
               workflow_path, project_options
        FROM projects.provisioned_projects
        WHERE status = 'provisioned'
          AND repo_full_name IS NOT NULL
        ORDER BY created_at ASC;
      `,
    );
    return result.rows.map((row) => ({
      projectId: row.id,
      userId: row.user_id,
      repoFullName: row.repo_full_name,
      repoUrl: row.repo_url,
      workflowPath: row.workflow_path,
      projectOptions: row.project_options,
    }));
  }

  async findByIdForProject(
    projectId: string,
    findingId: string,
  ): Promise<ProjectDriftFinding | null> {
    const result = await this.databaseService.query<ProjectSyncFindingRow>(
      `
        SELECT *
        FROM projects.project_sync_findings
        WHERE project_id = $1
          AND id = $2
        LIMIT 1;
      `,
      [projectId, findingId],
    );

    const row = result.rows[0];
    return row ? this.toFinding(row) : null;
  }

  async markStatus(
    findingId: string,
    status: 'resolved' | 'ignored',
  ): Promise<void> {
    await this.databaseService.query(
      `
        UPDATE projects.project_sync_findings
        SET status = $2,
            resolved_at = NOW()
        WHERE id = $1;
      `,
      [findingId, status],
    );
  }

  async replaceActiveFindings(
    projectId: string,
    findings: ProjectDriftFindingInput[],
    unchecked: readonly string[] = [],
  ): Promise<ProjectDriftFinding[]> {
    const existing = await this.findActiveByProject(projectId);
    const nextKeys = new Set(findings.map((finding) => this.key(finding)));

    await Promise.all(
      existing
        .filter(
          (finding) =>
            !nextKeys.has(this.key(finding)) &&
            !unchecked.includes(finding.code),
        )
        .map((finding) =>
          this.databaseService.query(
            `
              UPDATE projects.project_sync_findings
              SET status = 'resolved',
                  resolved_at = NOW()
              WHERE id = $1 AND status = 'active';
            `,
            [finding.id],
          ),
        ),
    );

    for (const finding of findings) {
      const current = existing.find(
        (candidate) => this.key(candidate) === this.key(finding),
      );
      if (current) {
        await this.databaseService.query(
          `
            UPDATE projects.project_sync_findings
            SET severity = $2,
                message = $3,
                details_json = $4::jsonb,
                detected_at = NOW()
            WHERE id = $1 AND status = 'active';
          `,
          [
            current.id,
            finding.severity,
            finding.message,
            JSON.stringify(finding.details ?? {}),
          ],
        );
      } else {
        await this.databaseService.query(
          `
            INSERT INTO projects.project_sync_findings (
              project_id,
              target_id,
              source,
              severity,
              code,
              message,
              details_json,
              status
            )
            SELECT $1, $2, $3, $4, $5, $6, $7::jsonb, 'active'
            WHERE NOT EXISTS (
              SELECT 1
              FROM projects.project_sync_findings
              WHERE project_id = $1
                AND target_id IS NOT DISTINCT FROM $2
                AND code = $5
                AND status = 'ignored'
            );
          `,
          [
            projectId,
            finding.targetId ?? null,
            finding.source,
            finding.severity,
            finding.code,
            finding.message,
            JSON.stringify(finding.details ?? {}),
          ],
        );
      }
    }

    return this.findActiveByProject(projectId);
  }

  private key(finding: Pick<ProjectDriftFindingInput, 'code' | 'targetId'>) {
    return `${finding.code}:${finding.targetId ?? ''}`;
  }

  private toFinding(row: ProjectSyncFindingRow): ProjectDriftFinding {
    const details = jsonColumn(
      JsonObjectSchema,
      row.details_json,
      'projects.project_sync_findings.details_json',
    );

    return {
      id: row.id,
      projectId: row.project_id,
      targetId: row.target_id,
      source: row.source,
      severity: row.severity,
      code: row.code,
      message: row.message,
      details,
      status: row.status,
      detectedAt: row.detected_at,
      resolvedAt: row.resolved_at,
    };
  }
}
