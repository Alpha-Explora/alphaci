import type { z } from 'zod';

import { startApplication, type E2eApplication } from './support/application';
import {
  REPOSITORY_IMPORT_CONTRACTS,
  ROUTE_CONTRACTS,
  type ContractRoute,
} from './support/contracts/routes';

const exercised = new Set<ContractRoute>();
const GITHUB_READS = new Set([
  'getOrganizationProvisioningContextByLogin',
  'listInstallationRepositories',
  'canUserReadRepo',
]);

function expectStatus(status: number) {
  return (response: { status: number; body: unknown }): void => {
    if (response.status !== status) {
      throw new Error(
        `expected ${String(status)}, got ${String(response.status)}: ${JSON.stringify(response.body)}`,
      );
    }
  };
}

function conforms<Route extends ContractRoute>(
  route: Route,
  body: unknown,
): z.output<(typeof ROUTE_CONTRACTS)[Route]> {
  exercised.add(route);
  return ROUTE_CONTRACTS[route].parse(body) as z.output<
    (typeof ROUTE_CONTRACTS)[Route]
  >;
}

function repository(name: string, isPrivate = true) {
  return {
    fullName: `e2e-org/${name}`,
    name,
    private: isPrivate,
    archived: false,
    empty: false,
    language: 'TypeScript',
    pushedAt: '2026-11-18T00:00:00Z',
    defaultBranch: 'main',
    htmlUrl: `https://github.com/e2e-org/${name}`,
  };
}

