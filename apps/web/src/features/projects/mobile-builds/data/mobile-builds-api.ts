import type {
  MobileBuildDownloadResponse,
  MobileBuildsResponse,
  SetupMobileBuildsResponse,
} from '@/shared/api/contracts';
import { request } from '@/shared/api/request';

const path = (projectId: string) =>
  `/projects/${encodeURIComponent(projectId)}/mobile-builds`;

export const mobileBuildsApi = {
  list(projectId: string, branch?: string): Promise<MobileBuildsResponse> {
    const query = branch ? `?branch=${encodeURIComponent(branch)}` : '';
    return request<MobileBuildsResponse>(`${path(projectId)}${query}`);
  },

  downloadLink(
    projectId: string,
    assetId: number,
  ): Promise<MobileBuildDownloadResponse> {
    return request<MobileBuildDownloadResponse>(
      `${path(projectId)}/${String(assetId)}/download-link`,
    );
  },

  setUp(
    projectId: string,
    choice: { appPath: string; sourceBranch?: string },
  ): Promise<SetupMobileBuildsResponse> {
    return request<SetupMobileBuildsResponse>(`${path(projectId)}/setup`, {
      method: 'POST',
      body: JSON.stringify(choice),
    });
  },
};
