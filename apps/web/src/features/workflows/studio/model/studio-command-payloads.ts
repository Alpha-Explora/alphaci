import type {
  SetupProjectRequest,
  WorkflowRecipeOption,
} from '@/shared/api/contracts';

import { validateProjectName } from './project-name-rules';

export function clampCoverageThreshold(raw: string): number {
  const coverage = Number(raw);
  if (Number.isFinite(coverage) && coverage >= 0 && coverage <= 100) {
    return coverage;
  }
  return 80;
}

export function resolveSetupTemplateId(
  selectedProjectTypeId: string,
  selectedWorkflowRecipeId: string,
  recipesForSelectedProject: Pick<
    WorkflowRecipeOption,
    'id' | 'templateByProjectType'
  >[],
): string {
  const recipeId = selectedWorkflowRecipeId || 'standard';
  const recipe = recipesForSelectedProject.find((item) => item.id === recipeId);
  return (
    recipe?.templateByProjectType[selectedProjectTypeId] ??
    `${selectedProjectTypeId}-${recipeId}`
  );
}

export interface SetupExistingRepoPayloadInput {
  repoFullName: string;
  selectedProjectTypeId: string;
  selectedWorkflowRecipeId: string;
  recipesForSelectedProject: Pick<
    WorkflowRecipeOption,
    'id' | 'templateByProjectType'
  >[];
  serviceName: string;
  discoveredServiceName?: string | null;
  servicePath: string;
  discoveredServicePath?: string | null;
  nodeVersion: string;
  coverageThreshold: string;
  outputFileName: string;
  deploymentProvisioning: SetupProjectRequest['deploymentProvisioning'];
  projectName: string | null;
}

export function existingRepoFiling(input: {
  deliveryProjectId: string | undefined;
  projectName: string;
  blocker: string | null;
}): { ok: true; projectName: string | null } | { ok: false; message: string } {
  if (input.blocker) return { ok: false, message: input.blocker };
  if (input.deliveryProjectId) return { ok: true, projectName: null };
  const checked = validateProjectName(input.projectName);
  return checked.ok
    ? { ok: true, projectName: checked.name }
    : { ok: false, message: checked.message };
}

export function buildSetupExistingRepoPayload(
  input: SetupExistingRepoPayloadInput,
): SetupProjectRequest {
  const fallbackServiceName = input.repoFullName.split('/').at(-1) ?? 'service';
  return {
    templateId: resolveSetupTemplateId(
      input.selectedProjectTypeId,
      input.selectedWorkflowRecipeId,
      input.recipesForSelectedProject,
    ),
    repoFullName: input.repoFullName,
    serviceName:
      input.serviceName || input.discoveredServiceName || fallbackServiceName,
    servicePath: input.servicePath || input.discoveredServicePath || '.',
    nodeVersion: input.nodeVersion || '24',
    coverageThreshold: clampCoverageThreshold(input.coverageThreshold),
    outputFileName: input.outputFileName || 'ci.yml',
    deploymentProvisioning: input.deploymentProvisioning,
    ...(input.projectName === null
      ? {}
      : { projectName: input.projectName.trim() }),
  };
}
