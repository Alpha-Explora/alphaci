import { request } from '@/shared/api/request';

import { normalizePlaywrightLive } from '../model/playwright-live-rules';
import type { PlaywrightLiveRun } from '../model/playwright-live-types';

export const playwrightLiveRepository = {
  async getPlaywrightLive(
    projectId: string,
    branch: string,
  ): Promise<PlaywrightLiveRun | null> {
    const search = new URLSearchParams({ branch });
    const raw = await request<unknown>(
      `/projects/${encodeURIComponent(projectId)}/workspace/playwright-live?${search.toString()}`,
    );
    return normalizePlaywrightLive(raw);
  },
};
