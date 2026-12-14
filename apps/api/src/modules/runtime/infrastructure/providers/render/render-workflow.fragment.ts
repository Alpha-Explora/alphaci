import type {
  WorkflowFragment,
  WorkflowFragmentBranch,
  WorkflowFragmentContext,
  WorkflowFragmentResult,
  WorkflowFragmentTarget,
  WorkflowTargetExpansionContext,
  WorkflowTargetExpansionInput,
} from '../../../core/workflow-fragment.contract';
import {
  branchCondition,
  CENTRAL_WORKFLOW_BASE,
  deploymentNeeds,
  HEAD_SHA_EXPR,
} from '../core/workflow-fragment.helpers';
import {
  RENDER_SERVICE_BRANCHES,
  renderImageName,
  type RenderServiceBranch,
} from './render-conventions';
import {
  legacyEnvironmentLabel,
  type EnvironmentDeployInput,
} from '#kernel/ports/workflow-fragment.port';

function buildDockerJob(
  target: WorkflowFragmentTarget,
  branch: WorkflowFragmentBranch,
  context: WorkflowFragmentContext,
): Record<string, unknown> {
  return {
    permissions: {
      contents: 'read',
      packages: 'write',
      'security-events': 'write',
    },
    needs: deploymentNeeds(branch),
    if: branchCondition(branch),
    uses: `${CENTRAL_WORKFLOW_BASE}/docker-build.yml@${context.centralWorkflowRef}`,
    with: {
      'working-directory':
        target.dockerContext ?? target.rootDirectory ?? context.servicePath,
      'image-name': target.imageName ?? `alphaci-${target.slot}`,
      'dockerfile-path': target.dockerfilePath ?? 'Dockerfile',
      'push-image': true,
      'scan-vulnerabilities': true,
      'fail-on-vulnerabilities': true,
      'checkout-ref': HEAD_SHA_EXPR,
      'pipeline-branch': branch,
    },
  };
}

function buildReleaseJob(
  target: WorkflowFragmentTarget,
  branch: WorkflowFragmentBranch,
  context: WorkflowFragmentContext,
  dockerJobId: string,
): Record<string, unknown> {
  return {
    needs: [dockerJobId],
    if: branchCondition(branch),
    uses: `${CENTRAL_WORKFLOW_BASE}/release.yml@${context.centralWorkflowRef}`,
    with: {
      'system-name': context.serviceName,
      slot: target.slot,
      branch,
      'commit-sha': HEAD_SHA_EXPR,
      artifact: `\${{ needs.${dockerJobId}.outputs.image-repo }}:sha-${HEAD_SHA_EXPR}`,
      'healthcheck-path': '/health',
    },
    secrets: {
      ALPHACI_TOKEN: '${{ secrets.ALPHACI_TOKEN }}',
      ALPHACI_API_URL: '${{ secrets.ALPHACI_API_URL }}',
    },
  };
}

function buildRenderFragment(
  target: WorkflowFragmentTarget,
  branch: WorkflowFragmentBranch,
  context: WorkflowFragmentContext,
): WorkflowFragmentResult | undefined {
  if (target.deploymentStrategy !== 'render_image_pushed') {
    return undefined;
  }

  const jobId = `deploy-${target.provider}-${target.slot}-${branch}`;
  const dockerJobId = `docker-${target.slot}-${branch}`;
  return {
    jobs: {
      [dockerJobId]: buildDockerJob(target, branch, context),
      [jobId]: buildReleaseJob(target, branch, context, dockerJobId),
    },
    jobIds: [dockerJobId, jobId],
    promotionNeeds: branch === 'main' ? [] : [dockerJobId, jobId],
  };
}

function resolveRenderDeploymentStrategy(
  target: WorkflowTargetExpansionInput,
): 'render_image_pushed' | 'render_git_connected' | 'render_existing_service' {
  if (providerDataString(target, 'renderDeployMethod') === 'existing_service') {
    return 'render_existing_service';
  }
  if (
    target.ownershipMode === 'flowci_managed' ||
    providerDataString(target, 'renderDeployMethod') === 'byo_image'
  ) {
    return 'render_image_pushed';
  }
  return 'render_git_connected';
}

