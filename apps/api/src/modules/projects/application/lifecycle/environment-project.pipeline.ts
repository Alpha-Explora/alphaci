import { UnprocessableEntityException } from '@nestjs/common';

import type { DeploymentProvisioningResult } from '#kernel/ports/deployment-runtime.port';
import { targetsForEnvironment } from '../../domain/environment-deployment-targets.policy';
import type { ProvisioningSlot } from '../../domain/deployment-provisioning.policy';
import type {
  CreateProjectDto,
  DeploymentProvisioningRequestDto,
} from '../../api/dto/create-project.dto';
import type { ProjectEnvironmentRecord } from '../../domain/project-environment.policy';
import type { ProvisionedProjectRow } from '../../infrastructure/projects.repository';
import type { StagedWorkflowFile } from '../workflows/index';
import type {
  StagedEnvironmentTarget,
  StagedWorkflowEnvironment,
} from '../workflows/staged-workflow.builder';
import type {
  ProjectProvisioningSupport,
  WorkflowBundleOptions,
} from './project-provisioning.support';
import { configureReleaseSigning } from './release-signing.provisioning';

export function placeholderWorkflowEnvironments(
  environments: CreateProjectDto['environments'],
): Pick<WorkflowBundleOptions, 'environments' | 'environmentTargets'> {
  if (!environments) return {};
  return {
    environments: environments.map((environment, position) => ({
      id: environment.slug,
      slug: environment.slug,
      sourceBranch: environment.sourceBranch,
      position,
      role: environment.role,
    })),
    environmentTargets: [],
  };
}

export type EnvironmentPipelineWorkflow = Omit<
  WorkflowBundleOptions,
  'environments' | 'environmentTargets'
>;

export interface EnvironmentPipelineInput {
  userId: string;
  row: ProvisionedProjectRow;
  provisioningToken: string;
  ownerLogin: string;
  repoName: string;
  repoFullName: string;
  deploymentProvisioning: DeploymentProvisioningRequestDto | undefined;
  slots: ProvisioningSlot[];
  ownSlotTargetsOnly?: boolean;
  workflow: EnvironmentPipelineWorkflow;
}

export interface EnvironmentPipelineResult {
  environments: ProjectEnvironmentRecord[];
  branches: string[];
  workflowFiles: StagedWorkflowFile[];
  commit: { commitSha: string; commitUrl: string | null } | undefined;
  perEnvironment: Array<{
    environment: ProjectEnvironmentRecord;
    result: DeploymentProvisioningResult;
  }>;
  deploymentProvisioning: DeploymentProvisioningResult;
  releaseSigningWarning: string | undefined;
}

export async function completeEnvironmentPipeline(
  support: ProjectProvisioningSupport,
  input: EnvironmentPipelineInput,
): Promise<EnvironmentPipelineResult> {
  const { row, provisioningToken, ownerLogin, repoName } = input;
  const requested = input.deploymentProvisioning?.targets ?? [];
  const slotTargets = input.ownSlotTargetsOnly
    ? requested.filter((target) => input.slots.includes(target.slot))
    : requested;
  const releaseSigningWarning = await configureReleaseSigning(support, {
    accessToken: provisioningToken,
    owner: ownerLogin,
    repo: repoName,
    targets: slotTargets,
  });

  const environments = await support.projectsRepository.listProjectEnvironments(
    row.id,
  );
  const first = environments[0];
  if (!first) {
    throw new UnprocessableEntityException(
      'The project environments were not stored.',
    );
  }
  const branches = [
    ...new Set(environments.map(({ sourceBranch }) => sourceBranch)),
  ];

  for (const branch of branches.filter((name) => name !== 'main')) {
    await support.githubService.createBranch(
      provisioningToken,
      ownerLogin,
      repoName,
      branch,
      'main',
    );
  }

  const environmentTargets: StagedEnvironmentTarget[] = [];
  const perEnvironment: EnvironmentPipelineResult['perEnvironment'] = [];
  for (const environment of environments) {
    const request = input.deploymentProvisioning
      ? {
          ...input.deploymentProvisioning,
          targets: targetsForEnvironment(slotTargets, environment.slug).map(
            (target) => ({
              ...target,
              environmentId: environment.id,
              branchName: environment.sourceBranch,
              ...(target.projectName
                ? { projectName: target.projectName + '-' + environment.slug }
                : {}),
            }),
          ),
        }
      : undefined;
    const result = await support.provisionDeploymentTargets({
      projectId: row.id,
      userId: input.userId,
      repoFullName: input.repoFullName,
      githubAccessToken: provisioningToken,
      request,
      slots: input.slots,
    });
    perEnvironment.push({ environment, result });
    for (const target of result.targets) {
      if (target.status !== 'failed' && target.deploymentTargetId) {
        environmentTargets.push({
          environmentId: environment.id,
          slot: target.slot,
          targetId: target.deploymentTargetId,
          provider: target.provider,
          ownershipMode: target.ownershipMode ?? undefined,
          deploymentStrategy: target.deploymentStrategy ?? undefined,
        });
      }
    }
  }

  const { workflowFiles } = await support.buildWorkflowBundle({
    ...input.workflow,
    environments: environments.map(
      (environment): StagedWorkflowEnvironment => ({
        id: environment.id,
        slug: environment.slug,
        sourceBranch: environment.sourceBranch,
        position: environment.position,
        role: environment.role,
      }),
    ),
    environmentTargets,
  });

  let commit: EnvironmentPipelineResult['commit'];
  for (const branch of branches) {
    const pushed = await support.pushWorkflowFiles(
      provisioningToken,
      ownerLogin,
      repoName,
      workflowFiles,
      branch,
    );
    if (branch === first.sourceBranch) commit = pushed;
  }
  await support.protectPipelineBranches({
    token: provisioningToken,
    owner: ownerLogin,
    repo: repoName,
    userId: input.userId,
    projectId: row.id,
    workspaceId: row.workspace_id ?? null,
    branches: [
      ...new Set([
        ...branches.filter((name) => name !== first.sourceBranch),
        'main',
      ]),
    ],
  });

  await support.projectsRepository.updateStatus(
    row.id,
    'provisioned',
    commit?.commitSha,
    commit?.commitUrl,
  );

  return {
    environments,
    branches,
    workflowFiles,
    commit,
    perEnvironment,
    deploymentProvisioning: combineEnvironmentResults(
      perEnvironment.map(({ result }) => result),
    ),
    releaseSigningWarning,
  };
}

export function combineEnvironmentResults(
  results: readonly DeploymentProvisioningResult[],
): DeploymentProvisioningResult {
  const targets = results.flatMap(({ targets: created }) => created);
  return {
    status:
      targets.length === 0
        ? 'skipped'
        : targets.every(({ status }) => status === 'failed')
          ? 'failed'
          : targets.some(({ status }) => status === 'failed')
            ? 'partial'
            : (results.find(({ status }) => status !== 'skipped')?.status ??
              'skipped'),
    targets,
  };
}
