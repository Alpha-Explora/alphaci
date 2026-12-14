import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { Client } from 'pg';

import { postgresSslConfig } from '../src/kernel/db/postgres-ssl.config';

const files = process.argv.slice(2);
const dbUrl = process.env['SUPABASE_DB_URL'];

async function main(): Promise<void> {
  if (files.length === 0) {
    throw new Error(
      'Usage: npm run db:apply -- <migration.sql> [more.sql ...]',
    );
  }
  if (!dbUrl) {
    throw new Error('SUPABASE_DB_URL is required');
  }

  const migrationFiles = readdirSync(
    join(__dirname, '..', 'supabase', 'migrations'),
    { withFileTypes: true },
  );
  const resolveMigration = (name: string): string => {
    if (name.includes('/') || name.includes('\\')) return name;
    const owner = migrationFiles.find(
      (entry) =>
        entry.isDirectory() &&
        existsSync(
          join(__dirname, '..', 'supabase', 'migrations', entry.name, name),
        ),
    );
    if (owner) return join(owner.name, name);
    return name;
  };
  const migrations = files.map((requestedName) => {
    const name = resolveMigration(requestedName);
    return {
      name,
      sql: readFileSync(
        join(__dirname, '..', 'supabase', 'migrations', name),
        'utf8',
      ),
    };
  });

  const client = new Client({
    connectionString: dbUrl,
    ssl: postgresSslConfig(dbUrl, process.env['SUPABASE_DB_CA_CERT']),
  });

  await client.connect();
  console.log(`Connected to ${new URL(dbUrl).hostname}\n`);

  try {
    for (const migration of migrations) {
      process.stdout.write(`Applying ${migration.name} ... `);
      try {
        await client.query('BEGIN');
        await client.query(migration.sql);
        await client.query('COMMIT');
        console.log('ok');
      } catch (error) {
        await client.query('ROLLBACK').catch(() => undefined);
        console.log('FAILED');
        throw error;
      }
    }
  } finally {
    await client.end().catch(() => undefined);
  }

  console.log(`\nApplied ${String(migrations.length)} migration(s).`);
}

main().catch((error: unknown) => {
  console.error(`\n${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