function renderSecretNames(
  slot: string,
  branchName: RenderServiceBranch,
): Record<string, string> {
  const prefix = `RENDER_${slot.toUpperCase()}_${branchName.toUpperCase()}`;
  const branchSuffix = branchName.toUpperCase();
  return {
    apiKey: `${prefix}_API_KEY`,
    serviceId: `${prefix}_SERVICE_ID`,
    ownerId: `${prefix}_OWNER_ID`,
    registryCredentialId: `${prefix}_REGISTRY_CREDENTIAL_ID`,
    deployHookUrl: `RENDER_DEPLOY_HOOK_URL_${branchSuffix}`,
    healthcheckUrl: `RENDER_HEALTHCHECK_URL_${branchSuffix}`,
  };
}

function expandRenderTargets(
  target: WorkflowTargetExpansionInput,
  context: WorkflowTargetExpansionContext,
): readonly WorkflowFragmentTarget[] {
  if (
    target.slot !== 'backend' ||
    resolveRenderDeploymentStrategy(target) !== 'render_image_pushed'
  ) {
    return [];
  }

  const rootDirectory =
    target.rootDirectory?.trim() ||
    context.fallbackRootDirectory?.trim() ||
    undefined;
  return RENDER_SERVICE_BRANCHES.map((branchName) => ({
    slot: target.slot,
    provider: 'render',
    branchName,
    deploymentStrategy: 'render_image_pushed',
    secretNames: renderSecretNames(target.slot, branchName),
    dockerContext: target.dockerContext?.trim() || rootDirectory || '.',
    dockerfilePath: target.dockerfilePath?.trim() || 'Dockerfile',
    imageName: renderImageName({
      slot: target.slot,
      branchName,
      projectName: target.projectName,
    }),
    ...(rootDirectory ? { rootDirectory } : {}),
  }));
}

function providerDataString(
  target: WorkflowTargetExpansionInput,
  key: string,
): string {
  const value = target.providerData?.[key];
  return typeof value === 'string' ? value.trim() : '';
}

export const renderWorkflowFragment: WorkflowFragment = {
  provider: 'render',
  deploysBuiltImage: true,
  expandTargets: expandRenderTargets,
  build: (target, branch, context) =>
    buildRenderFragment(target, branch, context),
  environmentDeployJob: (input, context) =>
    renderEnvironmentDeployJob(input, context),
};

function isPlatformReleased(input: EnvironmentDeployInput): boolean {
  return (
    input.target?.ownershipMode === 'flowci_managed' &&
    input.target.deploymentStrategy === 'render_image_pushed'
  );
}

function renderPlatformReleaseJob(
  input: EnvironmentDeployInput,
  context: WorkflowFragmentContext,
): Record<string, unknown> {
  return {
    needs: input.needs,
    if: input.if,
    uses: `${CENTRAL_WORKFLOW_BASE}/release.yml@${context.centralWorkflowRef}`,
    with: {
      'system-name': context.serviceName,
      slot: input.target?.slot,
      branch: input.environment.sourceBranch,
      'commit-sha': input.commitSha,
      ...(input.artifact ? { artifact: input.artifact } : {}),
      'healthcheck-path': '/health',
      'environment-id': input.environment.id,
      'environment-name': input.environment.slug,
      'target-id': input.targetId,
    },
    secrets: {
      ALPHACI_TOKEN: '${{ secrets.ALPHACI_TOKEN }}',
      ALPHACI_API_URL: '${{ secrets.ALPHACI_API_URL }}',
    },
  };
}

function renderEnvironmentDeployJob(
  input: EnvironmentDeployInput,
  context: WorkflowFragmentContext,
): Record<string, unknown> {
  if (isPlatformReleased(input)) {
    return renderPlatformReleaseJob(input, context);
  }
  return {
    needs: input.needs,
    if: input.if,
    uses: `${CENTRAL_WORKFLOW_BASE}/render-deploy.yml@${context.centralWorkflowRef}`,
    with: {
      'system-name': context.serviceName,
      environment: legacyEnvironmentLabel(input.environment.role),
      branch: input.environment.sourceBranch,
      'environment-id': input.environment.id,
      'environment-name': input.environment.slug,
      'target-id': input.targetId,
      'commit-sha': input.commitSha,
      ...(input.artifact ? { artifact: input.artifact } : {}),
    },
    secrets: 'inherit',
  };
}
