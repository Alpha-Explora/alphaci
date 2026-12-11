import request from 'supertest';
import type { z } from 'zod';

import { startApplication, type E2eApplication } from './support/application';
import {
  ACCOUNT_CONTRACTS,
  ROUTE_CONTRACTS,
  type ContractRoute,
} from './support/contracts/routes';

/*
 * The account responses declared in @alphaci/api-contracts (plan usage, the
 * caller's workspaces and a workspace's members), checked against what the
 * running API sends. The web header and team pages read the same types.
 * Workspaces are off unless WORKSPACES_ENABLED is set.
 */

const exercised = new Set<ContractRoute>();

/** supertest's own message omits the body; the body says why a request failed. */
function expectStatus(status: number) {
  return (response: { status: number; body: unknown }): void => {
    if (response.status !== status) {
      throw new Error(
        `expected ${String(status)}, got ${String(response.status)}: ${JSON.stringify(response.body)}`,
      );
    }
  };
}

/** The body of `route`, checked against the contract declared for it. */
function conforms<Route extends ContractRoute>(
  route: Route,
  body: unknown,
): z.output<(typeof ROUTE_CONTRACTS)[Route]> {
  exercised.add(route);
  const result = ROUTE_CONTRACTS[route].safeParse(body);
  if (!result.success) {
    throw new Error(
      `${route}\n${JSON.stringify(result.error.issues, null, 2)}\nin ${JSON.stringify(body)}`,
    );
  }
  return result.data as z.output<(typeof ROUTE_CONTRACTS)[Route]>;
}

describe('Account response contracts', () => {
  let e2e: E2eApplication;
  let agent: Awaited<ReturnType<E2eApplication['signIn']>>['agent'];
  let userId: string;
  let workspaceId: string;
  let previousWorkspaces: string | undefined;

  beforeAll(async () => {
    previousWorkspaces = process.env['WORKSPACES_ENABLED'];
    process.env['WORKSPACES_ENABLED'] = 'true';
    e2e = await startApplication();
    ({ agent, userId } = await e2e.signIn('admin'));
    // A workspace is a team: creating a group creates the workspace.
    const group = await agent
      .post('/api/v1/groups')
      .send({ name: 'Account contracts team' })
      .expect(expectStatus(201));
    workspaceId = (group.body as { id: string }).id;
  });

  afterAll(async () => {
    await e2e.close();
    if (previousWorkspaces === undefined)
      delete process.env['WORKSPACES_ENABLED'];
    else process.env['WORKSPACES_ENABLED'] = previousWorkspaces;
  });

  it('GET /auth/me describes the signed-in user, and refuses without a session', async () => {
    await request(e2e.http).get('/api/v1/auth/me').expect(expectStatus(401));

    const session = conforms(
      'GET /api/v1/auth/me',
      (await agent.get('/api/v1/auth/me').expect(expectStatus(200))).body,
    );
    expect(session.user.id).toBe(userId);
  });

  it('GET /subscription/me returns the plan', async () => {
    const plan = conforms(
      'GET /api/v1/subscription/me',
      (await agent.get('/api/v1/subscription/me').expect(expectStatus(200)))
        .body,
    );
    expect(['free', 'pro']).toContain(plan.subscription.plan);
  });

  it('GET /usage/me lists every limit', async () => {
    const usage = conforms(
      'GET /api/v1/usage/me',
      (await agent.get('/api/v1/usage/me').expect(expectStatus(200))).body,
    );
    expect(usage.items.map((item) => item.code)).toContain('projects');
  });

  it('GET /workspaces/me includes the team the caller created', async () => {
    const workspaces = conforms(
      'GET /api/v1/workspaces/me',
      (await agent.get('/api/v1/workspaces/me').expect(expectStatus(200))).body,
    );
    expect(workspaces.items.map((item) => item.id)).toContain(workspaceId);
  });

  it('GET /workspaces/:id/members lists the creator', async () => {
    const members = conforms(
      'GET /api/v1/workspaces/{workspaceId}/members',
      (
        await agent
          .get(`/api/v1/workspaces/${workspaceId}/members`)
          .expect(expectStatus(200))
      ).body,
    );
    expect(members.map((member) => member.userId)).toContain(userId);
  });

  it('exercises every route it declares a contract for', () => {
    expect([...exercised].sort()).toEqual(
      Object.keys(ACCOUNT_CONTRACTS).sort(),
    );
  });
});
