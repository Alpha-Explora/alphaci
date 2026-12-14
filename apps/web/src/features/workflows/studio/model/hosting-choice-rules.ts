import type {
  CreateDeploymentProvisioningRequest,
  DeploymentProvisioningTargetRequest,
  EnvTargetSlot,
  ServiceRuntimeContract,
} from '@/shared/api/contracts';
import { multiRepoRepositoryNames } from './create-project-payload';
import { providerLabel } from './deployment-provisioning-rules';
import {
  ALL_ONPREM_DELIVERY_NOTICE,
  runEveryEnvironmentOnprem,
  type OnpremHosting,
} from './onprem-hosting-rules';
import type { EnvironmentDraft } from './project-environments-rules';
import {
  fitHostAssignments,
  type HostSlot,
  type SlotRuntimes,
} from './setup-host-assignment-rules';
import {
  defaultProjectName,
  inferSingleProjectKind,
  projectKindToSlot,
} from './setup-tab-rules';
import { toSlug } from './workflow-studio-rules';

export type HostingChoice = 'hosted' | 'onprem' | 'none';

export const DEFAULT_HOSTING_CHOICE: HostingChoice = 'hosted';

export const HOSTING_LABELS: Record<HostingChoice, string> = {
  hosted: 'Vercel / Render',
  onprem: 'On-prem host',
  none: 'None — CI only',
};

export const HOSTING_DESCRIPTIONS: Record<HostingChoice, string> = {
  hosted:
    'ALPHACI creates the Render service or Vercel project on its own accounts and deploys it from the pipeline.',
  onprem: ALL_ONPREM_DELIVERY_NOTICE,
  none: 'Only the repository and its CI workflow are created. Nothing is deployed.',
};

export type ServiceLayout = 'single' | 'microservices' | 'multiRepo';

export const ONPREM_MICROSERVICES_REASON =
  "On-prem isn't available yet for two services in one repository. Use two repositories, or Vercel / Render.";

export const CI_ONLY_PROVISIONING: CreateDeploymentProvisioningRequest = {
  enabled: false,
  targets: [],
};

export interface HostingOption {
  value: HostingChoice;
  label: string;
  disabled: boolean;
  reason?: string;
}

export function hostingOptions(input: {
  onprem: OnpremHosting;
  layout: ServiceLayout;
}): HostingOption[] {
  const options: HostingOption[] = [option('hosted')];
  const onprem = onpremOption(input.onprem, input.layout);
  if (onprem) options.push(onprem);
  options.push(option('none'));
  return options;
}

function option(value: HostingChoice): HostingOption {
  return { value, label: HOSTING_LABELS[value], disabled: false };
}

function onpremOption(
  onprem: OnpremHosting,
  layout: ServiceLayout,
): HostingOption | null {
  if (onprem.status === 'hidden') return null;
  if (onprem.status === 'disabled') {
    return { ...option('onprem'), disabled: true, reason: onprem.reason };
  }
  if (layout === 'microservices') {
    return {
      ...option('onprem'),
      disabled: true,
      reason: ONPREM_MICROSERVICES_REASON,
    };
  }
  return option('onprem');
}

export function onpremSlotsForLayout(
  layout: ServiceLayout,
  selectedProjectKind: 'frontend' | 'backend',
): HostSlot[] {
  return layout === 'single' ? [selectedProjectKind] : ['backend', 'frontend'];
}

type WithServiceRuntime = {
  id: string;
  serviceRuntime?: ServiceRuntimeContract;
};

export function onpremSlotRuntimes(input: {
  layout: ServiceLayout;
  selectedProjectType: WithServiceRuntime | null | undefined;
  projectTypes: readonly WithServiceRuntime[];
  backendProjectTypeId: string;
  frontendProjectTypeId: string;
}): SlotRuntimes {
  const byId = (id: string) =>
    input.projectTypes.find((type) => type.id === id);
  const types =
    input.layout === 'single'
      ? [input.selectedProjectType]
      : [byId(input.backendProjectTypeId), byId(input.frontendProjectTypeId)];
  const runtimes: SlotRuntimes = {};
  for (const type of types) {
    const contract = type?.serviceRuntime;
    if (contract && !runtimes[contract.slot])
      runtimes[contract.slot] = {
        containerPort: contract.containerPort,
        healthPath: contract.healthPath,
      };
  }
  return runtimes;
}

export function effectiveHostingChoice(
  choice: HostingChoice,
  options: readonly HostingOption[],
): HostingChoice {
  const picked = options.find((candidate) => candidate.value === choice);
  return picked && !picked.disabled ? choice : DEFAULT_HOSTING_CHOICE;
}

export interface HostingCreateFields {
  deploymentProvisioning?: CreateDeploymentProvisioningRequest;
  environments?: readonly EnvironmentDraft[];
  onpremSlots?: readonly EnvTargetSlot[];
}

