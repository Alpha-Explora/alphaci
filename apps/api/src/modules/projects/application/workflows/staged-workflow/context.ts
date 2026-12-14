import type { GenerateWorkflowDto } from '../dto/generate-workflow.dto';
import {
  HOSTED_BRANCHES,
  PIPELINE_BRANCHES,
} from '#kernel/config/pipeline-branches';
import type { ReleaseSigner } from '#kernel/config/release-signing.config';
import type { ToolchainFragmentResult } from '#kernel/ports/toolchain-fragment.port';
import type {
  WorkflowFile,
  WorkflowFileMetadata,
} from '@alphaci/api-contracts';
import type {
  WorkflowFragmentBranch,
  WorkflowFragmentRegistry,
} from '#kernel/ports/workflow-fragment.port';
import type { WorkflowTemplate } from '../../catalog/catalog.service';
import { defaultToolchainRegistry } from '../toolchains';
import { isWorkflowSourceBranch } from '../../../domain/project-environment.policy';
import {
  BRANCH_POLICY_JOB_ID,
  DEFAULT_CENTRAL_WORKFLOW_REF,
  HEAD_SHA_EXPR,
  VALIDATE_ACCESS_JOB_ID,
  branchIsOneOf,
} from './constants';

export type StagedWorkflowFile = WorkflowFile;

export interface StagedWorkflowBundle {
  workflowFiles: StagedWorkflowFile[];
  metadata: WorkflowFileMetadata[];
}

export interface StagedWorkflowOptions extends GenerateWorkflowDto {
  workflowVariant?: 'backend' | 'frontend';
  centralWorkflowRef?: string;
  hasTestsDirectory?: boolean;
  hasApiTestCollection?: boolean;
  siblingRepoFullName?: string;
  environments?: StagedWorkflowEnvironment[];
  environmentTargets?: StagedEnvironmentTarget[];
  releaseSigner?: ReleaseSigner;
  releaseSigning?: 'runner' | 'server';
}

export interface StagedWorkflowEnvironment {
  id: string;
  slug: string;
  sourceBranch: string;
  position: number;
  role: 'production' | 'non_production';
}

export interface StagedEnvironmentTarget {
  environmentId: string;
  slot: 'backend' | 'frontend' | 'standalone';
  targetId: string;
  provider: string;
  ownershipMode?: string | undefined;
  deploymentStrategy?: string | undefined;
}

export type DeployBranch = WorkflowFragmentBranch;

interface SkippedDeploymentTarget {
  provider: string;
  slot: string;
  branch: DeployBranch;
  reason: 'no-fragment-registered' | 'duplicate-job-id';
}

export interface PackageDeploymentPlan {
  jobs: Record<string, unknown>;
  jobIds: string[];
  promotionNeeds: Record<Exclude<DeployBranch, 'main'>, string[]>;
  skippedTargets: SkippedDeploymentTarget[];
}

interface StagedNames {
  fileSuffix: string;
  accessName: string;
  qualityName: string;
  packageName: string;
  verifyName: string;
}

export interface StagedWorkflowContext {
  serviceName: string;
  servicePath: string;
  runtimeVersion: string;
  coverageThreshold: number;
  centralWorkflowRef: string;
  requireProductionApproval: boolean;
  stack: WorkflowTemplate['stack'];
  isBackend: boolean;
  hasTestsDirectory: boolean | undefined;
  hasApiTestCollection: boolean | undefined;
  siblingRepoFullName: string | undefined;
  names: StagedNames;
  branches: readonly string[];
}

function resolveStagedNames(
  workflowVariant: StagedWorkflowOptions['workflowVariant'],
): StagedNames {
  const fileSuffix = workflowVariant ? `-${workflowVariant}` : '';
  const nameSuffix = workflowVariant ? ` (${workflowVariant})` : '';
  return {
    fileSuffix,
    accessName: `ALPHACI 1 Access${nameSuffix}`,
    qualityName: `ALPHACI 2 Quality${nameSuffix}`,
    packageName: `ALPHACI 3 Build and Deploy${nameSuffix}`,
    verifyName: `ALPHACI 4 Post-Deploy Tests${nameSuffix}`,
  };
}

export function resolveStagedContext(
  template: WorkflowTemplate,
  dto: StagedWorkflowOptions,
): StagedWorkflowContext {
  const coverageThreshold = dto.coverageThreshold ?? 80;
  const isBackend =
    template.kind !== undefined
      ? template.kind === 'backend'
      : template.stack === 'nestjs' || template.stack === 'nodejs';

  return {
    serviceName: dto.serviceName,
    servicePath: normalizeServicePath(dto.servicePath),
    runtimeVersion: template.runtimeVersion ?? dto.nodeVersion ?? '24',
    coverageThreshold,
    centralWorkflowRef: dto.centralWorkflowRef ?? DEFAULT_CENTRAL_WORKFLOW_REF,
    requireProductionApproval:
      dto.enhancements?.includes('strictProductionApproval') ?? false,
    stack: template.stack,
    isBackend,
    hasTestsDirectory: dto.hasTestsDirectory,
    hasApiTestCollection: dto.hasApiTestCollection,
    siblingRepoFullName: dto.siblingRepoFullName,
    names: resolveStagedNames(dto.workflowVariant),
    branches: environmentBranches(dto.environments) ?? PIPELINE_BRANCHES,
  };
}

