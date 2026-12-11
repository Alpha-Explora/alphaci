import { WorkflowFragmentRegistry } from '#kernel/ports/workflow-fragment.port';
import { renderWorkflowFragment } from '../render/render-workflow.fragment';
import { vercelWorkflowFragment } from '../vercel/vercel-workflow.fragment';

export function createDefaultWorkflowFragmentRegistry(): WorkflowFragmentRegistry {
  return new WorkflowFragmentRegistry([
    renderWorkflowFragment,
    vercelWorkflowFragment,
  ]);
}
