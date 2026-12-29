import { Injectable } from '@nestjs/common';
import type { PoolClient } from 'pg';

import { DatabaseService } from '#kernel/db/database.service';
import { conflict } from '#kernel/http/coded-errors';
import type { BacklogPriority } from '../domain/backlog-schedule.rules';
import type {
  QaChecklistItemInput,
  QaChecklistVerificationType,
} from '../application/qa-checklists/qa-checklists.contracts';
import type {
  QaProgress,
  QaRequirementKind,
} from '../application/qa-checklists/qa-requirements.contracts';
import {
  saveBoardCard,
  type BoardCardChange,
} from './project-board.repository';
import type {
  QaChecklistItemRow,
  QaChecklistRow,
} from './qa-checklists.repository';

export interface StoryTextPatch {
  title?: string;
  acceptanceCriteria?: string | null;
  verificationType?: QaChecklistVerificationType;
  testIdentifier?: string | null;
}

export interface StorySchedulePatch {
  dueDate?: string | null;
  priority?: BacklogPriority | null;
}

export interface StoryWrite {
  text: StoryTextPatch | null;
  schedule: StorySchedulePatch | null;
  progress: QaProgress | null;
  progressBy: { id: string; login: string };
  card: BoardCardChange | null;
}

@Injectable()
export class QaRequirementsRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  async findItem(
    checklistId: string,
    itemId: string,
  ): Promise<QaChecklistItemRow | null> {
    const result = await this.databaseService.query<QaChecklistItemRow>(
      `SELECT * FROM projects.qa_checklist_items WHERE id = $1 AND checklist_id = $2;`,
      [itemId, checklistId],
    );
    return result.rows[0] ?? null;
  }

  async appendItem(
    checklistId: string,
    input: QaChecklistItemInput,
  ): Promise<QaChecklistItemRow> {
    return this.databaseService.withTransaction(async (client) => {
      await this.requireAvailableStoryTitle(client, checklistId, input.title);
      const result = await client.query<QaChecklistItemRow>(
        `
          INSERT INTO projects.qa_checklist_items (
            checklist_id, "position", title, target_persona, verification_type,
            test_identifier, acceptance_criteria, due_date, priority
          )
          SELECT $1, COALESCE(MAX("position") + 1, 0), $2, 'all', $3, $4, $5,
            $6::date, $7
          FROM projects.qa_checklist_items
          WHERE checklist_id = $1
          RETURNING *;
        `,
        [
          checklistId,
          input.title,
          input.verificationType,
          input.testIdentifier ?? null,
          input.acceptanceCriteria ?? null,
          input.dueDate ?? null,
          input.priority ?? null,
        ],
      );
      const row = result.rows[0];
      if (!row) {
        throw new Error('projects.qa_checklist_items INSERT returned no row');
      }
      if (input.assignee)
        await saveBoardCard(client, row.id, { assignee: input.assignee });
      await this.touchChecklist(client, checklistId);
      return row;
    });
  }

  async updateStory(
    checklistId: string,
    itemId: string,
    expectedRowVersion: number | null,
    write: StoryWrite,
  ): Promise<QaChecklistItemRow | null> {
    return this.databaseService.withTransaction(async (client) => {
      if (write.text?.title !== undefined) {
        await this.requireAvailableStoryTitle(
          client,
          checklistId,
          write.text.title,
          itemId,
        );
      }
      const row = await this.writeStoryRow(
        client,
        checklistId,
        itemId,
        expectedRowVersion,
        write,
      );
      if (!row) return null;
      if (write.text) await this.touchChecklist(client, checklistId);
      if (write.card) await saveBoardCard(client, itemId, write.card);
      return row;
    });
  }

  private async writeStoryRow(
    client: Pick<PoolClient, 'query'>,
    checklistId: string,
    itemId: string,
    expectedRowVersion: number | null,
    { text, schedule, progress, progressBy }: StoryWrite,
  ): Promise<QaChecklistItemRow | null> {
    const result = await client.query<QaChecklistItemRow>(
      `
        UPDATE projects.qa_checklist_items
        SET
          title = COALESCE($4, title),
          acceptance_criteria =
            CASE WHEN $5::boolean THEN $6 ELSE acceptance_criteria END,
          verification_type = COALESCE($7, verification_type),
          test_identifier =
            CASE WHEN $8::boolean THEN $9 ELSE test_identifier END,
          due_date = CASE WHEN $10::boolean THEN $11::date ELSE due_date END,
          priority = CASE WHEN $12::boolean THEN $13 ELSE priority END,
          progress = CASE WHEN $14::boolean THEN $15 ELSE progress END,
          progress_by = CASE WHEN $14::boolean THEN $16 ELSE progress_by END,
          progress_by_login =
            CASE WHEN $14::boolean THEN $17 ELSE progress_by_login END,
          progress_at = CASE WHEN $14::boolean THEN NOW() ELSE progress_at END,
          row_version = row_version + CASE WHEN $18::boolean THEN 1 ELSE 0 END,
          updated_at = CASE WHEN $19::boolean THEN NOW() ELSE updated_at END
        WHERE id = $1 AND checklist_id = $2
          AND ($3::integer IS NULL OR row_version = $3::integer)
        RETURNING *;
      `,
      [
        itemId,
        checklistId,
        expectedRowVersion,
        text?.title ?? null,
        text?.acceptanceCriteria !== undefined,
        text?.acceptanceCriteria ?? null,
        text?.verificationType ?? null,
        text?.testIdentifier !== undefined,
        text?.testIdentifier ?? null,
        schedule?.dueDate !== undefined,
        schedule?.dueDate ?? null,
        schedule?.priority !== undefined,
        schedule?.priority ?? null,
        progress !== null,
        progress,
        progressBy.id,
        progressBy.login,
        text !== null || progress !== null,
        text !== null || progress !== null || schedule !== null,
      ],
    );
    return result.rows[0] ?? null;
  }

  private async requireAvailableStoryTitle(
    client: PoolClient,
    checklistId: string,
    title: string,
    itemId: string | null = null,
  ): Promise<void> {
    await client.query(
      'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))',
      [`story-title:${checklistId}`],
    );
    const duplicate = await client.query(
      `SELECT 1
       FROM projects.qa_checklist_items AS item
       JOIN projects.qa_checklists AS feature ON feature.id = item.checklist_id
       WHERE feature.id = $1 AND feature.kind = 'functional'
         AND lower(btrim(item.title)) = lower(btrim($2))
         AND item.id IS DISTINCT FROM $3::uuid
         AND NOT EXISTS (
           SELECT 1 FROM projects.qa_checklist_items AS current
           WHERE current.id = $3 AND lower(btrim(current.title)) = lower(btrim($2))
         )
       LIMIT 1`,
      [checklistId, title, itemId],
    );
    if (duplicate.rows.length) {
      throw conflict(
        'QA_STORY_DUPLICATE',
        'A story with this title already exists in the Feature.',
      );
    }
  }

  async deleteItem(
    checklistId: string,
    itemId: string,
  ): Promise<'deleted' | 'missing' | 'in_open_run'> {
    return this.databaseService.withTransaction(async (client) => {
      const item = await client.query(
        `SELECT id FROM projects.qa_checklist_items
         WHERE id = $1 AND checklist_id = $2 FOR UPDATE`,
        [itemId, checklistId],
      );
      if (!item.rows.length) return 'missing';
      const openRun = await client.query(
        `SELECT 1 FROM projects.qa_run_items AS item
         JOIN projects.qa_verification_runs AS run ON run.id = item.run_id
         WHERE item.source_item_id = $1
           AND run.scope = 'project' AND run.status = 'open'
         LIMIT 1`,
        [itemId],
      );
      if (openRun.rows.length) return 'in_open_run';
      await client.query(
        `DELETE FROM projects.qa_checklist_items WHERE id = $1 AND checklist_id = $2;`,
        [itemId, checklistId],
      );
      await this.touchChecklist(client, checklistId);
      return 'deleted';
    });
  }

  async reorderItems(checklistId: string, itemIds: string[]): Promise<boolean> {
    return this.databaseService.withTransaction(async (client) => {
      const current = await client.query<{ id: string }>(
        `SELECT id FROM projects.qa_checklist_items WHERE checklist_id = $1 FOR UPDATE;`,
        [checklistId],
      );
      const currentIds = new Set(current.rows.map((row) => row.id));
      if (
        itemIds.length !== currentIds.size ||
        new Set(itemIds).size !== itemIds.length ||
        !itemIds.every((id) => currentIds.has(id))
      ) {
        return false;
      }
      for (const [position, id] of itemIds.entries()) {
        await client.query(
          `UPDATE projects.qa_checklist_items SET "position" = $3 WHERE id = $1 AND checklist_id = $2;`,
          [id, checklistId, position],
        );
      }
      await this.touchChecklist(client, checklistId);
      return true;
    });
  }

  async listItemsByIds(
    ids: string[],
  ): Promise<Map<string, QaChecklistItemRow>> {
    const map = new Map<string, QaChecklistItemRow>();
    if (ids.length === 0) {
      return map;
    }
    const result = await this.databaseService.query<QaChecklistItemRow>(
      `SELECT * FROM projects.qa_checklist_items WHERE id = ANY($1::uuid[]);`,
      [ids],
    );
    for (const row of result.rows) {
      map.set(row.id, row);
    }
    return map;
  }

  async requirementsChangedSince(
    iterationId: string,
    since: string,
  ): Promise<boolean> {
    const result = await this.databaseService.query<{ changed: boolean }>(
      `
        SELECT EXISTS (
          SELECT 1 FROM projects.qa_checklists
          WHERE iteration_id = $1 AND updated_at > $2::timestamptz
        ) AS changed;
      `,
      [iterationId, since],
    );
    return result.rows[0]?.changed ?? false;
  }

  async listActiveByIteration(iterationId: string): Promise<QaChecklistRow[]> {
    const result = await this.databaseService.query<QaChecklistRow>(
      `
        SELECT * FROM projects.qa_checklists
        WHERE iteration_id = $1 AND archived_at IS NULL
        ORDER BY (kind = 'functional') DESC, created_at, id;
      `,
      [iterationId],
    );
    return result.rows;
  }

  async listByWorkspace(
    workspaceId: string,
    includeArchived: boolean,
    iterationIds: readonly string[],
  ): Promise<QaChecklistRow[]> {
    const result = await this.databaseService.query<QaChecklistRow>(
      `
        SELECT * FROM projects.qa_checklists
        WHERE workspace_id = $1 AND ($2::boolean OR archived_at IS NULL)
          AND iteration_id = ANY($3::uuid[])
        ORDER BY (kind = 'functional') DESC, created_at, id;
      `,
      [workspaceId, includeArchived, iterationIds],
    );
    return result.rows;
  }

  async countActiveByIteration(
    iterationId: string,
    kind?: QaRequirementKind,
  ): Promise<number> {
    const result = await this.databaseService.query<{ n: string }>(
      `
        SELECT COUNT(*) AS n FROM projects.qa_checklists
        WHERE iteration_id = $1 AND archived_at IS NULL
          AND ($2::text IS NULL OR kind = $2);
      `,
      [iterationId, kind ?? null],
    );
    return Number(result.rows[0]?.n ?? 0);
  }

  private async touchChecklist(
    client: Pick<PoolClient, 'query'>,
    checklistId: string,
  ): Promise<void> {
    await client.query(
      `UPDATE projects.qa_checklists SET updated_at = NOW() WHERE id = $1;`,
      [checklistId],
    );
  }
}
