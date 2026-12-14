import { Injectable } from '@nestjs/common';

import { DatabaseService } from '#kernel/db/database.service';
import type {
  QaAttachmentContentTypeName,
  QaAttachmentKind,
  QaAttachmentSource,
} from '../application/qa-runs/qa-runs.contracts';
import { lockOpenRunForItemWrite } from './qa-runs.repository';

export interface QaRunItemAttachmentRow {
  id: string;
  run_id: string;
  run_item_id: string;
  kind: QaAttachmentKind;
  storage_path: string;
  content_type: QaAttachmentContentTypeName;
  byte_size: number;
  width: number;
  height: number;
  caption: string | null;
  source: QaAttachmentSource;
  test_title: string | null;
  created_by: string | null;
  created_by_login: string | null;
  created_at: string | Date;
}

export interface InsertQaAttachmentInput {
  id: string;
  runId: string;
  runItemId: string;
  kind: QaAttachmentKind;
  storagePath: string;
  contentType: QaAttachmentContentTypeName;
  byteSize: number;
  width: number;
  height: number;
  caption: string | null;
  source: QaAttachmentSource;
  createdBy: string;
  createdByLogin: string;
  maxHumanPerItem: number;
}

export class QaAttachmentLimitReachedError extends Error {
  constructor(public readonly max: number) {
    super(`QA run item already holds ${max} human attachments`);
    this.name = 'QaAttachmentLimitReachedError';
  }
}

export class QaAttachmentItemGoneError extends Error {
  constructor(itemId: string) {
    super(`QA run item ${itemId} no longer exists`);
    this.name = 'QaAttachmentItemGoneError';
  }
}

const COLUMNS = `id, run_id, run_item_id, kind, storage_path, content_type,
  byte_size, width, height, caption, source, test_title, created_by,
  created_by_login, created_at`;

@Injectable()
export class QaRunAttachmentsRepository {
  constructor(private readonly databaseService: DatabaseService) {}

  async insert(
    input: InsertQaAttachmentInput,
  ): Promise<QaRunItemAttachmentRow> {
    return this.databaseService.withTransaction(async (client) => {
      await lockOpenRunForItemWrite(client, input.runId);
      const item = await client.query(
        `SELECT 1 FROM projects.qa_run_items WHERE id = $1 AND run_id = $2 FOR UPDATE;`,
        [input.runItemId, input.runId],
      );
      if (item.rowCount === 0) {
        throw new QaAttachmentItemGoneError(input.runItemId);
      }
      const counted = await client.query<{ count: string }>(
        `
          SELECT COUNT(*) AS count
          FROM projects.qa_run_item_attachments
          WHERE run_item_id = $1 AND kind <> 'automated';
        `,
        [input.runItemId],
      );
      if (Number(counted.rows[0]?.count ?? 0) >= input.maxHumanPerItem) {
        throw new QaAttachmentLimitReachedError(input.maxHumanPerItem);
      }
      const result = await client.query<QaRunItemAttachmentRow>(
        `
          INSERT INTO projects.qa_run_item_attachments (
            id, run_id, run_item_id, kind, storage_path, content_type, byte_size,
            width, height, caption, source, created_by, created_by_login
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
          RETURNING ${COLUMNS};
        `,
        [
          input.id,
          input.runId,
          input.runItemId,
          input.kind,
          input.storagePath,
          input.contentType,
          input.byteSize,
          input.width,
          input.height,
          input.caption,
          input.source,
          input.createdBy,
          input.createdByLogin,
        ],
      );
      const row = result.rows[0];
      if (!row) {
        throw new Error('qa_run_item_attachments INSERT returned no row');
      }
      return row;
    });
  }

  async deleteById(
    runId: string,
    attachmentId: string,
  ): Promise<QaRunItemAttachmentRow | null> {
    return this.databaseService.withTransaction(async (client) => {
      await lockOpenRunForItemWrite(client, runId);
      const result = await client.query<QaRunItemAttachmentRow>(
        `
          DELETE FROM projects.qa_run_item_attachments
          WHERE id = $1 AND run_id = $2
          RETURNING ${COLUMNS};
        `,
        [attachmentId, runId],
      );
      return result.rows[0] ?? null;
    });
  }

  async findForRun(
    runId: string,
    attachmentId: string,
  ): Promise<QaRunItemAttachmentRow | null> {
    const result = await this.databaseService.query<QaRunItemAttachmentRow>(
      `SELECT ${COLUMNS} FROM projects.qa_run_item_attachments WHERE id = $1 AND run_id = $2;`,
      [attachmentId, runId],
    );
    return result.rows[0] ?? null;
  }

  async listByItem(
    runId: string,
    runItemId: string,
  ): Promise<QaRunItemAttachmentRow[]> {
    const result = await this.databaseService.query<QaRunItemAttachmentRow>(
      `
        SELECT ${COLUMNS}
        FROM projects.qa_run_item_attachments
        WHERE run_id = $1 AND run_item_id = $2
        ORDER BY created_at DESC, id DESC;
      `,
      [runId, runItemId],
    );
    return result.rows;
  }

  async listByRun(runId: string): Promise<QaRunItemAttachmentRow[]> {
    const result = await this.databaseService.query<QaRunItemAttachmentRow>(
      `
        SELECT ${COLUMNS}
        FROM projects.qa_run_item_attachments
        WHERE run_id = $1
        ORDER BY created_at DESC, id DESC;
      `,
      [runId],
    );
    return result.rows;
  }

  async countsByItem(runId: string): Promise<Map<string, number>> {
    const result = await this.databaseService.query<{
      run_item_id: string;
      count: string;
    }>(
      `
        SELECT run_item_id, COUNT(*) AS count
        FROM projects.qa_run_item_attachments
        WHERE run_id = $1
        GROUP BY run_item_id;
      `,
      [runId],
    );
    return new Map(
      result.rows.map((row) => [row.run_item_id, Number(row.count)]),
    );
  }
}
