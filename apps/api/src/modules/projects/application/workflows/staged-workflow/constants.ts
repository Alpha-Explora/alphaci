import {
  ENVIRONMENT_PROMOTE_WORKFLOW_FILE,
  PIPELINE_BRANCHES,
  VERIFY_API_URL_INPUT,
  VERIFY_UI_URL_INPUT,
} from '#kernel/config/pipeline-branches';
import { dumpYaml } from '../yaml';
import { resolveCentralWorkflowBase } from '#kernel/config/central-workflow';
import { resolvePlatformBaseUrl } from '#kernel/config/ci-api-base-url';

export const CENTRAL_WORKFLOW_BASE = resolveCentralWorkflowBase();

export const ENV_GUARD_WORKFLOW_NAME = 'ALPHACI Env Guard';

export const ENV_GUARD_WORKFLOW_PATH =
  '.github/workflows/05-alphaci-env-guard.yml';

export function resolveDefaultCentralWorkflowRef(
  env: NodeJS.ProcessEnv = process.env,
): string {
  return env['CENTRAL_WORKFLOW_REF']?.trim() || 'v1';
}

export const DEFAULT_CENTRAL_WORKFLOW_REF = resolveDefaultCentralWorkflowRef();

const PLATFORM_BASE_URL = resolvePlatformBaseUrl();

export const ALPHACI_VALIDATE_URL = `${PLATFORM_BASE_URL}/api/v1/ci/validate`;

export const ALPHACI_REPORT_URL = `${PLATFORM_BASE_URL}/api/v1/ci/report`;

export const ALPHACI_API_URL = PLATFORM_BASE_URL;

export const PIPELINE_CONTEXT_JOB_ID = 'pipeline-context';

export const PIPELINE_CONTEXT_ARTIFACT = 'alphaci-pipeline-context';

export const DIRECT_BRANCH_EXPR = 'github.ref_name';

export const DIRECT_SHA_EXPR = '${{ github.sha }}';

export const BRANCH_EXPR = `needs.${PIPELINE_CONTEXT_JOB_ID}.outputs.branch`;

export const HEAD_SHA_EXPR = `\${{ needs.${PIPELINE_CONTEXT_JOB_ID}.outputs.sha }}`;

const SAME_REPOSITORY_RUN =
  "github.event_name != 'workflow_run' || " +
  'github.event.workflow_run.head_repository.full_name == github.repository';

const NOT_DUPLICATE_PULL_REQUEST_RUN =
  "github.event_name != 'workflow_run' || " +
  "github.event.workflow_run.event != 'pull_request' || " +
  `!contains(fromJSON('${JSON.stringify([...PIPELINE_BRANCHES])}'), github.event.workflow_run.pull_requests[0].head.ref)`;

export const CHAIN_RUN_ALLOWED = `(${SAME_REPOSITORY_RUN}) && (${NOT_DUPLICATE_PULL_REQUEST_RUN})`;

export const VALIDATE_ACCESS_JOB_ID = 'validate-access';

export const RESOLVE_TARGETS_JOB_ID = 'resolve-targets';

export const UPSTREAM_WORK_JOB_ID = 'upstream-work-check';

export const CHAINED_STAGE_GATE =
  "${{ github.event_name == 'workflow_dispatch' || " +
  "(github.event.workflow_run.conclusion == 'success' && " +
  `needs.${UPSTREAM_WORK_JOB_ID}.outputs.ran == 'true') }}`;

export const BRANCH_POLICY_JOB_ID = 'branch-policy';

export const DISPATCHED_UI_URL = 'VERIFY_UI_URL';

export const DISPATCHED_API_URL = 'VERIFY_API_URL';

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

export function branchIsOneOf(branches: readonly string[]): string {
  const test = branches
    .map((branch) => `(${BRANCH_EXPR}) == '${branch}'`)
    .join(' || ');

  return `\${{ ${test} }}`;
}

export function branchIsOneOfAndDeployed(
  branches: readonly string[],
  kind: 'api' | 'ui',
): string {
  const test = branches
    .map((branch) => `(${BRANCH_EXPR}) == '${branch}'`)
    .join(' || ');

  return `\${{ (${test}) && needs.${RESOLVE_TARGETS_JOB_ID}.outputs.${kind}-skipped != 'true' }}`;
}

export const PROMOTE_WORKFLOW_FILE = ENVIRONMENT_PROMOTE_WORKFLOW_FILE;

export const PROMOTE_WORKFLOW_NAME = 'ALPHACI 5 Promote';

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
