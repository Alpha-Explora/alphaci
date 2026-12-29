import { Injectable } from '@nestjs/common';
import type { PoolClient } from 'pg';

import { DatabaseService } from '#kernel/db/database.service';
import { conflict } from '#kernel/http/coded-errors';
import type { BacklogPriority } from '../domain/backlog-schedule.rules';
import type {
  QaChecklistItemInput,
  QaChecklistTargetPersona,
  QaChecklistVerificationType,
} from '../application/qa-checklists/qa-checklists.contracts';
import type {
  QaProgress,
  QaRequirementKind,
} from '../application/qa-checklists/qa-requirements.contracts';
import { saveBoardCard } from './project-board.repository';

export const QA_UNIQUE_VIOLATION = '23505';

export class QaChecklistBatchInsertError extends Error {
  constructor(
    readonly index: number,
    override readonly cause: unknown,
  ) {
    super(`qa_checklists batch insert failed at index ${index}`);
    this.name = 'QaChecklistBatchInsertError';
  }
}

export interface QaChecklistRow {
  id: string;
  workspace_id: string;
  name: string;
  description: string | null;
  version: number;
  archived_at: string | null;
  created_by: string;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
  kind: QaRequirementKind;
  delivery_project_id: string | null;
  iteration_id: string | null;
  legacy_checklist_id: string | null;
}

export interface QaChecklistItemRow {
  id: string;
  checklist_id: string;
  position: number;
  title: string;
  description: string | null;
  target_persona: QaChecklistTargetPersona;
  verification_type: QaChecklistVerificationType;
  test_identifier: string | null;
  acceptance_criteria: string | null;
  progress: QaProgress;
  progress_by: string | null;
  progress_by_login: string | null;
  progress_at: string | null;
  row_version: number;
  updated_at: string;
  due_date?: Date | string | null;
  priority?: BacklogPriority | null;
}

export interface CreateQaChecklistInput {
  workspaceId: string;
  name: string;
  description: string | null;
  createdBy: string;
  items: QaChecklistItemInput[];
  kind: QaRequirementKind;
  deliveryProjectId: string;
  iterationId: string;
}

export interface UpdateQaChecklistMetaPatch {
  name?: string;
  description?: string | null;
}

