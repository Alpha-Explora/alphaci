import { Injectable } from '@nestjs/common';

import { DatabaseService } from '#kernel/db/database.service';
import { JsonObjectSchema, jsonColumn } from '#kernel/text/json';
import { z } from 'zod';

import type {
  ProjectDashboardSnapshot,
  ProjectDashboardSnapshotFinding,
  ProjectOverviewHealthStatus,
} from '@alphaci/api-contracts';

export type {
  ProjectDashboardSnapshot,
  ProjectDashboardSnapshotFinding,
} from '@alphaci/api-contracts';
export type ProjectDashboardSnapshotStatus = ProjectOverviewHealthStatus;

const SnapshotFindingsSchema = z.array(
  z.object({
    code: z.string(),
    severity: z.enum(['ok', 'warning', 'error']),
    message: z.string(),
    source: z.literal('local_snapshot'),
  }),
);

export interface CreateProjectDashboardSnapshotInput {
  projectId: string;
  status: ProjectDashboardSnapshotStatus;
  summary: Record<string, unknown>;
  findings: ProjectDashboardSnapshotFinding[];
  startedAt: string;
  completedAt: string;
  createdBy: string | null;
}

interface ProjectDashboardSnapshotRow {
  id: string;
  project_id: string;
  status: ProjectDashboardSnapshotStatus;
  summary_json: Record<string, unknown> | string;
  findings_json: ProjectDashboardSnapshotFinding[] | string;
  started_at: string;
  completed_at: string;
  created_by: string | null;
  created_at: string;
}

@Injectable()
export class ProjectDashboardSnapshotsRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  async createSnapshot(
    input: CreateProjectDashboardSnapshotInput,
  ): Promise<ProjectDashboardSnapshot> {
    const result =
      await this.databaseService.query<ProjectDashboardSnapshotRow>(
        `
          INSERT INTO projects.project_dashboard_snapshots (
            project_id,
            status,
            summary_json,
            findings_json,
            started_at,
            completed_at,
            created_by
          )
          VALUES ($1, $2, $3::jsonb, $4::jsonb, $5, $6, $7)
          RETURNING *;
        `,
        [
          input.projectId,
          input.status,
          JSON.stringify(input.summary),
          JSON.stringify(input.findings),
          input.startedAt,
          input.completedAt,
          input.createdBy,
        ],
      );

    const row = result.rows[0];
    if (!row) {
      throw new Error(
        'projects.project_dashboard_snapshots INSERT returned no row',
      );
    }

    return this.toSnapshot(row);
  }

  async findLatestByProject(
    projectId: string,
  ): Promise<ProjectDashboardSnapshot | null> {
    const result =
      await this.databaseService.query<ProjectDashboardSnapshotRow>(
        `
          SELECT *
          FROM projects.project_dashboard_snapshots
          WHERE project_id = $1
          ORDER BY created_at DESC
          LIMIT 1;
        `,
        [projectId],
      );

    const row = result.rows[0];
    return row ? this.toSnapshot(row) : null;
  }

  private toSnapshot(
    row: ProjectDashboardSnapshotRow,
  ): ProjectDashboardSnapshot {
    const summary = jsonColumn(
      JsonObjectSchema,
      row.summary_json,
      'projects.project_dashboard_snapshots.summary_json',
    );
    const findings: ProjectDashboardSnapshotFinding[] = jsonColumn(
      SnapshotFindingsSchema,
      row.findings_json,
      'projects.project_dashboard_snapshots.findings_json',
    );

    return {
      id: row.id,
      projectId: row.project_id,
      status: row.status,
      summary,
      findings,
      startedAt: row.started_at,
      completedAt: row.completed_at,
      createdBy: row.created_by,
      createdAt: row.created_at,
    };
  }
}
