import type { z } from 'zod';

import { startApplication, type E2eApplication } from './support/application';
import {
  DEPLOYMENT_PROVIDER_CONTRACTS,
  ROUTE_CONTRACTS,
  type ContractRoute,
} from './support/contracts/routes';

const exercised = new Set<ContractRoute>();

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
  const result = ROUTE_CONTRACTS[route].safeParse(body);
  if (!result.success) {
    throw new Error(
      `${route}\n${JSON.stringify(result.error.issues, null, 2)}\nin ${JSON.stringify(body)}`,
    );
  }
  return result.data as z.output<(typeof ROUTE_CONTRACTS)[Route]>;
}

describe('Deployment provider response contracts', () => {
  let e2e: E2eApplication;
  let agent: Awaited<ReturnType<E2eApplication['signIn']>>['agent'];

  beforeAll(async () => {
    e2e = await startApplication();
    ({ agent } = await e2e.signIn('admin'));
  });

  afterAll(async () => {
    await e2e.close();
  });

  it('GET /deployment-providers lists every provider, with a reason for each one this deployment does not offer', async () => {
    const { providers } = conforms(
      'GET /api/v1/deployment-providers',
      (
        await agent
          .get('/api/v1/deployment-providers')
          .expect(expectStatus(200))
      ).body,
    );
    expect(
      providers.find((provider) => provider.id === 'onprem-compose'),
    ).toMatchObject({
      enabled: false,
      reason: 'On-prem hosts are not enabled in this deployment',
    });
  });

  it('exercises every route it declares a contract for', () => {
    expect([...exercised].sort()).toEqual(
      Object.keys(DEPLOYMENT_PROVIDER_CONTRACTS).sort(),
    );
  });
});
