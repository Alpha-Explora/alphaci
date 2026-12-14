import { CI_API_CONNECTIVITY_PREFLIGHT } from '#kernel/config/ci-api-connectivity';
import type { WorkflowStage } from '@alphaci/api-contracts';
import {
  BRANCH_EXPR,
  CENTRAL_WORKFLOW_BASE,
  CHAIN_RUN_ALLOWED,
  PIPELINE_CONTEXT_ARTIFACT,
  PIPELINE_CONTEXT_JOB_ID,
  VALIDATE_ACCESS_JOB_ID,
} from './constants';
import type { DeployBranch } from './context';

/**
 * Jobs several stage workflows share: the pipeline context, the upstream
 * work check, access validation, branch policy, the production gate and
 * promotion.
 */

/**
 * Resolves the originating branch and commit, and republishes them for the
 * stage after this one.
 *
 * The fallback is not a nicety: the first chained stage legitimately has no
 * artifact to read, and a manual dispatch has no upstream run at all. In both
 * cases the payload - or the ref the dispatch chose - is the right answer.
 */
function pipelineContextJob() {
  const shell = [
    'set -euo pipefail',
    '',
    'branch="${FALLBACK_BRANCH}"',
    'sha="${FALLBACK_SHA}"',
    'source="the triggering event"',
    '',
    '# An artifact published by the previous stage is the only channel that',
    '# survives a second workflow_run hop, so it wins when it is there.',
    'if [ "${EVENT_NAME}" = "workflow_run" ] && [ -n "${TRIGGER_RUN_ID}" ]; then',
    '  api="https://api.github.com/repos/${GH_REPO}/actions/runs/${TRIGGER_RUN_ID}/artifacts"',
    '  filter=\'[.artifacts[]? | select(.name == $name) | .archive_download_url] | first // ""\'',
    '  url=$(curl -sf --max-time 10 -H "Authorization: Bearer ${GH_TOKEN}" -H "Accept: application/vnd.github+json" "${api}" | jq -r --arg name "${ARTIFACT_NAME}" "${filter}" || printf "")',
    '',
    '  if [ -n "${url}" ] && curl -sfL --max-time 20 -o context.zip -H "Authorization: Bearer ${GH_TOKEN}" "${url}"; then',
    '    unzip -o -q context.zip -d context-dir',
    '    if [ -f context-dir/pipeline-context.env ]; then',
    '      branch=$(grep -m1 "^branch=" context-dir/pipeline-context.env | cut -d= -f2-)',
    '      sha=$(grep -m1 "^sha=" context-dir/pipeline-context.env | cut -d= -f2-)',
    '      source="the ${PREVIOUS_NAME} stage"',
    '    fi',
    '  fi',
    'fi',
    '',
    '# Refusing to guess. Every later job is branch-scoped, so an empty branch',
    '# selects nothing - or worse, matches the wrong environment.',
    'if [ -z "${branch}" ] || [ -z "${sha}" ]; then',
    '  echo "::error::Could not determine which branch or commit this run is for. Without it every branch-scoped job would be selected wrongly, so the stage stops here."',
    '  exit 1',
    'fi',
    '',
    '{',
    '  echo "branch=${branch}"',
    '  echo "sha=${sha}"',
    '} | tee pipeline-context.env >> "$GITHUB_OUTPUT"',
    '',
    'echo "Branch ${branch} at ${sha}, according to ${source}."',
  ];

  return {
    /*
     * Skipped, not failed, for a fork's run: every other job needs this one,
     * so the whole stage skips with it, and a fork pull request does not
     * leave a red run on whatever branch name the fork happened to use. The
     * duplicate chain of a pipeline branch's pull request skips the same way.
     */
    if: `\${{ ${CHAIN_RUN_ALLOWED} }}`,
    runs_on: 'ubuntu-latest',
    permissions: {
      contents: 'read',
      actions: 'read',
    },
    outputs: {
      branch: '${{ steps.context.outputs.branch }}',
      sha: '${{ steps.context.outputs.sha }}',
    },
    steps: [
      {
        name: 'Resolve the originating branch and commit',
        id: 'context',
        env: {
          GH_TOKEN: '${{ github.token }}',
          GH_REPO: '${{ github.repository }}',
          EVENT_NAME: '${{ github.event_name }}',
          TRIGGER_RUN_ID: '${{ github.event.workflow_run.id }}',
          PREVIOUS_NAME: '${{ github.event.workflow_run.name }}',
          ARTIFACT_NAME: PIPELINE_CONTEXT_ARTIFACT,
          FALLBACK_BRANCH:
            '${{ github.event.workflow_run.head_branch || github.ref_name }}',
          FALLBACK_SHA:
            '${{ github.event.workflow_run.head_sha || github.sha }}',
        },
        run: shell.join('\n'),
      },
      {
        // Republished rather than forwarded: the stage after this one reads it
        // from THIS run, because that is the only run it can address.
        name: 'Publish the context for the next stage',
        uses: 'actions/upload-artifact@v4',
        with: {
          name: PIPELINE_CONTEXT_ARTIFACT,
          path: 'pipeline-context.env',
          'retention-days': 1,
        },
      },
    ],
  };
}

