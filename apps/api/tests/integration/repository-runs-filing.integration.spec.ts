import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { Client } from 'pg';
import type { PoolClient } from 'pg';

import type { DatabaseService } from '../../src/kernel/db/database.service';
import { QaHistoryRepository } from '../../src/modules/projects/infrastructure/qa-history.repository';
import { QaRunsRepository } from '../../src/modules/projects/infrastructure/qa-runs.repository';

const dbUrl = process.env['MIGRATION_TEST_DB_URL'];
const embeddedModule = process.env['QA_HISTORY_PGLITE_MODULE'];
const describeDatabase = dbUrl || embeddedModule ? describe : describe.skip;

const migrationsRoot = resolve(__dirname, '../../supabase/migrations');
const QA_MIGRATIONS = new Set([
  '20260925010000_qa_checklists.sql',
  '20260925020000_qa_runs.sql',
  '20260925030000_qa_runs_checklist_optional.sql',
  '20260925040000_qa_signoff_superseded_login.sql',
  '20261001010000_project_requirements.sql',
  '20261015010000_project_iterations.sql',
  '20261020010000_qa_test_cases.sql',
  '20261021010000_qa_po_acceptance.sql',
  '20261027000000_qa_progress_history.sql',
]);

function migrationFiles(dir: string, relative = ''): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    const name = join(relative, entry.name);
    if (entry.isDirectory()) return migrationFiles(full, name);
    return entry.name.endsWith('.sql') ? [name] : [];
  });
}

