import { randomUUID } from 'node:crypto';
import { Client } from 'pg';

import type { DatabaseService } from '../../src/kernel/db/database.service';
import type { RepositoryNameHolder } from '../../src/kernel/ports/repository-name.port';
import { LinkedRepositoriesRepository } from '../../src/modules/identity-access/hierarchy/project-link/infrastructure/linked-repositories.repository';
import { CiRepositoryNamesRepository } from '../../src/modules/pipelines/ci/infrastructure/ci-repository-names.repository';
import { GithubInstallationsRepository } from '../../src/modules/pipelines/github/infrastructure/github-installations.repository';
import { AuditEventsRepository } from '../../src/modules/platform-ops/audit/infrastructure/audit-events.repository';
import { RepositoryRenamer } from '../../src/modules/projects/application/repository-sync/repository-renamer';
import { ProjectsRepository } from '../../src/modules/projects/infrastructure/projects.repository';
import { DeploymentTargetsRepository } from '../../src/modules/runtime/infrastructure/repositories/deployment-targets.repository';

const dbUrl = process.env['DATABASE_URL'];
const describeDatabase = dbUrl ? describe : describe.skip;

const FROM = 'Acme/api';
const TO = 'Acme/payments-api';

interface Column {
  table_schema: string;
  table_name: string;
  column_name: string;
  data_type: string;
  udt_name: string;
  is_nullable: 'YES' | 'NO';
  column_default: string | null;
}

describeDatabase('renaming a repository everywhere (postgres)', () => {
  const client = new Client({ connectionString: dbUrl });
  const database = {
    query: (sql: string, params?: unknown[]) => client.query(sql, params),
    withTransaction: <T>(work: (db: Client) => Promise<T>) => work(client),
  } as unknown as DatabaseService;
  const holder = (value: unknown) => value as RepositoryNameHolder;
  const linked = new LinkedRepositoriesRepository(database);
  const renamer = new RepositoryRenamer(
    database,
    new ProjectsRepository(database, {} as never),
    linked,
    new CiRepositoryNamesRepository(),
    holder(new GithubInstallationsRepository(database)),
    holder(new AuditEventsRepository(database, {} as never)),
    holder(new DeploymentTargetsRepository(database, {} as never)),
  );

  beforeAll(async () => {
    await client.connect();
  });
  afterAll(async () => {
    await client.end();
  });
  beforeEach(async () => {
    await client.query('BEGIN');
    await client.query('SET LOCAL session_replication_role = replica');
  });
  afterEach(async () => {
    await client.query('ROLLBACK');
  });

  async function tablesWithName(): Promise<string[]> {
    const { rows } = await client.query<{ name: string }>(
      `SELECT format('%I.%I', c.table_schema, c.table_name) AS name
         FROM information_schema.columns c
         JOIN information_schema.tables t USING (table_schema, table_name)
        WHERE c.column_name = 'repo_full_name' AND t.table_type = 'BASE TABLE'
        ORDER BY 1`,
    );
    return rows.map(({ name }) => name);
  }

  function sample(column: Column): unknown {
    if (column.column_name === 'repo_full_name') return FROM;
    const byType: Record<string, unknown> = {
      uuid: randomUUID(),
      int4: 1,
      int8: 1,
      int2: 1,
      numeric: 1,
      bool: false,
      jsonb: '{}',
      json: '{}',
      bytea: Buffer.from('x'),
      timestamptz: new Date(),
    };
    return byType[column.udt_name] ?? 'x';
  }

  async function dropChecks(table: string): Promise<void> {
    const { rows } = await client.query<{ conname: string }>(
      `SELECT conname FROM pg_constraint WHERE conrelid = $1::regclass AND contype = 'c'`,
      [table],
    );
    for (const { conname } of rows) {
      await client.query(`ALTER TABLE ${table} DROP CONSTRAINT "${conname}"`);
    }
  }

  async function seed(table: string): Promise<void> {
    await dropChecks(table);
    const { rows } = await client.query<Column>(
      `SELECT * FROM information_schema.columns
        WHERE format('%I.%I', table_schema, table_name) = $1
          AND is_generated = 'NEVER'
          AND (column_name = 'repo_full_name'
               OR (is_nullable = 'NO' AND column_default IS NULL AND is_identity = 'NO'))`,
      [table],
    );
    await client.query(
      `INSERT INTO ${table} (${rows.map((c) => `"${c.column_name}"`).join(', ')})
       VALUES (${rows.map((_c, index) => `$${String(index + 1)}`).join(', ')})`,
      rows.map(sample),
    );
  }

  it('leaves no table with the old name', async () => {
    const tables = await tablesWithName();
    expect(tables.length).toBeGreaterThan(8);
    for (const table of tables) await seed(table);

    await renamer.rename({ from: FROM, to: TO });

    const left: string[] = [];
    for (const table of tables) {
      const { rows } = await client.query(
        `SELECT 1 FROM ${table} WHERE lower(repo_full_name) = lower($1)`,
        [FROM],
      );
      if (rows.length > 0) left.push(table);
    }
    expect(left).toEqual([]);
    await expect(linked.findByFullName(TO)).resolves.toMatchObject({
      name: 'payments-api',
      repoFullName: TO,
    });
  });

  it('changes only the letter case without losing the visual baselines', async () => {
    await seed('workflow.visual_baselines');
    await renamer.rename({ from: FROM, to: 'Acme/API' });
    const { rows } = await client.query(
      'SELECT repo_full_name FROM workflow.visual_baselines',
    );
    expect(rows).toEqual([{ repo_full_name: 'Acme/API' }]);
  });

  it('archives and restores, and keeps the GitHub id', async () => {
    await seed('hierarchy.repositories');
    const found = await linked.findByFullName(FROM);
    const id = found?.repositoryId ?? '';
    await linked.saveGithubId(id, '987654321012');
    await linked.setArchived(id, true);
    await expect(linked.findById(id)).resolves.toMatchObject({
      archived: true,
      githubRepoId: '987654321012',
    });
    await linked.setArchived(id, false);
    await expect(linked.findById(id)).resolves.toMatchObject({
      archived: false,
    });
  });
});
