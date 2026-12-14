import { request } from '@/shared/api/request';
import type {
  DeploymentProviderSummary,
  DeploymentProvidersResponse,
} from '@/shared/api/contracts';

export const deploymentProvidersRepository = {
  async list(): Promise<DeploymentProviderSummary[]> {
    const response = await request<DeploymentProvidersResponse>(
      '/deployment-providers',
    );
    return response.providers;
  },
};
