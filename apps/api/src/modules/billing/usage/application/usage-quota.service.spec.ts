import {
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';

import type { DatabaseService } from '#kernel/db/database.service';
import type { ManagedQuotaDefinition } from '#kernel/ports/usage-quota.port';
import { UsageQuotaService } from './usage-quota.service';

interface UsageFixture {
  internal?: boolean;
  projects?: number;
  deploymentTargets?: number;
  envKeys?: number;
  workflowPrs?: number;
  managed?: Record<string, number>;
}

const makeDatabaseService = (query: jest.Mock, isEnabled = true) =>
  ({
    query,
    isEnabled: () => isEnabled,
  }) as unknown as DatabaseService;

const managedQuotaDefinitions: readonly ManagedQuotaDefinition[] = [
  {
    providerId: 'render',
    quotaCode: 'managed_render_services',
    fleetCapConfigKey: 'renderManagedFleetMax',
    providerLabel: 'Render',
    freeLimit: 1,
    proLimit: 10,
  },
  {
    providerId: 'vercel',
    quotaCode: 'managed_vercel_projects',
    fleetCapConfigKey: 'vercelManagedFleetMax',
    providerLabel: 'Vercel',
    freeLimit: 1,
    proLimit: 10,
  },
];

function registerManagedQuotas(service: UsageQuotaService): void {
  managedQuotaDefinitions.forEach((definition) =>
    service.registerManagedQuota(definition),
  );
}

describe('UsageQuotaService', () => {
  const configService = {
    getOrThrow: jest.fn(),
  };
  const capabilityResolver = { deployment: jest.fn() };
  let query: jest.Mock;
  let service: UsageQuotaService;
  const directory = { findUsers: jest.fn() };
  const projectFootprint = {
    countOwnedProjects: jest.fn(),
    listOwnedProjectIds: jest.fn(),
    countWorkflowUpdateRequests: jest.fn(),
  };
  const runtimeUsage = {
    countProjectUsage: jest.fn(),
    countManagedTargets: jest.fn(),
  };
  const makeService = (databaseEnabled = true) =>
    new UsageQuotaService(
      makeDatabaseService(query, databaseEnabled),
      configService as never,
      capabilityResolver as never,
      directory as never,
      projectFootprint as never,
      runtimeUsage,
    );
  const givenUsage = (fixture: UsageFixture) => {
    directory.findUsers.mockImplementation((ids: string[]) =>
      Promise.resolve(
        ids.map((id) => ({ id, internal: fixture.internal ?? false })),
      ),
    );
    projectFootprint.listOwnedProjectIds.mockResolvedValue(['project-1']);
    projectFootprint.countOwnedProjects.mockImplementation((ids: string[]) =>
      Promise.resolve(new Map(ids.map((id) => [id, fixture.projects ?? 0]))),
    );
    projectFootprint.countWorkflowUpdateRequests.mockResolvedValue(
      fixture.workflowPrs ?? 0,
    );
    runtimeUsage.countProjectUsage.mockResolvedValue({
      deploymentTargets: fixture.deploymentTargets ?? 0,
      envKeys: fixture.envKeys ?? 0,
      managedTargetsByProvider: new Map(Object.entries(fixture.managed ?? {})),
    });
  };

  beforeEach(() => {
    jest.clearAllMocks();
    query = jest.fn();
    givenUsage({});
    configService.getOrThrow.mockReturnValue({
      usageQuotas: { enabled: true },
      subscription: { gateEnabled: true },
    });
    capabilityResolver.deployment.mockReturnValue(
      new Set(['billing.usage-quotas']),
    );
    service = makeService();
    registerManagedQuotas(service);
  });

  it('returns local usage counters and free plan limits', async () => {
    givenUsage({
      projects: 2,
      deploymentTargets: 2,
      envKeys: 4,
      workflowPrs: 1,
      managed: { render: 1, vercel: 0 },
    });
    query.mockResolvedValueOnce({ rows: [] });

    await expect(service.getUsage('user-1')).resolves.toMatchObject({
      enabled: true,
      plan: 'free',
      items: expect.arrayContaining([
        expect.objectContaining({ code: 'projects', current: 2, limit: 3 }),
        expect.objectContaining({
          code: 'managed_render_services',
          current: 1,
          limit: 1,
          upgradeRequired: true,
        }),
      ]),
    });
    expect(query).toHaveBeenCalledTimes(1);
    expect(String(query.mock.calls[0]?.[0])).not.toMatch(
      /identity\.|projects\.|env_provisioning\./,
    );
  });

  it('uses Pro quota limits when subscription gating is disabled', async () => {
    configService.getOrThrow.mockReturnValue({
      subscription: { gateEnabled: false },
      usageQuotas: { enabled: true },
    });
    givenUsage({ projects: 4 });
    await expect(service.getUsage('user-1')).resolves.toMatchObject({
      enabled: true,
      plan: 'pro',
      items: expect.arrayContaining([
        expect.objectContaining({ code: 'projects', current: 4, limit: 50 }),
      ]),
    });
  });

  it('treats pro_monthly subscriptions as pro quota plan', async () => {
    givenUsage({
      projects: 4,
      deploymentTargets: 6,
      envKeys: 26,
      workflowPrs: 6,
      managed: { render: 2, vercel: 2 },
    });
    query.mockResolvedValueOnce({ rows: [{ plan_code: 'pro_monthly' }] });

    await expect(service.getUsage('user-1')).resolves.toMatchObject({
      plan: 'pro',
      items: expect.arrayContaining([
        expect.objectContaining({ code: 'projects', current: 4, limit: 50 }),
      ]),
    });
  });

  it('blocks actions that would exceed enabled quotas', async () => {
    givenUsage({ projects: 3, managed: { render: 0 } });
    query.mockResolvedValueOnce({ rows: [] });

    await expect(
      service.assertWithinLimit('user-1', 'projects'),
    ).rejects.toThrow(BadRequestException);
  });

  it('exempts internal users from quota enforcement even when over the limit', async () => {
    givenUsage({ internal: true, projects: 99 });

    await expect(
      service.assertWithinLimit('internal-user', 'projects'),
    ).resolves.toBeUndefined();
    expect(query).not.toHaveBeenCalled();
    expect(projectFootprint.countOwnedProjects).not.toHaveBeenCalled();
  });

  it('reports quotas as disabled and never upgrade-required for internal users', async () => {
    givenUsage({
      internal: true,
      projects: 99,
      deploymentTargets: 99,
      envKeys: 99,
      workflowPrs: 99,
      managed: { render: 99 },
    });

    const usage = await service.getUsage('internal-user');

    expect(usage.enabled).toBe(false);
    expect(usage.items.every((item) => item.upgradeRequired === false)).toBe(
      true,
    );
  });

  it('does not block actions when quotas are disabled', async () => {
    capabilityResolver.deployment.mockReturnValueOnce(new Set());

    await expect(
      service.assertWithinLimit('user-1', 'projects'),
    ).resolves.toBeUndefined();
    expect(query).not.toHaveBeenCalled();
  });

  describe('assertManagedFleetCapacity', () => {
    const withFleetCap = (provider: 'render' | 'vercel', max: number) => {
      configService.getOrThrow.mockReturnValue({
        envProvisioning: {
          flowciManaged:
            provider === 'render'
              ? { renderManagedFleetMax: max }
              : { vercelManagedFleetMax: max },
        },
      });
    };

    it('rejects new managed targets once the platform fleet cap is reached', async () => {
      withFleetCap('render', 2);
      runtimeUsage.countManagedTargets.mockResolvedValueOnce(2);

      await expect(
        service.assertManagedFleetCapacity({
          providerId: 'render',
          quotaCode: 'managed_render_services',
          fleetCapConfigKey: 'renderManagedFleetMax',
          providerLabel: 'Render',
        }),
      ).rejects.toThrow(ServiceUnavailableException);
    });

    it('allows a managed target while under the fleet cap', async () => {
      withFleetCap('vercel', 5);
      runtimeUsage.countManagedTargets.mockResolvedValueOnce(1);

      await expect(
        service.assertManagedFleetCapacity({
          providerId: 'vercel',
          quotaCode: 'managed_vercel_projects',
          fleetCapConfigKey: 'vercelManagedFleetMax',
          providerLabel: 'Vercel',
        }),
      ).resolves.toBeUndefined();
    });

    it('treats a cap of 0 as unlimited and never queries', async () => {
      withFleetCap('render', 0);

      await expect(
        service.assertManagedFleetCapacity({
          providerId: 'render',
          quotaCode: 'managed_render_services',
          fleetCapConfigKey: 'renderManagedFleetMax',
          providerLabel: 'Render',
        }),
      ).resolves.toBeUndefined();
      expect(runtimeUsage.countManagedTargets).not.toHaveBeenCalled();
    });

    it('is a no-op when the database is not configured', async () => {
      service = makeService(false);
      registerManagedQuotas(service);

      await expect(
        service.assertManagedFleetCapacity({
          providerId: 'render',
          quotaCode: 'managed_render_services',
          fleetCapConfigKey: 'renderManagedFleetMax',
          providerLabel: 'Render',
        }),
      ).resolves.toBeUndefined();
      expect(runtimeUsage.countManagedTargets).not.toHaveBeenCalled();
    });
  });
});
