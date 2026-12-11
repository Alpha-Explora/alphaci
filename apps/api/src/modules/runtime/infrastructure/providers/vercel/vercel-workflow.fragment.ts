import {
  VERCEL_ALIAS_VARIABLE,
  legacyEnvironmentLabel,
  vercelBranchAlias,
  vercelCiSecretNames,
  type EnvironmentDeployInput,
} from '#kernel/ports/workflow-fragment.port';

import type {
  WorkflowFragment,
  WorkflowFragmentBranch,
  WorkflowFragmentContext,
  WorkflowFragmentResult,
  WorkflowFragmentTarget,
  WorkflowTargetExpansionContext,
  WorkflowTargetExpansionInput,
} from '../../../core/workflow-fragment.contract';
import {
  branchCondition,
  CENTRAL_WORKFLOW_BASE,
  deploymentNeeds,
  HEAD_SHA_EXPR,
} from '../core/workflow-fragment.helpers';

function buildVercelFragment(
  target: WorkflowFragmentTarget,
  branch: WorkflowFragmentBranch,
  context: WorkflowFragmentContext,
): WorkflowFragmentResult {
  const secretNames = target.secretNames ?? {};
  const jobId = `deploy-${target.provider}-${target.slot}-${branch}`;
  return {
    jobs: {
      [jobId]: {
        needs: deploymentNeeds(branch),
        if: branchCondition(branch),
        uses: `${CENTRAL_WORKFLOW_BASE}/vercel-deploy.yml@${context.centralWorkflowRef}`,
        with: {
          'system-name': context.serviceName,
          'working-directory': target.rootDirectory ?? context.servicePath,
          environment: branch === 'main' ? 'production' : 'preview',
          ...(branch === 'main'
            ? {}
            : {
                'branch-alias': vercelBranchAlias(
                  branch,
                  `\${{ vars.${VERCEL_ALIAS_VARIABLE} }}`,
                ),
                'git-branch': branch,
              }),
          'checkout-ref': HEAD_SHA_EXPR,
        },
        secrets: {
          VERCEL_TOKEN: `\${{ secrets.${secretNames['token'] ?? 'VERCEL_TOKEN'} }}`,
          VERCEL_ORG_ID: `\${{ secrets.${secretNames['orgId'] ?? 'VERCEL_ORG_ID'} }}`,
          VERCEL_PROJECT_ID: `\${{ secrets.${secretNames['projectId'] ?? 'VERCEL_PROJECT_ID'} }}`,
          GH_PR_TOKEN:
            "${{ secrets.GH_PR_TOKEN != '' && secrets.GH_PR_TOKEN || github.token }}",
        },
      },
    },
    jobIds: [jobId],
    promotionNeeds: branch === 'main' ? [] : [jobId],
  };
}

function expandVercelTargets(
  target: WorkflowTargetExpansionInput,
  context: WorkflowTargetExpansionContext,
): readonly WorkflowFragmentTarget[] {
  if (target.slot !== 'frontend') {
    return [];
  }

  const rootDirectory =
    target.rootDirectory?.trim() ||
    context.fallbackRootDirectory?.trim() ||
    undefined;
  return [
    {
      slot: target.slot,
      provider: 'vercel',
      deploymentStrategy: 'vercel_ci_pushed',
      secretNames: vercelCiSecretNames(target.slot),
      ...(rootDirectory ? { rootDirectory } : {}),
    },
  ];
}

export const vercelWorkflowFragment: WorkflowFragment = {
  provider: 'vercel',
  expandTargets: expandVercelTargets,
  build: (target, branch, context) =>
    buildVercelFragment(target, branch, context),
  environmentDeployJob: (input, context) =>
    vercelEnvironmentDeployJob(input, context),
};

function vercelEnvironmentDeployJob(
  input: EnvironmentDeployInput,
  context: WorkflowFragmentContext,
): Record<string, unknown> {
  const secretNames = vercelCiSecretNames('frontend', input.environment.slug);
  return {
    needs: input.needs,
    if: input.if,
    uses: `${CENTRAL_WORKFLOW_BASE}/vercel-deploy.yml@${context.centralWorkflowRef}`,
    with: {
      'system-name': context.serviceName,
      'working-directory': context.servicePath,
      environment: legacyEnvironmentLabel(input.environment.role),
      'checkout-ref': input.commitSha,
      'git-branch': input.environment.sourceBranch,
      'environment-id': input.environment.id,
      'environment-name': input.environment.slug,
      'target-id': input.targetId,
    },
    secrets: {
      VERCEL_TOKEN: `\${{ secrets.${secretNames.token} }}`,
      VERCEL_ORG_ID: `\${{ secrets.${secretNames.orgId} }}`,
      VERCEL_PROJECT_ID: `\${{ secrets.${secretNames.projectId} }}`,
      GH_PR_TOKEN:
        "${{ secrets.GH_PR_TOKEN != '' && secrets.GH_PR_TOKEN || github.token }}",
    },
  };
}
