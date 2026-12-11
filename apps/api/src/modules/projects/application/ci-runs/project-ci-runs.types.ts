import type { ProjectCiRun, ProjectCiRunStage } from '@alphaci/api-contracts';

import type { WorkflowFileMetadata } from '../workflows/index';

export type {
  ProjectCiRun,
  ProjectCiRunConclusion as CiRunConclusion,
  ProjectCiRunStage as CiRunStage,
  ProjectCiRunStatus as CiRunStatus,
} from '@alphaci/api-contracts';

export type CiRunsWorkflowFile = Pick<WorkflowFileMetadata, 'name' | 'path'> & {
  stage: ProjectCiRunStage;
};

export interface CiRunsProjectContext {
  projectId: string;
  repoFullName: string;
  workflowFiles: CiRunsWorkflowFile[];
}

export interface CiRunsProvider {
  listRuns(context: CiRunsProjectContext): Promise<ProjectCiRun[]>;
  getRun(
    context: CiRunsProjectContext,
    runId: string,
  ): Promise<ProjectCiRun | null>;
}
