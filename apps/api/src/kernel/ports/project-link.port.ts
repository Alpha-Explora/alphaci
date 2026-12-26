import type { RepositoryEntry } from '#kernel/rules/repository-entry.gate';

export interface EnsureProjectLinkInput {
  projectId: string;
  workspaceId: string | null;
  name: string;
  projectName?: string | undefined;
  repoFullName: string;
  visibility?: string | null;
  createdBy: string;
  projectStatus: string;
  deliveryProjectId?: string;
  accessGrant?: 'new-repository' | 'none';
}

export interface EnsureLinkResult {
  repositoryId: string;
  deliveryProjectId: string;
}

export interface ProjectFolderLink {
  deliveryProjectId: string;
  groupId: string;
  name: string;
  repositories: Array<{
    projectId: string | null;
    name: string;
    repoFullName: string | null;
  }>;
}

export interface ProjectLinkPort {
  getLinkedRepositoryId(projectId: string): Promise<string | null>;
  getProjectFolder(projectId: string): Promise<ProjectFolderLink | null>;
  getDeliveryProject(
    deliveryProjectId: string,
  ): Promise<ProjectFolderLink | null>;
  listDeliveryProjectsForGroup(
    groupId: string,
  ): Promise<Array<{ id: string; name: string }>>;
  ensureLink(input: EnsureProjectLinkInput): Promise<EnsureLinkResult | null>;
  assertProjectNameAvailableForCreate(input: {
    workspaceId: string;
    name: string | undefined;
  }): Promise<void>;
  assertDeliveryProjectAvailableForCreate(input: {
    deliveryProjectId: string;
    workspaceId: string;
    userId: string;
    entry?: RepositoryEntry;
  }): Promise<void>;
}

export const PROJECT_LINK_PORT = Symbol('ProjectLinkPort');
