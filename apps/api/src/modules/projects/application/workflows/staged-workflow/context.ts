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

/**
 * What a caller asks for (StagedWorkflowOptions) and what the builders read
 * (StagedWorkflowContext): names, environments, toolchain and the package
 * stage's deployment plan.
 */

/** A generated workflow file with its YAML. */
export type StagedWorkflowFile = WorkflowFile;

export interface StagedWorkflowBundle {
  workflowFiles: StagedWorkflowFile[];
  metadata: WorkflowFileMetadata[];
}

export interface StagedWorkflowOptions extends GenerateWorkflowDto {
  /**
   * Distinguishes co-located pipelines in a single repository (microservices
   * shape). When set, every workflow file path and workflow `name:` is
   * suffixed so the backend and frontend chains do not overwrite each other —
   * GitHub Actions resolves `workflow_run` triggers by workflow name, so the
   * names must be unique per slot for the stage chains to stay independent.
   */
  workflowVariant?: 'backend' | 'frontend';
  centralWorkflowRef?: string;
  /**
   * True when the target repository carries the ALPHACI scaffold's tests/
   * directory (all product-created repos since the tests-folder rollout).
   * Enables the tests/unit folder guard and widens the Sonar tests path.
   * Leave unset for existing/BYO repositories whose layout is unknown.
   */
  hasTestsDirectory?: boolean;
  /**
   * `owner/repo` of the paired frontend/backend repository, multi-repo
   * projects only. Threaded into the generated promote-to-uat /
   * promote-to-main jobs' `sibling-repo` input so `promotion.yml` can
   * cross-link this promotion PR with the sibling's matching one (§8.5).
   *
   * Left undefined for every other repo shape, and for multi-repo callers
   * that predate this field. `promotionJob` below omits the `sibling-repo`
   * key from the generated `with:` block entirely when this is undefined —
   * not an empty string — so a single-repo pipeline's generated YAML is
   * byte-for-byte unchanged.
   */
  siblingRepoFullName?: string;
  /**
   * The project's environments. When set, the pipeline is generated from
   * them: every source branch runs the quality stages, only the first
   * environment deploys on push, and later environments deploy only when
   * AlphaCI dispatches the promotion workflow for a registered release.
   */
  environments?: StagedWorkflowEnvironment[];
  /** The deployment target of each environment and slot, for environments mode. */
  environmentTargets?: StagedEnvironmentTarget[];
  /**
   * Cloud KMS signer identity for the sign-release job of a host-delivered
   * first environment. Undefined keeps the reusable workflow's own inputs.
   */
  releaseSigner?: ReleaseSigner;
  /**
   * Who signs release manifests. Undefined or `runner` keeps the sign-release
   * job. `server` means the AlphaCI backend signs, so no signing job is generated.
   */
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
  /** How the target is owned ('flowci_managed' or 'byo'), when known. */
  ownershipMode?: string | undefined;
  /** How it is deployed (e.g. 'render_image_pushed'), when known. */
  deploymentStrategy?: string | undefined;
}

export type DeployBranch = WorkflowFragmentBranch;

