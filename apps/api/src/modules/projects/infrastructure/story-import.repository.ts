import { Injectable } from '@nestjs/common';
import type { PoolClient } from 'pg';

import { DatabaseService } from '#kernel/db/database.service';
import { conflict } from '#kernel/http/coded-errors';
import type {
  ImportedFeature,
  ImportedStory,
} from '../domain/story-import.rules';

export interface StoryImportTarget {
  workspaceId: string;
  deliveryProjectId: string;
  iterationId: string;
  createdBy: string;
  maxStories: number;
}

export interface ImportedFeatureResult {
  requirementId: string;
  name: string;
  created: boolean;
  added: number;
  skipped: number;
}

@Injectable()
export class StoryImportRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  async importFeatures(
    target: StoryImportTarget,
    features: readonly ImportedFeature[],
  ): Promise<ImportedFeatureResult[]> {
    return this.databaseService.withTransaction(async (client) => {
      await this.lock(client, `story-import:${target.iterationId}`);
      const results: ImportedFeatureResult[] = [];
      for (const feature of features) {
        results.push(await this.importFeature(client, target, feature));
      }
      return results;
    });
  }

  private async importFeature(
    client: PoolClient,
    target: StoryImportTarget,
    feature: ImportedFeature,
  ): Promise<ImportedFeatureResult> {
    const { id, name, created } = await this.featureNamed(
      client,
      target,
      feature.name,
    );
    await this.lock(client, `story-title:${id}`);
    const added = await this.appendStories(client, id, feature.stories);
    if (added > 0) {
      const total = await client.query<{ n: string }>(
        `UPDATE projects.qa_checklists SET updated_at = NOW() WHERE id = $1
         RETURNING (
           SELECT COUNT(*) FROM projects.qa_checklist_items
           WHERE checklist_id = $1
         ) AS n`,
        [id],
      );
      if (Number(total.rows[0]?.n ?? 0) > target.maxStories) {
        throw conflict(
          'STORY_IMPORT_LIMIT',
          `"${name}" would hold more than ${String(target.maxStories)} stories. Nothing was imported.`,
        );
      }
    }
    return {
      requirementId: id,
      name,
      created,
      added,
      skipped: feature.stories.length - added,
    };
  }

  private async featureNamed(
    client: PoolClient,
    target: StoryImportTarget,
    name: string,
  ): Promise<{ id: string; name: string; created: boolean }> {
    const inserted = await client.query<{ id: string; name: string }>(
      `INSERT INTO projects.qa_checklists
         (workspace_id, name, created_by, kind, delivery_project_id, iteration_id)
       SELECT $1::uuid, $2::text, $3::uuid, 'functional', $4::uuid, $5::uuid
       WHERE NOT EXISTS (
         SELECT 1 FROM projects.qa_checklists
         WHERE iteration_id = $5 AND kind = 'functional'
           AND archived_at IS NULL AND lower(btrim(name)) = lower(btrim($2))
       )
       ON CONFLICT DO NOTHING
       RETURNING id, name`,
      [
        target.workspaceId,
        name,
        target.createdBy,
        target.deliveryProjectId,
        target.iterationId,
      ],
    );
    const created = inserted.rows[0];
    if (created) return { ...created, created: true };
    const existing = await client.query<{ id: string; name: string }>(
      `SELECT id, name FROM projects.qa_checklists
       WHERE iteration_id = $1 AND kind = 'functional'
         AND archived_at IS NULL AND lower(btrim(name)) = lower(btrim($2))
       ORDER BY created_at, id
       LIMIT 1`,
      [target.iterationId, name],
    );
    const row = existing.rows[0];
    if (!row) {
      throw conflict(
        'STORY_IMPORT_CHANGED',
        `"${name}" changed while the stories were imported. Try again.`,
      );
    }
    return { ...row, created: false };
  }

  private async appendStories(
    client: PoolClient,
    checklistId: string,
    stories: readonly ImportedStory[],
  ): Promise<number> {
    const inserted = await client.query(
      `INSERT INTO projects.qa_checklist_items (
         checklist_id, "position", title, target_persona, verification_type,
         acceptance_criteria, priority, due_date
       )
       SELECT $1::uuid,
              last."position" + ROW_NUMBER() OVER (ORDER BY story.ordinal),
              story.title, 'all', 'manual', story.criteria, story.priority,
              story.due_date
       FROM unnest($2::text[], $3::text[], $4::text[], $5::date[])
         WITH ORDINALITY
         AS story(title, criteria, priority, due_date, ordinal)
       CROSS JOIN (
         SELECT COALESCE(MAX("position"), -1) AS "position"
         FROM projects.qa_checklist_items WHERE checklist_id = $1
       ) AS last
       WHERE NOT EXISTS (
         SELECT 1 FROM projects.qa_checklist_items AS item
         WHERE item.checklist_id = $1
           AND lower(btrim(item.title)) = lower(btrim(story.title))
       )`,
      [
        checklistId,
        stories.map(({ title }) => title),
        stories.map(({ acceptanceCriteria }) => acceptanceCriteria),
        stories.map(({ priority }) => priority),
        stories.map(({ dueDate }) => dueDate),
      ],
    );
    return inserted.rowCount ?? 0;
  }

  private async lock(client: PoolClient, name: string): Promise<void> {
    await client.query(
      'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))',
      [name],
    );
  }
}