export function orderedEnvironments(
  environments: StagedWorkflowEnvironment[],
): StagedWorkflowEnvironment[] {
  const ordered = [...environments].sort((a, b) => a.position - b.position);
  for (const environment of ordered) {
    if (!isWorkflowSourceBranch(environment.sourceBranch)) {
      throw new Error(
        'Environment ' +
          environment.slug +
          ' has a source branch that cannot be used in a workflow: ' +
          environment.sourceBranch,
      );
    }
  }
  return ordered;
}

function environmentBranches(
  environments: StagedWorkflowEnvironment[] | undefined,
): string[] | undefined {
  if (!environments?.length) return undefined;
  return [
    ...new Set(
      orderedEnvironments(environments).map(({ sourceBranch }) => sourceBranch),
    ),
  ];
}

function resolveToolchainStack(ctx: StagedWorkflowContext): string {
  if (ctx.stack) {
    return ctx.stack;
  }

  return ctx.isBackend ? 'nodejs' : 'react';
}

export function resolveToolchain(
  ctx: StagedWorkflowContext,
): ToolchainFragmentResult {
  return defaultToolchainRegistry.build(resolveToolchainStack(ctx), {
    serviceName: ctx.serviceName,
    servicePath: ctx.servicePath,
    runtimeVersion: ctx.runtimeVersion,
    centralWorkflowRef: ctx.centralWorkflowRef,
    checkoutRef: HEAD_SHA_EXPR,
    hasTestsDirectory: ctx.hasTestsDirectory,
    hasApiTestCollection: ctx.hasApiTestCollection,
    buildBranchCondition: branchIsOneOf(ctx.branches),
    policyJobId: BRANCH_POLICY_JOB_ID,
    accessJobId: VALIDATE_ACCESS_JOB_ID,
  });
}

function normalizeServicePath(servicePath: string | undefined): string {
  let trimmed = (servicePath ?? '.').trim();
  while (trimmed.endsWith('/')) trimmed = trimmed.slice(0, -1);
  return trimmed === '' ? '.' : trimmed;
}

export function buildPackageDeploymentPlan(
  deploymentTargets: NonNullable<GenerateWorkflowDto['deploymentTargets']>,
  serviceName: string,
  servicePath: string,
  centralWorkflowRef: string,
  workflowFragmentRegistry: WorkflowFragmentRegistry | undefined,
): PackageDeploymentPlan {
  const jobs: Record<string, unknown> = {};
  const jobIds: string[] = [];
  const promotionNeeds: Record<
    Exclude<DeployBranch, 'main'>,
    string[]
  > = Object.fromEntries(
    PIPELINE_BRANCHES.filter((branch) => branch !== 'main').map((branch) => [
      branch,
      [] as string[],
    ]),
  ) as Record<Exclude<DeployBranch, 'main'>, string[]>;
  const skippedTargets: SkippedDeploymentTarget[] = [];

  if (deploymentTargets.length > 0 && !workflowFragmentRegistry) {
    throw new Error(
      'A workflow fragment registry is required when deployment targets are configured',
    );
  }

  for (const target of deploymentTargets) {
    for (const branch of resolveDeploymentBranches(target.branchName)) {
      const fragment = workflowFragmentRegistry!.build(target, branch, {
        serviceName,
        servicePath,
        centralWorkflowRef,
      });
      if (!fragment) {
        skippedTargets.push({
          provider: target.provider,
          slot: target.slot,
          branch,
          reason: 'no-fragment-registered',
        });
        continue;
      }

      if (fragment.jobIds.some((jobId) => jobs[jobId])) {
        skippedTargets.push({
          provider: target.provider,
          slot: target.slot,
          branch,
          reason: 'duplicate-job-id',
        });
        continue;
      }

      Object.assign(jobs, fragment.jobs);
      jobIds.push(...fragment.jobIds);
      if (branch !== 'main') {
        promotionNeeds[branch].push(...fragment.promotionNeeds);
      }
    }
  }

  return { jobs, jobIds, promotionNeeds, skippedTargets };
}

function isHostedBranch(value: string | undefined): value is DeployBranch {
  return (HOSTED_BRANCHES as readonly string[]).includes(value ?? '');
}

function resolveDeploymentBranches(
  branchName: string | undefined,
): DeployBranch[] {
  if (isHostedBranch(branchName)) {
    return [branchName];
  }

  return branchName === undefined ? [...HOSTED_BRANCHES] : [];
}