/*
 * Did the stage this one follows actually do anything?
 *
 * `workflow_run.conclusion` cannot answer that. A workflow whose jobs ALL
 * skipped concludes `success`, because skipped is not failed - so a stage
 * whose own gate was closed hands the next stage a green light. Observed:
 * quality failed, every job in the build stage skipped, the run concluded
 * success, and the post-deploy stage opened its gate and began testing a
 * commit that had never been deployed. Nothing bad happened only because a
 * missing variable stopped it; with that variable set, the suite would have
 * run against a stale deployment, passed, and recorded a green stage for a
 * commit that was never shipped.
 *
 * The answer lives in the previous run's JOBS, so this asks for them, and
 * reads ONE of them: the previous stage's own access gate. Every stage has
 * one under the same id, and every job that does work waits on it, so "the
 * gate passed" is exactly "the stage did its work".
 *
 * It used to count the jobs that did not skip, minus the reporting job. That
 * is a deny-list, and it broke the moment a job that always runs was added:
 * `pipeline-context` and this check itself run in every chained stage, so the
 * count never dropped below 2 and the gate never closed. Observed on uat:
 * quality failed on coverage, the build stage skipped all its work, and
 * post-deploy tests ran against a hostname that had never been deployed and
 * failed on its 404. Naming the job that matters cannot be outgrown that way.
 *
 * This job never fails. It publishes a fact, and the gate below consumes it,
 * so a stage with no work to build on SKIPS rather than turning red. A red
 * stage here would blame the wrong one: the fault is upstream, and the
 * platform already renders a stage that reported nothing as blocked, naming
 * the stage that stopped it.
 */
