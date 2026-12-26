import type {
  CreateProjectRequest,
  DeploymentProvisioningRequest,
  DeploymentProvisioningTargetRequest,
} from '@/shared/api/contracts';
import { ApiError } from '@/shared/api/request';

import type {
  CreateRepositoryRequest,
  CreatedRepositoryResponse,
  RepositoryHostingFailure,
} from '../data/hierarchy-contracts';
import { creationRefusalMessage } from './creation-role-rules';
import { apiErrorCode } from './project-members-rules';

export type HostingChoice =
  | { mode: 'managed' }
  | { mode: 'custom'; request: DeploymentProvisioningRequest }
  | { mode: 'off' };

export const HOSTING_OFF_REQUEST: DeploymentProvisioningRequest = {
  enabled: false,
  targets: [],
};

export interface HostingOverrides {
  rootDirectory: string;
  buildCommand: string;
}

export const NO_HOSTING_OVERRIDES: HostingOverrides = {
  rootDirectory: '',
  buildCommand: '',
};

export function hasHostingOverrides(overrides: HostingOverrides): boolean {
  return (
    overrides.rootDirectory.trim() !== '' ||
    overrides.buildCommand.trim() !== ''
  );
}

function overrideTarget(
  target: DeploymentProvisioningTargetRequest,
  overrides: HostingOverrides,
): DeploymentProvisioningTargetRequest {
  const rootDirectory = overrides.rootDirectory.trim();
  const buildCommand = overrides.buildCommand.trim();
  return {
    ...target,
    ...(rootDirectory ? { rootDirectory } : {}),
    ...(buildCommand ? { buildCommand } : {}),
  };
}

export function resolveHostingChoice(input: {
  hostingEnabled: boolean;
  overrides: HostingOverrides;
  formPayload: DeploymentProvisioningRequest | undefined;
}): HostingChoice {
  if (!input.hostingEnabled) return { mode: 'off' };
  if (!hasHostingOverrides(input.overrides) || !input.formPayload)
    return { mode: 'managed' };
  return {
    mode: 'custom',
    request: {
      ...input.formPayload,
      targets: input.formPayload.targets.map((target) =>
        overrideTarget(target, input.overrides),
      ),
    },
  };
}

function hostingField(
  choice: HostingChoice,
): Pick<CreateRepositoryRequest, 'deploymentProvisioning'> {
  if (choice.mode === 'off')
    return { deploymentProvisioning: HOSTING_OFF_REQUEST };
  if (choice.mode === 'custom')
    return { deploymentProvisioning: choice.request };
  return {};
}

export function hostingProviderName(kind: 'frontend' | 'backend'): string {
  return kind === 'frontend' ? 'Vercel' : 'Render';
}

function repoShapeField(
  repoShape: string | undefined,
): Pick<CreateRepositoryRequest, 'repoShape'> {
  return repoShape === 'mono' ? { repoShape } : { repoShape: 'standalone' };
}

export function addRepositoryRequest(
  wizard: CreateProjectRequest,
  hosting: HostingChoice,
): CreateRepositoryRequest {
  return {
    name: wizard.repoName,
    projectTypeId: wizard.projectTypeId,
    visibility: wizard.visibility,
    serviceName: wizard.serviceName,
    ...repoShapeField(wizard.repoShape),
    ...(wizard.workflowRecipeId
      ? { workflowRecipeId: wizard.workflowRecipeId }
      : {}),
    ...(wizard.servicePath ? { servicePath: wizard.servicePath } : {}),
    ...(wizard.nodeVersion ? { nodeVersion: wizard.nodeVersion } : {}),
    ...(wizard.coverageThreshold === undefined
      ? {}
      : { coverageThreshold: wizard.coverageThreshold }),
    ...(wizard.tests ? { tests: wizard.tests } : {}),
    ...(wizard.outputFileName ? { outputFileName: wizard.outputFileName } : {}),
    ...hostingField(hosting),
  };
}

const SINGLE_REPOSITORY_SHAPES: ReadonlySet<string> = new Set([
  'standalone',
  'mono',
]);

export function singleRepositoryShapes<
  T extends { id: string; enabled: boolean },
>(shapes: ReadonlyArray<T>): T[] {
  return shapes.filter(
    (shape) => shape.enabled && SINGLE_REPOSITORY_SHAPES.has(shape.id),
  );
}

export interface RepositoryOutcomeView {
  tone: 'success' | 'warning';
  title: string;
  message: string;
  reasons: ReadonlyArray<string>;
  hostingHref: string | null;
  repositoryHref: string;
}

function providerName(provider: string): string {
  if (provider === 'vercel') return 'Vercel';
  if (provider === 'render') return 'Render';
  return provider;
}

function failureLine(failure: RepositoryHostingFailure): string {
  return `${providerName(failure.provider)}: ${failure.reason}`;
}

export function repositoryOutcome(
  created: CreatedRepositoryResponse,
): RepositoryOutcomeView {
  const { projectId, hosting } = created.provisioning;
  const repositoryHref = `/projects/${encodeURIComponent(projectId)}`;
  const base = { reasons: [] as string[], hostingHref: null, repositoryHref };
  if (hosting.outcome === 'provisioned') {
    return {
      ...base,
      tone: 'success',
      title: 'Repository created',
      message: `${created.name} is ready, and its hosting is set up. The first deploy runs after its pipeline's first build.`,
    };
  }
  if (hosting.outcome === 'skipped') {
    return {
      ...base,
      tone: 'success',
      title: 'Repository created',
      message: `${created.name} is ready. No hosting was set up for it.`,
    };
  }
  const reasons = hosting.failures.map(failureLine);
  return {
    tone: 'warning',
    title: 'Hosting needs attention',
    message:
      hosting.outcome === 'partial'
        ? "Repository created; hosting couldn't be fully set up:"
        : "Repository created; hosting couldn't be set up:",
    reasons: reasons.length > 0 ? reasons : ['No reason was reported.'],
    hostingHref: `${repositoryHref}#hosting`,
    repositoryHref,
  };
}

export const HOSTING_INVALID_MESSAGE =
  "The hosting settings weren't accepted. Check the Advanced hosting fields, or turn hosting off.";

export function addRepositoryErrorMessage(cause: unknown): string {
  if (apiErrorCode(cause) === 'DEPLOYMENT_PROVISIONING_INVALID')
    return HOSTING_INVALID_MESSAGE;
  const refusal = creationRefusalMessage(cause);
  if (refusal) return refusal;
  if (cause instanceof ApiError && cause.status === 409) {
    return 'A repository with that name already exists.';
  }
  if (cause instanceof ApiError && cause.status === 400) {
    return 'The repository could not be created. Check the name and stack, then try again.';
  }
  return 'The repository could not be created. Please try again.';
}

export function importRepositoriesHref(
  groupId?: string | null,
  deliveryProjectId?: string | null,
): string {
  const params = new URLSearchParams();
  if (groupId) params.set('group', groupId);
  if (deliveryProjectId) params.set('project', deliveryProjectId);
  const query = params.toString();
  return query ? `/workflows/import?${query}` : '/workflows/import';
}
