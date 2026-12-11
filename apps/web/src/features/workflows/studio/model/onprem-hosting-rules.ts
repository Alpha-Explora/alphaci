import type {
  CreateDeploymentProvisioningRequest,
  EnvTargetSlot,
  OnpremProvisioningTargetRequest,
} from '@/shared/api/contracts';
import type {
  EnvironmentDraft,
  EnvironmentRunsOn,
} from './project-environments-rules';
import { inferSingleProjectKind, projectKindToSlot } from './setup-tab-rules';

export const ONPREM_PROVIDER_ID = 'onprem-compose';

export const ONPREM_DISABLED_FALLBACK_REASON =
  'On-prem hosting is not turned on for this deployment.';

export const ALL_ONPREM_DELIVERY_NOTICE =
  "Every environment runs on your on-prem host. After the project is created, register the host on the project's Hosting tab.";

export interface DeploymentProviderAvailability {
  id: string;
  label?: string;
  enabled: boolean;
  reason?: string;
  supportedSlots?: string[];
}

export type OnpremHosting =
  | { status: 'hidden' }
  | { status: 'disabled'; reason: string }
  | { status: 'enabled' };

export function onpremHostingFrom(
  providers: readonly DeploymentProviderAvailability[] | null,
): OnpremHosting {
  const onprem = providers?.find(({ id }) => id === ONPREM_PROVIDER_ID);
  if (!onprem) return { status: 'hidden' };
  if (onprem.enabled === true) return { status: 'enabled' };
  return {
    status: 'disabled',
    reason: onprem.reason?.trim() || ONPREM_DISABLED_FALLBACK_REASON,
  };
}

export function isOnpremEnvironment(environment: EnvironmentDraft): boolean {
  return environment.runsOn === 'onprem';
}

export function setEnvironmentRunsOn(
  environments: readonly EnvironmentDraft[],
  index: number,
  runsOn: EnvironmentRunsOn,
): EnvironmentDraft[] {
  return environments.map((environment, position) =>
    position === index ? { ...environment, runsOn } : environment,
  );
}

export function runEveryEnvironmentOnprem(
  environments: readonly EnvironmentDraft[],
): EnvironmentDraft[] {
  return environments.map((environment) => ({
    ...environment,
    runsOn: 'onprem',
  }));
}

export type HostingMode = 'managed' | 'mixed' | 'onprem';

export interface EnvironmentHosting {
  mode: HostingMode;
  environments: readonly EnvironmentDraft[];
  onprem: EnvironmentDraft[];
  managed: EnvironmentDraft[];
}

export interface EnvironmentHostingInput {
  environments: readonly EnvironmentDraft[];
  environmentsEnabled: boolean;
  isMicroservicesShape: boolean;
  isMultiRepoShape: boolean;
  onpremStatus: OnpremHosting['status'];
}

function definedEnvironments(
  input: EnvironmentHostingInput,
): readonly EnvironmentDraft[] {
  if (!input.environmentsEnabled) return [];
  return input.isMicroservicesShape ? [] : input.environments;
}

export function environmentHosting(
  input: EnvironmentHostingInput,
): EnvironmentHosting {
  const environments = definedEnvironments(input);
  const onprem =
    input.onpremStatus === 'enabled'
      ? environments.filter(isOnpremEnvironment)
      : [];
  const managed = environments.filter(
    (environment) => !onprem.includes(environment),
  );
  return {
    mode: hostingMode(onprem.length, managed.length),
    environments,
    onprem,
    managed,
  };
}

function hostingMode(onpremCount: number, managedCount: number): HostingMode {
  if (onpremCount === 0) return 'managed';
  return managedCount === 0 ? 'onprem' : 'mixed';
}

export function renderVariablesBlocking(
  missing: boolean,
  mode: HostingMode,
): boolean {
  return missing && mode !== 'onprem';
}

export function deployableSlots(
  deploymentProvisioning: CreateDeploymentProvisioningRequest | undefined,
  selectedProjectKind: 'frontend' | 'backend',
): EnvTargetSlot[] {
  const slots = deploymentProvisioning?.enabled
    ? [...new Set(deploymentProvisioning.targets.map(({ slot }) => slot))]
    : [];
  return slots.length > 0 ? slots : [projectKindToSlot(selectedProjectKind)];
}

export function onpremSlotsFor(input: {
  status: OnpremHosting['status'];
  deploymentProvisioning: CreateDeploymentProvisioningRequest | undefined;
  selectedProjectType: { kind?: 'frontend' | 'backend' } | null | undefined;
  selectedProjectTypeId: string;
}): EnvTargetSlot[] | undefined {
  if (input.status !== 'enabled') return undefined;
  const kind = inferSingleProjectKind({
    selectedProjectTypeKind: input.selectedProjectType?.kind,
    selectedProjectTypeId: input.selectedProjectTypeId,
  });
  return deployableSlots(input.deploymentProvisioning, kind);
}

function onpremTarget(
  slot: EnvTargetSlot,
  environmentSlug: string,
): OnpremProvisioningTargetRequest {
  return {
    slot,
    provider: ONPREM_PROVIDER_ID,
    ownershipMode: 'byo',
    environmentSlug,
  };
}

export function withOnpremTargets(
  deploymentProvisioning: CreateDeploymentProvisioningRequest | undefined,
  environments: readonly EnvironmentDraft[],
  slots: readonly EnvTargetSlot[],
): CreateDeploymentProvisioningRequest | undefined {
  const onprem = environments.filter(isOnpremEnvironment);
  if (onprem.length === 0) return deploymentProvisioning;
  const scoped = onprem.flatMap((environment) =>
    slots.map((slot) => onpremTarget(slot, environment.slug.trim())),
  );
  if (onprem.length === environments.length) {
    return { enabled: true, targets: scoped };
  }
  return {
    ...deploymentProvisioning,
    enabled: true,
    targets: [...(deploymentProvisioning?.targets ?? []), ...scoped],
  };
}

export function environmentName(environment: EnvironmentDraft): string {
  return (
    environment.displayName.trim() || environment.slug.trim() || 'Environment'
  );
}

function listNames(environments: readonly EnvironmentDraft[]): string {
  const names = environments.map(environmentName);
  if (names.length <= 1) return names.join('');
  return names.slice(0, -1).join(', ') + ' and ' + names.at(-1);
}

export function mixedHostingLine(hosting: EnvironmentHosting): string {
  const verb = hosting.onprem.length === 1 ? 'runs' : 'run';
  return (
    listNames(hosting.onprem) +
    ' ' +
    verb +
    " on your on-prem host; register the host on the project's Hosting tab after the project is created. The hosting below applies to " +
    listNames(hosting.managed) +
    '.'
  );
}

export function runsOnLabel(runsOn: EnvironmentRunsOn): string {
  return runsOn === 'onprem' ? 'On-prem host' : 'Managed hosting';
}

export function environmentsRunOnSummary(hosting: EnvironmentHosting): string {
  const onprem = new Set(hosting.onprem);
  return hosting.environments
    .map(
      (environment) =>
        environmentName(environment) +
        ': ' +
        runsOnLabel(onprem.has(environment) ? 'onprem' : 'managed'),
    )
    .join(' · ');
}

export function hostingDeliveryLabel(
  provisioningEnabled: boolean,
  mode: HostingMode,
): string {
  if (mode === 'onprem') return 'On-prem host for every environment';
  const hosted = provisioningEnabled
    ? 'Deployment setup included'
    : 'CI workflow only';
  return mode === 'mixed'
    ? hosted + ' · on-prem host for some environments'
    : hosted;
}
