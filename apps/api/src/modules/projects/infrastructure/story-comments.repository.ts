import { Injectable } from '@nestjs/common';

import { DatabaseService } from '#kernel/db/database.service';
import type { StoredImage, StoryImageRow } from './story-images.repository';

export interface StoryCommentRow {
  id: string;
  item_id: string;
  body: string;
  created_by: string;
  created_by_login: string;
  created_at: string | Date;
}

export interface CommentImageRow extends StoryImageRow {
  comment_id: string;
}

export interface NewStoryComment {
  itemId: string;
  body: string;
  createdBy: string;
  createdByLogin: string;
  images: readonly StoredImage[];
}

const COMMENT_COLUMNS =
  'id, item_id, body, created_by, created_by_login, created_at';
const SHOWN_COMMENTS = 200;

@Injectable()
export class StoryCommentsRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  async listByItem(itemId: string): Promise<StoryCommentRow[]> {
    const result = await this.databaseService.query<StoryCommentRow>(
      `
        SELECT ${COMMENT_COLUMNS} FROM (
          SELECT ${COMMENT_COLUMNS}
          FROM projects.story_comments
          WHERE item_id = $1
          ORDER BY created_at DESC, id DESC
          LIMIT ${String(SHOWN_COMMENTS)}
        ) AS newest
        ORDER BY created_at, id;
      `,
      [itemId],
    );
    return result.rows;
  }

  async listImages(itemId: string): Promise<CommentImageRow[]> {
    const result = await this.databaseService.query<CommentImageRow>(
      `
        SELECT id, item_id, comment_id, storage_path, content_type, byte_size,
          width, height, created_by_login, created_at
        FROM projects.story_images
        WHERE item_id = $1 AND comment_id IS NOT NULL
        ORDER BY created_at, id;
      `,
      [itemId],
    );
    return result.rows;
  }

  async insert(comment: NewStoryComment): Promise<StoryCommentRow> {
    return this.databaseService.withTransaction(async (client) => {
      const result = await client.query<StoryCommentRow>(
        `
          INSERT INTO projects.story_comments
            (item_id, body, created_by, created_by_login)
          VALUES ($1, $2, $3, $4)
          RETURNING ${COMMENT_COLUMNS};
        `,
        [
          comment.itemId,
          comment.body,
          comment.createdBy,
          comment.createdByLogin,
        ],
      );
      const row = result.rows[0];
      if (!row) throw new Error('story_comments insert returned no row');
      for (const image of comment.images) {
        await client.query(
          `
            INSERT INTO projects.story_images (
              id, item_id, comment_id, storage_path, content_type, byte_size,
              width, height, created_by, created_by_login, created_at
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, clock_timestamp());
          `,
          [
            image.id,
            comment.itemId,
            row.id,
            image.storagePath,
            image.contentType,
            image.byteSize,
            image.width,
            image.height,
            comment.createdBy,
            comment.createdByLogin,
          ],
        );
      }
      return row;
    });
  }

  async find(
    itemId: string,
    commentId: string,
  ): Promise<StoryCommentRow | null> {
    const result = await this.databaseService.query<StoryCommentRow>(
      `SELECT ${COMMENT_COLUMNS} FROM projects.story_comments
       WHERE id = $2 AND item_id = $1;`,
      [itemId, commentId],
    );
    return result.rows[0] ?? null;
  }

  async delete(itemId: string, commentId: string): Promise<string[] | null> {
    return this.databaseService.withTransaction(async (client) => {
      const images = await client.query<{ storage_path: string }>(
        'SELECT storage_path FROM projects.story_images WHERE comment_id = $1;',
        [commentId],
      );
      const deleted = await client.query(
        'DELETE FROM projects.story_comments WHERE id = $2 AND item_id = $1;',
        [itemId, commentId],
      );
      return deleted.rowCount === 0
        ? null
        : images.rows.map((row) => row.storage_path);
    });
  }

  async peopleInvolved(itemId: string): Promise<string[]> {
    const result = await this.databaseService.query<{ id: string }>(
      `
        SELECT assignee_id::text AS id FROM projects.project_board_cards
        WHERE item_id = $1 AND assignee_id IS NOT NULL
        UNION
        SELECT created_by::text FROM projects.story_comments WHERE item_id = $1
        UNION
        SELECT feature.created_by::text
        FROM projects.qa_checklists feature
        JOIN projects.qa_checklist_items story ON story.checklist_id = feature.id
        WHERE story.id = $1;
      `,
      [itemId],
    );
    return result.rows.map(({ id }) => id);
  }
}
