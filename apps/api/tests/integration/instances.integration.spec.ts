import { randomUUID } from 'node:crypto';
import { Pool, type PoolClient } from 'pg';

import type { DatabaseService } from '../../src/kernel/db/database.service';
import { applyCheck } from '../../src/modules/platform-ops/instances/domain/instance-health.rules';
import { InstancesRepository } from '../../src/modules/platform-ops/instances/infrastructure/instances.repository';

const dbUrl = process.env['DATABASE_URL'];
const describeDatabase = dbUrl ? describe : describe.skip;

describeDatabase('instances', () => {
  const pool = new Pool({ connectionString: dbUrl });
  const repository = new InstancesRepository({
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
  } as unknown as DatabaseService);
  const clear = () => pool.query('DELETE FROM platform.instances');
  const addOne = async (url = 'https://one.example.com') => {
    const added = await repository.add('One', url, randomUUID());
    if (!added) throw new Error('not added');
    return added;
  };

  beforeEach(clear);
  afterAll(async () => {
    await clear();
    await pool.end();
  });

  it('keeps one row for each address, whatever its case', async () => {
    const one = await addOne();
    await expect(
      repository.add('Two', 'https://ONE.example.com', randomUUID()),
    ).resolves.toBeNull();

    const two = await addOne('https://two.example.com');
    await expect(
      repository.update(two.id, 'Two', 'https://one.example.com'),
    ).resolves.toBe('duplicate');
    await expect(
      repository.update(one.id, 'Renamed', one.url),
    ).resolves.toMatchObject({ name: 'Renamed' });
  });

  it('opens one down time and ends it when the instance works again', async () => {
    const one = await addOne();
    const at = (minute: number) => new Date(Date.UTC(2027, 0, 5, 12, minute));
    const answer = (minute: number) => ({
      answeredAt: at(minute),
      runningSince: at(0),
      version: 'abc',
    });
    await repository.saveCheck(
      one.id,
      applyCheck(one, 'working', at(0)),
      answer(0),
      at(0),
    );
    for (const minute of [1, 2, 3, 4]) {
      const current = await repository.find(one.id);
      await repository.saveCheck(
        one.id,
        applyCheck(current!, 'not_answering', at(minute)),
        null,
        at(minute),
      );
    }

    await expect(repository.find(one.id)).resolves.toMatchObject({
      state: 'not_answering',
      failures: 4,
      answeredAt: at(0),
      version: 'abc',
    });
    expect((await repository.listOutages([one.id])).get(one.id)).toEqual([
      {
        state: 'not_answering',
        startedAt: at(1).toISOString(),
        endedAt: null,
      },
    ]);

    const down = await repository.find(one.id);
    await repository.saveCheck(
      one.id,
      applyCheck(down!, 'working', at(9)),
      answer(9),
      at(9),
    );
    expect((await repository.listOutages([one.id])).get(one.id)).toEqual([
      expect.objectContaining({ endedAt: at(9).toISOString() }),
    ]);
  });

  it('gives a due instance to one of two rounds that start together', async () => {
    await addOne();

    const rounds = await Promise.all([
      repository.claimDue(),
      repository.claimDue(),
    ]);

    expect(rounds.flat()).toHaveLength(1);
  });

  it('removes an instance with its down times, and forgets old ones', async () => {
    const one = await addOne();
    await pool.query(
      `INSERT INTO platform.instance_outages (instance_id, state, started_at, ended_at)
       VALUES ($1, 'problem', NOW() - INTERVAL '100 days', NOW() - INTERVAL '95 days'),
              ($1, 'problem', NOW() - INTERVAL '5 days', NOW() - INTERVAL '4 days')`,
      [one.id],
    );

    await repository.forgetOldOutages();
    expect((await repository.listOutages([one.id])).get(one.id)).toHaveLength(
      1,
    );

    await expect(repository.remove(one.id)).resolves.toBe(true);
    const { rows } = await pool.query(
      'SELECT id FROM platform.instance_outages',
    );
    expect(rows).toHaveLength(0);
  });
});