export function upstreamWorkCheckJob() {
  return {
    runs_on: 'ubuntu-latest',
    permissions: {
      contents: 'read',
      actions: 'read',
    },
    outputs: {
      ran: '${{ steps.check.outputs.ran }}',
    },
    steps: [
      {
        name: 'Check the previous stage did its work',
        id: 'check',
        env: {
          GH_TOKEN: '${{ github.token }}',
          GH_REPO: '${{ github.repository }}',
          PREVIOUS_RUN_ID: '${{ github.event.workflow_run.id }}',
          PREVIOUS_NAME: '${{ github.event.workflow_run.name }}',
          EVENT_NAME: '${{ github.event_name }}',
          GATE_JOB: VALIDATE_ACCESS_JOB_ID,
        },
        run: [
          'set -euo pipefail',
          '',
          '# A manual run has no previous stage to inspect and is always allowed.',
          'if [ "$EVENT_NAME" != "workflow_run" ]; then',
          '  echo "ran=true" >> "$GITHUB_OUTPUT"',
          '  exit 0',
          'fi',
          '',
          'JOBS=$(curl -sf --max-time 10 \\',
          '  -H "Authorization: Bearer $GH_TOKEN" \\',
          '  -H "Accept: application/vnd.github+json" \\',
          '  "https://api.github.com/repos/$GH_REPO/actions/runs/$PREVIOUS_RUN_ID/jobs?filter=latest&per_page=100" \\',
          '  || printf \'{"jobs":[]}\')',
          '',
          '# An unreachable API is not evidence of a skipped stage. Letting the stage',
          '# through on a failed lookup keeps a GitHub outage from silently halting',
          '# every pipeline.',
          "TOTAL=$(printf '%s' \"$JOBS\" | jq '[.jobs[]?] | length')",
          'if [ "$TOTAL" -eq 0 ]; then',
          '  echo "::warning::Could not read the jobs of $PREVIOUS_NAME, so this stage proceeds without checking whether it did any work."',
          '  echo "ran=true" >> "$GITHUB_OUTPUT"',
          '  exit 0',
          'fi',
          '',
          'GATE=$(printf \'%s\' "$JOBS" | jq -r --arg gate "$GATE_JOB" \'[.jobs[]? | select(.name == $gate) | (.conclusion // "pending")] | first // "missing"\')',
          '',
          'if [ "$GATE" = "success" ]; then',
          '  echo "$PREVIOUS_NAME passed its $GATE_JOB gate."',
          '  echo "ran=true" >> "$GITHUB_OUTPUT"',
          '  exit 0',
          'fi',
          '',
          '# Same reasoning as an unreachable API: a stage without the gate job is',
          '# not one this generator wrote, and its absence proves nothing.',
          'if [ "$GATE" = "missing" ]; then',
          '  echo "::warning::$PREVIOUS_NAME has no $GATE_JOB job, so this stage proceeds without checking whether it did any work."',
          '  echo "ran=true" >> "$GITHUB_OUTPUT"',
          '  exit 0',
          'fi',
          '',
          'echo "::warning::$PREVIOUS_NAME did not pass its $GATE_JOB gate ($GATE), so this stage has nothing to act on and will skip. That gate closes when the stage before IT did not pass - fix that one."',
          'echo "ran=false" >> "$GITHUB_OUTPUT"',
        ].join('\n'),
      },
    ],
  };
}

/**
 * Puts the context job in front of a chained stage and makes every other job
 * wait for it.
 *
 * Applied to the whole job map rather than written out per job, because the
 * cost of forgetting it on one job is silent: that job reads an empty branch,
 * its `if` selects nothing, and the stage reports success having skipped the
 * work. A job added later inherits the wiring for free.
 */
export function withPipelineContext(
  jobs: Record<string, unknown>,
): Record<string, unknown> {
  const wired = Object.fromEntries(
    Object.entries(jobs).map(([jobId, job]) => {
      const definition = job as { needs?: string[] | string };
      const existing =
        definition.needs === undefined
          ? []
          : Array.isArray(definition.needs)
            ? definition.needs
            : [definition.needs];

      return [
        jobId,
        {
          ...(definition as Record<string, unknown>),
          needs: [PIPELINE_CONTEXT_JOB_ID, ...existing],
        },
      ];
    }),
  );

  return { [PIPELINE_CONTEXT_JOB_ID]: pipelineContextJob(), ...wired };
}

/*
 * The chained stages carry NO `concurrency` block, and that is the fix rather
 * than an omission.
 *
 * They had one. It was added to stop two package runs racing on the buildx
 * cache, and it keyed the group on the repository alone - the only thing
 * available, because `concurrency` is evaluated before any job runs and so
 * cannot read `pipeline-context`. That put dev, uat and main in ONE group, and
 * GitHub keeps a single pending run per group: every new arrival cancels the
 * one queued behind it. On testsandbox-fe, with every other fix in place, dev
 * and uat recorded an access report and nothing else - their quality runs were
 * cancelled, five of seven, while main's went through.
 *
 * A cancelled pipeline reports nothing at all, which is strictly worse than
 * the cache collision it was guarding: that fails one run, loudly, with the
 * reason in the log.
 *
 * The collision is also mostly gone on its own. The cache scope is derived
 * from the image name, which carries the branch - `alphaci-backend-main-…`
 * against `alphaci-backend-dev-…` - so once a stage resolves its branch
 * correctly the scopes differ and cross-branch runs cannot contend. What
 * remains is two runs of the SAME branch, which happens because a push and a
 * pull_request both fire the chain; that is a duplicate-trigger problem and
 * belongs where the triggers are, not in a group key that cannot see the
 * branch.
 */

