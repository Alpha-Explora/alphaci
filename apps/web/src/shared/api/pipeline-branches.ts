import {
  isPipelineBranch,
  PIPELINE_BRANCHES,
  PRODUCTION_BRANCH as SHARED_PRODUCTION_BRANCH,
  QA_BRANCH as SHARED_QA_BRANCH,
} from '@alphaci/persona-rules';

export { isPipelineBranch, PIPELINE_BRANCHES };

export type PipelineBranch = (typeof PIPELINE_BRANCHES)[number];

export const WORKING_BRANCH: PipelineBranch = PIPELINE_BRANCHES[0];

export const PROMOTION_BRANCHES = PIPELINE_BRANCHES.slice(1);

export const QA_BRANCH: PipelineBranch = SHARED_QA_BRANCH;

export const PRODUCTION_BRANCH: PipelineBranch = SHARED_PRODUCTION_BRANCH;

export const PROMOTION_FLOW_LABEL = PIPELINE_BRANCHES.join(' > ');

export function pipelineBranchRank(branch: string): number {
  const rank = (PIPELINE_BRANCHES as readonly string[]).indexOf(branch);
  return rank === -1 ? PIPELINE_BRANCHES.length : rank;
}

const PULL_REQUEST_MERGE_REF = /^(\d+)\/merge$/;

export function branchDisplayLabel(branch: string): string {
  const pullRequest = PULL_REQUEST_MERGE_REF.exec(branch);
  return pullRequest ? `PR #${pullRequest[1]}` : branch;
}

export function isPullRequestRef(branch: string): boolean {
  return PULL_REQUEST_MERGE_REF.test(branch);
}
