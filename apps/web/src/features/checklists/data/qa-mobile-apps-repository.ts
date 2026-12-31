import { mobileBuildsApi } from '@/features/projects/mobile-builds';
import type { QaMobileAppsResponse } from '@/shared/api/contracts';
import { request } from '@/shared/api/request';

export const qaMobileAppsRepository = {
  list(
    deliveryProjectId: string,
    runId: string | null,
  ): Promise<QaMobileAppsResponse> {
    const query = runId ? `?runId=${encodeURIComponent(runId)}` : '';
    return request<QaMobileAppsResponse>(
      `/delivery-projects/${encodeURIComponent(deliveryProjectId)}/mobile-apps${query}`,
    );
  },

  async downloadUrl(projectId: string, assetId: number): Promise<string> {
    return (await mobileBuildsApi.downloadLink(projectId, assetId)).url;
  },
};
