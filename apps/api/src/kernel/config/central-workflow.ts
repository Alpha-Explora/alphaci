export const DEFAULT_CENTRAL_WORKFLOW_REPO = 'Alpha-Explora/alphaci-workflow';

const WORKFLOWS_PATH = '.github/workflows';

export function resolveCentralWorkflowRepo(
  env: NodeJS.ProcessEnv = process.env,
): string {
  return env['CENTRAL_WORKFLOW_REPO']?.trim() || DEFAULT_CENTRAL_WORKFLOW_REPO;
}

export function resolveCentralWorkflowBase(
  env: NodeJS.ProcessEnv = process.env,
): string {
  return `${resolveCentralWorkflowRepo(env)}/${WORKFLOWS_PATH}`;
}
