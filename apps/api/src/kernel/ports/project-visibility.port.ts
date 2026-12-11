export interface ProjectVisibilityLookup {
  listVisibleReportProjects(
    userId: string,
    workspaceId?: string,
    repoFullName?: string,
  ): Promise<string[]>;
}

export const PROJECT_VISIBILITY_LOOKUP = Symbol('ProjectVisibilityLookup');
