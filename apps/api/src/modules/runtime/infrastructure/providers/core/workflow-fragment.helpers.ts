import { resolveCentralWorkflowBase } from '#kernel/config/central-workflow';
import type { WorkflowFragmentBranch } from '../../../core/workflow-fragment.contract';

export const CENTRAL_WORKFLOW_BASE = resolveCentralWorkflowBase();
export const PIPELINE_CONTEXT_JOB_ID = 'pipeline-context';
export const BRANCH_EXPR = `needs.${PIPELINE_CONTEXT_JOB_ID}.outputs.branch`;
export const HEAD_SHA_EXPR = `\${{ needs.${PIPELINE_CONTEXT_JOB_ID}.outputs.sha }}`;

export function branchCondition(branch: WorkflowFragmentBranch): string {
  return `\${{ (${BRANCH_EXPR}) == '${branch}' }}`;
}

export function deploymentNeeds(branch: WorkflowFragmentBranch): string[] {
  return branch === 'main' ? ['build', 'production-gate'] : ['build'];
}
