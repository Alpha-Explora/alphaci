import type { PlaywrightLiveRunFacts } from '@alphaci/api-contracts';

export type {
  PlaywrightLiveFinishedTest,
  PlaywrightLiveRunFacts,
  PlaywrightLiveRunningTest,
  PlaywrightLiveRunState,
  PlaywrightLiveTestIdentity,
  PlaywrightLiveTestStatus,
} from '@alphaci/api-contracts';

export interface PlaywrightLivePort {
  getLatestRun(
    repoFullName: string,
    branch: string,
  ): Promise<PlaywrightLiveRunFacts | null>;
}

export const PLAYWRIGHT_LIVE_PORT = Symbol('PLAYWRIGHT_LIVE_PORT');
