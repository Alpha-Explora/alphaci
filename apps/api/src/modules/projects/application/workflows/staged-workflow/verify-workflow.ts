import { BROWSER_TEST_DEPENDENCIES } from '../browser-test-dependencies';
import type {
  ToolchainApiVerification,
  ToolchainUiVerification,
} from '#kernel/ports/toolchain-fragment.port';
import {
  VERCEL_ALIAS_VARIABLE,
  vercelAutomationBypassSecretName,
  vercelBranchAlias,
} from '#kernel/ports/workflow-fragment.port';
import {
  VERIFY_API_URL_INPUT,
  VERIFY_UI_URL_INPUT,
} from '#kernel/config/pipeline-branches';
import {
  ALPHACI_API_URL,
  ALPHACI_VALIDATE_URL,
  BRANCH_EXPR,
  CENTRAL_WORKFLOW_BASE,
  CHAINED_STAGE_GATE,
  DISPATCHED_API_URL,
  DISPATCHED_UI_URL,
  HEAD_SHA_EXPR,
  INHERITED_RUN_NAME,
  RESOLVE_TARGETS_JOB_ID,
  UPSTREAM_WORK_JOB_ID,
  VALIDATE_ACCESS_JOB_ID,
  VERIFY_DISPATCH_INPUTS,
  branchIsOneOfAndDeployed,
  dumpWorkflow,
} from './constants';
import type { StagedWorkflowContext, StagedWorkflowFile } from './context';
import { reportingJob } from './reporting-job';
import {
  upstreamWorkCheckJob,
  validationJob,
  withPipelineContext,
} from './jobs';

