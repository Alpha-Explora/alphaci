import { request } from '@/shared/api/request';

import type { DeploymentProviderAvailability } from '../model/onprem-hosting-rules';

export const deploymentProvidersRepository = {
  async list(): Promise<DeploymentProviderAvailability[]> {
    const response = await request<{
      providers?: DeploymentProviderAvailability[];
    }>('/deployment-providers');
    return Array.isArray(response?.providers) ? response.providers : [];
  },
};
