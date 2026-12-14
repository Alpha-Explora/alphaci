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