export function buildVerifyWorkflowFile(
  ctx: StagedWorkflowContext,
  verification: {
    api?: ToolchainApiVerification | undefined;
    ui?: ToolchainUiVerification | undefined;
  },
  addresses: 'variables' | 'dispatched' = 'variables',
): StagedWorkflowFile {
  const { verifyName, packageName, fileSuffix } = ctx.names;
  const dispatched = addresses === 'dispatched';

  const apiUrl = (branch: 'uat' | 'main') =>
    `\${{ needs.${RESOLVE_TARGETS_JOB_ID}.outputs.api-${branch} }}`;

  const uiUrl = (branch: 'uat' | 'main') =>
    `${dispatched ? '' : 'https://'}\${{ needs.${RESOLVE_TARGETS_JOB_ID}.outputs.ui-${branch} }}`;

  const apiTestJob = (branch: 'uat' | 'main') => ({
    needs: [VALIDATE_ACCESS_JOB_ID, RESOLVE_TARGETS_JOB_ID],
    if: branchIsOneOfAndDeployed([branch], 'api'),
    uses: `${CENTRAL_WORKFLOW_BASE}/bruno-api-test.yml@${ctx.centralWorkflowRef}`,
    with: {
      'working-directory': ctx.servicePath,
      'system-name': ctx.serviceName,
      'base-url': apiUrl(branch),
      'collection-path': verification.api!.collectionPath,
      ...(branch === 'main' ? { folder: verification.api!.smokeFolder } : {}),
      'checkout-ref': HEAD_SHA_EXPR,
    },
    secrets: {
      API_USERNAME: '${{ secrets.API_USERNAME }}',
      API_PASSWORD: '${{ secrets.API_PASSWORD }}',
      API_TOKEN: '${{ secrets.API_TOKEN }}',
    },
  });

  const contractTestJob = (schemaUrlPath: string) => ({
    needs: [VALIDATE_ACCESS_JOB_ID, RESOLVE_TARGETS_JOB_ID],
    if: branchIsOneOfAndDeployed(['uat'], 'api'),
    uses: `${CENTRAL_WORKFLOW_BASE}/schemathesis-scan.yml@${ctx.centralWorkflowRef}`,
    with: {
      'working-directory': ctx.servicePath,
      'system-name': ctx.serviceName,
      'base-url': apiUrl('uat'),
      'schema-url-path': schemaUrlPath,
      'checkout-ref': HEAD_SHA_EXPR,
    },
  });

  const uiTestJob = (branch: 'uat' | 'main') => ({
    needs: [VALIDATE_ACCESS_JOB_ID, RESOLVE_TARGETS_JOB_ID],
    if: branchIsOneOfAndDeployed([branch], 'ui'),
    uses: `${CENTRAL_WORKFLOW_BASE}/playwright-e2e.yml@${ctx.centralWorkflowRef}`,
    with: {
      'working-directory': ctx.servicePath,
      'system-name': ctx.serviceName,
      'e2e-base-url': uiUrl(branch),
      'e2e-tests-directory': verification.ui!.testsDirectory,
      'browser-list': verification.ui!.browsers,
      'run-only-on-branch': '*',
      'upload-artifacts': true,
      'ensure-test-deps': BROWSER_TEST_DEPENDENCIES,
      'visual-baselines': true,
      'alphaci-api-url': ALPHACI_API_URL,
      'visual-branch': branch,
    },
    secrets: {
      VERCEL_AUTOMATION_BYPASS_SECRET: `\${{ secrets.${vercelAutomationBypassSecretName('frontend')} }}`,
      ALPHACI_TOKEN: '${{ secrets.ALPHACI_TOKEN }}',
    },
  });

  const resolveTargetsJob = () => {
    const outputs: Record<string, string> = {};
    const env: Record<string, string> = {
      BRANCH: `\${{ ${BRANCH_EXPR} }}`,
    };
    const lines: string[] = ['set -euo pipefail', '', '{'];
    const requiredByBranch: Record<string, ['api' | 'ui', string][]> = {
      uat: [],
      main: [],
    };

    if (verification.ui) {
      if (dispatched) {
        env[DISPATCHED_UI_URL] = `\${{ inputs.${VERIFY_UI_URL_INPUT} }}`;
      } else {
        env[VERCEL_ALIAS_VARIABLE] = `\${{ vars.${VERCEL_ALIAS_VARIABLE} }}`;
      }
      outputs['ui-skipped'] = '${{ steps.resolve.outputs.ui-skipped }}';
    }
    if (verification.api) {
      if (dispatched) {
        env[DISPATCHED_API_URL] = `\${{ inputs.${VERIFY_API_URL_INPUT} }}`;
      }
      outputs['api-skipped'] = '${{ steps.resolve.outputs.api-skipped }}';
    }
    outputs['skip-reason'] = '${{ steps.resolve.outputs.skip-reason }}';

    for (const branch of ['uat', 'main'] as const) {
      if (dispatched) {
        for (const [kind, variable] of [
          ['api', DISPATCHED_API_URL],
          ['ui', DISPATCHED_UI_URL],
        ] as const) {
          if (!verification[kind]) continue;
          outputs[`${kind}-${branch}`] =
            `\${{ steps.resolve.outputs.${kind}-${branch} }}`;
          lines.push(`  echo "${kind}-${branch}=\${${variable}}"`);
          requiredByBranch[branch]!.push([kind, variable]);
        }
        continue;
      }
      if (verification.api) {
        const variable = `RENDER_HEALTHCHECK_URL_${branch.toUpperCase()}`;
        outputs[`api-${branch}`] =
          `\${{ steps.resolve.outputs.api-${branch} }}`;
        env[variable] = `\${{ vars.${variable} }}`;
        lines.push(`  echo "api-${branch}=\${${variable}}"`);
        requiredByBranch[branch]!.push(['api', variable]);
      }
      if (verification.ui) {
        outputs[`ui-${branch}`] = `\${{ steps.resolve.outputs.ui-${branch} }}`;
        lines.push(
          `  echo "ui-${branch}=${vercelBranchAlias(branch, `\${${VERCEL_ALIAS_VARIABLE}}`)}"`,
        );
        requiredByBranch[branch]!.push(['ui', VERCEL_ALIAS_VARIABLE]);
      }
    }

    const cases = (['uat', 'main'] as const).flatMap((branch) => {
      const required = requiredByBranch[branch] ?? [];
      if (required.length === 0) {
        return [];
      }
      return [
        `  ${branch})`,
        ...required.map(
          ([kind, variable]) => `    require ${kind} "${variable}"`,
        ),
        '    ;;',
      ];
    });

    lines.push(
      '} >> "$GITHUB_OUTPUT"',
      '',
      '# A missing address is neither a failure of the code nor of this job:',
      '# nothing was deployed there, so there is nothing to test. It is recorded',
      '# per kind of suite so those jobs skip, and skip-reason lets the stage say',
      '# WHY it tested nothing instead of failing a suite aimed at no address.',
      'missing=""',
      'require() {',
      '  value="${!2:-}"',
      '  if [ -z "${value}" ]; then',
      '    missing="${missing:+${missing}, }$2"',
      '    echo "$1-skipped=true" >> "$GITHUB_OUTPUT"',
      '    echo "  $2 is not set"',
      '  else',
      '    echo "  $2=${value}"',
      '  fi',
      '}',
      '',
      '# A dev run tests no deployed service, so demanding the uat address',
      '# there would fail a branch that was never going to use it.',
      'echo "Resolving deployment targets for ${BRANCH}"',
      'case "${BRANCH}" in',
      ...cases,
      '  *)',
      '    echo "Branch ${BRANCH} runs no tests against a deployed environment."',
      '    exit 0',
      '    ;;',
      'esac',
      '',
      'if [ -n "${missing}" ]; then',
      '  case "${missing}" in *,*) verb="are" ;; *) verb="is" ;; esac',
      '  # Variables, not secrets: public addresses that ALPHACI installs when the',
      '  # deployment target is provisioned. Missing means this project was never',
      '  # given hosting, or the variable was removed.',
      dispatched
        ? '  echo "skip-reason=No address was given for ${BRANCH}: ${missing} ${verb} empty - ALPHACI passes it once ${BRANCH} is deployed." >> "$GITHUB_OUTPUT"'
        : '  echo "skip-reason=Nothing was deployed for ${BRANCH}: ${missing} ${verb} not set - provision hosting in ALPHACI." >> "$GITHUB_OUTPUT"',
      'fi',
    );

    return {
      needs: [VALIDATE_ACCESS_JOB_ID],
      'runs-on': 'ubuntu-latest',
      outputs,
      steps: [
        {
          name: 'Resolve deployment targets',
          id: 'resolve',
          env,
          run: lines.join('\n'),
        },
      ],
    };
  };

  const verifyJobs: Record<string, unknown> = {
    [RESOLVE_TARGETS_JOB_ID]: resolveTargetsJob(),
    ...(verification.api && {
      'api-tests-uat': apiTestJob('uat'),
      'api-tests-main': apiTestJob('main'),
    }),
    ...(verification.api?.schemaUrlPath && {
      'contract-tests-uat': contractTestJob(verification.api.schemaUrlPath),
    }),
    ...(verification.ui && {
      'ui-tests-uat': uiTestJob('uat'),
      'ui-tests-main': uiTestJob('main'),
    }),
  };

  const workJobIds = Object.keys(verifyJobs).filter(
    (jobId) => jobId !== RESOLVE_TARGETS_JOB_ID,
  );
  return {
    stage: 'verify',
    name: verifyName,
    path: `.github/workflows/30-alphaci-verify${fileSuffix}.yml`,
    gated: true,
    yaml: dumpWorkflow({
      name: verifyName,
      'run-name': INHERITED_RUN_NAME,
      on: dispatched
        ? { workflow_dispatch: { inputs: VERIFY_DISPATCH_INPUTS } }
        : {
            workflow_run: {
              workflows: [packageName],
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
          ...validationJob('verify'),
        },
        ...verifyJobs,
        'report-results': reportingJob(
          'verify',
          [VALIDATE_ACCESS_JOB_ID, RESOLVE_TARGETS_JOB_ID, ...workJobIds],
          {
            skipReasonJobId: RESOLVE_TARGETS_JOB_ID,
            workJobIds,
            ...(verification.ui
              ? { uiTestJobIds: ['ui-tests-uat', 'ui-tests-main'] }
              : {}),
          },
        ),
      }),
    }),
  };
}
