import {
  ENVIRONMENT_PROMOTE_WORKFLOW_FILE,
  PIPELINE_BRANCHES,
  VERIFY_API_URL_INPUT,
  VERIFY_UI_URL_INPUT,
} from '#kernel/config/pipeline-branches';
import { dumpYaml } from '../yaml';
import { resolveCentralWorkflowBase } from '#kernel/config/central-workflow';
import { resolvePlatformBaseUrl } from '#kernel/config/ci-api-base-url';

/**
 * Names, job ids, GitHub expressions and platform URLs the generated
 * workflows share.
 */

/**
 * `owner/name/.github/workflows` prefix for every generated `uses:`.
 *
 * Named BASE, not REF: this is the repository, while `centralWorkflowRef` on
 * the build context is the git tag. Both were previously called
 * CENTRAL_WORKFLOW_REF, which is how the repository stayed hardcoded through a
 * change whose stated purpose was making the ref configurable.
 */
export const CENTRAL_WORKFLOW_BASE = resolveCentralWorkflowBase();

/**
 * Check-run name of the env-guard job. Branch protection on provisioned repos
 * requires this context so a pull request that adds an environment file can
 * never be merged into a protected branch.
 */
export const ENV_GUARD_WORKFLOW_NAME = 'ALPHACI Env Guard';

export const ENV_GUARD_WORKFLOW_PATH =
  '.github/workflows/05-alphaci-env-guard.yml';

/**
 * Git ref (tag/branch) of the central reusable workflows that generated
 * pipelines pin to. The external (sold) deployment uses `v1`; the internal
 * ALPHACI deployment sets CENTRAL_WORKFLOW_REF=internal-v1 so its
 * generated pipelines track a separate, independently-versioned tag and never
 * collide with the customer-facing `v1` line. Per-project overrides still win.
 */
export function resolveDefaultCentralWorkflowRef(
  env: NodeJS.ProcessEnv = process.env,
): string {
  return env['CENTRAL_WORKFLOW_REF']?.trim() || 'v1';
}

export const DEFAULT_CENTRAL_WORKFLOW_REF = resolveDefaultCentralWorkflowRef();

const PLATFORM_BASE_URL = resolvePlatformBaseUrl();

export const ALPHACI_VALIDATE_URL = `${PLATFORM_BASE_URL}/api/v1/ci/validate`;

export const ALPHACI_REPORT_URL = `${PLATFORM_BASE_URL}/api/v1/ci/report`;

/**
 * Where a generated pipeline asks this deployment to release what it built.
 *
 * The base, not an endpoint: release.yml appends its own paths, and one value
 * covers both the request and the status poll. Installed as a repository
 * secret beside the token for the same reason the report URL is - a customer
 * repository must not carry a hardcoded address of someone else's platform.
 */
export const ALPHACI_API_URL = PLATFORM_BASE_URL;

/**
 * Branch promotion model enforced by the generated pipelines:
 *
 *   dev  → where work lands. Full quality stage under a relaxed policy: the
 *          baseline coverage threshold, lint warnings are advisory, and the
 *          SonarCloud gate reports without blocking. Builds, so a break is
 *          found here rather than after a promotion.
 *   uat  → the QA tier. Same checks under a stricter governance policy: higher
 *          coverage threshold, lint warnings fail the build, and the
 *          SonarCloud quality gate is blocking.
 *   main → production. A production-readiness gate (GitHub `production`
 *          environment — honours required reviewers when configured) must
 *          pass before promotion.
 *
 * Each hop opens a promotion pull request into the next branch, gated on the
 * originating branch, so only one promotion job acts per run.
 *
 * Quality/package stages are `workflow_run`-triggered, which always executes
 * in the default-branch context, so every branch decision below must use the
 * originating branch instead of `github.ref_name` alone.
 */
export const PIPELINE_CONTEXT_JOB_ID = 'pipeline-context';

export const PIPELINE_CONTEXT_ARTIFACT = 'alphaci-pipeline-context';

