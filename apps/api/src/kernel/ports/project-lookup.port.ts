export interface CreateHierarchyManagedProjectInput {
  userId: string;
  repoFullName: string;
  serviceName: string;
  repoUrl: string;
  workspaceId: string;
}

export type WorkspaceProjectRole = 'frontend' | 'backend' | 'service' | 'app';

export interface WorkspaceProjectSummary {
  id: string;
  name: string;
  repoFullName: string | null;
  role: WorkspaceProjectRole;
  status: string;
  repoShape: string | null;
}

export interface ProjectLookupPort {
  createHierarchyManagedProject(
    input: CreateHierarchyManagedProjectInput,
  ): Promise<{ id: string }>;
  listWorkspaceProjects(
    workspaceId: string,
  ): Promise<WorkspaceProjectSummary[]>;
}

export const PROJECT_LOOKUP = Symbol('PROJECT_LOOKUP');
