import {
  PIPELINE_BRANCHES as SHARED_PIPELINE_BRANCHES,
  PRODUCTION_BRANCH,
  QA_BRANCH as SHARED_QA_BRANCH,
} from '@alphaci/persona-rules';
import type { WorkflowFragmentBranch } from '#kernel/ports/workflow-fragment.port';

export const PIPELINE_BRANCHES =
  SHARED_PIPELINE_BRANCHES satisfies readonly WorkflowFragmentBranch[];

export type PipelineBranch = (typeof PIPELINE_BRANCHES)[number];

export const WORKING_BRANCH = PIPELINE_BRANCHES[0];

export const DEFAULT_BRANCH = PRODUCTION_BRANCH satisfies PipelineBranch;

export const BRANCHES_CREATED_ON_PROVISION = PIPELINE_BRANCHES.filter(
  (branch): branch is Exclude<PipelineBranch, typeof DEFAULT_BRANCH> =>
    branch !== DEFAULT_BRANCH,
);

export const PROTECTED_BRANCHES: readonly PipelineBranch[] = PIPELINE_BRANCHES;

export const HOSTED_BRANCHES = [
  'uat',
  'main',
] as const satisfies readonly PipelineBranch[];

export type HostedBranch = (typeof HOSTED_BRANCHES)[number];

export const QA_BRANCH = SHARED_QA_BRANCH satisfies HostedBranch;

export const QA_PROMOTION_TARGET_BRANCH = DEFAULT_BRANCH satisfies HostedBranch;

export const PROVISIONED_BRANCHES: readonly string[] = [
  DEFAULT_BRANCH,
  ...BRANCHES_CREATED_ON_PROVISION,
];

export type PipelineStageName = 'access' | 'quality' | 'package' | 'verify';

export function stageRunsOnBranch(
  stage: PipelineStageName,
  branch: string,
): boolean {
  switch (stage) {
    case 'access':
      return true;
    case 'quality':
    case 'package':
      return (PIPELINE_BRANCHES as readonly string[]).includes(branch);
    case 'verify':
      return (HOSTED_BRANCHES as readonly string[]).includes(branch);
  }
}
export const ENVIRONMENT_PROMOTE_WORKFLOW_FILE = '30-alphaci-promote.yml';

export const VERIFY_UI_URL_INPUT = 'ui-url';
export const VERIFY_API_URL_INPUT = 'api-url';

const ACCESS_WORKFLOW_BASENAME = /^00-alphaci-access(-[a-z0-9]+)?.ya?ml$/i;

export function verifyWorkflowFileFor(
  workflowPath: string | null | undefined,
): string {
  const basename = workflowPath?.split('/').pop() ?? '';
  const suffix = ACCESS_WORKFLOW_BASENAME.exec(basename)?.[1] ?? '';
  return `30-alphaci-verify${suffix}.yml`;
}

export function projectPipelineBranches(
  environments: ReadonlyArray<{ sourceBranch: string }>,
): { base: string; branches: string[] } {
  const fromEnvironments = environments
    .map((environment) => environment.sourceBranch.trim())
    .filter((branch) => branch.length > 0);
  const branches = [
    ...new Set<string>([...fromEnvironments, ...PIPELINE_BRANCHES]),
  ];
  return { base: fromEnvironments[0] ?? WORKING_BRANCH, branches };
}