/*
 * WHICH BRANCH IS THIS RUN ACTUALLY FOR?
 *
 * Not the one GitHub reports. A `workflow_run` stage executes in the DEFAULT
 * branch context, so its own run records the default branch and the default
 * branch's commit - whatever branch the work was really for. That is survivable
 * one hop out, because the FIRST chained stage reads the payload of the push
 * run that triggered it, and a push run carries the truth.
 *
 * It is not survivable two hops out. The second chained stage reads the payload
 * of a `workflow_run` run, and every field in it already says `main`. Measured
 * on a real push to dev:
 *
 *     dev tip                    aa9911f5
 *     package run head_sha       ad9d9090   <- main's tip
 *     package run head_branch    main
 *
 * The consequences were not subtle. A push to dev ran the production gate,
 * built the main image, and attempted a PRODUCTION deploy - of main's code,
 * not the commit that was pushed - while promote-to-uat, which requires the
 * branch to be dev, could never fire. That is why the promotion PR had never
 * once been raised.
 *
 * Nothing in the event can recover it, so the context is carried instead: each
 * chained stage republishes the branch and commit it resolved as an artifact,
 * and the next stage reads it back from the run that triggered it. The first
 * chained stage has no artifact to read and falls back to the payload, which
 * is correct precisely there.
 */
/*
 * The access stage and the env guard are triggered by the push itself, so
 * the ref they run on IS the branch. They have no context job and must not
 * reference one - actionlint rejects the workflow outright if they do.
 */
export const DIRECT_BRANCH_EXPR = 'github.ref_name';

export const DIRECT_SHA_EXPR = '${{ github.sha }}';

export const BRANCH_EXPR = `needs.${PIPELINE_CONTEXT_JOB_ID}.outputs.branch`;

export const HEAD_SHA_EXPR = `\${{ needs.${PIPELINE_CONTEXT_JOB_ID}.outputs.sha }}`;

/**
 * True unless this run was chained off a run of another repository's code.
 *
 * A pull request from a fork runs the FORK's copy of the access workflow, and
 * `workflow_run` then starts the next stage here, in this repository, with its
 * secrets. That upstream run can publish any pipeline context it likes (say
 * `branch=uat`), and its head_branch / head_sha name the fork's commit, so
 * trusting either builds, pushes and deploys code nobody here reviewed.
 * GitHub compares strings case-insensitively, as repository names are.
 */
const SAME_REPOSITORY_RUN =
  "github.event_name != 'workflow_run' || " +
  'github.event.workflow_run.head_repository.full_name == github.repository';

/**
 * False for the second chain a pipeline branch starts when it is also a pull
 * request's head.
 *
 * The access workflow runs on push and on pull_request. While a uat → main
 * pull request is open, one push to uat therefore starts two chains for the
 * same commit, and both build, test and release it - Render showed every uat
 * commit deployed twice, the first copy replaced a minute later. The push
 * chain already covers that commit (its quality status is the one the pull
 * request waits for, being on the same SHA), so the pull_request chain stops
 * here. A pull request from a feature branch still runs: no push chain exists
 * for it.
 *
 * The head branch is read from the pull request, never from
 * workflow_run.head_branch, which names the default branch once the chain has
 * gone through a second hop. An empty pull_requests list (GitHub leaves it
 * empty for a fork, which SAME_REPOSITORY_RUN already refuses) matches no
 * branch, so the stage runs as before.
 */
const NOT_DUPLICATE_PULL_REQUEST_RUN =
  "github.event_name != 'workflow_run' || " +
  "github.event.workflow_run.event != 'pull_request' || " +
  `!contains(fromJSON('${JSON.stringify([...PIPELINE_BRANCHES])}'), github.event.workflow_run.pull_requests[0].head.ref)`;

/** A chained stage runs for this repository's own code, once per commit. */
export const CHAIN_RUN_ALLOWED = `(${SAME_REPOSITORY_RUN}) && (${NOT_DUPLICATE_PULL_REQUEST_RUN})`;

/**
 * Job ids the toolchain fragments depend on.
 *
 * Named rather than repeated as literals because a fragment writes
 * `needs: [policyJobId]` and reads `needs.<policyJobId>.outputs.*` without
 * seeing this file. A rename that reached only one of the two would produce a
 * workflow Actions rejects at parse time, which is the good case; the bad case
 * is an `if:` referencing a job that no longer exists, which evaluates empty
 * and skips the job silently.
 */
export const VALIDATE_ACCESS_JOB_ID = 'validate-access';

export const RESOLVE_TARGETS_JOB_ID = 'resolve-targets';

export const UPSTREAM_WORK_JOB_ID = 'upstream-work-check';

/*
 * Two conditions, not one. The previous run has to have CONCLUDED success
 * and to have actually run something - see upstreamWorkCheckJob for why the
 * conclusion alone is not enough.
 */