describeDatabase('filing repository QA runs into Project QA history', () => {
  const client = embeddedModule
    ? embeddedClient(embeddedModule)
    : new Client({ connectionString: dbUrl });
  const owner = randomUUID();
  const workspaceId = randomUUID();
  const repository = randomUUID();
  const looseRepository = randomUUID();
  const deliveryProject = randomUUID();
  let runId = '';

  async function insertProject(id: string, owner: string, workspace: string) {
    if (embeddedModule) {
      await client.query(
        'INSERT INTO projects.provisioned_projects (id) VALUES ($1);',
        [id],
      );
      return;
    }
    await client.query(
      `INSERT INTO projects.provisioned_projects
         (id, user_id, repo_full_name, template_id, service_name, workflow_path, workspace_id)
       VALUES ($1, $2, $3, 'tpl', $3, '.github/workflows/ci.yml', $4);`,
      [id, owner, `acme/${id}`, workspace],
    );
  }

  const database = (): DatabaseService =>
    ({
      query: (sql: string, values?: unknown[]) => client.query(sql, values),
      withClient: <T>(fn: (c: PoolClient) => Promise<T>) =>
        fn(client as unknown as PoolClient),
      withTransaction: async <T>(fn: (c: PoolClient) => Promise<T>) => {
        await client.query('BEGIN');
        try {
          const result = await fn(client as unknown as PoolClient);
          await client.query('COMMIT');
          return result;
        } catch (error) {
          await client.query('ROLLBACK');
          throw error;
        }
      },
    }) as unknown as DatabaseService;

  const runs = () => new QaRunsRepository(database());

  async function repositoryRun(projectId: string, status = 'signed_off') {
    return (
      await client.query<{ id: string }>(
        `INSERT INTO projects.qa_verification_runs
           (scope, project_id, checklist_version, checklist_name, branch, commit_sha,
            commit_source, status, created_by, created_by_login)
         VALUES ('repository', $1, 1, 'Release checklist', 'uat', $2, 'deployment',
                 $3, $4, 'qa')
         RETURNING id;`,
        [projectId, 'b'.repeat(40), status, owner],
      )
    ).rows[0]!.id;
  }

  beforeAll(async () => {
    await client.connect();
    await client.query(
      `DO $$ BEGIN
         IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon; END IF;
         IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated; END IF;
         IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role; END IF;
       END $$;
       CREATE SCHEMA IF NOT EXISTS extensions;`,
    );
    if (embeddedModule)
      await client.query(`
      CREATE SCHEMA projects; CREATE SCHEMA identity; CREATE SCHEMA orgs; CREATE SCHEMA hierarchy;
      CREATE TABLE projects.provisioned_projects(id UUID PRIMARY KEY);
      CREATE TABLE identity.app_users(id UUID PRIMARY KEY, login TEXT);
      CREATE TABLE orgs.workspaces(id UUID PRIMARY KEY, owner_user_id UUID, name TEXT, kind TEXT);
      CREATE TABLE hierarchy.delivery_projects(id UUID PRIMARY KEY, group_id UUID, created_at TIMESTAMPTZ DEFAULT NOW(), status TEXT);
      CREATE TABLE hierarchy.repositories(provisioned_project_id UUID, delivery_project_id UUID, status TEXT);
    `);
    const files = migrationFiles(migrationsRoot).sort((a, b) =>
      basename(a).localeCompare(basename(b)),
    );
    for (const file of files) {
      if (!embeddedModule || QA_MIGRATIONS.has(basename(file))) {
        await client.query(readFileSync(join(migrationsRoot, file), 'utf8'));
      }
    }

    await client.query(
      "INSERT INTO identity.app_users (id, login) VALUES ($1, 'qa');",
      [owner],
    );
    await client.query(
      "INSERT INTO orgs.workspaces (id, owner_user_id, name, kind) VALUES ($1, $2, 'Team', 'team');",
      [workspaceId, owner],
    );
    await insertProject(repository, owner, workspaceId);
    await insertProject(looseRepository, owner, workspaceId);

    runId = await repositoryRun(repository);
    const itemId = (
      await client.query<{ id: string }>(
        `INSERT INTO projects.qa_run_items
           (run_id, "position", title, target_persona, verification_type, status,
            defect_severity, verified_by, verified_by_login, verified_at)
         VALUES ($1, 0, 'Checkout works', 'qa', 'manual', 'failed', 'major',
                 $2, 'qa', NOW())
         RETURNING id;`,
        [runId, owner],
      )
    ).rows[0]!.id;
    await client.query(
      `INSERT INTO projects.qa_run_item_events
         (run_item_id, run_id, actor_user_id, actor_login, event_type, from_status, to_status)
       VALUES ($1, $2, $3, 'qa', 'status_changed', 'pending', 'failed');`,
      [itemId, runId, owner],
    );
    await client.query(
      `INSERT INTO projects.qa_run_signoffs (run_id, verdict, signed_by, signed_by_login, report_json)
       VALUES ($1, 'REJECTED', $2, 'qa', '{}'::jsonb);`,
      [runId, owner],
    );
    await repositoryRun(looseRepository, 'open');
  }, 60_000);

  afterAll(async () => {
    await client.end();
  });

  it('lists the repositories whose runs have no Project yet', async () => {
    await expect(runs().listUnfiledRepositoryRunProjects()).resolves.toEqual(
      [repository, looseRepository].sort(),
    );
  });

  it("files a repository's runs under Iteration 1 of its Project, creating it when missing, once", async () => {
    await expect(
      runs().fileRepositoryRuns(repository, deliveryProject),
    ).resolves.toBe(1);
    const filed = (
      await client.query<{
        delivery_project_id: string;
        number: number;
        scope: string;
      }>(
        `SELECT r.delivery_project_id, i.number, r.scope
         FROM projects.qa_verification_runs r
         JOIN projects.project_iterations i ON i.id = r.iteration_id
         WHERE r.id = $1;`,
        [runId],
      )
    ).rows;
    expect(filed).toEqual([
      { delivery_project_id: deliveryProject, number: 1, scope: 'repository' },
    ]);

    await expect(
      runs().fileRepositoryRuns(repository, deliveryProject),
    ).resolves.toBe(0);
    await expect(runs().listUnfiledRepositoryRunProjects()).resolves.toEqual([
      looseRepository,
    ]);
  });

  it('joins an existing Iteration 1 instead of adding another', async () => {
    const other = randomUUID();
    const first = (
      await client.query<{ id: string }>(
        `INSERT INTO projects.project_iterations
           (delivery_project_id, number, status, delivered_at)
         VALUES ($1, 1, 'delivered', NOW()) RETURNING id;`,
        [other],
      )
    ).rows[0]!.id;
    await client.query(
      `INSERT INTO projects.project_iterations (delivery_project_id, number, status)
       VALUES ($1, 2, 'active');`,
      [other],
    );
    const later = randomUUID();
    await insertProject(later, owner, workspaceId);
    const laterRun = await repositoryRun(later);

    await expect(runs().fileRepositoryRuns(later, other)).resolves.toBe(1);

    const iteration = (
      await client.query<{ iteration_id: string }>(
        'SELECT iteration_id FROM projects.qa_verification_runs WHERE id = $1;',
        [laterRun],
      )
    ).rows[0]!.iteration_id;
    expect(iteration).toBe(first);
  });

  it("shows a filed run's item changes and sign-off in the Project's QA history, named after its checklist", async () => {
    const events = await new QaHistoryRepository(database()).list(
      deliveryProject,
      {},
    );

    expect(events.map((event) => event.type).sort()).toEqual([
      'signed_off',
      'status_changed',
    ]);
    const change = events.find((event) => event.type === 'status_changed');
    expect(change).toMatchObject({
      runId,
      title: 'Checkout works',
      requirementName: 'Release checklist',
      fromStatus: 'pending',
      toStatus: 'failed',
      iterationNumber: 1,
    });
  });
});

function embeddedClient(modulePath: string): Client {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { PGlite } = require(modulePath) as {
    PGlite: new () => {
      waitReady: Promise<void>;
      close(): Promise<void>;
      query(
        sql: string,
        params: unknown[],
      ): Promise<{ rows: unknown[]; affectedRows?: number }>;
      exec(sql: string): Promise<unknown[]>;
    };
  };
  const db = new PGlite();
  return {
    connect: () => db.waitReady,
    end: () => db.close(),
    query: async (sql: string, params?: unknown[]) => {
      if (params?.length) {
        const result = await db.query(sql, params);
        return { ...result, rowCount: result.affectedRows ?? 0 };
      }
      const results = await db.exec(sql);
      return results.at(-1) ?? { rows: [], rowCount: 0 };
    },
  } as unknown as Client;
}
