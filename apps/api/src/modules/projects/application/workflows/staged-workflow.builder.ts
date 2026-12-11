import { BROWSER_TEST_DEPENDENCIES } from './browser-test-dependencies';
import type { WorkflowFragmentRegistry } from '#kernel/ports/workflow-fragment.port';
import type { WorkflowTemplate } from '../catalog/catalog.service';
import {
  type StagedWorkflowBundle,
  type StagedWorkflowFile,
  type StagedWorkflowOptions,
  buildPackageDeploymentPlan,
  resolveStagedContext,
  resolveToolchain,
} from './staged-workflow/context';
import {
  buildAccessWorkflowFile,
  buildPackageWorkflowFile,
  buildQualityWorkflowFile,
} from './staged-workflow/stage-workflows';
import { buildEnvGuardWorkflowFile } from './staged-workflow/env-guard-workflow';
import { buildEnvironmentWorkflowBundle } from './staged-workflow/environment-workflows';
import { buildVerifyWorkflowFile } from './staged-workflow/verify-workflow';

/**
 * Builds a project's generated GitHub Actions workflows. The pieces live in
 * staged-workflow/: constants and expressions, the options and resolved
 * context, the jobs several stages share, the reporting job, the stage files,
 * the environment pipeline and the env guard. This file assembles the bundle
 * and is the public entry point.
 */

export type {
  StagedEnvironmentTarget,
  StagedWorkflowBundle,
  StagedWorkflowEnvironment,
  StagedWorkflowFile,
  StagedWorkflowOptions,
} from './staged-workflow/context';
export {
  ALPHACI_API_URL,
  ALPHACI_REPORT_URL,
  ENV_GUARD_WORKFLOW_NAME,
  ENV_GUARD_WORKFLOW_PATH,
  PROMOTE_WORKFLOW_FILE,
  resolveDefaultCentralWorkflowRef,
} from './staged-workflow/constants';
export { buildEnvGuardWorkflowFile } from './staged-workflow/env-guard-workflow';

export type {
  WorkflowFileMetadata,
  WorkflowStage,
} from '@alphaci/api-contracts';

/**
 * The browser-test packages playwright-e2e.yml makes sure resolve before it
 * runs (`ensure-test-deps`). Defined once in browser-test-dependencies.ts,
 * which the starter-pack scaffold also reads, so the versions the verify run
 * installs and the versions a new repository declares can never drift.
 * Re-exported here for callers that import it from the builder.
 */
export { BROWSER_TEST_DEPENDENCIES };

export function buildStagedWorkflowBundle(
  template: WorkflowTemplate,
  dto: StagedWorkflowOptions,
  workflowFragmentRegistry?: WorkflowFragmentRegistry,
): StagedWorkflowBundle {
  const ctx = resolveStagedContext(template, dto);
  const toolchain = resolveToolchain(ctx);
  if (dto.environments?.length) {
    return buildEnvironmentWorkflowBundle(
      ctx,
      toolchain,
      dto,
      workflowFragmentRegistry,
    );
  }
  const deploymentPlan = buildPackageDeploymentPlan(
    dto.deploymentTargets ?? [],
    ctx.serviceName,
    ctx.servicePath,
    ctx.centralWorkflowRef,
    workflowFragmentRegistry,
  );

  const files: StagedWorkflowFile[] = [
    buildAccessWorkflowFile(ctx),
    buildQualityWorkflowFile(ctx, toolchain),
    buildPackageWorkflowFile(ctx, deploymentPlan, toolchain),
  ];

  /*
   * Verify needs BOTH an API suite and somewhere it is deployed.
   *
   * Its subject is a running service, not a commit. A repository with no
   * deployment target has no URL to point a suite at, and emitting the stage
   * anyway would report the absence of an environment as a failure of the
   * code — the same confusion as testing through a deploy that has not
   * finished starting.
   *
   * The stack has to supply a suite too, of either kind. These jobs fail when
   * the collection or the specs directory is missing, deliberately, so
   * emitting the stage for a stack whose scaffold ships neither turns every
   * one of its pipelines red at the last stage.
   *
   * Which kind follows the stack, not the provider: an API is checked by
   * sending requests and reading JSON, a bundle on a CDN by driving a browser.
   * A stack may declare both, and a full-stack repository in one slot would.
   */
  if (
    (toolchain.apiVerification || toolchain.uiVerification) &&
    deploymentPlan.jobIds.length > 0
  ) {
    files.push(
      buildVerifyWorkflowFile(ctx, {
        api: toolchain.apiVerification,
        ui: toolchain.uiVerification,
      }),
    );
  }

  // The env guard is repo-wide, not per-pipeline: in microservices repos both
  // the backend and frontend chains are generated into the same repository, so
  // it is emitted with the backend (or unsuffixed) bundle only — two copies
  // would race each other pushing rollback commits.
  if (dto.workflowVariant !== 'frontend') {
    files.push(buildEnvGuardWorkflowFile());
  }

  return {
    workflowFiles: files,
    metadata: files.map((file) => ({
      stage: file.stage,
      name: file.name,
      path: file.path,
      gated: file.gated,
    })),
  };
}
