export interface ProjectLifecycleDisconnectOptions {
  deleteGithubRepo?: boolean;
  deleteProviderResources?: boolean;
  deleteSonarProject?: boolean;
}

export interface ProjectLifecycleDisconnectResult {
  githubRepoDeleted: boolean;
}

export interface ProjectLifecyclePort {
  disconnectProject(
    projectId: string,
    userId: string,
    options: ProjectLifecycleDisconnectOptions,
    githubAccessToken?: string | null,
  ): Promise<ProjectLifecycleDisconnectResult>;
}

export const PROJECT_LIFECYCLE_PORT = Symbol('ProjectLifecyclePort');
