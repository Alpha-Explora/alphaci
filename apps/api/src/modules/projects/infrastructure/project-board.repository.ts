import { Injectable } from '@nestjs/common';
import type { PoolClient } from 'pg';

import { DatabaseService } from '#kernel/db/database.service';
import type { BacklogPriority } from '../domain/backlog-schedule.rules';
import type {
  BoardColor,
  BoardColumnDraft,
  BoardColumnShape,
  BoardStage,
  StoryState,
} from '../domain/project-board.rules';

export interface BoardStoryRow {
  id: string;
  requirement_id: string;
  requirement_name: string;
  title: string;
  acceptance_criteria: string | null;
  progress: StoryState['progress'];
  row_version: number;
  due_date: Date | string | null;
  priority: BacklogPriority | null;
  column_id: string | null;
  assignee_id: string | null;
  assignee_login: string | null;
  verification: StoryState['verification'];
  accepted: boolean;
  test_case_count: number;
  image_count: number;
  comment_count: number;
}

export interface BoardCardChange {
  columnId?: string | null;
  assignee?: { id: string; login: string | null } | null;
}

export interface SaveBoardColumnsInput {
  deliveryProjectId: string;
  storedIds: readonly string[];
  columns: readonly BoardColumnDraft[];
  placements: ReadonlyArray<{ itemId: string; columnIndex: number }>;
}

