import type { PlaywrightLiveResponseWire } from '@/shared/api/contracts';
import { request } from '@/shared/api/request';

import { normalizePlaywrightLive } from '../model/playwright-live-rules';
import type { PlaywrightLiveRun } from '../model/playwright-live-types';

export const playwrightLiveRepository = {
  async getPlaywrightLive(
    projectId: string,
    branch: string,
  ): Promise<PlaywrightLiveRun | null> {
    const search = new URLSearchParams({ branch });
    return normalizePlaywrightLive(
      await request<PlaywrightLiveResponseWire>(
        `/projects/${encodeURIComponent(projectId)}/workspace/playwright-live?${search.toString()}`,
      ),
    );
  },
};
