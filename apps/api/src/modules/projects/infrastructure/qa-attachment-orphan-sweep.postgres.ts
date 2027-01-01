import { Injectable } from '@nestjs/common';

import { DatabaseService } from '#kernel/db/database.service.js';

export const QA_ORPHAN_GRACE_SECONDS = 60 * 60;

export const QA_ORPHAN_SWEEP_BATCH_SIZE = 500;

const SWEEP_LOCK_KEY = 'projects.qa_attachment_objects.orphan_sweep';

@Injectable()
export class PostgresQaAttachmentOrphanSweep {
  constructor(private readonly database: DatabaseService) {}

  async sweepOnce(
    batchSize: number = QA_ORPHAN_SWEEP_BATCH_SIZE,
    graceSeconds: number = QA_ORPHAN_GRACE_SECONDS,
  ): Promise<number | null> {
    return this.database.withTransaction(async (client) => {
      const lock = await client.query<{ acquired: boolean }>(
        'SELECT pg_try_advisory_xact_lock(hashtextextended($1, 0)) AS acquired',
        [SWEEP_LOCK_KEY],
      );
      if (lock.rows[0]?.acquired !== true) {
        return null;
      }

      const result = await client.query(
        `DELETE FROM projects.qa_attachment_objects AS objects
         WHERE objects.storage_path IN (
           SELECT candidate.storage_path
           FROM projects.qa_attachment_objects AS candidate
           WHERE candidate.created_at < NOW() - ($1::int * INTERVAL '1 second')
             AND NOT EXISTS (
               SELECT 1
               FROM projects.qa_run_item_attachments AS attachment
               WHERE attachment.storage_path = candidate.storage_path
             )
             AND NOT EXISTS (
               SELECT 1
               FROM projects.story_images AS image
               WHERE image.storage_path = candidate.storage_path
             )
           ORDER BY candidate.created_at, candidate.storage_path
           LIMIT $2::int
         )`,
        [graceSeconds, batchSize],
      );
      return result.rowCount ?? 0;
    });
  }
}
