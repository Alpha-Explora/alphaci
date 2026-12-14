import { Inject, Injectable } from '@nestjs/common';

import { DatabaseService } from '#kernel/db/database.service';
import {
  ACCESS_DIRECTORY,
  type AccessDirectoryPort,
} from '#kernel/ports/access-directory.port';
import type {
  CreateFeedbackInput,
  FeedbackCategory,
  FeedbackRecord,
  FeedbackStatus,
  UpdateFeedbackInput,
} from '../application/feedback.types';
export type {
  CreateFeedbackInput,
  FeedbackCategory,
  FeedbackRecord,
  FeedbackStatus,
  UpdateFeedbackInput,
} from '../application/feedback.types';

interface FeedbackRow {
  id: string;
  user_id: string;
  category: FeedbackCategory;
  subject: string;
  body: string;
  status: FeedbackStatus;
  admin_response: string | null;
  responded_by: string | null;
  responded_at: string | null;
  created_at: string;
  updated_at: string;
}

@Injectable()
export class FeedbackRepository {
  constructor(
    private readonly databaseService: DatabaseService,
    @Inject(ACCESS_DIRECTORY)
    private readonly accessDirectory: AccessDirectoryPort,
  ) {}

  async create(input: CreateFeedbackInput): Promise<FeedbackRecord> {
    const result = await this.databaseService.query<FeedbackRow>(
      `
        INSERT INTO support.feedback (user_id, category, subject, body)
        VALUES ($1, $2, $3, $4)
        RETURNING *;
      `,
      [input.userId, input.category, input.subject, input.body],
    );
    const row = result.rows[0];
    if (!row) {
      throw new Error('Feedback insert did not return a row');
    }
    const [record] = await this.toRecords([row]);
    return record as FeedbackRecord;
  }

  async listByUser(userId: string): Promise<FeedbackRecord[]> {
    const result = await this.databaseService.query<FeedbackRow>(
      `
        SELECT f.*
        FROM support.feedback AS f
        WHERE f.user_id = $1
        ORDER BY f.created_at DESC;
      `,
      [userId],
    );
    return this.toRecords(result.rows);
  }

  async listAll(status?: FeedbackStatus): Promise<FeedbackRecord[]> {
    const clause = status ? 'WHERE f.status = $1' : '';
    const params = status ? [status] : [];
    const result = await this.databaseService.query<FeedbackRow>(
      `
        SELECT f.*
        FROM support.feedback AS f
        ${clause}
        ORDER BY f.created_at DESC
        LIMIT 200;
      `,
      params,
    );
    return this.toRecords(result.rows);
  }

  async update(
    id: string,
    input: UpdateFeedbackInput,
  ): Promise<FeedbackRecord | null> {
    const result = await this.databaseService.query<FeedbackRow>(
      `
        UPDATE support.feedback
        SET
          status         = COALESCE($2, status),
          admin_response = COALESCE($3, admin_response),
          responded_by   = CASE WHEN $3 IS NOT NULL THEN $4 ELSE responded_by END,
          responded_at   = CASE WHEN $3 IS NOT NULL THEN NOW() ELSE responded_at END,
          updated_at     = NOW()
        WHERE id = $1
        RETURNING *;
      `,
      [
        id,
        input.status ?? null,
        input.adminResponse ?? null,
        input.respondedBy,
      ],
    );
    const [record] = await this.toRecords(result.rows.slice(0, 1));
    return record ?? null;
  }

  private async toRecords(rows: FeedbackRow[]): Promise<FeedbackRecord[]> {
    const logins = new Map(
      (
        await this.accessDirectory.findUsers(rows.map((row) => row.user_id))
      ).map((user) => [user.id, user.login]),
    );
    return rows.map((row) => this.toRecord(row, logins.get(row.user_id)));
  }

  private toRecord(
    row: FeedbackRow,
    userLogin: string | null | undefined,
  ): FeedbackRecord {
    return {
      id: row.id,
      userId: row.user_id,
      userLogin: userLogin ?? null,
      category: row.category,
      subject: row.subject,
      body: row.body,
      status: row.status,
      adminResponse: row.admin_response,
      respondedBy: row.responded_by,
      respondedAt: row.responded_at,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }
}
