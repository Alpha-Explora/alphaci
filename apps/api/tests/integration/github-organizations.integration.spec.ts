import { randomUUID } from 'node:crypto';
import { Pool, type PoolClient } from 'pg';

import type { DatabaseService } from '../../src/kernel/db/database.service';
import { GithubOrganizationsRepository } from '../../src/modules/identity-access/github-organizations/infrastructure/github-organizations.repository';

const dbUrl = process.env['DATABASE_URL'];
const describeDatabase = dbUrl ? describe : describe.skip;

describeDatabase('github organizations', () => {
  const pool = new Pool({ connectionString: dbUrl });
  const database = {
    query: (sql: string, params?: unknown[]) => pool.query(sql, params),
    withTransaction: async <T>(run: (client: PoolClient) => Promise<T>) => {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const result = await run(client);
        await client.query('COMMIT');
        return result;
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
    },
  } as unknown as DatabaseService;
  const repository = new GithubOrganizationsRepository(database);
  const clear = () => pool.query('DELETE FROM orgs.github_organizations');
  const ready = (githubId: number, login: string) => ({
    githubId,
    login,
    installationId: githubId * 10,
    access: 'ready' as const,
  });
  const unread = (login: string) => ({
    githubId: null,
    login,
    installationId: null,
    access: 'unchecked' as const,
  });

  beforeEach(clear);
  afterAll(async () => {
    await clear();
    await pool.end();
  });

  it('saves one main organization when two requests arrive together', async () => {
    await Promise.all([
      repository.setMain(unread('Main-Org')),
      repository.setMain(ready(1, 'main-org')),
    ]);

    const saved = await repository.list();
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ githubId: '1', isMain: true });
    expect(saved[0]?.access).toBe('ready');
  });

  it('keeps the row of a renamed main organization', async () => {
    await repository.setMain(ready(1, 'old-name'));
    const [before] = await repository.list();

    await repository.setMain(ready(1, 'new-name'));

    await expect(repository.list()).resolves.toEqual([
      expect.objectContaining({
        id: before?.id,
        login: 'new-name',
        isMain: true,
      }),
    ]);
  });

  it('keeps the earlier main organization when the settings name another', async () => {
    await repository.setMain(ready(1, 'first'));
    await repository.add(ready(2, 'second'), randomUUID());

    await repository.setMain(ready(2, 'second'));

    const saved = await repository.list();
    expect(saved.map(({ login, isMain }) => [login, isMain])).toEqual([
      ['second', true],
      ['first', false],
    ]);
  });

  it('refuses the same organization by name or by GitHub id', async () => {
    const actor = randomUUID();
    await repository.add(ready(2, 'Client-A'), actor);

    await expect(
      repository.add(ready(3, 'client-a'), actor),
    ).resolves.toBeNull();
    await expect(
      repository.add(ready(2, 'renamed'), actor),
    ).resolves.toBeNull();
  });

  it('finds an approved organization whatever the case of its name', async () => {
    await repository.add(ready(2, 'Client-A'), randomUUID());

    await expect(repository.findApprovedId('client-a')).resolves.toBe('2');
    await expect(repository.findApprovedId('other')).resolves.toBeNull();
  });

  it('approves nobody while the table does not exist', async () => {
    const missing = new GithubOrganizationsRepository({
      query: () =>
        pool.query('SELECT github_id FROM orgs.no_such_organizations'),
    } as unknown as DatabaseService);

    await expect(missing.findApprovedId('client-a')).resolves.toBeNull();
  });

  it('keeps the GitHub id when access is lost, and removes only added ones', async () => {
    await repository.setMain(ready(1, 'main-org'));
    const added = await repository.add(ready(2, 'client-a'), randomUUID());
    const id = added?.id ?? '';

    await expect(
      repository.saveAccess(id, {
        ...unread('client-a'),
        access: 'not_installed',
      }),
    ).resolves.toMatchObject({ githubId: '2', access: 'not_installed' });

    const main = (await repository.list()).find((item) => item.isMain);
    await expect(repository.remove(main?.id ?? '')).resolves.toBe(false);
    await expect(repository.remove(id)).resolves.toBe(true);
    await expect(repository.find(id)).resolves.toBeNull();
  });
});