export const CHAINED_STAGE_GATE =
  "${{ github.event_name == 'workflow_dispatch' || " +
  "(github.event.workflow_run.conclusion == 'success' && " +
  `needs.${UPSTREAM_WORK_JOB_ID}.outputs.ran == 'true') }}`;

export const BRANCH_POLICY_JOB_ID = 'branch-policy';

/** Shell names the dispatched verify stage reads its addresses into. */
export const DISPATCHED_UI_URL = 'VERIFY_UI_URL';

export const DISPATCHED_API_URL = 'VERIFY_API_URL';

/**
 * Both are always declared, whichever suites the stack has: GitHub refuses a
 * dispatch carrying an input the workflow does not declare.
 */
export const VERIFY_DISPATCH_INPUTS = {
  [VERIFY_UI_URL_INPUT]: {
    description: 'Address of the deployed frontend to test',
    required: false,
    type: 'string',
    default: '',
  },
  [VERIFY_API_URL_INPUT]: {
    description: 'Address of the deployed API to test',
    required: false,
    type: 'string',
    default: '',
  },
};

/**
 * A job `if:` matching any of the given branches.
 *
 * Branch conditions were written out by hand per job, so each one had to be
 * found and edited when the promotion flow changed — and a missed one is not a
 * failure, it is a job that quietly stops running on a branch nobody checked.
 */
export function branchIsOneOf(branches: readonly string[]): string {
  const test = branches
    .map((branch) => `(${BRANCH_EXPR}) == '${branch}'`)
    .join(' || ');

  return `\${{ ${test} }}`;
}

/**
 * `branchIsOneOf`, and the deployment this suite points at was located.
 *
 * `resolve-targets` publishes `<kind>-skipped` when the variable holding the
 * address is not set - nothing was deployed there - and a suite aimed at an
 * address that does not exist reports the absence of an environment as a
 * failure of the code. The suite is skipped instead, and the stage says why.
 */
export function branchIsOneOfAndDeployed(
  branches: readonly string[],
  kind: 'api' | 'ui',
): string {
  const test = branches
    .map((branch) => `(${BRANCH_EXPR}) == '${branch}'`)
    .join(' || ');

  return `\${{ (${test}) && needs.${RESOLVE_TARGETS_JOB_ID}.outputs.${kind}-skipped != 'true' }}`;
}

/** The promotion workflow AlphaCI dispatches, relative to .github/workflows. */
export const PROMOTE_WORKFLOW_FILE = ENVIRONMENT_PROMOTE_WORKFLOW_FILE;

export const PROMOTE_WORKFLOW_NAME = 'ALPHACI 5 Promote';

/**
 * The title GitHub shows for a run of a chained stage.
 *
 * A `workflow_run` stage executes in the DEFAULT branch context, so GitHub
 * records its branch as `main` whatever branch the work was actually for, and
 * its title as the workflow's own name. The result is a run list where four
 * rows read "ALPHACI 2 Quality / main" and nothing distinguishes the dev run
 * from the uat one - verified on a real run that GitHub recorded as `main`
 * while the workflow itself resolved `branch=dev`.
 *
 * `display_title` rather than the commit message: a message can be several
 * lines long, and a newline in a run-name mangles it. GitHub derives
 * display_title as a single line.
 *
 * The direct-trigger workflows do not need this - GitHub already shows their
 * real branch and commit, because they are triggered by the push itself.
 */
/*
 * run-name is evaluated before any job runs, so it cannot read the context job,
 * and the branch is only knowable at the FIRST chained stage - the one whose
 * trigger was the push itself. Later stages inherit it for free: their
 * display_title is the previous stage's run-name, which already carries the
 * prefix. Repeating the event expression in them would print `main` on a dev
 * run, which is exactly the misleading label this exists to remove.
 */
export const FIRST_CHAINED_RUN_NAME =
  '${{ github.event.workflow_run.head_branch || github.ref_name }}' +
  ' · ' +
  '${{ github.event.workflow_run.display_title || github.sha }}';

export const INHERITED_RUN_NAME =
  '${{ github.event.workflow_run.display_title || github.sha }}';

export const CI_REQUEST_HEADERS = [
  '-H "Authorization: Bearer $ALPHACI_TOKEN"',
  '-H "Content-Type: application/json"',
].join(' ');

export function dumpWorkflow(workflow: Record<string, unknown>): string {
  return dumpYaml(workflow).replaceAll('runs_on:', 'runs-on:');
}
