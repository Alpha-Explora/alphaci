import { Client } from 'pg';

const retentionDays = Number(
  process.env['ARCHIVED_ACCOUNT_RETENTION_DAYS'] ?? 30,
);
const dbUrl = process.env['SUPABASE_DB_URL'];

if (!dbUrl) {
  console.error('[purge] SUPABASE_DB_URL is not set — aborting.');
  process.exit(1);
}

async function run(): Promise<void> {
  const client = new Client({ connectionString: dbUrl });

  try {
    await client.connect();
    console.log(
      `[purge] Running purge_expired_archived_accounts(${retentionDays})…`,
    );

    const result = await client.query<{ count: string }>(
      'SELECT purge_expired_archived_accounts($1) AS count;',
      [retentionDays],
    );

    const count = Number(result.rows[0]?.count ?? 0);
    console.log(
      `[purge] Permanently deleted ${count} expired archived account(s).`,
    );
  } finally {
    await client.end();
  }
}

run().catch((err: unknown) => {
  console.error(
    '[purge] Fatal error:',
    err instanceof Error ? err.message : String(err),
  );
  process.exit(1);
});
