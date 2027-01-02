import { startApplication, type E2eApplication } from './support/application';
import { GITHUB_ORGANIZATION_CONTRACTS } from './support/contracts/routes';

const ROUTE = '/api/v1/admin/github-organizations';
const SETTINGS = [
  'MULTIPLE_GITHUB_ORGANIZATIONS_ENABLED',
  'GITHUB_ENFORCED_ORG',
] as const;

async function withSettings(
  values: Partial<Record<(typeof SETTINGS)[number], string>>,
  run: (e2e: E2eApplication) => Promise<void>,
): Promise<void> {
  const previous = SETTINGS.map((name) => [name, process.env[name]] as const);
  for (const name of SETTINGS) delete process.env[name];
  Object.assign(process.env, values);
  try {
    const e2e = await startApplication();
    try {
      await run(e2e);
    } finally {
      await e2e.close();
    }
  } finally {
    for (const [name, value] of previous) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
}

describe('GitHub organizations', () => {
  it('does not exist until the server settings turn it on', () =>
    withSettings({}, async (e2e) => {
      const { agent } = await e2e.signIn('admin');
      await agent.get(ROUTE).expect(404);
    }));

  it('lists the main organization for an admin only, and protects it', () =>
    withSettings(
      {
        MULTIPLE_GITHUB_ORGANIZATIONS_ENABLED: 'true',
        GITHUB_ENFORCED_ORG: 'main-org',
      },
      async (e2e) => {
        const { agent: developer } = await e2e.signIn('member');
        await developer.get(ROUTE).expect(403);
        await developer.post(ROUTE).send({ login: 'client-a' }).expect(403);

        const { agent } = await e2e.signIn('admin');
        const { items } = GITHUB_ORGANIZATION_CONTRACTS[
          'GET /api/v1/admin/github-organizations'
        ].parse((await agent.get(ROUTE).expect(200)).body);
        expect(items).toEqual([
          expect.objectContaining({
            login: 'main-org',
            isMain: true,
            access: 'unchecked',
          }),
        ]);

        const main = items[0]?.id ?? '';
        await agent.delete(`${ROUTE}/${main}`).expect(409);
        await agent.post(ROUTE).send({ login: 'not a name' }).expect(400);
        await agent.post(ROUTE).send({ login: 'client-a' }).expect(503);
        expect((await agent.get(ROUTE).expect(200)).body).toMatchObject({
          items: [{ id: main }],
        });
      },
    ));
});
