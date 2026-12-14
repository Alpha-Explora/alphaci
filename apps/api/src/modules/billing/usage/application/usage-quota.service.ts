import {
  BadRequestException,
  Inject,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import {
  DEPLOYMENT_CAPABILITY_RESOLVER,
  type CapabilityResolverPort,
} from '#kernel/composition/capability-resolver.port.js';
import type { AppConfig } from '#kernel/config/app.config';
import { DatabaseService } from '#kernel/db/database.service';
import {
  ACCESS_DIRECTORY,
  type AccessDirectoryPort,
} from '#kernel/ports/access-directory.port';
import {
  RUNTIME_USAGE_LOOKUP,
  USER_PROJECT_FOOTPRINT,
  type RuntimeUsageLookup,
  type UserProjectFootprintPort,
} from '#kernel/ports/user-footprint.port';
import type {
  ManagedFleetCapacityFact,
  ManagedQuotaDefinition,
  UsageQuotaPort,
} from '#kernel/ports/usage-quota.port';
import type { UsageLimitCode, UsageMeResponse } from './usage.types';

const DEFAULT_LIMITS: Record<'free' | 'pro', Record<string, number>> = {
  free: {
    projects: 3,
    deployment_targets: 5,
    env_keys: 25,
    workflow_prs: 5,
  },
  pro: {
    projects: 50,
    deployment_targets: 100,
    env_keys: 500,
    workflow_prs: 100,
  },
};

@Injectable()
export class UsageQuotaService implements UsageQuotaPort {
  private readonly managedQuotaDefinitions = new Map<
    string,
    ManagedQuotaDefinition
  >();

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly configService: ConfigService,
    @Inject(DEPLOYMENT_CAPABILITY_RESOLVER)
    private readonly capabilityResolver: CapabilityResolverPort,
    @Inject(ACCESS_DIRECTORY)
    private readonly accessDirectory: AccessDirectoryPort,
    @Inject(USER_PROJECT_FOOTPRINT)
    private readonly projectFootprint: UserProjectFootprintPort,
    @Inject(RUNTIME_USAGE_LOOKUP)
    private readonly runtimeUsage: RuntimeUsageLookup,
  ) {}

  registerManagedQuota(definition: ManagedQuotaDefinition): void {
    const existing = this.managedQuotaDefinitions.get(definition.providerId);
    if (existing && existing.quotaCode !== definition.quotaCode) {
      throw new Error(
        `Managed quota already registered for provider '${definition.providerId}'`,
      );
    }
    this.managedQuotaDefinitions.set(definition.providerId, definition);
  }

  async getUsage(userId: string): Promise<UsageMeResponse> {
    const internal = await this.isInternalUser(userId);
    return this.buildUsage(userId, internal);
  }

  private async buildUsage(
    userId: string,
    internal: boolean,
  ): Promise<UsageMeResponse> {
    const enabled = this.enabled() && !internal;
    const config = this.configService.getOrThrow<AppConfig>('app');
    const plan =
      internal || config.subscription.gateEnabled === false
        ? 'pro'
        : await this.resolvePlan(userId);
    const counts = await this.loadCounts(userId);
    const limits = this.limitsForPlan(plan);

    return {
      enabled,
      plan,
      items: (Object.keys(limits) as UsageLimitCode[]).map((code) => ({
        code,
        current: counts[code] ?? 0,
        limit: limits[code] ?? 0,
        upgradeRequired:
          enabled &&
          plan === 'free' &&
          (counts[code] ?? 0) >= (limits[code] ?? 0),
      })),
    };
  }

  async assertWithinLimit(
    userId: string,
    limitCode: string,
    increment = 1,
  ): Promise<void> {
    if (!this.enabled()) {
      return;
    }

    const internal = await this.isInternalUser(userId);
    if (internal) {
      return;
    }

    const usage = await this.buildUsage(userId, internal);
    const item = usage.items.find((candidate) => candidate.code === limitCode);
    if (!item) {
      return;
    }

    if (item.current + increment > item.limit) {
      throw new BadRequestException({
        message: 'Usage quota exceeded',
        limitCode,
        current: item.current,
        limit: item.limit,
        upgradeRequired: usage.plan === 'free',
      });
    }
  }

  async assertManagedFleetCapacity(
    fact: ManagedFleetCapacityFact,
  ): Promise<void> {
    if (!this.databaseService.isEnabled()) {
      return;
    }

    const config = this.configService.getOrThrow<AppConfig>('app');
    const managedConfig = config.envProvisioning.flowciManaged;
    const configuredCap =
      managedConfig[fact.fleetCapConfigKey as keyof typeof managedConfig];
    const cap =
      typeof configuredCap === 'number'
        ? configuredCap
        : Number(configuredCap ?? 0);

    if (!Number.isFinite(cap) || cap <= 0) {
      return;
    }

    const current = await this.runtimeUsage.countManagedTargets(
      fact.providerId,
    );

    if (current + 1 > cap) {
      throw new ServiceUnavailableException({
        message:
          `Managed ${fact.providerLabel} provisioning is at capacity. ` +
          `Connect your own ${fact.providerLabel} account (BYO) to continue, or try again later.`,
        provider: fact.providerId,
        current,
        limit: cap,
        managedFleetExhausted: true,
      });
    }
  }

  private enabled(): boolean {
    return this.capabilityResolver.deployment().has('billing.usage-quotas');
  }

  private async isInternalUser(userId: string): Promise<boolean> {
    const [user] = await this.accessDirectory.findUsers([userId]);
    return user?.internal === true;
  }

  private async resolvePlan(userId: string): Promise<'free' | 'pro'> {
    const result = await this.databaseService.query<{ plan_code: string }>(
      `
        SELECT plan_code
        FROM billing.user_subscriptions
        WHERE user_id = $1
          AND status = 'active'
        ORDER BY updated_at DESC NULLS LAST, created_at DESC
        LIMIT 1;
      `,
      [userId],
    );
    const planCode = result.rows[0]?.plan_code;
    return planCode === 'pro' || planCode === 'pro_monthly' ? 'pro' : 'free';
  }

  private async loadCounts(userId: string): Promise<Record<string, number>> {
    const projectIds = await this.projectFootprint.listOwnedProjectIds(userId);
    const [owned, runtime, workflowPrs] = await Promise.all([
      this.projectFootprint.countOwnedProjects([userId]),
      this.runtimeUsage.countProjectUsage(projectIds),
      this.projectFootprint.countWorkflowUpdateRequests(projectIds),
    ]);
    const counts: Record<string, number> = {
      projects: owned.get(userId) ?? 0,
      deployment_targets: runtime.deploymentTargets,
      env_keys: runtime.envKeys,
      workflow_prs: workflowPrs,
    };

    for (const fact of this.managedQuotaDefinitions.values()) {
      const managed = runtime.managedTargetsByProvider.get(fact.providerId);
      if (managed !== undefined) {
        counts[fact.quotaCode] = managed;
      }
    }

    return counts;
  }

  private limitsForPlan(plan: 'free' | 'pro'): Record<string, number> {
    const base = DEFAULT_LIMITS[plan];
    const limits: Record<string, number> = {
      projects: base.projects ?? 0,
    };
    for (const definition of this.managedQuotaDefinitions.values()) {
      limits[definition.quotaCode] =
        plan === 'free' ? definition.freeLimit : definition.proLimit;
    }
    for (const code of [
      'deployment_targets',
      'env_keys',
      'workflow_prs',
    ] as const) {
      limits[code] = base[code] ?? 0;
    }
    return limits;
  }

  private toNumber(value: string | number | null | undefined): number {
    return Number(value ?? 0);
  }
}
