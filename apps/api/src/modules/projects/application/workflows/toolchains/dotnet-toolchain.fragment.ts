import { resolveCentralWorkflowBase } from '#kernel/config/central-workflow';
import type {
  ToolchainFragment,
  ToolchainFragmentContext,
  ToolchainFragmentResult,
} from '#kernel/ports/toolchain-fragment.port';

const CENTRAL_WORKFLOW_BASE = resolveCentralWorkflowBase();

const TEST_JOB_ID = 'dotnet-tests';

const DISCOVER_SOLUTION = '';

function packageBuildJob(context: ToolchainFragmentContext) {
  return {
    needs: [context.accessJobId],
    if: context.buildBranchCondition,
    runs_on: 'ubuntu-latest',
    defaults: {
      run: {
        'working-directory': `./${context.servicePath}`,
      },
    },
    steps: [
      {
        uses: 'actions/checkout@v6',
        with: {
          ref: context.checkoutRef,
        },
      },
      {
        uses: 'actions/setup-dotnet@v6',
        with: {
          'dotnet-version': context.runtimeVersion,
        },
      },
      {
        name: 'Restore dependencies',
        run: 'dotnet restore',
      },
      {
        name: 'Publish',
        run: 'dotnet publish --configuration Release --no-restore --output ./publish',
      },
    ],
  };
}

function buildDotnetQualityJobs(
  context: ToolchainFragmentContext,
): ToolchainFragmentResult {
  const failOnWarningExpr = `\${{ fromJson(needs.${context.policyJobId}.outputs.fail-on-warning) }}`;

  const strictGateExpr = failOnWarningExpr;

  const shared = {
    'working-directory': context.servicePath,
    'system-name': context.serviceName,
    'dotnet-version': context.runtimeVersion,
    'solution-path': DISCOVER_SOLUTION,
    'checkout-ref': context.checkoutRef,
  };

  const sharedLanguageAgnostic = {
    'working-directory': context.servicePath,
    'system-name': context.serviceName,
    'checkout-ref': context.checkoutRef,
  };

  return {
    testJobId: TEST_JOB_ID,
    qualityJobIds: [
      TEST_JOB_ID,
      'lint',
      'typecheck',
      'security',
      'secrets',
      'licenses',
      'sbom',
    ],
    packageBuildJob: packageBuildJob(context),
    apiVerification: {
      collectionPath: 'tests/api',
      smokeFolder: 'smoke',
      schemaUrlPath: '/openapi/v1.json',
    },
    sonar: {
      workflow: 'sonarcloud-dotnet-scan.yml',
      sourcesPath: 'src',
      testsPath: 'tests',
      coverageReportPath: 'coverage/coverage.cobertura.xml',
      extraWith: { 'dotnet-version': context.runtimeVersion },
    },
    qualityJobs: {
      [TEST_JOB_ID]: {
        needs: [context.policyJobId],
        uses: `${CENTRAL_WORKFLOW_BASE}/dotnet-test.yml@${context.centralWorkflowRef}`,
        with: {
          ...shared,
          'coverage-threshold': `\${{ fromJson(needs.${context.policyJobId}.outputs.coverage-threshold) }}`,
          'promotion-coverage-threshold': `\${{ fromJson(needs.${context.policyJobId}.outputs.promotion-coverage-threshold) }}`,
          'enforce-coverage': true,
        },
      },
      lint: {
        needs: [context.policyJobId],
        uses: `${CENTRAL_WORKFLOW_BASE}/dotnet-format.yml@${context.centralWorkflowRef}`,
        with: {
          ...shared,
          'fail-on-warning': failOnWarningExpr,
        },
      },
      typecheck: {
        needs: [context.policyJobId],
        uses: `${CENTRAL_WORKFLOW_BASE}/dotnet-analyze.yml@${context.centralWorkflowRef}`,
        with: {
          ...shared,
          'treat-warnings-as-errors': failOnWarningExpr,
        },
      },
      security: {
        needs: [context.accessJobId],
        uses: `${CENTRAL_WORKFLOW_BASE}/dotnet-audit.yml@${context.centralWorkflowRef}`,
        with: {
          ...shared,
          'fail-on-severity': 'High',
        },
      },
      secrets: {
        needs: [context.policyJobId],
        uses: `${CENTRAL_WORKFLOW_BASE}/gitleaks-scan.yml@${context.centralWorkflowRef}`,
        with: {
          ...sharedLanguageAgnostic,
          'fail-on-findings': strictGateExpr,
        },
      },
      licenses: {
        needs: [context.policyJobId],
        uses: `${CENTRAL_WORKFLOW_BASE}/dotnet-license-scan.yml@${context.centralWorkflowRef}`,
        with: {
          ...shared,
          'fail-on-forbidden': strictGateExpr,
        },
      },
      sbom: {
        needs: [context.policyJobId],
        uses: `${CENTRAL_WORKFLOW_BASE}/dotnet-sbom.yml@${context.centralWorkflowRef}`,
        with: {
          ...shared,
          'require-sbom': strictGateExpr,
        },
      },
    },
  };
}

export const dotnetToolchainFragment: ToolchainFragment = {
  stack: 'dotnet',
  build: buildDotnetQualityJobs,
};
