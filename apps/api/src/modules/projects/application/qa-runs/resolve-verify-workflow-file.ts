import { verifyWorkflowFileFor } from '#kernel/config/pipeline-branches';

export function resolveVerifyWorkflowFile(
  workflowPath: string | null | undefined,
): string {
  return verifyWorkflowFileFor(workflowPath);
}
