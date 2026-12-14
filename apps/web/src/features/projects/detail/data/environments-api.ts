import { request } from '@/shared/api/request';

import type {
  DeploymentProviderSummary,
  DeploymentProvidersResponse,
} from '@/shared/api/contracts';
import type {
  EnvironmentDeployment,
  ProjectEnvironment,
  ProjectRelease,
} from '../model/environment-operations';

const projectPath = (projectId: string) =>
  `/projects/${encodeURIComponent(projectId)}`;

export function getProjectEnvironments(
  projectId: string,
): Promise<ProjectEnvironment[]> {
  return request<ProjectEnvironment[]>(
    `${projectPath(projectId)}/environments`,
  );
}

export function getProjectReleases(
  projectId: string,
): Promise<ProjectRelease[]> {
  return request<ProjectRelease[]>(`${projectPath(projectId)}/releases`);
}

export async function getDeploymentProviders(): Promise<
  DeploymentProviderSummary[]
> {
  const response = await request<DeploymentProvidersResponse>(
    '/deployment-providers',
  );
  return response.providers;
}

export function promoteRelease(
  projectId: string,
  environmentId: string,
  releaseId: string,
): Promise<EnvironmentDeployment> {
  return request<EnvironmentDeployment>(
    `${projectPath(projectId)}/environments/${encodeURIComponent(environmentId)}/promotions`,
    { method: 'POST', body: JSON.stringify({ releaseId }) },
  );
}
