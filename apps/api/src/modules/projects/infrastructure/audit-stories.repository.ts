import { Injectable } from '@nestjs/common';

import { DatabaseService } from '#kernel/db/database.service';
import { likeContains } from '#kernel/text/like-pattern';

const MAX_MATCHES = 200;

@Injectable()
export class AuditStoriesRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  async findTitles(itemIds: readonly string[]): Promise<Map<string, string>> {
    if (itemIds.length === 0) return new Map();
    const result = await this.databaseService.query<{
      id: string;
      title: string;
    }>(
      `
        SELECT id::text AS id, title
        FROM projects.qa_checklist_items
        WHERE id::text = ANY($1::text[])
        UNION ALL
        SELECT id::text AS id, title
        FROM projects.qa_run_items
        WHERE id::text = ANY($1::text[]);
      `,
      [itemIds],
    );
    return new Map(result.rows.map(({ id, title }) => [id, title]));
  }

  async findIdsByTitle(
    deliveryProjectId: string,
    search: string,
  ): Promise<string[]> {
    const result = await this.databaseService.query<{ id: string }>(
      `
        WITH stories AS (
          SELECT story.id
          FROM projects.qa_checklist_items story
          JOIN projects.qa_checklists requirement
            ON requirement.id = story.checklist_id
          WHERE requirement.delivery_project_id = $1
            AND story.title ILIKE $2
          ORDER BY story.id
          LIMIT ${String(MAX_MATCHES)}
        )
        SELECT id::text AS id FROM stories
        UNION
        SELECT run_item.id::text AS id
        FROM projects.qa_run_items run_item
        JOIN stories ON stories.id = run_item.source_item_id;
      `,
      [deliveryProjectId, likeContains(search)],
    );
    return result.rows.map(({ id }) => id);
  }
}