describe('Adding existing repositories', () => {
  let e2e: E2eApplication;
  let agent: Awaited<ReturnType<E2eApplication['signIn']>>['agent'];
  let userId: string;
  let workspaceId: string;

  const add = (body: object) =>
    agent.post('/api/v1/repository-imports').send(body);
  const actAs = (role: string) =>
    e2e.query('UPDATE identity.app_users SET app_role=$1 WHERE id=$2', [
      role,
      userId,
    ]);
  const savedRepositories = () =>
    e2e.query(
      `SELECT repo_full_name, status, workflow_path, template_id, visibility
         FROM projects.provisioned_projects
        WHERE repo_full_name LIKE 'e2e-org/import-%'
        ORDER BY repo_full_name`,
    );

  beforeAll(async () => {
    e2e = await startApplication({
      githubAnswers: {
        getOrganizationProvisioningContextByLogin: () =>
          Promise.resolve({ ownerLogin: 'e2e-org', accessToken: 'e2e-token' }),
        listInstallationRepositories: () =>
          Promise.resolve({
            truncated: false,
            repositories: [
              repository('import-api'),
              repository('import-web', false),
              repository('import-later'),
              repository('import-owner'),
              repository('import-developer'),
              repository('import-secret'),
            ],
          }),
        canUserReadRepo: (_token, fullName) =>
          Promise.resolve(fullName !== 'e2e-org/import-secret'),
      },
    });
    ({ agent, userId } = await e2e.signIn('admin'));
    const group = await agent
      .post('/api/v1/groups')
      .send({ name: 'Import team' })
      .expect(expectStatus(201));
    workspaceId = (group.body as { id: string }).id;
  });

  afterAll(async () => {
    await e2e.close();
  });

  it('lists only what the caller can open, adds it to a new Project, and leaves GitHub alone', async () => {
    const before = conforms(
      'GET /api/v1/repository-imports/repositories',
      (
        await agent
          .get('/api/v1/repository-imports/repositories')
          .expect(expectStatus(200))
      ).body,
    );
    expect(before.owner).toBe('e2e-org');
    expect(before.items.map(({ name, tracked }) => [name, tracked])).toEqual([
      ['import-api', false],
      ['import-web', false],
      ['import-later', false],
      ['import-owner', false],
      ['import-developer', false],
    ]);

    const added = conforms(
      'POST /api/v1/repository-imports',
      (
        await add({
          repoFullNames: [
            'e2e-org/import-api',
            'e2e-org/import-web',
            'e2e-org/import-secret',
          ],
          workspaceId,
          projectName: 'Imported system',
        }).expect(expectStatus(200))
      ).body,
    );
    expect(added.deliveryProjectId).not.toBeNull();
    expect(
      added.items.map(({ repoFullName, error }) => [repoFullName, error]),
    ).toEqual([
      ['e2e-org/import-api', null],
      ['e2e-org/import-web', null],
      [
        'e2e-org/import-secret',
        'Your GitHub account cannot open this repository.',
      ],
    ]);
    const connected = {
      status: 'connected',
      workflow_path: '',
      template_id: '',
    };
    expect(await savedRepositories()).toEqual([
      {
        repo_full_name: 'e2e-org/import-api',
        visibility: 'private',
        ...connected,
      },
      {
        repo_full_name: 'e2e-org/import-web',
        visibility: 'public',
        ...connected,
      },
    ]);
    const inProject = await agent
      .get(
        `/api/v1/delivery-projects/${String(added.deliveryProjectId)}/repositories`,
      )
      .expect(expectStatus(200));
    expect(inProject.body).toHaveLength(2);

    const after = conforms(
      'GET /api/v1/repository-imports/repositories',
      (
        await agent
          .get('/api/v1/repository-imports/repositories')
          .expect(expectStatus(200))
      ).body,
    );
    expect(after.items.map(({ name, tracked }) => [name, tracked])).toEqual([
      ['import-api', true],
      ['import-web', true],
      ['import-later', false],
      ['import-owner', false],
      ['import-developer', false],
    ]);
    const again = await add({
      repoFullNames: ['e2e-org/import-api'],
      deliveryProjectId: added.deliveryProjectId,
    }).expect(expectStatus(200));
    expect(again.body).toMatchObject({
      items: [{ error: 'This repository is already in AlphaCI.' }],
    });
    expect(
      e2e.externalCalls.filter(
        ({ port, method }) => port !== 'github' || !GITHUB_READS.has(method),
      ),
    ).toEqual([]);
  });

  it('refuses branch protection until the pipeline is set up', async () => {
    const [row] = await e2e.query<{ id: string }>(
      "SELECT id FROM projects.provisioned_projects WHERE repo_full_name = 'e2e-org/import-api'",
    );
    const refused = await agent
      .post(`/api/v1/projects/${String(row?.id)}/branch-protection`)
      .expect(expectStatus(409));
    expect(refused.body).toMatchObject({ code: 'PIPELINE_NOT_SET_UP' });
  });

  it('lets a Product owner start a Project, and a Developer add to it once it has a Feature', async () => {
    try {
      await actAs('lead');
      const started = await add({
        repoFullNames: ['e2e-org/import-later'],
        workspaceId,
        projectName: 'Owner system',
      }).expect(expectStatus(200));
      const { deliveryProjectId } = started.body as {
        deliveryProjectId: string;
      };
      expect(started.body).toMatchObject({ items: [{ error: null }] });
      const joined = await add({
        repoFullNames: ['e2e-org/import-owner'],
        workspaceId,
        deliveryProjectId,
      }).expect(expectStatus(200));
      expect(joined.body).toMatchObject({ items: [{ error: null }] });
      await agent
        .post(`/api/v1/delivery-projects/${deliveryProjectId}/repositories`)
        .send({ name: 'new-one', projectTypeId: 'nestjs' })
        .expect(expectStatus(403));

      await actAs('member');
      const mine = { repoFullNames: ['e2e-org/import-developer'], workspaceId };
      expect(
        (await add({ ...mine, projectName: 'Mine' }).expect(expectStatus(400)))
          .body,
      ).toMatchObject({ code: 'PROJECT_REQUIRED' });
      expect(
        (await add({ ...mine, deliveryProjectId }).expect(expectStatus(409)))
          .body,
      ).toMatchObject({ code: 'PROJECT_FEATURES_REQUIRED' });

      await actAs('lead');
      await agent
        .post(`/api/v1/delivery-projects/${deliveryProjectId}/requirements`)
        .send({ kind: 'functional', name: 'Payments' })
        .expect(expectStatus(201));
      await actAs('member');
      expect(
        (await add({ ...mine, deliveryProjectId }).expect(expectStatus(200)))
          .body,
      ).toMatchObject({ items: [{ error: null }] });
      expect(await savedRepositories()).toHaveLength(5);
    } finally {
      await actAs('admin');
    }
  });

  it('refuses QA', async () => {
    const before = await savedRepositories();
    await actAs('qa');
    try {
      const refused = await agent
        .get('/api/v1/repository-imports/repositories')
        .expect(403);
      expect(refused.body).toMatchObject({
        code: 'REPOSITORY_IMPORT_FORBIDDEN',
      });
      await add({
        repoFullNames: ['e2e-org/import-later'],
        workspaceId,
        projectName: 'Not allowed',
      }).expect(403);
      expect(await savedRepositories()).toEqual(before);
    } finally {
      await actAs('admin');
    }
  });

  it('exercises every route it declares a contract for', () => {
    expect([...exercised].sort()).toEqual(
      Object.keys(REPOSITORY_IMPORT_CONTRACTS).sort(),
    );
  });
});
