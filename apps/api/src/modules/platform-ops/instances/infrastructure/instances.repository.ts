import type {
  InstanceOutage,
  InstanceOutageState,
  InstanceState,
} from '@alphaci/api-contracts';
import { Injectable } from '@nestjs/common';

import { DatabaseService } from '#kernel/db/database.service';
import type {
  CheckedState,
  CheckOutcome,
} from '../domain/instance-health.rules';

export interface StoredInstance extends CheckedState {
  id: string;
  name: string;
  url: string;
  checkedAt: Date | null;
  answeredAt: Date | null;
  runningSince: Date | null;
  version: string | null;
  addedAt: Date;
}

export interface InstanceAnswer {
  answeredAt: Date;
  runningSince: Date | null;
  version: string | null;
}

interface InstanceRow {
  id: string;
  name: string;
  url: string;
  state: InstanceState;
  failures: number;
  failing_since: Date | null;
  checked_at: Date | null;
  answered_at: Date | null;
  running_since: Date | null;
  version: string | null;
  added_at: Date;
}

interface OutageRow {
  instance_id: string;
  state: InstanceOutageState;
  started_at: Date;
  ended_at: Date | null;
}

const COLUMNS = `id, name, url, state, failures, failing_since, checked_at,
  answered_at, running_since, version, added_at`;

const UNIQUE_VIOLATION = '23505';

const date = (value: Date | string | null): Date | null =>
  value === null ? null : new Date(value);

function toInstance(row: InstanceRow): StoredInstance {
  return {
    id: row.id,
    name: row.name,
    url: row.url,
    state: row.state,
    failures: row.failures,
    failingSince: date(row.failing_since),
    checkedAt: date(row.checked_at),
    answeredAt: date(row.answered_at),
    runningSince: date(row.running_since),
    version: row.version,
    addedAt: new Date(row.added_at),
  };
}

function isDuplicate(error: unknown): boolean {
  return (error as { code?: unknown }).code === UNIQUE_VIOLATION;
}

@Injectable()
export class InstancesRepository {
  constructor(private readonly database: DatabaseService) {}

  async list(): Promise<StoredInstance[]> {
    const { rows } = await this.database.query<InstanceRow>(
      `SELECT ${COLUMNS} FROM platform.instances ORDER BY LOWER(name), added_at;`,
    );
    return rows.map(toInstance);
  }

  async find(id: string): Promise<StoredInstance | null> {
    const { rows } = await this.database.query<InstanceRow>(
      `SELECT ${COLUMNS} FROM platform.instances WHERE id = $1;`,
      [id],
    );
    return rows[0] ? toInstance(rows[0]) : null;
  }

  async listOutages(
    instanceIds: readonly string[],
  ): Promise<Map<string, InstanceOutage[]>> {
    const outages = new Map<string, InstanceOutage[]>(
      instanceIds.map((id) => [id, []]),
    );
    if (instanceIds.length === 0) return outages;
    const { rows } = await this.database.query<OutageRow>(
      `
        SELECT instance_id, state, started_at, ended_at
        FROM platform.instance_outages
        WHERE instance_id = ANY($1::uuid[])
        ORDER BY started_at DESC;
      `,
      [instanceIds],
    );
    for (const row of rows)
      outages.get(row.instance_id)?.push({
        state: row.state,
        startedAt: new Date(row.started_at).toISOString(),
        endedAt: row.ended_at ? new Date(row.ended_at).toISOString() : null,
      });
    return outages;
  }

  async add(
    name: string,
    url: string,
    addedBy: string,
  ): Promise<StoredInstance | null> {
    const { rows } = await this.database.query<InstanceRow>(
      `
        INSERT INTO platform.instances (name, url, added_by)
        VALUES ($1, $2, $3)
        ON CONFLICT DO NOTHING
        RETURNING ${COLUMNS};
      `,
      [name, url, addedBy],
    );
    return rows[0] ? toInstance(rows[0]) : null;
  }

  async update(
    id: string,
    name: string,
    url: string,
  ): Promise<StoredInstance | 'duplicate' | null> {
    try {
      const { rows } = await this.database.query<InstanceRow>(
        `UPDATE platform.instances SET name = $2, url = $3 WHERE id = $1 RETURNING ${COLUMNS};`,
        [id, name, url],
      );
      return rows[0] ? toInstance(rows[0]) : null;
    } catch (error) {
      if (isDuplicate(error)) return 'duplicate';
      throw error;
    }
  }

  async remove(id: string): Promise<boolean> {
    const { rowCount } = await this.database.query(
      'DELETE FROM platform.instances WHERE id = $1;',
      [id],
    );
    return (rowCount ?? 0) > 0;
  }

  async claimDue(): Promise<StoredInstance[]> {
    const { rows } = await this.database.query<InstanceRow>(
      `
        UPDATE platform.instances SET checked_at = NOW()
        WHERE checked_at IS NULL OR checked_at < NOW() - INTERVAL '50 seconds'
        RETURNING ${COLUMNS};
      `,
    );
    return rows.map(toInstance);
  }

  async saveCheck(
    id: string,
    outcome: CheckOutcome,
    answer: InstanceAnswer | null,
    now: Date,
  ): Promise<void> {
    await this.database.withTransaction(async (client) => {
      const { rowCount } = await client.query(
        `
          UPDATE platform.instances
          SET state = $2,
              failures = $3,
              failing_since = $4,
              checked_at = $5,
              answered_at = COALESCE($6, answered_at),
              running_since = CASE WHEN $6::timestamptz IS NULL THEN running_since ELSE $7 END,
              version = COALESCE($8, version)
          WHERE id = $1;
        `,
        [
          id,
          outcome.state,
          outcome.failures,
          outcome.failingSince,
          now,
          answer?.answeredAt ?? null,
          answer?.runningSince ?? null,
          answer?.version ?? null,
        ],
      );
      if (!rowCount) return;
      if (outcome.closeOutage)
        await client.query(
          `UPDATE platform.instance_outages SET ended_at = $2
           WHERE instance_id = $1 AND ended_at IS NULL;`,
          [id, now],
        );
      if (outcome.openOutage)
        await client.query(
          `
            INSERT INTO platform.instance_outages (instance_id, state, started_at)
            VALUES ($1, $2, $3)
            ON CONFLICT (instance_id) WHERE ended_at IS NULL DO NOTHING;
          `,
          [id, outcome.openOutage.state, outcome.openOutage.startedAt],
        );
    });
  }

  async forgetOldOutages(): Promise<void> {
    await this.database.query(
      `DELETE FROM platform.instance_outages WHERE ended_at < NOW() - INTERVAL '90 days';`,
    );
  }
}
