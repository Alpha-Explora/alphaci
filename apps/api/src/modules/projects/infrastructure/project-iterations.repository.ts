import { Injectable } from '@nestjs/common';

import { DatabaseService } from '#kernel/db/database.service';

export type ProjectIterationStatus = 'active' | 'delivered';

export const ITERATION_UNIQUE_VIOLATION = '23505';

export interface StartNextIterationInput {
  deliveryProjectId: string;
  startedBy: string;
  startedByLogin: string;
  goal: string | null;
  version?: { major: number; minor: number; patch: number };
  revisionType?: 'major' | 'minor' | 'patch';
}

export interface ProjectIterationRow {
  id: string;
  delivery_project_id: string;
  number: number;
  goal: string | null;
  status: ProjectIterationStatus;
  started_at: string;
  started_by: string | null;
  started_by_login: string | null;
  delivered_at: string | null;
  delivered_by: string | null;
  delivered_by_login: string | null;
  signoff_run_id: string | null;
  delivery_json: unknown;
  version_major?: number;
  version_minor?: number;
  version_patch?: number;
  revision_type?: 'major' | 'minor' | 'patch';
}

@Injectable()
export class ProjectIterationsRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  async findById(id: string): Promise<ProjectIterationRow | null> {
    const result = await this.databaseService.query<ProjectIterationRow>(
      `SELECT * FROM projects.project_iterations WHERE id = $1;`,
      [id],
    );
    return result.rows[0] ?? null;
  }

  async findCurrent(
    deliveryProjectId: string,
  ): Promise<ProjectIterationRow | null> {
    const result = await this.databaseService.query<ProjectIterationRow>(
      `
        SELECT * FROM projects.project_iterations
        WHERE delivery_project_id = $1
        ORDER BY (status = 'active') DESC, number DESC
        LIMIT 1;
      `,
      [deliveryProjectId],
    );
    return result.rows[0] ?? null;
  }

  async list(deliveryProjectId: string): Promise<ProjectIterationRow[]> {
    const result = await this.databaseService.query<ProjectIterationRow>(
      `
        SELECT * FROM projects.project_iterations
        WHERE delivery_project_id = $1
        ORDER BY number DESC;
      `,
      [deliveryProjectId],
    );
    return result.rows;
  }

  async insertFirstIfNone(
    deliveryProjectIds: readonly string[],
  ): Promise<void> {
    if (deliveryProjectIds.length === 0) {
      return;
    }
    await this.databaseService.query(
      `
        INSERT INTO projects.project_iterations (delivery_project_id, number, status)
        SELECT p.id, 1, 'active'
        FROM unnest($1::uuid[]) AS p(id)
        WHERE NOT EXISTS (
          SELECT 1 FROM projects.project_iterations i
          WHERE i.delivery_project_id = p.id
        )
        ON CONFLICT DO NOTHING;
      `,
      [deliveryProjectIds],
    );
  }

  async findCurrentByDeliveryProjects(
    deliveryProjectIds: readonly string[],
  ): Promise<Map<string, ProjectIterationRow>> {
    const map = new Map<string, ProjectIterationRow>();
    if (deliveryProjectIds.length === 0) {
      return map;
    }
    const result = await this.databaseService.query<ProjectIterationRow>(
      `
        SELECT DISTINCT ON (delivery_project_id) *
        FROM projects.project_iterations
        WHERE delivery_project_id = ANY($1::uuid[])
        ORDER BY delivery_project_id, (status = 'active') DESC, number DESC;
      `,
      [deliveryProjectIds],
    );
    for (const row of result.rows) {
      map.set(row.delivery_project_id, row);
    }
    return map;
  }

  async recordRepositoryDelivery(
    iterationId: string,
    entry: { projectId: string; uatHeadSha: string },
  ): Promise<ProjectIterationRow | null> {
    const result = await this.databaseService.query<ProjectIterationRow>(
      `
        UPDATE projects.project_iterations i
        SET delivery_json = jsonb_build_object(
          'repositories',
          COALESCE(
            (
              SELECT jsonb_agg(e ORDER BY e->>'repoFullName')
              FROM jsonb_array_elements(
                COALESCE(i.delivery_json->'repositories', '[]'::jsonb)
              ) e
              WHERE NOT (e->>'projectId' = $2 AND e->>'uatHeadSha' <> $3)
            ),
            '[]'::jsonb
          )
          || CASE
            WHEN EXISTS (
              SELECT 1
              FROM jsonb_array_elements(
                COALESCE(i.delivery_json->'repositories', '[]'::jsonb)
              ) e
              WHERE e->>'projectId' = $2 AND e->>'uatHeadSha' = $3
            ) THEN '[]'::jsonb
            ELSE jsonb_build_array($4::jsonb)
          END
        )
        WHERE i.id = $1 AND i.status = 'active'
        RETURNING i.*;
      `,
      [iterationId, entry.projectId, entry.uatHeadSha, JSON.stringify(entry)],
    );
    return result.rows[0] ?? null;
  }

  async markDelivered(
    iterationId: string,
    input: {
      deliveredBy: string;
      deliveredByLogin: string;
      signoffRunId: string;
      deliveryJson: unknown;
    },
  ): Promise<ProjectIterationRow | null> {
    const result = await this.databaseService.query<ProjectIterationRow>(
      `
        UPDATE projects.project_iterations
        SET status = 'delivered',
            delivered_at = NOW(),
            delivered_by = $2,
            delivered_by_login = $3,
            signoff_run_id = $4,
            delivery_json = $5::jsonb
        WHERE id = $1 AND status = 'active'
        RETURNING *;
      `,
      [
        iterationId,
        input.deliveredBy,
        input.deliveredByLogin,
        input.signoffRunId,
        JSON.stringify(input.deliveryJson),
      ],
    );
    return result.rows[0] ?? null;
  }

  async startNext(
    input: StartNextIterationInput,
  ): Promise<ProjectIterationRow> {
    const created = await this.databaseService.query<ProjectIterationRow>(
      `
        INSERT INTO projects.project_iterations
          (delivery_project_id, number, status, goal, started_by, started_by_login,
           version_major, version_minor, version_patch, revision_type)
        SELECT $1, COALESCE(latest.number, 0) + 1, 'active', $2, $3, $4,
          COALESCE($5::int, latest.version_major, 1),
          COALESCE($6::int, latest.version_minor + 1, 0),
          COALESCE($7::int, 0),
          COALESCE($8::text, 'minor')
        FROM (SELECT 1) AS one
        LEFT JOIN LATERAL (
          SELECT number, version_major, version_minor
          FROM projects.project_iterations
          WHERE delivery_project_id = $1
          ORDER BY number DESC
          LIMIT 1
        ) AS latest ON TRUE
        RETURNING *;
      `,
      [
        input.deliveryProjectId,
        input.goal,
        input.startedBy,
        input.startedByLogin,
        input.version?.major ?? null,
        input.version?.minor ?? null,
        input.version?.patch ?? null,
        input.revisionType ?? null,
      ],
    );
    const iteration = created.rows[0];
    if (!iteration) {
      throw new Error('projects.project_iterations INSERT returned no row');
    }
    return iteration;
  }
}
