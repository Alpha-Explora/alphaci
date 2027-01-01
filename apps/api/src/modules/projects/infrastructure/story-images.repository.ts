import { Injectable } from '@nestjs/common';

import { DatabaseService } from '#kernel/db/database.service';
import type { QaAttachmentContentType } from '../domain/qa-attachment-image.rules';

export interface StoryImageRow {
  id: string;
  item_id: string;
  storage_path: string;
  content_type: QaAttachmentContentType;
  byte_size: number;
  width: number;
  height: number;
  created_by_login: string | null;
  created_at: string | Date;
}

export interface StoredImage {
  id: string;
  storagePath: string;
  contentType: QaAttachmentContentType;
  byteSize: number;
  width: number;
  height: number;
}

export interface NewStoryImage extends StoredImage {
  itemId: string;
  createdBy: string;
  createdByLogin: string;
  maxPerStory: number;
}

const COLUMNS = `id, item_id, storage_path, content_type, byte_size, width,
  height, created_by_login, created_at`;

@Injectable()
export class StoryImagesRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  async listByItem(itemId: string): Promise<StoryImageRow[]> {
    const result = await this.databaseService.query<StoryImageRow>(
      `
        SELECT ${COLUMNS}
        FROM projects.story_images
        WHERE item_id = $1 AND comment_id IS NULL
        ORDER BY created_at, id;
      `,
      [itemId],
    );
    return result.rows;
  }

  async pathsOfStory(itemId: string): Promise<string[]> {
    const result = await this.databaseService.query<{ storage_path: string }>(
      'SELECT storage_path FROM projects.story_images WHERE item_id = $1;',
      [itemId],
    );
    return result.rows.map((row) => row.storage_path);
  }

  async insert(image: NewStoryImage): Promise<StoryImageRow | null> {
    return this.databaseService.withTransaction(async (client) => {
      await client.query(
        `SELECT 1 FROM projects.qa_checklist_items WHERE id = $1 FOR UPDATE;`,
        [image.itemId],
      );
      const result = await client.query<StoryImageRow>(
        `
          INSERT INTO projects.story_images (
            id, item_id, storage_path, content_type, byte_size, width, height,
            created_by, created_by_login
          )
          SELECT $1, story.id, $3, $4, $5, $6, $7, $8, $9
          FROM projects.qa_checklist_items story
          WHERE story.id = $2
            AND (
              SELECT COUNT(*) FROM projects.story_images
              WHERE item_id = $2 AND comment_id IS NULL
            ) < $10
          RETURNING ${COLUMNS};
        `,
        [
          image.id,
          image.itemId,
          image.storagePath,
          image.contentType,
          image.byteSize,
          image.width,
          image.height,
          image.createdBy,
          image.createdByLogin,
          image.maxPerStory,
        ],
      );
      return result.rows[0] ?? null;
    });
  }

  async delete(itemId: string, imageId: string): Promise<StoryImageRow | null> {
    const result = await this.databaseService.query<StoryImageRow>(
      `
        DELETE FROM projects.story_images
        WHERE id = $2 AND item_id = $1 AND comment_id IS NULL
        RETURNING ${COLUMNS};
      `,
      [itemId, imageId],
    );
    return result.rows[0] ?? null;
  }
}