export function validationJob(stage: WorkflowStage) {
  /*
   * The commit reported to the platform must be the one that was pushed. On a
   * chained stage the event's head_sha is the DEFAULT branch's commit, so
   * reporting it filed every dev and uat run against main.
   */
  const shaExpr =
    stage === 'access'
      ? '${{ github.sha }}'
      : `\${{ needs.${PIPELINE_CONTEXT_JOB_ID}.outputs.sha }}`;
  return {
    runs_on: 'ubuntu-latest',
    steps: [
      {
        name: 'Check ALPHACI API connectivity configuration',
        run: [
          "node <<'ALPHACI_PREFLIGHT'",
          `const validate = ${CI_API_CONNECTIVITY_PREFLIGHT};`,
          "validate(process.env.ALPHACI_VALIDATE_URL, 'github-hosted');",
          'ALPHACI_PREFLIGHT',
        ].join('\n'),
      },
      {
        name: 'Validate ALPHACI access',
        run: [
          'RESPONSE=$(curl -sf -w "\\n%{http_code}" \\',
          '  -X POST \\',
          '  -H "Authorization: Bearer ${{ secrets.ALPHACI_TOKEN }}" \\',
          '  -H "Content-Type: application/json" \\',
          '  -d "{\\"repo\\":\\"${{ github.repository }}\\",\\"stage\\":\\"' +
            stage +
            '\\",\\"workflowRunId\\":\\"${{ github.run_id }}\\",\\"headSha\\":\\"' +
            shaExpr +
            '\\"}" \\',
          '  "$ALPHACI_VALIDATE_URL") || true',
          'HTTP_CODE=$(printf \'%s\' "$RESPONSE" | tail -1)',
          'BODY=$(printf \'%s\' "$RESPONSE" | head -n -1)',
          'if [ "$HTTP_CODE" != "200" ]; then',
          '  echo "::error::ALPHACI authorization failed (HTTP $HTTP_CODE). ${BODY}"',
          '  exit 1',
          'fi',
          'echo "ALPHACI authorization validated."',
        ].join('\n'),
      },
    ],
  };
}

/**
 * Resolves the per-branch governance policy once so every downstream job
 * consumes the same decision. Coverage is the Project's one threshold on
 * every branch: a commit that passes on dev must not fail the same bar on
 * uat or main, which is what a stricter uat/main threshold (it used to add
 * 10 points) did. `uat` and `main` stay strict in the other ways: warnings
 * fail and the Sonar gate is awaited. Sonar participation is detected from
 * secret presence (job-level `if` cannot read secrets context).
 *
 * `promotion-coverage-threshold` is still published, equal to the gate, for
 * the central test workflows that read it: they warn only when coverage clears
 * the gate but not the promotion bar, which can no longer happen.
 */
export function branchPolicyJob(coverageThreshold: number) {
  return {
    needs: ['validate-access'],
    runs_on: 'ubuntu-latest',
    outputs: {
      branch: '${{ steps.resolve.outputs.branch }}',
      'coverage-threshold': '${{ steps.resolve.outputs.coverage-threshold }}',
      'promotion-coverage-threshold':
        '${{ steps.resolve.outputs.promotion-coverage-threshold }}',
      'fail-on-warning': '${{ steps.resolve.outputs.fail-on-warning }}',
      'sonar-enabled': '${{ steps.resolve.outputs.sonar-enabled }}',
      'sonar-gate-wait': '${{ steps.resolve.outputs.sonar-gate-wait }}',
    },
    steps: [
      {
        name: 'Resolve branch policy',
        id: 'resolve',
        env: {
          SONAR_CONFIGURED:
            "${{ secrets.SONAR_TOKEN != '' && secrets.SONAR_ORGANIZATION != '' && secrets.SONAR_PROJECT_KEY != '' }}",
        },
        run: [
          `BRANCH="\${{ ${BRANCH_EXPR} }}"`,
          `COVERAGE_THRESHOLD=${coverageThreshold}`,
          'if [ "$BRANCH" = "uat" ] || [ "$BRANCH" = "main" ]; then',
          '  FAIL_ON_WARNING=true',
          '  SONAR_GATE_WAIT=true',
          'else',
          '  FAIL_ON_WARNING=false',
          '  SONAR_GATE_WAIT=false',
          'fi',
          '{',
          '  echo "branch=$BRANCH"',
          '  echo "coverage-threshold=$COVERAGE_THRESHOLD"',
          '  echo "promotion-coverage-threshold=$COVERAGE_THRESHOLD"',
          '  echo "fail-on-warning=$FAIL_ON_WARNING"',
          '  echo "sonar-enabled=$SONAR_CONFIGURED"',
          '  echo "sonar-gate-wait=$SONAR_GATE_WAIT"',
          '} >> "$GITHUB_OUTPUT"',
          'echo "Branch policy: branch=$BRANCH coverage>=$COVERAGE_THRESHOLD failOnWarning=$FAIL_ON_WARNING sonar=$SONAR_CONFIGURED gateWait=$SONAR_GATE_WAIT"',
        ].join('\n'),
      },
    ],
  };
}

