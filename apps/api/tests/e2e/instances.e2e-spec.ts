import { startApplication, type E2eApplication } from './support/application';
import { INSTANCE_CONTRACTS } from './support/contracts/routes';

const FLAG = 'INSTANCE_OVERVIEW_ENABLED';
const ROUTE = '/api/v1/admin/instances';

describe('Instances', () => {
  const previous = process.env[FLAG];
  let e2e: E2eApplication;

  beforeAll(async () => {
    process.env[FLAG] = 'true';
    e2e = await startApplication();
  });

  afterAll(async () => {
    await e2e.query('DELETE FROM platform.instances');
    await e2e.query('DELETE FROM identity.platform_admins');
    await e2e.close();
    if (previous === undefined) delete process.env[FLAG];
    else process.env[FLAG] = previous;
  });

  it('is closed to an Admin who is not a super admin', async () => {
    const { agent } = await e2e.signIn('admin');

    await agent.get(ROUTE).expect(403);
    await agent
      .post(ROUTE)
      .send({ name: 'One', url: 'https://alphaci.invalid' })
      .expect(403);
  });

  it('lets a super admin add, see and remove an instance', async () => {
    const { agent, userId } = await e2e.signIn('admin');
    await e2e.query(
      `INSERT INTO identity.platform_admins (user_id, role) VALUES ($1, 'super_admin')
       ON CONFLICT (user_id) DO UPDATE SET role = 'super_admin'`,
      [userId],
    );

    await agent
      .post(ROUTE)
      .send({ name: 'One', url: 'https://localhost' })
      .expect(400);
    await agent.post(ROUTE).send({ name: ' ', url: 'x.invalid' }).expect(400);
    await agent
      .post(ROUTE)
      .send({ name: 'One', url: 'alphaci.invalid' })
      .expect(201);
    await agent
      .post(ROUTE)
      .send({ name: 'Again', url: 'https://alphaci.invalid/home' })
      .expect(409);

    const { items } = INSTANCE_CONTRACTS['GET /api/v1/admin/instances'].parse(
      (await agent.get(ROUTE).expect(200)).body,
    );
    expect(items).toEqual([
      expect.objectContaining({
        name: 'One',
        url: 'https://alphaci.invalid',
        state: 'not_answering',
        outages: [expect.objectContaining({ endedAt: null })],
      }),
    ]);

    await agent.delete(`${ROUTE}/${items[0]?.id ?? ''}`).expect(204);
    expect((await agent.get(ROUTE).expect(200)).body).toEqual({ items: [] });
  });
});
