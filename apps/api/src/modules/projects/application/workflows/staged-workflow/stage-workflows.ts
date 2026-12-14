import type { ToolchainFragmentResult } from '#kernel/ports/toolchain-fragment.port';
import {
  ALPHACI_VALIDATE_URL,
  BRANCH_POLICY_JOB_ID,
  CENTRAL_WORKFLOW_BASE,
  CHAINED_STAGE_GATE,
  FIRST_CHAINED_RUN_NAME,
  HEAD_SHA_EXPR,
  INHERITED_RUN_NAME,
  UPSTREAM_WORK_JOB_ID,
  VALIDATE_ACCESS_JOB_ID,
  dumpWorkflow,
} from './constants';
import type {
  PackageDeploymentPlan,
  StagedWorkflowContext,
  StagedWorkflowFile,
} from './context';
import { reportingJob } from './reporting-job';
import {
  branchPolicyJob,
  productionGateJob,
  promotionJob,
  upstreamWorkCheckJob,
  validationJob,
  withPipelineContext,
} from './jobs';

export function buildAccessWorkflowFile(
  ctx: StagedWorkflowContext,
): StagedWorkflowFile {
  const { accessName, fileSuffix } = ctx.names;
  return {
    stage: 'access',
    name: accessName,
    path: `.github/workflows/00-alphaci-access${fileSuffix}.yml`,
    gated: true,
    yaml: dumpWorkflow({
      name: accessName,
      on: {
        push: { branches: [...ctx.branches] },
        pull_request: { branches: [...ctx.branches] },
        workflow_dispatch: {},
      },
      permissions: { contents: 'read' },
      env: {
        ALPHACI_VALIDATE_URL,
        ALPHACI_REPORT_URL: '${{ secrets.ALPHACI_REPORT_URL }}',
      },
      jobs: {
        'validate-access': validationJob('access'),
        'report-results': reportingJob('access', ['validate-access']),
      },
    }),
  };
}

export function buildQualityWorkflowFile(
  ctx: StagedWorkflowContext,
  toolchain: ToolchainFragmentResult,
): StagedWorkflowFile {
  const { qualityName, fileSuffix } = ctx.names;

  return {
    stage: 'quality',
    name: qualityName,
    path: `.github/workflows/10-alphaci-quality${fileSuffix}.yml`,
    gated: true,
    yaml: dumpWorkflow({
      name: qualityName,
      'run-name': FIRST_CHAINED_RUN_NAME,
      on: {
        workflow_run: {
          workflows: [ctx.names.accessName],
          types: ['completed'],
        },
        workflow_dispatch: {},
      },
      permissions: {
        contents: 'read',
      },
      env: {
        ALPHACI_VALIDATE_URL,
        ALPHACI_REPORT_URL: '${{ secrets.ALPHACI_REPORT_URL }}',
      },
      jobs: withPipelineContext({
        [UPSTREAM_WORK_JOB_ID]: upstreamWorkCheckJob(),
        [VALIDATE_ACCESS_JOB_ID]: {
          needs: [UPSTREAM_WORK_JOB_ID],
          if: CHAINED_STAGE_GATE,
          ...validationJob('quality'),
        },
        [BRANCH_POLICY_JOB_ID]: branchPolicyJob(ctx.coverageThreshold),
        ...toolchain.qualityJobs,
        sonar: {
          needs: [BRANCH_POLICY_JOB_ID, toolchain.testJobId],
          if: "${{ needs.branch-policy.outputs.sonar-enabled == 'true' }}",
          uses: `${CENTRAL_WORKFLOW_BASE}/${toolchain.sonar.workflow}@${ctx.centralWorkflowRef}`,
          with: {
            'working-directory': ctx.servicePath,
            'system-name': ctx.serviceName,
            'sources-path': toolchain.sonar.sourcesPath,
            'tests-path': toolchain.sonar.testsPath,
            'coverage-report-path': toolchain.sonar.coverageReportPath,
            ...(toolchain.sonar.extraWith ?? {}),
            'coverage-artifact-name': `${ctx.serviceName}-coverage`,
            'quality-gate-wait':
              '${{ fromJson(needs.branch-policy.outputs.sonar-gate-wait) }}',
            'checkout-ref': HEAD_SHA_EXPR,
          },
          secrets: {
            SONAR_TOKEN: '${{ secrets.SONAR_TOKEN }}',
            SONAR_PROJECT_KEY: '${{ secrets.SONAR_PROJECT_KEY }}',
            SONAR_ORGANIZATION: '${{ secrets.SONAR_ORGANIZATION }}',
          },
        },
        'report-results': reportingJob(
          'quality',
          [
            VALIDATE_ACCESS_JOB_ID,
            BRANCH_POLICY_JOB_ID,
            ...toolchain.qualityJobIds,
            'sonar',
          ],
          {
            testJobId: toolchain.testJobId,
            workJobIds: toolchain.qualityJobIds,
          },
        ),
      }),
    }),
  };
}

export function buildPackageWorkflowFile(
  ctx: StagedWorkflowContext,
  deploymentPlan: PackageDeploymentPlan,
  toolchain: ToolchainFragmentResult,
): StagedWorkflowFile {
  const { packageName, qualityName, fileSuffix } = ctx.names;
  return {
    stage: 'package',
    name: packageName,
    path: `.github/workflows/20-alphaci-package${fileSuffix}.yml`,
    gated: true,
    yaml: dumpWorkflow({
      name: packageName,
      'run-name': INHERITED_RUN_NAME,
      on: {
        workflow_run: {
          workflows: [qualityName],
          types: ['completed'],
        },
        workflow_dispatch: {},
      },
      permissions: {
        contents: 'read',
      },
      env: {
        ALPHACI_VALIDATE_URL,
        ALPHACI_REPORT_URL: '${{ secrets.ALPHACI_REPORT_URL }}',
      },
      jobs: withPipelineContext({
        [UPSTREAM_WORK_JOB_ID]: upstreamWorkCheckJob(),
        'validate-access': {
          needs: [UPSTREAM_WORK_JOB_ID],
          if: CHAINED_STAGE_GATE,
          ...validationJob('package'),
        },
        build: toolchain.packageBuildJob,
        'production-gate': productionGateJob(
          ctx.serviceName,
          ctx.isBackend,
          ctx.requireProductionApproval,
          ctx.centralWorkflowRef,
        ),
        ...deploymentPlan.jobs,
        'promote-to-uat': promotionJob(
          'dev-to-uat',
          'dev',
          ctx.serviceName,
          ctx.centralWorkflowRef,
          deploymentPlan.promotionNeeds.dev,
          ctx.siblingRepoFullName,
        ),
        'promote-to-main': promotionJob(
          'uat-to-main',
          'uat',
          ctx.serviceName,
          ctx.centralWorkflowRef,
          deploymentPlan.promotionNeeds.uat,
          ctx.siblingRepoFullName,
        ),
        'report-results': reportingJob(
          'package',
          [
            'validate-access',
            'build',
            'production-gate',
            ...deploymentPlan.jobIds,
            'promote-to-uat',
            'promote-to-main',
          ],
          {
            workJobIds: ['build'],
          },
        ),
      }),
    }),
  };
}