@Injectable()
export class ProjectBoardRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  async listColumns(deliveryProjectId: string): Promise<BoardColumnShape[]> {
    const result = await this.databaseService.query<{
      id: string;
      stage: BoardStage;
      name: string;
      color: BoardColor;
    }>(
      `
        SELECT id, stage, name, color
        FROM projects.project_board_columns
        WHERE delivery_project_id = $1
        ORDER BY "position", created_at, id;
      `,
      [deliveryProjectId],
    );
    return result.rows;
  }

  async listStories(iterationId: string): Promise<BoardStoryRow[]> {
    const result = await this.databaseService.query<BoardStoryRow>(
      `
        WITH latest_run AS (
          SELECT id
          FROM projects.qa_verification_runs
          WHERE scope = 'project' AND iteration_id = $1
          ORDER BY created_at DESC, id DESC
          LIMIT 1
        )
        SELECT
          story.id,
          story.checklist_id AS requirement_id,
          requirement.name AS requirement_name,
          story.title,
          story.acceptance_criteria,
          story.progress,
          story.row_version,
          story.due_date,
          story.priority,
          card.column_id,
          card.assignee_id,
          card.assignee_login,
          result.status AS verification,
          COALESCE(result.po_status = 'passed', FALSE) AS accepted,
          (
            SELECT COUNT(*)::int
            FROM projects.qa_test_cases test_case
            JOIN projects.qa_test_case_categories category
              ON category.id = test_case.category_id
            WHERE category.item_id = story.id
          ) AS test_case_count,
          (
            SELECT COUNT(*)::int
            FROM projects.story_images image
            WHERE image.item_id = story.id AND image.comment_id IS NULL
          ) AS image_count,
          (
            SELECT COUNT(*)::int
            FROM projects.story_comments comment
            WHERE comment.item_id = story.id
          ) AS comment_count
        FROM projects.qa_checklist_items story
        JOIN projects.qa_checklists requirement
          ON requirement.id = story.checklist_id
        LEFT JOIN projects.project_board_cards card ON card.item_id = story.id
        LEFT JOIN projects.qa_run_items result
          ON result.source_item_id = story.id
         AND result.run_id = (SELECT id FROM latest_run)
        WHERE requirement.iteration_id = $1
          AND requirement.archived_at IS NULL
        ORDER BY
          CASE story.priority
            WHEN 'urgent' THEN 0 WHEN 'high' THEN 1
            WHEN 'medium' THEN 2 WHEN 'low' THEN 3 ELSE 4 END,
          story.due_date ASC NULLS LAST,
          requirement.created_at, requirement.id, story."position";
      `,
      [iterationId],
    );
    return result.rows;
  }

  async saveColumns(input: SaveBoardColumnsInput): Promise<boolean> {
    return this.databaseService.withTransaction(async (client) => {
      await client.query(
        'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))',
        [`project-board:${input.deliveryProjectId}`],
      );
      const stored = await client.query<{ id: string }>(
        `SELECT id FROM projects.project_board_columns WHERE delivery_project_id = $1;`,
        [input.deliveryProjectId],
      );
      const storedIds = new Set(stored.rows.map((row) => row.id));
      if (
        storedIds.size !== input.storedIds.length ||
        input.storedIds.some((id) => !storedIds.has(id))
      ) {
        return false;
      }
      const ids: string[] = [];
      for (const [position, column] of input.columns.entries()) {
        ids.push(
          await this.writeColumn(client, input.deliveryProjectId, position, {
            ...column,
            id: column.id && storedIds.has(column.id) ? column.id : undefined,
          }),
        );
      }
      await client.query(
        `
          INSERT INTO projects.project_board_cards (item_id, column_id)
          SELECT placed.item_id, placed.column_id
          FROM unnest($1::uuid[], $2::uuid[]) AS placed(item_id, column_id)
          JOIN projects.qa_checklist_items story ON story.id = placed.item_id
          ON CONFLICT (item_id)
            DO UPDATE SET column_id = EXCLUDED.column_id, updated_at = NOW();
        `,
        [
          input.placements.map((placement) => placement.itemId),
          input.placements.map((placement) => ids[placement.columnIndex]),
        ],
      );
      await client.query(
        `
          DELETE FROM projects.project_board_columns
          WHERE delivery_project_id = $1 AND id <> ALL($2::uuid[]);
        `,
        [input.deliveryProjectId, ids],
      );
      return true;
    });
  }

  async deleteByDeliveryProject(deliveryProjectId: string): Promise<void> {
    await this.databaseService.query(
      `DELETE FROM projects.project_board_columns WHERE delivery_project_id = $1;`,
      [deliveryProjectId],
    );
  }

  private async writeColumn(
    client: Pick<PoolClient, 'query'>,
    deliveryProjectId: string,
    position: number,
    column: BoardColumnDraft,
  ): Promise<string> {
    if (column.id) {
      await client.query(
        `
          UPDATE projects.project_board_columns
          SET name = $2, color = $3, "position" = $4, updated_at = NOW()
          WHERE id = $1;
        `,
        [column.id, column.name, column.color, position],
      );
      return column.id;
    }
    const inserted = await client.query<{ id: string }>(
      `
        INSERT INTO projects.project_board_columns
          (delivery_project_id, stage, name, color, "position")
        VALUES ($1, $2, $3, $4, $5)
        RETURNING id;
      `,
      [deliveryProjectId, column.stage, column.name, column.color, position],
    );
    const id = inserted.rows[0]?.id;
    if (!id) throw new Error('project_board_columns insert returned no row');
    return id;
  }
}

export async function saveBoardCard(
  client: Pick<PoolClient, 'query'>,
  itemId: string,
  change: BoardCardChange,
): Promise<void> {
  const setsColumn = change.columnId !== undefined;
  const setsAssignee = change.assignee !== undefined;
  if (!setsColumn && !setsAssignee) return;
  await client.query(
    `
      INSERT INTO projects.project_board_cards AS card
        (item_id, column_id, assignee_id, assignee_login)
      VALUES ($1, $2, $3, $4)
      ON CONFLICT (item_id) DO UPDATE SET
        column_id =
          CASE WHEN $5 THEN EXCLUDED.column_id ELSE card.column_id END,
        assignee_id =
          CASE WHEN $6 THEN EXCLUDED.assignee_id ELSE card.assignee_id END,
        assignee_login =
          CASE WHEN $6 THEN EXCLUDED.assignee_login ELSE card.assignee_login END,
        updated_at = NOW();
    `,
    [
      itemId,
      change.columnId ?? null,
      change.assignee?.id ?? null,
      change.assignee?.login ?? null,
      setsColumn,
      setsAssignee,
    ],
  );
}