export function hostingCreateFields(input: {
  choice: HostingChoice;
  hostedProvisioning: CreateDeploymentProvisioningRequest | undefined;
  environments: readonly EnvironmentDraft[];
  onpremSlots: readonly HostSlot[];
  onpremRuntimes?: SlotRuntimes;
}): HostingCreateFields {
  if (input.choice === 'onprem') {
    return {
      environments: fitHostAssignments(
        runEveryEnvironmentOnprem(input.environments),
        input.onpremSlots,
        input.onpremRuntimes,
      ),
      onpremSlots: input.onpremSlots,
    };
  }
  if (input.choice === 'none') {
    return { deploymentProvisioning: CI_ONLY_PROVISIONING };
  }
  return { deploymentProvisioning: input.hostedProvisioning };
}

export function renderVariablesBlockingFor(input: {
  choice: HostingChoice;
  provisioningOffered: boolean;
  missing: boolean;
}): boolean {
  return (
    input.choice === 'hosted' && input.provisioningOffered && input.missing
  );
}

export function wizardShape(catalog: {
  isMicroservicesShape: boolean;
  isMultiRepoShape: boolean;
  selectedProjectType: { kind?: 'frontend' | 'backend' } | null | undefined;
  selectedProjectTypeId: string;
}): {
  layout: ServiceLayout;
  isDualShape: boolean;
  selectedProjectKind: 'frontend' | 'backend';
} {
  return {
    layout: serviceLayout(catalog),
    isDualShape: catalog.isMicroservicesShape || catalog.isMultiRepoShape,
    selectedProjectKind: inferSingleProjectKind({
      selectedProjectTypeKind: catalog.selectedProjectType?.kind,
      selectedProjectTypeId: catalog.selectedProjectTypeId,
    }),
  };
}

function serviceLayout(catalog: {
  isMicroservicesShape: boolean;
  isMultiRepoShape: boolean;
}): ServiceLayout {
  if (catalog.isMicroservicesShape) return 'microservices';
  return catalog.isMultiRepoShape ? 'multiRepo' : 'single';
}

export interface HostedTargetSeed {
  slot: EnvTargetSlot;
  projectName: string;
}

export function hostedTargetSeeds(input: {
  isDualShape: boolean;
  repoName: string;
  backendServiceName: string;
  frontendServiceName: string;
  selectedProjectKind: 'frontend' | 'backend';
}): HostedTargetSeed[] {
  if (input.isDualShape) {
    return [
      {
        slot: 'backend',
        projectName: defaultProjectName(
          input.backendServiceName,
          input.repoName,
          'backend',
        ),
      },
      {
        slot: 'frontend',
        projectName: defaultProjectName(
          input.frontendServiceName,
          input.repoName,
          'frontend',
        ),
      },
    ];
  }
  return [
    {
      slot: projectKindToSlot(input.selectedProjectKind),
      projectName: toSlug(input.repoName),
    },
  ];
}

export function environmentPathLine(
  environments: readonly EnvironmentDraft[],
): string {
  return environments.map(({ slug }) => slug).join(' → ');
}

const ONPREM_PROMOTION_SENTENCE =
  'Test deploys on every push to dev; UAT and Production receive a release only through promotion.';

export function environmentsCaption(
  choice: HostingChoice,
  layout: ServiceLayout = 'single',
): string {
  if (choice === 'onprem' && layout === 'multiRepo') {
    return (
      'Both repositories deploy to your on-prem host in each environment. ' +
      ONPREM_PROMOTION_SENTENCE
    );
  }
  if (choice === 'onprem') {
    return 'Each runs on your on-prem host. ' + ONPREM_PROMOTION_SENTENCE;
  }
  if (choice === 'none') {
    return 'The branches are created and the CI workflow runs on them. Nothing is deployed.';
  }
  return 'dev runs the checks on every push; uat and main are deployed when changes are promoted.';
}

function onpremRepositoryLines(repoName: string): string[] {
  const names = multiRepoRepositoryNames(repoName || 'repository-name');
  return [
    `Backend repo · ${names.backend}`,
    `Frontend repo · ${names.frontend}`,
  ];
}

function hostedTargetLine(target: DeploymentProvisioningTargetRequest): string {
  const name = target.projectName?.trim() || 'unnamed';
  return `${providerLabel(target.provider)} · ${name} (${target.slot})`;
}

export function hostingReviewLines(input: {
  choice: HostingChoice;
  environments: readonly EnvironmentDraft[];
  hostedTargets: readonly DeploymentProvisioningTargetRequest[];
  layout?: ServiceLayout;
  repoName?: string;
}): { heading: string; details: string[] } {
  if (input.choice === 'onprem') {
    return {
      heading:
        'On-prem host — ' +
        input.environments.map(({ slug }) => slug).join(', '),
      details:
        input.layout === 'multiRepo'
          ? onpremRepositoryLines(input.repoName ?? '')
          : [],
    };
  }
  if (input.choice === 'none') {
    return { heading: 'None — CI workflow only', details: [] };
  }
  return {
    heading: HOSTING_LABELS.hosted,
    details: input.hostedTargets.map(hostedTargetLine),
  };
}
