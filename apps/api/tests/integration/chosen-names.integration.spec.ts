import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';

import type { DatabaseService } from '../../src/kernel/db/database.service';
import { UsersRepository } from '../../src/modules/identity-access/auth/infrastructure/users.repository';
import { DirectoryAccountsRepository } from '../../src/modules/identity-access/directory/infrastructure/directory-accounts.repository';

const dbUrl = process.env['DATABASE_URL'];
const describeDatabase = dbUrl ? describe : describe.skip;

describeDatabase('chosen names', () => {
  const pool = new Pool({
    connectionString: dbUrl,
    options: '-c search_path=identity,orgs,public',
  });
  const database = {
    query: (sql: string, params?: unknown[]) => pool.query(sql, params),
  } as unknown as DatabaseService;
  const users = new UsersRepository(database);
  const directory = new DirectoryAccountsRepository(database);

  const signIn = (login: string, name?: string) =>
    users.upsertGitHubUser({
      githubUserId: `gh-${login}`,
      login,
      ...(name ? { name } : {}),
      isInternal: false,
    });
  const newLogin = () => `person-${randomUUID().slice(0, 8)}`;

  afterAll(() => pool.end());

  it('keeps a chosen name through a sign-in, and returns to the account name', async () => {
    const login = newLogin();
    const { id } = await signIn(login, 'Old GitHub Name');

    await expect(users.setChosenName(id, 'Lloyd Lim')).resolves.toMatchObject({
      name: 'Lloyd Lim',
      chosenName: 'Lloyd Lim',
    });
    await expect(signIn(login, 'New GitHub Name')).resolves.toMatchObject({
      name: 'Lloyd Lim',
    });
    const cleared = await users.setChosenName(id, null);
    expect(cleared?.name).toBe('New GitHub Name');
    expect(cleared).not.toHaveProperty('chosenName');
  });

  it('lists the names of the people in the teams of the caller only', async () => {
    const [mate, stranger, viewer] = [newLogin(), newLogin(), newLogin()];
    const mateId = (await signIn(mate, 'Team Mate')).id;
    await signIn(stranger, 'A Stranger');
    const viewerId = (await signIn(viewer)).id;
    const team = await pool.query<{ id: string }>(
      `INSERT INTO orgs.workspaces (name, owner_user_id, kind)
       VALUES ($1, $2, 'team') RETURNING id`,
      [`team-${randomUUID()}`, viewerId],
    );
    for (const userId of [mateId, viewerId])
      await pool.query(
        `INSERT INTO orgs.workspace_members
           (workspace_id, user_id, role, member_status)
         VALUES ($1, $2, 'member', 'active')
         ON CONFLICT DO NOTHING`,
        [team.rows[0]!.id, userId],
      );

    await expect(directory.listTeammateNames(viewerId)).resolves.toEqual([
      { login: mate, name: 'Team Mate' },
    ]);
  });
});