/**
 * Production-readiness gate, main branch only. Routes through the GitHub
 * `production` environment so required reviewers (when the customer
 * configures them) block the deploy; the checklist + audit trail run either
 * way.
 */
export function productionGateJob(
  serviceName: string,
  isBackend: boolean,
  requireApproval: boolean,
  centralWorkflowRef: string,
) {
  return {
    needs: ['build'],
    if: `\${{ (${BRANCH_EXPR}) == 'main' }}`,
    uses: `${CENTRAL_WORKFLOW_BASE}/production-gate.yml@${centralWorkflowRef}`,
    with: {
      'system-dir': serviceName,
      'app-type': isBackend ? 'api' : 'web',
      'require-approval': requireApproval,
    },
  };
}

/**
 * Auto-promotion PR after a fully green package stage on a promotion source
 * branch: uat → main once everything passed on uat. The package stage only
 * starts after the quality stage concluded successfully, so a created PR
 * implies tests, lint, security, and Sonar all passed under the uat policy.
 *
 * `promotion.yml` updates the existing open PR instead of stacking
 * duplicates, and skips when the source branch has no commits ahead of the
 * target. Uses GH_PR_TOKEN (a PAT) when provisioned so the PR triggers the
 * access-gate `pull_request` checks; falls back to github.token, which still
 * creates the PR but GitHub suppresses workflow triggers for it.
 */
export function promotionJob(
  direction: 'dev-to-uat' | 'uat-to-main',
  sourceBranch: Exclude<DeployBranch, 'main'>,
  serviceName: string,
  centralWorkflowRef: string,
  additionalNeeds: string[] = [],
  siblingRepoFullName?: string,
) {
  const needs = ['build', ...additionalNeeds];
  const conditions = [
    '!cancelled()',
    `(${BRANCH_EXPR}) == '${sourceBranch}'`,
    "needs.build.result == 'success'",
    /*
     * `success`, not `success || skipped`.
     *
     * These jobs are branch-scoped to the branch being promoted FROM, and the
     * promotion only runs on that branch, so on a real run they are active. A
     * skipped one therefore does not mean "not applicable here" - it means
     * something upstream of it failed and it never ran. Accepting that opened
     * a promotion PR for a commit whose deployment never happened, which is
     * the same mistake as treating a stage whose jobs all skipped as a stage
     * that succeeded. A provider with no job for this branch is absent from
     * `needs` entirely and never reaches this line.
     */
    ...additionalNeeds.map((need) => `needs['${need}'].result == 'success'`),
  ];

  return {
    permissions: {
      contents: 'read',
      'pull-requests': 'write',
    },
    needs,
    if: `\${{ ${conditions.join(' && ')} }}`,
    uses: `${CENTRAL_WORKFLOW_BASE}/promotion.yml@${centralWorkflowRef}`,
    with: {
      'pipeline-kind': 'single',
      direction,
      'system1-name': serviceName,
      'pipeline-result': 'success',
      // Omitted entirely (not sent as "") when there is no sibling, so a
      // single-repo pipeline's generated YAML is byte-for-byte unchanged.
      ...(siblingRepoFullName !== undefined && {
        'sibling-repo': siblingRepoFullName,
      }),
    },
    secrets: {
      PR_TOKEN:
        "${{ secrets.GH_PR_TOKEN != '' && secrets.GH_PR_TOKEN || github.token }}",
    },
  };
}