/**
 * A deployment target that was configured but produced no job.
 *
 * Both causes are silent by nature — nothing fails, the pipeline is simply
 * smaller than the configuration implies — so they are carried out of the
 * builder rather than dropped, and belong in whatever the promotion decision
 * reads.
 */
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
  siblingRepoFullName: string | undefined;
  names: StagedNames;
  /** Branches that run the pipeline: the environments' source branches, or the fixed flow. */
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
  // Prefer what the catalog declares. The comparison below is the fallback for
  // templates with no catalog entry, and is the reason a stack the list did not
  // name was classified as a frontend by omission rather than rejected — see
  // ADR-0006. It stays only until every template resolves through the catalog.
  const isBackend =
    template.kind !== undefined
      ? template.kind === 'backend'
      : template.stack === 'nestjs' || template.stack === 'nodejs';

  return {
    serviceName: dto.serviceName,
    servicePath: normalizeServicePath(dto.servicePath),
    // The catalog's declared version wins over the DTO, not the other way
    // round. The DTO only carries `nodeVersion`, and the create form sends it
    // for every stack whether or not the stack runs on Node — so reading it
    // first meant a .NET project was generated with `dotnet-version: 24` and
    // every job failed on an SDK that does not exist. A stack that declares its
    // runtime version owns it; only stacks that declare none take the DTO's,
    // which is every Node stack. See ADR-0006.
    runtimeVersion: template.runtimeVersion ?? dto.nodeVersion ?? '24',
    coverageThreshold,
    centralWorkflowRef: dto.centralWorkflowRef ?? DEFAULT_CENTRAL_WORKFLOW_REF,
    requireProductionApproval:
      dto.enhancements?.includes('strictProductionApproval') ?? false,
    stack: template.stack,
    isBackend,
    hasTestsDirectory: dto.hasTestsDirectory,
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

/**
 * Toolchain key for a template, for the case where the template records no
 * stack at all.
 *
 * Templates loaded through the catalog always carry one, but the type is not
 * the guarantee it looks like: `WorkflowTemplate` is also produced by callers
 * that predate the catalog, and an absent stack there used to fall through
 * `isBackend` to a frontend pipeline — a backend template quietly tested as a
 * web app. ADR-0006 separates the two cases: a stack that is *recorded* and
 * unsupported must fail, while a stack that is *absent* keeps the behaviour it
 * had. So absence resolves through the other declared axis, which reproduces
 * the previous output exactly, and only a named stack reaches the registry's
 * error path.
 */
function resolveToolchainStack(ctx: StagedWorkflowContext): string {
  if (ctx.stack) {
    return ctx.stack;
  }

  return ctx.isBackend ? 'nodejs' : 'react';
}

export function resolveToolchain(
  ctx: StagedWorkflowContext,
): ToolchainFragmentResult {
  // Throws for a stack no toolchain serves. Emitting a stage without its
  // toolchain jobs would produce a green pipeline that tested nothing, which is
  // the failure mode ADR-0006 exists to close.
  return defaultToolchainRegistry.build(resolveToolchainStack(ctx), {
    serviceName: ctx.serviceName,
    servicePath: ctx.servicePath,
    runtimeVersion: ctx.runtimeVersion,
    centralWorkflowRef: ctx.centralWorkflowRef,
    checkoutRef: HEAD_SHA_EXPR,
    hasTestsDirectory: ctx.hasTestsDirectory,
    buildBranchCondition: branchIsOneOf(ctx.branches),
    policyJobId: BRANCH_POLICY_JOB_ID,
    accessJobId: VALIDATE_ACCESS_JOB_ID,
  });
}

/**
 * Normalize a user-supplied service path for use as a workflow
 * working-directory: trims trailing slashes (the FE sends "backend/") and
 * falls back to the repository root.
 */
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
      // A target whose provider has no registered fragment produces no deploy
      // job at all. Left as a bare `continue` this is invisible: the pipeline
      // generates, runs green, and never deploys — and the person deciding
      // whether to promote has nothing telling them a deploy was configured but
      // never emitted. Record it so the caller can surface it.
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
      // Every branch except production promotes forward, so its deploy jobs
      // gate the promotion PR out of it.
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

/**
 * Which branches a deployment target produces jobs for.
 *
 * A target that names a branch deploys that one; a branch-neutral target - a
 * Vercel project serves every branch from one project - fans out across the
 * hosted tiers.
 *
 * Hosted rather than every pipeline branch, so a target cannot ask for a dev
 * deployment. dev is local: it builds and runs the full quality stage, and
 * there is nothing to deploy it to. A target naming it produces no jobs at
 * all rather than jobs pointed at a service that does not exist.
 */
function resolveDeploymentBranches(
  branchName: string | undefined,
): DeployBranch[] {
  if (isHostedBranch(branchName)) {
    return [branchName];
  }

  return branchName === undefined ? [...HOSTED_BRANCHES] : [];
}
