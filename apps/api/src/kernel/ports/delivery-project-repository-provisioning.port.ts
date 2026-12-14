import type {
  DeploymentProvisioningRequest,
  DeploymentProvisioningResult,
} from './deployment-runtime.port';

export interface ProvisionDeliveryProjectRepositoryInput {
  userId: string;
  userLogin: string;
  githubAccessToken: string | null;
  workspaceId: string;
  deliveryProjectId: string;
  repoName: string;
  visibility: 'private' | 'public';
  projectTypeId: string;
  workflowRecipeId?: string;
  serviceName: string;
  repoShape?: 'standalone' | 'monorepo';
  servicePath?: string;
  nodeVersion?: string;
  coverageThreshold?: number;
  tests?: Partial<Record<string, boolean>>;
  outputFileName?: string;
  deploymentProvisioning?: DeploymentProvisioningRequest;
}

export interface ProvisionedDeliveryProjectRepository {
  provisionedProjectId: string;
  repoFullName: string;
  repoUrl: string;
  workflowPath: string;
  branchesCreated: string[];
  deploymentProvisioning: DeploymentProvisioningResult;
}

export interface DeliveryProjectRepositoryProvisioningPort {
  provisionRepository(
    input: ProvisionDeliveryProjectRepositoryInput,
  ): Promise<ProvisionedDeliveryProjectRepository>;
}

export const DELIVERY_PROJECT_REPOSITORY_PROVISIONING = Symbol(
  'DELIVERY_PROJECT_REPOSITORY_PROVISIONING',
);
