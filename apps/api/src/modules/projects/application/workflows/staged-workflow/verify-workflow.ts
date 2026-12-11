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

/**
 * The verify stage workflow: browser and API checks against a deployment.
 */

/**
 * The verify stage: exercise the service that was just deployed.
 *
 * Every earlier stage reads source. Access checks entitlement, quality
 * analyses the code, package builds and deploys the artifact — and none of
 * them can answer whether the thing now running actually behaves. That is the
 * question this stage exists for, and it is why it needs a stage rather than a
 * job inside package: its subject is a deployment, not a commit.
 *
 * It runs only where there IS a deployment. Render targets are generated for
 * uat and main, so dev builds and is never deployed; pointing an API suite at
 * a service that does not exist would report the absence of an environment as
 * a failure of the code.
 *
 * uat runs the whole collection, main runs the read-only subset. A CRUD suite
 * aimed at production is not a test, it is a write — and main is reached only
 * by promotion from uat, so the destructive coverage has already run against
 * the same artifact.
 */
export function buildVerifyWorkflowFile(
  ctx: StagedWorkflowContext,
  verification: {
    api?: ToolchainApiVerification | undefined;
    ui?: ToolchainUiVerification | undefined;
  },
  addresses: 'variables' | 'dispatched' = 'variables',
): StagedWorkflowFile {
  const { verifyName, packageName, fileSuffix } = ctx.names;
  /*
   * Environment pipelines deploy outside the run: an on-prem host pulls the
   * release, or a promotion lands later. Nothing in the chain knows when the
   * service is up, so the stage is not chained to Package. ALPHACI starts it
   * once the environment is healthy (and QA Studio's "Run Playwright" does),
   * passing the environment's address as an input.
   */
  const dispatched = addresses === 'dispatched';

  /*
   * Where each kind of test points.
   *
   * Read from `vars`, and passed on through the resolve-targets job below
   * rather than inlined here. Three separate constraints force that shape:
   *
   *   1. `secrets` is NOT an allowed context inside a reusable workflow call's
   *      `with:` block. GitHub rejects the WHOLE FILE at parse time, producing
   *      a 0-second run with no jobs, listed by filename because the workflow
   *      name could not be read either. This stage never ran once on a real
   *      project because of it.
   *   2. Routing a secret through a job output does not work either: GitHub
   *      redacts job outputs containing a secret, so the URL arrives empty.
   *   3. A `workflow_run` stage cannot see the triggering run's job outputs,
   *      so the address cannot be handed over from the deploy that set it.
   *
   * `vars` satisfies all three, and is where these belong on their own merit:
   * a healthcheck URL and a Vercel alias are public hostnames, not credentials.
   */
  const apiUrl = (branch: 'uat' | 'main') =>
    `\${{ needs.${RESOLVE_TARGETS_JOB_ID}.outputs.api-${branch} }}`;

  // A dispatched run is handed a full URL; a Vercel alias is a bare host.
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
      // Production runs the read-only folder; uat runs everything.
      ...(branch === 'main' ? { folder: verification.api!.smokeFolder } : {}),
      'checkout-ref': HEAD_SHA_EXPR,
    },
    secrets: {
      API_USERNAME: '${{ secrets.API_USERNAME }}',
      API_PASSWORD: '${{ secrets.API_PASSWORD }}',
      API_TOKEN: '${{ secrets.API_TOKEN }}',
    },
  });

  /*
   * Contract tests, uat only.
   *
   * This sends deliberately malformed payloads. Aimed at production that is
   * not a test, it is an attack on a live service — and main is reached only
   * by promotion from uat, so the same artifact has already been fuzzed.
   */
  const contractTestJob = () => ({
    needs: [VALIDATE_ACCESS_JOB_ID, RESOLVE_TARGETS_JOB_ID],
    if: branchIsOneOfAndDeployed(['uat'], 'api'),
    uses: `${CENTRAL_WORKFLOW_BASE}/schemathesis-scan.yml@${ctx.centralWorkflowRef}`,
    with: {
      'working-directory': ctx.servicePath,
      'system-name': ctx.serviceName,
      'base-url': apiUrl('uat'),
      ...(verification.api!.schemaUrlPath
        ? { 'schema-url-path': verification.api!.schemaUrlPath }
        : {}),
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
      /*
       * The branch is decided above, by the `if:` on this job.
       *
       * playwright-e2e.yml carries a second branch gate of its own, defaulting
       * to `test` - a tier that no longer exists - and it compares against
       * `github.ref_name`. A workflow_run stage always reports the DEFAULT
       * branch there, which is the whole reason this pipeline resolves its own
       * context, so that comparison was `main != test` on every run: the suite
       * reported `skipped`, and `skipped` finalises as a pass. Playwright has
       * therefore never executed once on a generated pipeline.
       *
       * `*` disables the inner gate rather than feeding it a branch it cannot
       * see correctly. One gate, in the half that knows the answer.
       */
      'run-only-on-branch': '*',
      'upload-artifacts': true,
      /*
       * ALPHACI-stored visual baselines (opt-in input on playwright-e2e.yml).
       *
       * With this on, the reusable workflow fetches the branch's approved
       * baseline screenshots from this platform before the run, compares
       * against them, and reports the outcome back (`/ci/visual-summary`,
       * `/ci/visual-results/file`). Baselines therefore never live in the
       * customer repository: a person approves a changed screenshot in
       * ALPHACI and the next run compares against it, with no commit.
       *
       * `alphaci-api-url` is the platform base, the same value release.yml
       * receives, and is a literal because a `with:` block cannot read
       * `secrets.*` (the whole file is rejected at parse time). It is a
       * public address, not a credential. The branch is passed explicitly for
       * the reason `run-only-on-branch` is: the reusable workflow sees the
       * DEFAULT branch in `github.ref_name` under `workflow_run`, and
       * baselines are per branch (main falls back to uat's approved set).
       */
      'ensure-test-deps': BROWSER_TEST_DEPENDENCIES,
      'visual-baselines': true,
      'alphaci-api-url': ALPHACI_API_URL,
      'visual-branch': branch,
    },
    /*
     * A browser suite's target is always the Vercel-deployed frontend slot -
     * Vercel is the only provider this platform lets take that slot (see
     * `supportedSlots` on the provider registry) - so the bypass secret this
     * job needs is always the frontend one, whether or not this particular
     * project has that target wired up yet.
     *
     * `secrets:` and not `with:`: GitHub rejects the whole workflow file at
     * parse time if a reusable-workflow call reads `secrets.*` inside `with:`,
     * but a `secrets:` block is exactly what a reusable-workflow call takes
     * it in. An unset repository secret evaluates to an empty string here,
     * which playwright-e2e.yml (and this scaffold's playwright.config.ts)
     * both treat as "no bypass header to send" - so a project with no Vercel
     * frontend target, or one that predates this, runs exactly as before.
     */
    secrets: {
      VERCEL_AUTOMATION_BYPASS_SECRET: `\${{ secrets.${vercelAutomationBypassSecretName('frontend')} }}`,
      /*
       * The bearer for the visual-baseline calls: the same per-repository
       * token the report job authenticates with. A `secrets:` entry, never
       * inside `with:`, for the parse-time reason above.
       */
      ALPHACI_TOKEN: '${{ secrets.ALPHACI_TOKEN }}',
    },
  });

  /*
   * Only the jobs this stack can actually supply.
   *
   * A stack declaring neither never reaches here — the stage is not emitted
   * for it. A stack declaring both gets both, which is what a full-stack
   * repository in one slot would want.
   */
  /*
   * Reads the deployment addresses out of `vars` and republishes them as job
   * outputs, because `needs` IS allowed in a `with:` block and `secrets` is
   * not - see the comment on apiUrl above.
   *
   * It also fails loudly when the variable this branch needs is missing. That
   * is the half that matters day to day: an unset variable is an empty base
   * URL, the suite requests "", and the connection error that follows reads
   * like a broken API rather than like configuration nobody added.
   */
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

    /*
     * One variable for every branch, because the branch is a prefix on it.
     * A Render service is per-branch and so are its variables; a Vercel
     * project serves all three branches, so a per-branch variable would have
     * been three copies of one hostname.
     */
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
      /*
       * Dispatched: ALPHACI passes the address of the environment being
       * tested, the same one QA Studio previews. One input serves whichever
       * branch the run is on, so both branches read the same value.
       */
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

    /*
     * Every variable this branch needs, not just the first one.
     *
     * These used to be one `case` arm per variable, which put two `uat)`
     * labels in the same statement for a repository that has both an API and
     * a UI suite - and a `case` stops at the first match, so the second
     * variable was never checked at all.
     */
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
      // Indirect expansion: $2 is the variable NAME, so ${!2} is its value.
      // `:-` keeps `set -u` from treating an unset one as a fatal error,
      // because an unset variable is exactly what this function reports on.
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
      'contract-tests-uat': contractTestJob(),
    }),
    ...(verification.ui && {
      'ui-tests-uat': uiTestJob('uat'),
      'ui-tests-main': uiTestJob('main'),
    }),
  };

  // The resolver is plumbing, not work. Counting it as work would make a dev
  // run - where every test job is branch-scoped out - report a successful
  // verify stage that tested nothing. It IS in report-results' `needs`
  // though, because STAGE_FAILED only reads the jobs the report waits for:
  // left out, a resolver failure reached nobody (six runs, no reports, and the
  // product said "Not run").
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
            /*
             * When no suite could run because nothing was deployed, the stage is
             * reported as skipped with the reason resolve-targets gave, rather
             * than reporting nothing (which reads as stalled) or failing.
             */
            skipReasonJobId: RESOLVE_TARGETS_JOB_ID,
            /*
             * Only the test jobs count as work. Every one is branch-scoped, so
             * some always skip — and on dev they all do, which is what makes
             * the stage report nothing there rather than a success it did not
             * earn.
             */
            workJobIds,
            /*
             * Named only when this stack has a browser suite. A stack with no
             * UI has no such jobs, and reading outputs off a job that is not
             * in `needs` evaluates to empty — which would post a count of
             * nothing as though it were a count of zero.
             */
            ...(verification.ui
              ? { uiTestJobIds: ['ui-tests-uat', 'ui-tests-main'] }
              : {}),
          },
        ),
      }),
    }),
  };
}