@Injectable()
export class QaChecklistsRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  async createWithItems(
    input: CreateQaChecklistInput,
  ): Promise<{ checklist: QaChecklistRow; items: QaChecklistItemRow[] }> {
    return this.databaseService.withTransaction((client) =>
      this.insertChecklistWithClient(client, input),
    );
  }

  async createManyWithItems(
    inputs: CreateQaChecklistInput[],
  ): Promise<
    Array<{ checklist: QaChecklistRow; items: QaChecklistItemRow[] }>
  > {
    return this.databaseService.withTransaction(async (client) => {
      const created: Array<{
        checklist: QaChecklistRow;
        items: QaChecklistItemRow[];
      }> = [];
      for (const [index, input] of inputs.entries()) {
        try {
          created.push(await this.insertChecklistWithClient(client, input));
        } catch (error) {
          if (
            typeof error === 'object' &&
            error !== null &&
            (error as { code?: unknown }).code === QA_UNIQUE_VIOLATION
          ) {
            throw new QaChecklistBatchInsertError(index, error);
          }
          throw error;
        }
      }
      return created;
    });
  }

  private async insertChecklistWithClient(
    client: Pick<PoolClient, 'query'>,
    input: CreateQaChecklistInput,
  ): Promise<{ checklist: QaChecklistRow; items: QaChecklistItemRow[] }> {
    if (input.kind === 'functional') {
      const titles = input.items.map((item) => item.title.trim().toLowerCase());
      if (new Set(titles).size !== titles.length) {
        throw conflict(
          'QA_STORY_DUPLICATE',
          'A story with this title already exists in the Feature.',
        );
      }
    }
    const result = await client.query<QaChecklistRow>(
      `
        INSERT INTO projects.qa_checklists
          (workspace_id, name, description, created_by, kind, delivery_project_id, iteration_id)
        VALUES ($1, $2, $3, $4, $5, $6, $7)
        RETURNING *;
      `,
      [
        input.workspaceId,
        input.name,
        input.description,
        input.createdBy,
        input.kind,
        input.deliveryProjectId,
        input.iterationId,
      ],
    );
    const checklist = result.rows[0];
    if (!checklist) {
      throw new Error('projects.qa_checklists INSERT returned no row');
    }

    const items = await this.insertItemsWithClient(
      client,
      checklist.id,
      input.items,
    );
    return { checklist, items };
  }

  async findById(id: string): Promise<QaChecklistRow | null> {
    const result = await this.databaseService.query<QaChecklistRow>(
      `SELECT * FROM projects.qa_checklists WHERE id = $1;`,
      [id],
    );
    return result.rows[0] ?? null;
  }

  async listByWorkspace(
    workspaceId: string,
    includeArchived: boolean,
  ): Promise<QaChecklistRow[]> {
    const result = await this.databaseService.query<QaChecklistRow>(
      `
        SELECT * FROM projects.qa_checklists
        WHERE workspace_id = $1
          AND ($2::boolean OR archived_at IS NULL)
        ORDER BY created_at DESC;
      `,
      [workspaceId, includeArchived],
    );
    return result.rows;
  }

  async countActiveFeaturesByIteration(
    iterationIds: readonly string[],
  ): Promise<Map<string, number>> {
    const counts = new Map<string, number>();
    if (iterationIds.length === 0) {
      return counts;
    }
    const result = await this.databaseService.query<{
      delivery_project_id: string;
      count: string;
    }>(
      `
        SELECT delivery_project_id, count(*)::text AS count
        FROM projects.qa_checklists
        WHERE iteration_id = ANY($1::uuid[])
          AND kind = 'functional'
          AND archived_at IS NULL
        GROUP BY delivery_project_id;
      `,
      [iterationIds],
    );
    for (const row of result.rows) {
      counts.set(row.delivery_project_id, Number(row.count));
    }
    return counts;
  }

  async listByIteration(
    iterationId: string,
    options: { kind?: QaRequirementKind; includeArchived: boolean },
  ): Promise<QaChecklistRow[]> {
    const result = await this.databaseService.query<QaChecklistRow>(
      `
        SELECT * FROM projects.qa_checklists
        WHERE iteration_id = $1
          AND ($2::text IS NULL OR kind = $2)
          AND ($3::boolean OR archived_at IS NULL)
        ORDER BY (kind = 'functional') DESC, created_at, id;
      `,
      [iterationId, options.kind ?? null, options.includeArchived],
    );
    return result.rows;
  }

  async listItemsByChecklistIds(
    checklistIds: string[],
  ): Promise<Map<string, QaChecklistItemRow[]>> {
    const map = new Map<string, QaChecklistItemRow[]>();
    if (checklistIds.length === 0) {
      return map;
    }

    const result = await this.databaseService.query<QaChecklistItemRow>(
      `
        SELECT * FROM projects.qa_checklist_items
        WHERE checklist_id = ANY($1::uuid[])
        ORDER BY checklist_id, "position";
      `,
      [checklistIds],
    );
    for (const row of result.rows) {
      const list = map.get(row.checklist_id) ?? [];
      list.push(row);
      map.set(row.checklist_id, list);
    }
    return map;
  }

  async hasActiveNameConflict(
    workspaceId: string,
    name: string,
    excludeId: string | undefined,
    scope: {
      iterationId: string | null;
      kind: QaRequirementKind;
    },
  ): Promise<boolean> {
    const result = await this.databaseService.query<{ exists: boolean }>(
      `
        SELECT EXISTS (
          SELECT 1 FROM projects.qa_checklists
          WHERE workspace_id = $1
            AND lower(name) = lower($2)
            AND archived_at IS NULL
            AND iteration_id IS NOT DISTINCT FROM $4::uuid
            AND kind = $5
            AND ($3::uuid IS NULL OR id <> $3)
        ) AS exists;
      `,
      [workspaceId, name, excludeId ?? null, scope.iterationId, scope.kind],
    );
    return result.rows[0]?.exists ?? false;
  }

  async updateMeta(
    id: string,
    expectedVersion: number,
    patch: UpdateQaChecklistMetaPatch,
    updatedBy: string,
  ): Promise<QaChecklistRow | null> {
    const result = await this.databaseService.query<QaChecklistRow>(
      `
        UPDATE projects.qa_checklists
        SET
          name = COALESCE($3, name),
          description = CASE WHEN $4::boolean THEN $5 ELSE description END,
          version = version + 1,
          updated_by = $6,
          updated_at = NOW()
        WHERE id = $1
          AND version = $2
          AND archived_at IS NULL
        RETURNING *;
      `,
      [
        id,
        expectedVersion,
        patch.name ?? null,
        patch.description !== undefined,
        patch.description ?? null,
        updatedBy,
      ],
    );
    return result.rows[0] ?? null;
  }

  async archive(id: string, updatedBy: string): Promise<QaChecklistRow | null> {
    const result = await this.databaseService.query<QaChecklistRow>(
      `
        UPDATE projects.qa_checklists
        SET archived_at = COALESCE(archived_at, NOW()), updated_by = $2, updated_at = NOW()
        WHERE id = $1
        RETURNING *;
      `,
      [id, updatedBy],
    );
    return result.rows[0] ?? null;
  }

  async deleteByWorkspace(workspaceId: string): Promise<number> {
    const result = await this.databaseService.query(
      `DELETE FROM projects.qa_checklists WHERE workspace_id = $1;`,
      [workspaceId],
    );
    return result.rowCount ?? 0;
  }

  async deleteByDeliveryProject(deliveryProjectId: string): Promise<number> {
    const result = await this.databaseService.query(
      `DELETE FROM projects.qa_checklists WHERE delivery_project_id = $1;`,
      [deliveryProjectId],
    );
    return result.rowCount ?? 0;
  }

  async insertItemsWithClient(
    client: Pick<PoolClient, 'query'>,
    checklistId: string,
    items: QaChecklistItemInput[],
  ): Promise<QaChecklistItemRow[]> {
    if (items.length === 0) {
      return [];
    }

    const values: unknown[] = [checklistId];
    const rowsSql = items
      .map((item, index) => {
        const base = values.length;
        values.push(
          index,
          item.title,
          item.description ?? null,
          item.targetPersona,
          item.verificationType,
          item.testIdentifier ?? null,
          item.acceptanceCriteria ?? null,
          item.dueDate ?? null,
          item.priority ?? null,
        );
        return `($1, $${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}, $${base + 6}, $${base + 7}, $${base + 8}::date, $${base + 9})`;
      })
      .join(',\n');

    const result = await client.query<QaChecklistItemRow>(
      `
        INSERT INTO projects.qa_checklist_items (
          checklist_id, "position", title, description, target_persona, verification_type, test_identifier,
          acceptance_criteria, due_date, priority
        )
        VALUES ${rowsSql}
        RETURNING *;
      `,
      values,
    );
    const rows = result.rows.sort((a, b) => a.position - b.position);
    for (const row of rows) {
      const assignee = items[row.position]?.assignee;
      if (assignee) await saveBoardCard(client, row.id, { assignee });
    }
    return rows;
  }
}
