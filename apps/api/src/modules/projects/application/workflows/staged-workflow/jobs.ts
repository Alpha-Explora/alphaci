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

export function validationJob(stage: WorkflowStage) {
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
