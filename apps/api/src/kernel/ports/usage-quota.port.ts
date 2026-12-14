export interface ManagedFleetCapacityFact {
  providerId: string;
  quotaCode: string;
  fleetCapConfigKey: string;
  providerLabel: string;
}

export interface ManagedQuotaDefinition extends ManagedFleetCapacityFact {
  freeLimit: number;
  proLimit: number;
}

export interface ManagedQuotaRegistrar {
  registerManagedQuota(definition: ManagedQuotaDefinition): void;
}

export const MANAGED_QUOTA_REGISTRAR = Symbol('ManagedQuotaRegistrar');

export interface UsageQuotaPort {
  assertWithinLimit(
    userId: string,
    limitCode: string,
    increment?: number,
  ): Promise<void>;
  assertManagedFleetCapacity(fact: ManagedFleetCapacityFact): Promise<void>;
}

export const USAGE_QUOTA = Symbol('UsageQuota');
