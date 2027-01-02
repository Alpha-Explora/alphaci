import { startApplication, type E2eApplication } from './support/application';
import { GITHUB_ORGANIZATION_CONTRACTS } from './support/contracts/routes';

const FLAG = 'MULTIPLE_GITHUB_ORGANIZATIONS_ENABLED';
const ROUTE = '/api/v1/admin/github-organizations';

async function withFlag(
  value: string | undefined,
  run: (e2e: E2eApplication) => Promise<void>,
): Promise<void> {
  const previous = process.env[FLAG];
  if (value === undefined) delete process.env[FLAG];
  else process.env[FLAG] = value;
  const e2e = await startApplication();
  try {
    await run(e2e);
  } finally {
    await e2e.close();
    if (previous === undefined) delete process.env[FLAG];
    else process.env[FLAG] = previous;
  }
}

describe('GitHub organizations', () => {
  it('does not exist until the server settings turn it on', () =>
    withFlag(undefined, async (e2e) => {
      const { agent } = await e2e.signIn('admin');
      await agent.get(ROUTE).expect(404);
    }));

  it('lists the main organization for an admin only, and protects it', () =>
    withFlag('true', async (e2e) => {
      const { agent: developer } = await e2e.signIn('member');
      await developer.get(ROUTE).expect(403);
      await developer.post(ROUTE).send({ login: 'client-a' }).expect(403);

      const { agent } = await e2e.signIn('admin');
      const { items } = GITHUB_ORGANIZATION_CONTRACTS[
        'GET /api/v1/admin/github-organizations'
      ].parse((await agent.get(ROUTE).expect(200)).body);
      expect(items).toEqual([
        expect.objectContaining({ isMain: true, access: 'unchecked' }),
      ]);

      const main = items[0]?.id ?? '';
      await agent.delete(`${ROUTE}/${main}`).expect(409);
      await agent.post(ROUTE).send({ login: 'not a name' }).expect(400);
      await agent.post(ROUTE).send({ login: 'client-a' }).expect(503);
      expect((await agent.get(ROUTE).expect(200)).body).toMatchObject({
        items: [{ id: main }],
      });
    }));
});
