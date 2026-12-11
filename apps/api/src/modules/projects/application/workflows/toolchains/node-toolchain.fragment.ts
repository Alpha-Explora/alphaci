import { resolveCentralWorkflowBase } from '#kernel/config/central-workflow';
import { NPM_INSTALL_COOLDOWN } from '../../../domain/npm-install-cooldown.rule';
import {
  API_TEST_COLLECTION_PATH,
  API_TEST_SMOKE_FOLDER,
} from '../../../scaffolds/api-test-starter';
import type {
  ToolchainApiVerification,
  ToolchainFragment,
  ToolchainUiVerification,
  ToolchainFragmentContext,
  ToolchainFragmentResult,
} from '#kernel/ports/toolchain-fragment.port';

const CENTRAL_WORKFLOW_BASE = resolveCentralWorkflowBase();

interface NodeStackProfile {
  readonly apiVerification?: ToolchainApiVerification;
  readonly uiVerification?: ToolchainUiVerification;
  readonly testWorkflow: 'backend-tests.yml' | 'frontend-tests.yml';
  readonly testJobId: 'backend-tests' | 'frontend-tests';
  readonly testCommand: string;
  extraWith(
    context: ToolchainFragmentContext,
    stack: string,
  ): Record<string, string>;
}

const BACKEND_PROFILE: NodeStackProfile = {
  testWorkflow: 'backend-tests.yml',
  testJobId: 'backend-tests',
  testCommand:
    'npm test -- --coverage --coverageReporters=json-summary --coverageReporters=lcov --json --outputFile=test-results.json',
  extraWith: (_context, stack) => ({ 'backend-stack': stack }),
};

const NEST_PROFILE: NodeStackProfile = {
  ...BACKEND_PROFILE,
  apiVerification: {
    collectionPath: API_TEST_COLLECTION_PATH,
    smokeFolder: API_TEST_SMOKE_FOLDER,
  },
};

const FRONTEND_PROFILE: NodeStackProfile = {
  uiVerification: {
    testsDirectory: 'tests/e2e',
    browsers: 'chromium',
  },
  testWorkflow: 'frontend-tests.yml',
  testJobId: 'frontend-tests',
  testCommand:
    'npm run test -- --coverage --coverageReporters=json-summary --coverageReporters=lcov --json --outputFile=test-results.json',
  extraWith: (context) => ({
    'unit-tests-directory': context.hasTestsDirectory ? 'tests/unit' : 'src',
  }),
};

const LINT_COMMAND = 'npm run lint';

function typecheckJob(context: ToolchainFragmentContext) {
  return {
    needs: [context.policyJobId],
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
        uses: 'actions/setup-node@v6',
        with: {
          'node-version': Number(context.runtimeVersion),
        },
      },
      {
        name: 'Install dependencies',
        run: `if [ -f package-lock.json ]; then npm ci --ignore-scripts; else npm install --ignore-scripts ${NPM_INSTALL_COOLDOWN}; fi`,
      },
      {
        name: 'Run TypeScript type check',
        run: [
          "TYPECHECK_CMD=$(node -e \"const fs=require('fs'); const pkg=JSON.parse(fs.readFileSync('package.json','utf8')); process.stdout.write(pkg.scripts && pkg.scripts.typecheck ? 'npm run typecheck' : 'npx tsc --noEmit');\")",
          'echo "Running ${TYPECHECK_CMD}"',
          'bash -lc "${TYPECHECK_CMD}"',
        ].join('\n'),
      },
    ],
  };
}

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
        uses: 'actions/setup-node@v6',
        with: {
          'node-version': Number(context.runtimeVersion),
        },
      },
      {
        name: 'Install dependencies',
        run: `if [ -f package-lock.json ]; then npm ci --ignore-scripts; else npm install --ignore-scripts ${NPM_INSTALL_COOLDOWN}; fi`,
      },
      { run: 'npm run build' },
    ],
  };
}

function buildNodeQualityJobs(
  stack: string,
  profile: NodeStackProfile,
  context: ToolchainFragmentContext,
): ToolchainFragmentResult {
  return {
    testJobId: profile.testJobId,
    qualityJobIds: [profile.testJobId, 'lint', 'typecheck', 'security'],
    packageBuildJob: packageBuildJob(context),
    sonar: {
      workflow: 'sonarcloud-scan.yml',
      sourcesPath: 'src',
      testsPath: context.hasTestsDirectory ? 'src,tests' : 'src',
      coverageReportPath: 'coverage/lcov.info',
    },
    qualityJobs: {
      [profile.testJobId]: {
        needs: [context.policyJobId],
        uses: `${CENTRAL_WORKFLOW_BASE}/${profile.testWorkflow}@${context.centralWorkflowRef}`,
        with: {
          'working-directory': context.servicePath,
          'system-name': context.serviceName,
          ...profile.extraWith(context, stack),
          'node-version': Number(context.runtimeVersion),
          'coverage-threshold': `\${{ fromJson(needs.${context.policyJobId}.outputs.coverage-threshold) }}`,
          'promotion-coverage-threshold': `\${{ fromJson(needs.${context.policyJobId}.outputs.promotion-coverage-threshold) }}`,
          'enforce-coverage': true,
          'test-command': profile.testCommand,
          'checkout-ref': context.checkoutRef,
        },
      },
      lint: {
        needs: [context.policyJobId],
        uses: `${CENTRAL_WORKFLOW_BASE}/lint-check.yml@${context.centralWorkflowRef}`,
        with: {
          'working-directory': context.servicePath,
          'system-name': context.serviceName,
          'node-version': Number(context.runtimeVersion),
          'lint-command': LINT_COMMAND,
          'fail-on-warning': `\${{ fromJson(needs.${context.policyJobId}.outputs.fail-on-warning) }}`,
          'checkout-ref': context.checkoutRef,
        },
      },
      typecheck: typecheckJob(context),
      security: {
        needs: [context.accessJobId],
        uses: `${CENTRAL_WORKFLOW_BASE}/security-scan.yml@${context.centralWorkflowRef}`,
        with: {
          'working-directory': context.servicePath,
          'system-name': context.serviceName,
          'node-version': Number(context.runtimeVersion),
          'fail-on-high': true,
          'checkout-ref': context.checkoutRef,
        },
      },
    },
  };
}

function nodeFragment(
  stack: string,
  profile: NodeStackProfile,
): ToolchainFragment {
  return {
    stack,
    build: (context) => ({
      ...buildNodeQualityJobs(stack, profile, context),
      ...(profile.apiVerification &&
        context.hasApiTestCollection && {
          apiVerification: profile.apiVerification,
        }),
      ...(profile.uiVerification && {
        uiVerification: profile.uiVerification,
      }),
    }),
  };
}

export const nodeToolchainFragments: readonly ToolchainFragment[] = [
  nodeFragment('nestjs', NEST_PROFILE),
  nodeFragment('nodejs', BACKEND_PROFILE),
  nodeFragment('nextjs', FRONTEND_PROFILE),
  nodeFragment('react', FRONTEND_PROFILE),
  nodeFragment('react-native', FRONTEND_PROFILE),
  nodeFragment('expo', FRONTEND_PROFILE),
];
